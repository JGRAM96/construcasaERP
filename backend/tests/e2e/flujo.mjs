/**
 * Recorrido real: API compilada + PostgreSQL, sin nada simulado.
 * Uso: DATABASE_URL=... node tests/e2e/flujo.mjs   (base vacía y migrada; requiere dist/)
 * Arranca una API por persona en AUTH_MODE=dev (solo escucha en 127.0.0.1).
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ORIGIN = "http://localhost:3000";
const ADMIN = "admin@prueba.local";
const PORT0 = Number(process.env.E2E_PORT ?? 3950);
const files = mkdtempSync(join(tmpdir(), "erp-e2e-"));
const procs = [];

async function start(email, port) {
  const p = spawn("node", [process.env.API_ENTRY ?? "dist/app.js"], {
    env: {
      ...process.env, PORT: String(port), NODE_ENV: "test", AUTH_MODE: "dev", DEV_USER_EMAIL: email,
      INITIAL_ADMIN_EMAIL: ADMIN, PUBLIC_URL: ORIGIN, STORAGE_DIR: files, RESEND_API_KEY: "",
      FILES_SIGNING_SECRET: "solo-para-pruebas-solo-para-pruebas-1234",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  p.stdout.on("data", (d) => (log += d));
  p.stderr.on("data", (d) => (log += d));
  procs.push(p);
  const base = `http://127.0.0.1:${port}`;
  if (await fetch(`${base}/health`).then(() => true, () => false)) throw new Error(`El puerto ${port} ya está ocupado`);
  for (let i = 0; ; i++) {
    if (await fetch(`${base}/health`).then((r) => r.ok, () => false)) break;
    if (i > 120 || p.exitCode !== null) throw new Error(`La API de ${email} no arrancó:\n${log.slice(-3000)}`);
    await new Promise((r) => setTimeout(r, 500));
  }
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", Origin: ORIGIN, ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const bytes = Buffer.from(await res.arrayBuffer());
    let json = null;
    try { json = JSON.parse(bytes.toString()); } catch { /* no es JSON */ }
    return { status: res.status, json, bytes, headers: res.headers };
  };
  call.log = () => log.slice(-3000);
  return call;
}
let current;
function ok(name, res, status) {
  assert.equal(res.status, status, `${name}: ${res.status} ${res.bytes.toString().slice(0, 400)}\n${current?.log() ?? ""}`);
  console.log(`✓ ${name} (${status})`);
  return res.json;
}
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

