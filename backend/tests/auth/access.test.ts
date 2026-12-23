/**
 * Acceso con Cloudflare Access de punta a punta por HTTP, con llaves RSA generadas aquí.
 */
import { createServer, type Server } from "http";
import type { AddressInfo } from "net";
import request from "supertest";
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
  UnsecuredJWT,
  type JWK,
  type KeyLike,
} from "jose";

jest.mock("../../src/core/db/prisma", () => ({
  prisma: (require("./fakePrisma") as typeof import("./fakePrisma")).prisma,
}));
jest.mock("../../src/core/plans/ensureUserPlan", () => {
  const pass = (_req: unknown, _res: unknown, next: () => void) => next();
  return { ensureOrganizationPlan: pass, ensureUserPlan: pass };
});
jest.mock("../../src/core/plans/planGuard", () => {
  const pass = (_req: unknown, _res: unknown, next: () => void) => next();
  return new Proxy({}, { get: (_t, k) => (k === "__esModule" ? true : pass) });
});
jest.mock("../../src/core/plans/ensureActiveSubscription", () => ({
  ensureActiveSubscription: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
jest.mock("../../src/core/email/email.service", () => ({
  sendInvitationEmail: async () => undefined,
}));
jest.mock(
  "../../src/modules/organizations/services/organizationWelcomeSeed.service",
  () => ({ seedOrganizationWelcomeData: async () => undefined })
);

import { createApp } from "../../src/createApp";
import {
  IdentityProviderUnavailableError,
  InvalidIdentityError,
  setAccessKeysForTesting,
  verifyAccessToken,
} from "../../src/core/auth/accessToken";
import { db, resetDb } from "./fakePrisma";

const ISS = "https://equipo.cloudflareaccess.com";
const AUD = "a".repeat(64);
const ORIGIN = "https://erp.example.com";
const ORG = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const ORG2 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const DAY = 86_400_000;

let key: KeyLike;
let otherKey: KeyLike;
let publicJwk: JWK;
const app = createApp();

type TokenOptions = {
  email?: string | null;
  iss?: string;
  aud?: string;
  exp?: string | number | null;
  signWith?: KeyLike;
  kid?: string;
};

function token(o: TokenOptions = {}): Promise<string> {
  const claims = o.email === null ? { common_name: "servicio" } : { email: o.email ?? "ana@example.com" };
  const jwt = new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: o.kid ?? "k1" })
    .setIssuedAt()
    .setIssuer(o.iss ?? ISS)
    .setAudience(o.aud ?? AUD);
  if (o.exp !== null) jwt.setExpirationTime(o.exp ?? "1h");
  return jwt.sign(o.signWith ?? key);
}

const me = (jwt: string) =>
  request(app).get("/auth/me").set("Cf-Access-Jwt-Assertion", jwt);

function addUser(id: string, email: string, role?: string, organizationId = ORG) {
  db.users.push({ id, email, name: null, createdAt: new Date() });
  if (role) addMember(id, role, organizationId);
}
function addMember(userId: string, role: string, organizationId = ORG) {
  db.members.push({ id: `m-${userId}-${organizationId}`, userId, organizationId, role, createdAt: new Date() });
}
function addInvitation(email: string, o: { role?: string; ms?: number; org?: string } = {}) {
  const id = `inv-${db.invitations.length}`;
  db.invitations.push({
    id, email, role: o.role ?? "compras", token: `tok-${id}`,
    organizationId: o.org ?? ORG,
    expiresAt: new Date(Date.now() + (o.ms ?? DAY)), createdAt: new Date(),
  });
  return { id, token: `tok-${id}` };
}

beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  key = pair.privateKey;
  publicJwk = { ...(await exportJWK(pair.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
  otherKey = (await generateKeyPair("RS256")).privateKey;
  setAccessKeysForTesting(createLocalJWKSet({ keys: [publicJwk] }));
});

beforeEach(() => {
  for (const m of ["log", "warn", "error"] as const) {
    jest.spyOn(console, m).mockImplementation(() => undefined);
  }
  resetDb();
  db.users.push({ id: "duenio", email: "duenio@example.com", name: "Dueño", createdAt: new Date() });
  db.organizations.push(
    { id: ORG, name: "Construcasa", ownerId: "duenio" },
    { id: ORG2, name: "Otra", ownerId: "duenio" }
  );
  addMember("duenio", "owner");
});

describe("token", () => {
  beforeEach(() => addUser("u-ana", "ana@example.com", "admin"));

  it("válido por cabecera", async () => {
    const res = await me(await token());
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: { id: "u-ana", email: "ana@example.com", name: null } });
  });

  it("válido por cookie CF_Authorization", async () => {
    const res = await request(app)
      .get("/auth/me")
      .set("Cookie", `otra=1; CF_Authorization=${await token()}`);
    expect(res.status).toBe(200);
  });

  it.each<[string, () => Promise<string> | string]>([
    ["firma falsa", () => token({ signWith: otherKey })],
    ["aud ajeno", () => token({ aud: "b".repeat(64) })],
    ["iss ajeno", () => token({ iss: "https://atacante.cloudflareaccess.com" })],
    ["vencido", () => token({ exp: Math.floor(Date.now() / 1000) - 60 })],
    ["sin vencimiento", () => token({ exp: null })],
    ["sin correo (service token)", () => token({ email: null })],
    ["llave desconocida", () => token({ kid: "otra" })],
    ["basura", () => "no.es.token"],
    ["alg none", () =>
      new UnsecuredJWT({ email: "ana@example.com" })
        .setIssuer(ISS).setAudience(AUD).setExpirationTime("1h").encode()],
    ["HS256 con la llave pública como secreto", () =>
      new SignJWT({ email: "ana@example.com" })
        .setProtectedHeader({ alg: "HS256", kid: "k1" })
        .setIssuer(ISS).setAudience(AUD).setExpirationTime("1h")
        .sign(new TextEncoder().encode(publicJwk.n!))],
  ])("401: %s", async (_name, make) => {
    const res = await me(await make());
    expect(res.status).toBe(401);
    expect(res.body.code).toBe("UNAUTHORIZED");
  });

  it("401: solo la cabecera falsificable con el correo", async () => {
    const res = await request(app)
      .get("/auth/me")
      .set("Cf-Access-Authenticated-User-Email", "ana@example.com");
    expect(res.status).toBe(401);
  });
});

