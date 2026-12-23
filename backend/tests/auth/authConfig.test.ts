import { readAuthConfig, validateStartupEnv } from "../../src/core/auth/authConfig";
import { normalizeEmail } from "../../src/core/auth/email";

const ok = {
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://x",
  PUBLIC_URL: "https://erp.example.com",
  CF_ACCESS_TEAM_DOMAIN: "https://Equipo.cloudflareaccess.com/",
  CF_ACCESS_AUD: "a".repeat(64),
  INITIAL_ADMIN_EMAIL: "admin@example.com",
  FILES_SIGNING_SECRET: "s".repeat(32),
};

it("acepta la configuración completa y normaliza el dominio", () => {
  expect(validateStartupEnv(ok)).toEqual({ errors: [], warnings: [] });
  expect(readAuthConfig(ok).config).toMatchObject({
    issuer: "https://equipo.cloudflareaccess.com",
    certsUrl: "https://equipo.cloudflareaccess.com/cdn-cgi/access/certs",
  });
});

it.each([
  "DATABASE_URL",
  "PUBLIC_URL",
  "CF_ACCESS_TEAM_DOMAIN",
  "CF_ACCESS_AUD",
  "FILES_SIGNING_SECRET",
])("no arranca sin %s y lo dice", (key) => {
  const { errors } = validateStartupEnv({ ...ok, [key]: "" });
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain(key);
});

describe("AUTH_MODE=dev", () => {
  const dev = { AUTH_MODE: "dev", DEV_USER_EMAIL: "Yo@Example.com", NODE_ENV: "development" };

  it("usa DEV_USER_EMAIL", () => {
    expect(readAuthConfig(dev).config).toEqual({ mode: "dev", email: "yo@example.com" });
  });
  it.each([
    ["en producción", { NODE_ENV: "production" }],
    ["con dirección pública", { PUBLIC_URL: "https://erp.example.com" }],
    ["sin correo", { DEV_USER_EMAIL: "" }],
  ])("se niega %s", (_n, extra) => {
    expect(readAuthConfig({ ...dev, ...extra }).config).toBeNull();
  });
  it("rechaza modos desconocidos", () => {
    expect(readAuthConfig({ ...ok, AUTH_MODE: "ninguno" }).config).toBeNull();
  });
});

it("normalizeEmail rechaza letras Unicode que se convierten en normales", () => {
  expect(normalizeEmail(" Ana@Example.com ")).toBe("ana@example.com");
  expect(normalizeEmail("\u212Aarla@example.com")).toBeNull();
  expect(normalizeEmail("sin-arroba")).toBeNull();
});
