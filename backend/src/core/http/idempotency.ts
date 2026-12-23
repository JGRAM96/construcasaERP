/**
 * Reintentos sin duplicar: cabecera `Idempotency-Key` (UUID) en las escrituras que crean dinero o pedidos.
 *
 * La clave se guarda en la MISMA transacción que el efecto, junto con la respuesta. Por eso:
 * - si la operación falla o el proceso se cae, no queda clave y se puede reintentar;
 * - si se guardó pero la respuesta se perdió, el reintento devuelve la respuesta original.
 * "En curso" es un candado de la transacción (no una fila), así que nunca queda atorado.
 *
 * El middleware va antes de las rutas y solo prepara el contexto; usuario y organización se leen
 * dentro de `idempotentTransaction`, cuando la ruta ya autenticó y autorizó.
 */

import { AsyncLocalStorage } from "async_hooks";
import { createHash } from "crypto";
import type { Request, RequestHandler } from "express";
import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma";
import { safeQueryRawAsync } from "../db/rawSqlScope";
import { logAppError } from "../logging/logger";
import { ApiError, sendApiError } from "./apiError";
import { ErrorCodes } from "./errorCodes";

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
/** Peticiones simultáneas sobre el mismo pedido esperan su turno; los 2 s/5 s de Prisma no alcanzan. */
const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 };

type StoredResponse = { status: number; body: unknown };
type Context = {
  req: Request;
  key: string;
  route: string;
  bodyHash: string;
  /** Si existe, sustituye lo que responda el controlador. */
  answer?: StoredResponse;
};

/** Interrumpe la transacción sin ejecutar nada; la respuesta real va en `Context.answer`. */
class IdempotencyStop extends ApiError {}

const storage = new AsyncLocalStorage<Context>();

export function idempotency(): RequestHandler {
  return (req, res, next) => {
    const key = req.headers["idempotency-key"];
    if (key === undefined || req.method === "GET" || req.method === "HEAD") {
      next();
      return;
    }
    if (typeof key !== "string" || !UUID_RE.test(key)) {
      sendApiError(res, ApiError.validation("Idempotency-Key debe ser un UUID."));
      return;
    }
    const context: Context = {
      req,
      key: key.toLowerCase(),
      route: `${req.method} ${req.originalUrl.split("?")[0]}`,
      bodyHash: createHash("sha256").update(JSON.stringify(req.body ?? null)).digest("hex"),
    };
    const json = res.json.bind(res);
    res.json = (body) => {
      const { answer } = context;
      if (!answer) return json(body);
      context.answer = undefined;
      res.status(answer.status);
      return json(answer.body);
    };
    storage.run(context, next);
  };
}

function stop(context: Context, answer: StoredResponse, code: string, message: string): never {
  context.answer = answer;
  throw new IdempotencyStop(answer.status, code, message);
}

function reject(context: Context, status: number, code: string, message: string): never {
  stop(context, { status, body: { code, message } }, code, message);
}

/**
 * Transacción cuyo efecto ocurre una sola vez por clave. Sin cabecera es una transacción normal.
 * `work` hace todo adentro y devuelve el cuerpo de la respuesta; `null` o `{ error }` significan
 * que no se guardó nada, y la clave queda libre.
 */
export async function idempotentTransaction<T>(
  successStatus: number,
  work: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  const context = storage.getStore();
  if (!context) return prisma.$transaction(work, TX_OPTIONS);

  const organizationId = context.req.organizationId;
  const userId = context.req.user?.id;
  if (!organizationId || !userId) {
    throw new Error("idempotentTransaction requiere usuario y organización");
  }
  const { key, route, bodyHash } = context;
  const where = { organizationId_userId_key: { organizationId, userId, key } };
  const expiredBefore = new Date(Date.now() - RETENTION_MS);

  const result = await prisma.$transaction(async (tx) => {
    const findSaved = () =>
      tx.idempotencyKey.findUnique({ where: { ...where, createdAt: { gte: expiredBefore } } });

    let saved = await findSaved();
    if (!saved) {
      const lockName = `idempotency:${organizationId}:${userId}:${key}`;
      const [lock] = await safeQueryRawAsync(organizationId, async () => {
        return tx.$queryRaw<{ ok: boolean }[]>`
          SELECT pg_try_advisory_xact_lock(hashtextextended(${lockName}::text, 0)) AS ok`;
      });
      if (!lock?.ok) {
        reject(
          context, 409, "IDEMPOTENCY_IN_PROGRESS",
          "Esta misma operación se está guardando. Espera unos segundos y vuelve a intentarlo: no se duplicará."
        );
      }
      saved = await findSaved(); // pudo terminar entre la lectura y el candado
    }
    if (saved) {
      if (saved.route !== route || saved.bodyHash !== bodyHash) {
        reject(
          context, 422, "IDEMPOTENCY_KEY_REUSED",
          "Esta clave ya se usó para guardar otros datos. Recarga la página y revisa lo guardado."
        );
      }
      stop(
        context, { status: saved.status, body: saved.response },
        ErrorCodes.CONFLICT, "Esta operación ya se había guardado."
      );
    }

    const output = await work(tx);
    if (output == null || (typeof output === "object" && "error" in output)) return output;

    const data = {
      route,
      bodyHash,
      status: successStatus,
      // Lo mismo que verá el cliente: fechas y decimales ya convertidos a JSON.
      response: JSON.parse(JSON.stringify(output)) as Prisma.InputJsonValue,
      createdAt: new Date(),
    };
    await tx.idempotencyKey.upsert({
      where,
      create: { organizationId, userId, key, ...data },
      update: data,
    });
    return output;
  }, TX_OPTIONS);

  // Limpieza de claves vencidas; si falla no afecta a lo ya guardado.
  prisma.idempotencyKey
    .deleteMany({ where: { createdAt: { lt: expiredBefore } } })
    .catch((err: unknown) => logAppError("idempotency.cleanup", err));
  return result;
}