describe("descarga de llaves por HTTP", () => {
  let server: Server;
  let keys: JWK[] = [];
  let config: { mode: "access"; issuer: string; audience: string; certsUrl: string };

  beforeEach(async () => {
    setAccessKeysForTesting(null);
    server = createServer((_q, r) => r.setHeader("Content-Type", "application/json").end(JSON.stringify({ keys })));
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const { port } = server.address() as AddressInfo;
    config = { mode: "access", issuer: ISS, audience: AUD, certsUrl: `http://127.0.0.1:${port}/certs` };
  });
  afterEach(async () => {
    server.closeAllConnections();
    if (server.listening) await new Promise((r) => server.close(r));
    setAccessKeysForTesting(createLocalJWKSet({ keys: [publicJwk] }));
  });

  it("acepta la llave nueva tras una rotación y conserva la caché", async () => {
    keys = [publicJwk];
    await expect(verifyAccessToken(await token(), config)).resolves.toBe("ana@example.com");

    const next = await generateKeyPair("RS256");
    keys = [{ ...(await exportJWK(next.publicKey)), kid: "k2", alg: "RS256" }];
    const rotated = await token({ signWith: next.privateKey, kid: "k2" });
    await expect(verifyAccessToken(rotated, config)).rejects.toBeInstanceOf(InvalidIdentityError);

    const now = Date.now();
    jest.spyOn(Date, "now").mockReturnValue(now + 31_000);
    await expect(verifyAccessToken(rotated, config)).resolves.toBe("ana@example.com");
  });

  it("si Cloudflare no responde es 503, no 401", async () => {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    await expect(verifyAccessToken(await token(), config)).rejects.toBeInstanceOf(
      IdentityProviderUnavailableError
    );
  });
});

