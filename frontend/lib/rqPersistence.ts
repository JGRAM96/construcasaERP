import {
  defaultShouldDehydrateQuery,
  type Query,
  type QueryClient,
} from "@tanstack/react-query";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import {
  removeOldestQuery,
  type Persister,
  type PersistedClient,
} from "@tanstack/react-query-persist-client";

const LEGACY_PERSIST_KEY = "tuvia.rq.cache.v1";

/** Clave en localStorage. Subir (v1→v2) o cambiar buster implica caché nueva. */
export const RQ_PERSIST_STORAGE_KEY = "tuvia.rq.cache.v2";

/**
 * Buster lógico (contenido / forma). Cámbialo si la forma del estado persistido o reglas de filtrado cambian.
 * La clave v2 ya aísla de v1 en disco; el buster invalida caché antiguos bajo v2.
 */
export const RQ_PERSIST_BUSTER = "1";

const PERSISTED_LIST_RESOURCES = new Set<string>(["projects", "contracts", "workers"]);

/**
 * Tras rehidrate, no refetchear listados cuyo `dataUpdatedAt` sea más reciente
 * (menor ruido al volver a la app con datos prácticamente recién obtenidos).
 */
export const RQ_PERSIST_MIN_REFETCH_AGE_MS = 30_000;

/** ~1,5MB (límite aprox. UTF-16: 2 bytes por unidad de código) */
const RQ_PERSIST_MAX_SERIALIZED_CHARS = Math.floor(
  (1.5 * 1024 * 1024) / 2
);

let persisterRef: Persister | null = null;

/**
 * Misma forma que al persistir (listados por org).
 * Útil para refetch y métricas.
 */
export function isPersistedListQueryKey(queryKey: unknown): boolean {
  if (!Array.isArray(queryKey) || queryKey.length < 4) return false;
  if (queryKey[0] !== "api" || queryKey[2] !== "list") return false;
  const resource = queryKey[1];
  return typeof resource === "string" && PERSISTED_LIST_RESOURCES.has(resource);
}

function trimPersistedClientForSize(client: PersistedClient): PersistedClient {
  let current = client;
  for (let i = 0; i < 200; i++) {
    const str = JSON.stringify(current);
    if (str.length <= RQ_PERSIST_MAX_SERIALIZED_CHARS) {
      return current;
    }
    const next = removeOldestQuery({
      persistedClient: current,
      error: new Error("rq-persist-size-cap"),
      errorCount: 0,
    });
    if (!next) {
      return current;
    }
    current = next;
  }
  return current;
}

function serializeWithSizeCap(client: PersistedClient): string {
  const trimmed = trimPersistedClientForSize(client);
  return JSON.stringify(trimmed);
}

/**
 * Limpia clave heredada v1; una sola vez por carga.
 */
function migrateOffLegacyV1Key(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LEGACY_PERSIST_KEY);
  } catch {
    // ignorar
  }
}

export function getOrCreateQueryPersister(): Persister | null {
  if (typeof window === "undefined") return null;
  if (!persisterRef) {
    migrateOffLegacyV1Key();
    persisterRef = createSyncStoragePersister({
      storage: window.localStorage,
      key: RQ_PERSIST_STORAGE_KEY,
      serialize: serializeWithSizeCap,
      retry: removeOldestQuery,
    });
  }
  return persisterRef;
}

/**
 * Solo listados por org: ['api', 'projects'|'contracts'|'workers', 'list', organizationId]
 * Excluye workerProfile, payroll, permisos, etc.
 */
export function shouldPersistQueryToStorage(query: Query): boolean {
  if (!defaultShouldDehydrateQuery(query)) return false;
  return isPersistedListQueryKey(query.queryKey);
}

function isPersistedListEligibleForRefetchAfterRestore(
  q: Query
): boolean {
  if (!isPersistedListQueryKey(q.queryKey) || q.state.data == null) {
    return false;
  }
  const t = q.state.dataUpdatedAt;
  if (t <= 0) {
    return true;
  }
  return Date.now() - t >= RQ_PERSIST_MIN_REFETCH_AGE_MS;
}

function isRqPersistDebugFlagOn(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(
    (window as unknown as { __TUVIA_RQ_PERSIST_DEBUG__?: boolean })
      .__TUVIA_RQ_PERSIST_DEBUG__
  );
}