try {
  // --- Primer ingreso ---
  const admin = (current = await start(ADMIN, PORT0 + 1));
  const first = await Promise.all(Array.from({ length: 6 }, () => admin("GET", "/organizations/me")));
  first.forEach((r) => assert.equal(r.status, 200));
  const org = ok("crear empresa", await admin("POST", "/organizations", { name: "Constructora Prueba" }), 201);
  ok("completar alta", await admin("PATCH", `/organizations/${org.id}/complete-onboarding`, { name: "Constructora Prueba" }), 200);
  const H = { "X-Organization-Id": org.id };
  const none = ok("empresa nueva sin datos de ejemplo", await admin("GET", "/projects", undefined, H), 200);
  assert.equal((Array.isArray(none) ? none : none.projects ?? none.data ?? []).length, 0);
  ok("escritura desde otra página rechazada", await admin("POST", "/suppliers", { name: "X" }, { ...H, Origin: "https://otro.example" }), 403);

  for (const n of [2, 3, 4]) ok(`obra ${n} sin límite de plan`, await admin("POST", "/projects", { name: `Obra ${n}`, clientName: "Cliente" }, H), 201);

  // --- Pedido y compra ---
  const project = ok("crear obra", await admin("POST", "/projects", { name: "Obra piloto", clientName: "Cliente" }, H), 201);
  const supplier = ok("crear proveedor", await admin("POST", "/suppliers", { name: "Materiales SA" }, H), 201);
  for (const [email, role] of [["residente@prueba.local", "residente"], ["compras@prueba.local", "compras"]])
    ok(`invitar ${role}`, await admin("POST", "/organization/invite", { email, role }, H), 201);

  const residente = (current = await start("residente@prueba.local", PORT0 + 2));
  const order = ok("residente crea pedido", await residente("POST", `/projects/${project.id}/orders`,
    { items: [{ materialName: "Cemento gris", unit: "bulto", quantity: 20 }] }, H), 201);
  ok("residente NO autoriza", await residente("PATCH", `/orders/${order.id}/status`, { status: "approved" }, H), 403);
  ok("residente NO ve contratos", await residente("GET", "/contracts", undefined, H), 403);
  ok("residente NO se sube el puesto", await residente("POST", "/organization/invite", { email: "x@prueba.local", role: "admin" }, H), 403);

  const compras = (current = await start("compras@prueba.local", PORT0 + 3));
  ok("compras NO crea pedidos", await compras("POST", `/projects/${project.id}/orders`,
    { items: [{ materialName: "Arena", unit: "m3", quantity: 1 }] }, H), 403);
  ok("compras autoriza", await compras("PATCH", `/orders/${order.id}/status`, { status: "approved" }, H), 200);
  const buy = { status: "purchased", totalAmount: 4800.5, supplierId: supplier.id, invoiceBase64: PDF.toString("base64") };
  ok("compras registra compra con factura", await compras("PATCH", `/orders/${order.id}/status`, buy, H), 200);
  const again = await compras("PATCH", `/orders/${order.id}/status`, buy, H);
  console.log(`  compra repetida -> ${again.status}`);

  // --- La factura se abre solo con enlace firmado y de la misma empresa ---
  const detail = JSON.stringify(ok("detalle del pedido", await compras("GET", `/orders/${order.id}`, undefined, H), 200));
  const stored = detail.match(/\/files\/[^"]+/)?.[0];
  assert.ok(stored, "el pedido debe traer la factura guardada");
  const { signedUrl } = ok("firmar enlace", await compras("POST", "/storage/signed-url", { url: stored }, H), 200);
  const link = signedUrl.replace(/^\/backend/, "");
  const pdf = await compras("GET", link);
  ok("abrir factura", pdf, 200);
  assert.deepEqual(pdf.bytes, PDF);
  ok("factura sin firma", await compras("GET", stored), 403);
  ok("firma alterada", await compras("GET", link.replace(/sig=.{4}/, "sig=0000")), 403);

  // --- Un solo cargo aunque se repita la compra ---
  const summary = JSON.stringify(ok("pedido con total", await admin("GET", `/orders/${order.id}`, undefined, H), 200));
  assert.match(summary, /"orderTotal":4800\.5/);

  // --- Expulsión inmediata ---
  const team = ok("lista de usuarios", await admin("GET", "/organization/users", undefined, H), 200);
  const who = team.users.find((u) => (u.email ?? u.user?.email) === "residente@prueba.local");
  ok("quitar al residente", await admin("DELETE", `/organization/users/${who.userId ?? who.user?.id ?? who.id}`, undefined, H), 200);
  ok("el residente ya no entra", await residente("GET", "/auth/me"), 403);

  // --- Desconocido ---
  const extrano = (current = await start("extrano@prueba.local", PORT0 + 4));
  ok("desconocido no entra", await extrano("GET", "/auth/me"), 403);
  ok("desconocido no abre la factura", await extrano("GET", link), 403);
  console.log("\nRecorrido completo sin errores.");
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  // SIGTERM debe cerrar la API: si no, cada actualización tardaría y acabaría a la fuerza.
  for (const p of procs) {
    if (p.exitCode !== null) continue;
    const closed = new Promise((r) => p.once("exit", () => r(true)));
    p.kill("SIGTERM");
    const good = await Promise.race([closed, new Promise((r) => setTimeout(() => r(false), 8000))]);
    if (!good) { console.error("La API no se cerró con SIGTERM"); p.kill("SIGKILL"); process.exitCode = 1; }
  }
  process.exit();
}