describe("quién entra", () => {
  it("403 al no invitado y no deja rastro en users", async () => {
    const res = await me(await token({ email: "nadie@example.com" }));
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("USER_NOT_ALLOWED");
    expect(db.users).toHaveLength(1);
  });

  it("403 con invitación vencida", async () => {
    addInvitation("ana@example.com", { ms: -1000 });
    expect((await me(await token())).status).toBe(403);
    expect(db.members).toHaveLength(1);
  });

  it("acepta sola la invitación vigente, con su rol, sin distinguir mayúsculas", async () => {
    addInvitation("Ana@Example.com", { role: "residente" });
    expect((await me(await token({ email: "ANA@example.com" }))).status).toBe(200);
    expect(db.members.at(-1)).toMatchObject({ organizationId: ORG, role: "residente" });
    expect(db.invitations).toHaveLength(0);
    expect(db.users.at(-1)!.email).toBe("ana@example.com");
  });

  it("8 peticiones simultáneas crean un solo usuario y una sola membresía", async () => {
    addInvitation("ana@example.com");
    const jwt = await token();
    const all = await Promise.all(Array.from({ length: 8 }, () => me(jwt)));
    expect(all.map((r) => r.status)).toEqual(Array(8).fill(200));
    expect(new Set(all.map((r) => r.body.user.id)).size).toBe(1);
    expect(db.users).toHaveLength(2);
    expect(db.members).toHaveLength(2);
  });

  it("un guion bajo no funciona como comodín", async () => {
    addUser("u-otro", "anaxruiz@example.com", "admin");
    addInvitation("anayruiz@example.com");
    expect((await me(await token({ email: "ana_ruiz@example.com" }))).status).toBe(403);
  });

  it("usa la fila existente aunque se haya guardado con mayúsculas", async () => {
    addUser("u-viejo", "Ana@Example.COM", "compras");
    expect((await me(await token())).body.user.id).toBe("u-viejo");
  });

  it("al quitarlo de la organización deja de entrar de inmediato, aun con invitación pendiente", async () => {
    addUser("u-ana", "ana@example.com", "compras");
    addInvitation("ANA@example.com");
    const jwt = await token();
    expect((await me(jwt)).status).toBe(200);
    const del = await request(app)
      .delete("/organization/users/u-ana")
      .set("Cf-Access-Jwt-Assertion", await token({ email: "duenio@example.com" }))
      .set("Origin", ORIGIN);
    expect(del.status).toBe(200);
    expect((await me(jwt)).status).toBe(403);
  });
});

describe("AUTH_MODE=dev", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it("entra con DEV_USER_EMAIL, pero nunca con NODE_ENV=production", async () => {
    addUser("u-ana", "ana@example.com", "admin");
    process.env.AUTH_MODE = "dev";
    process.env.DEV_USER_EMAIL = "ana@example.com";
    process.env.PUBLIC_URL = "http://localhost:3000";
    expect((await request(app).get("/auth/me")).body.user.id).toBe("u-ana");
    process.env.NODE_ENV = "production";
    expect((await request(app).get("/auth/me")).status).toBe(500);
  });
});

describe("organización inicial", () => {
  it("INITIAL_ADMIN_EMAIL en base vacía: peticiones simultáneas crean una sola", async () => {
    resetDb();
    const jwt = await token({ email: "admin@example.com" });
    const all = await Promise.all(
      Array.from({ length: 6 }, () =>
        request(app).get("/organization/users").set("Cf-Access-Jwt-Assertion", jwt)
      )
    );
    expect(all.map((r) => r.status)).toEqual(Array(6).fill(200));
    expect(db.users).toHaveLength(1);
    expect(db.organizations).toHaveLength(1);
    expect(db.members).toMatchObject([{ role: "owner" }]);
  });

  it("si ya hay organizaciones no se crea otra sola", async () => {
    const res = await request(app)
      .get("/organization/users")
      .set("Cf-Access-Jwt-Assertion", await token({ email: "admin@example.com" }));
    expect(res.status).toBe(403);
    expect(db.organizations).toHaveLength(2);
  });

  it("un miembro cualquiera no puede crear organizaciones; el admin inicial sí", async () => {
    addUser("u-ana", "ana@example.com", "admin");
    const create = async (email: string) =>
      request(app)
        .post("/organizations")
        .set("Cf-Access-Jwt-Assertion", await token({ email }))
        .set("Origin", ORIGIN)
        .send({ name: "Nueva" });
    expect((await create("ana@example.com")).status).toBe(400);
    expect(db.organizations).toHaveLength(2);
    expect((await create("admin@example.com")).status).toBe(201);
  });

  it("X-Organization-Id mal formado: 403, no error interno", async () => {
    addUser("u-ana", "ana@example.com", "admin");
    const res = await request(app)
      .get("/organization/users")
      .set("Cf-Access-Jwt-Assertion", await token())
      .set("X-Organization-Id", "no-es-uuid");
    expect(res.status).toBe(403);
  });
});