export type TuviaRqPersistWindowApi = {
  getSnapshot: () => {
    buster: string;
    listQueries: Array<{
      queryKey: ReadonlyArray<unknown>;
      dataUpdatedAt: number;
      status: string;
      isStale: boolean;
    }>;
    localStorageBytesAprox: number;
  };
};

/**
 * API ligera en `window` para inspección manual en producción (consola):
 * `window.__TUVIA_RQ_PERSIST__?.getSnapshot()`.
 * Logs extra: `window.__TUVIA_RQ_PERSIST_DEBUG__ = true`
 */
export function attachRqPersistWindowDebug(
  queryClient: QueryClient
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const w = window as unknown as Window & {
    __TUVIA_RQ_PERSIST__?: TuviaRqPersistWindowApi;
  };
  w.__TUVIA_RQ_PERSIST__ = {
    getSnapshot: () => {
      const list = queryClient.getQueryCache().getAll().filter((q) => isPersistedListQueryKey(q.queryKey));
      const raw = window.localStorage.getItem(RQ_PERSIST_STORAGE_KEY);
      return {
        buster: RQ_PERSIST_BUSTER,
        listQueries: list.map((q) => ({
          queryKey: q.queryKey,
          dataUpdatedAt: q.state.dataUpdatedAt,
          status: q.state.status,
          isStale: q.isStale(),
        })),
        localStorageBytesAprox: raw
          ? Math.min(raw.length, Number.MAX_SAFE_INTEGER) * 2
          : 0,
      };
    },
  };
  return () => {
    delete w.__TUVIA_RQ_PERSIST__;
  };
}

/**
 * Refetch en segundo plano tras rehidratado desde persistencia, sin forzar isLoading
 * (los datos viejos se mantienen hasta el nuevo éxito; keepPreviousData en los hooks de lista).
 * Solo aplica `type: 'active'`, antigüedad mínima y si había al menos un listado hidrato.
 */
export function onPersistQueryClientRestored(
  queryClient: QueryClient
): void {
  if (typeof window === "undefined") return;

  const hadHydratedList = queryClient
    .getQueryCache()
    .getAll()
    .some(
      (q) =>
        isPersistedListQueryKey(q.queryKey) &&
        q.state.data != null
    );

  if (!hadHydratedList) {
    return;
  }

  if (process.env.NODE_ENV === "development" || isRqPersistDebugFlagOn()) {
    const hydrated = queryClient
      .getQueryCache()
      .getAll()
      .filter(
        (q) =>
          isPersistedListQueryKey(q.queryKey) &&
          q.state.data != null
      );
    const raw = window.localStorage.getItem(RQ_PERSIST_STORAGE_KEY);
    const localStorageBytesApprox = raw
      ? Math.min(raw.length, Number.MAX_SAFE_INTEGER) * 2
      : 0;
    const wouldRefetch = hydrated.filter((q) =>
      isPersistedListEligibleForRefetchAfterRestore(q)
    );
    console.info("[tuvia RQ persist] rehidrate + refetch (active, ≥" + RQ_PERSIST_MIN_REFETCH_AGE_MS + "ms)", {
      queriesHidratadas: hydrated.length,
      candidatasARefetch: wouldRefetch.length,
      type: "active",
      localStorageBytesAprox: localStorageBytesApprox,
    });
  }

  void queryClient.refetchQueries({
    type: "active",
    predicate: (q) => isPersistedListEligibleForRefetchAfterRestore(q),
  });
}

declare global {
  interface Window {
    __TUVIA_RQ_PERSIST__?: TuviaRqPersistWindowApi;
    __TUVIA_RQ_PERSIST_DEBUG__?: boolean;
  }
}

/**
 * Borra solo el almacenamiento (p. ej. logout desde rutas sin QueryClient, como onboarding).
 */
export function clearPersistedQueryStorage(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(RQ_PERSIST_STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_PERSIST_KEY);
  } catch {
    // private mode / bloqueo
  }
}

/**
 * Limpia memoria y el blob persistido (logout o cambio de org en la app con QueryClient).
 */
export async function clearPersistedQueryClient(
  queryClient: QueryClient
): Promise<void> {
  queryClient.clear();
  const p = getOrCreateQueryPersister();
  if (p) {
    await p.removeClient();
  } else {
    clearPersistedQueryStorage();
  }
}

export const RQ_PERSIST_MAX_AGE_MS = 1000 * 60 * 5;

/** gcTime de queries debe ser >= maxAge de persist (TanStack). */
export const RQ_PERSIST_GCTIME_MS = 1000 * 60 * 10;