describe("invitaciones y roles", () => {
  const as = async (method: "post" | "patch" | "delete" | "get", path: string, email = "ana@example.com") =>
    request(app)[method](path)
      .set("Cf-Access-Jwt-Assertion", await token({ email }))
      .set("Origin", ORIGIN);

  it("el token de otra persona no sirve ni se puede consultar", async () => {
    addUser("u-ana", "ana@example.com", "compras");
    const inv = addInvitation("beto@example.com", { role: "admin", org: ORG2 });
    const res = await request(app)
      .post("/organization/invitations/accept")
      .set("Cf-Access-Jwt-Assertion", await token())
      .set("Origin", ORIGIN)
      .send({ token: inv.token });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("INVITE_EMAIL_MISMATCH");
    expect((await as("get", `/organization/invitations/resolve-token?token=${inv.token}`)).status).toBe(404);
    expect((await as("post", `/organization/invitations/${inv.id}/decline`)).status).toBe(404);
    expect(db.invitations).toHaveLength(1);
  });

  it("un miembro acepta la suya a otra organización", async () => {
    addUser("u-ana", "ana@example.com", "compras");
    const inv = addInvitation("ana@example.com", { role: "residente", org: ORG2 });
    const mine = await as("get", "/organization/invitations/me");
    expect(mine.body.invitations).toHaveLength(1);
    const res = await request(app)
      .post("/organization/invitations/accept")
      .set("Cf-Access-Jwt-Assertion", await token())
      .set("Origin", ORIGIN)
      .send({ token: inv.token });
    expect(res.body).toEqual({ success: true, organizationId: ORG2, role: "residente" });
  });

  it("quien no es administrador no gestiona usuarios", async () => {
    addUser("u-ana", "ana@example.com", "compras");
    const inv = addInvitation("beto@example.com");
    const headers = { "Cf-Access-Jwt-Assertion": await token(), Origin: ORIGIN };
    const results = await Promise.all([
      request(app).patch("/organization/users/u-ana/role").set(headers).send({ role: "admin" }),
      request(app).post("/organization/invite").set(headers).send({ email: "x@example.com", role: "admin" }),
      request(app).delete("/organization/users/u-ana").set(headers),
      request(app).delete(`/organization/invitations/${inv.id}`).set(headers),
      request(app).post(`/organization/invitations/${inv.id}/resend`).set(headers),
    ]);
    expect(results.map((r) => r.status)).toEqual([403, 403, 403, 403, 403]);
    expect(db.members.at(-1)!.role).toBe("compras");
    const list = await as("get", "/organization/users");
    expect(list.status).toBe(403);
  });

  it("permisos por puesto encendidos sin configurar nada", async () => {
    delete process.env.RBAC_ENFORCE;
    addUser("u-ana", "ana@example.com", "compras");
    addUser("u-beto", "beto@example.com", "residente");
    addUser("u-ceci", "ceci@example.com", "member");
    const headers = async (email: string) => ({ "Cf-Access-Jwt-Assertion": await token({ email }), Origin: ORIGIN });
    const order = "/projects/00000000-0000-4000-8000-000000000001/orders";
    // Compras autoriza, no crea pedidos; el residente crea, no autoriza; sin puesto no ve nada.
    expect((await request(app).post(order).set(await headers("ana@example.com")).send({})).status).toBe(403);
    expect((await request(app).patch("/orders/x/status").set(await headers("beto@example.com")).send({})).status).toBe(403);
    expect((await request(app).get("/contracts").set(await headers("beto@example.com"))).status).toBe(403);
    expect((await request(app).get(order).set(await headers("ceci@example.com"))).status).toBe(403);
  });

  it.each([undefined, "", "member", "owner"])("no se invita con puesto %p", async (role) => {
    const res = await request(app)
      .post("/organization/invite")
      .set("Cf-Access-Jwt-Assertion", await token({ email: "duenio@example.com" }))
      .set("Origin", ORIGIN)
      .send({ email: "beto@example.com", role });
    expect(res.status).toBe(400);
    expect(db.invitations).toHaveLength(0);
  });

  it("el administrador invita y la persona entra", async () => {
    const res = await request(app)
      .post("/organization/invite")
      .set("Cf-Access-Jwt-Assertion", await token({ email: "duenio@example.com" }))
      .set("Origin", ORIGIN)
      .send({ email: " Beto@Example.com ", role: "residente" });
    expect(res.status).toBe(201);
    expect((await me(await token({ email: "beto@example.com" }))).status).toBe(200);
    expect(db.members.at(-1)!.role).toBe("residente");
  });
});
