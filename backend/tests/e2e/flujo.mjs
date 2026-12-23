/**
 * Recorrido real: API compilada + PostgreSQL, sin nada simulado.
 * Uso: DATABASE_URL=... node tests/e2e/flujo.mjs   (base vacía y migrada; requiere dist/ y psql;
 * si DATABASE_URL no sirve para psql, usar DATABASE_URL_PSQL)
 * Arranca una API por persona en AUTH_MODE=dev (solo escucha en 127.0.0.1).
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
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

  const projects = [];
  for (const n of [2, 3, 4]) projects.push(ok(`obra ${n} sin límite de plan`, await admin("POST", "/projects", { name: `Obra ${n}`, clientName: "Cliente" }, H), 201));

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

  // --- Permisos por puesto: datos del personal, montos y archivos ---
  const list = (r) => r.json.workers ?? r.json;
  const PRIVATE = /weeklySalary|"rfc"|"curp"|"nss"|ineUrl|"documents"|\/workers\//;
  const MONEY = /budgetAmount|totalContractAmount|remainingToBill|contractExtensionAmount/;
  const signAs = (who, url) => who("POST", "/storage/signed-url", { url }, H);
  const worker = ok("residente da de alta a un trabajador", await residente("POST", `/projects/${project.id}/workers`,
    { name: "Juan Pérez", position: "Oficial", weeklySalary: 3500 }, H), 201);
  assert.doesNotMatch(JSON.stringify(worker), PRIVATE);
  ok("admin captura CURP", await admin("PATCH", `/workers/${worker.id}`, { curp: "PEPJ800101HGTRRN09" }, H), 200);
  const ine = ok("admin sube la INE", await admin("POST", `/workers/${worker.id}/documents`,
    { documentType: "ine", fileBase64: PDF.toString("base64") }, H), 200).fileUrl;
  const ineLink = ok("admin firma la INE", await signAs(admin, ine), 200).signedUrl.replace(/^\/backend/, "");
  ok("admin abre la INE", await admin("GET", ineLink), 200);
  const seen = JSON.stringify(ok("admin ve la ficha", await admin("GET", `/workers/${worker.id}`, undefined, H), 200));
  assert.match(seen, /PEPJ800101HGTRRN09/);
  assert.match(seen, /weeklySalary/);
  for (const [name, who] of [["compras", compras], ["residente", residente]]) {
    ok(`${name} NO firma la INE`, await signAs(who, ine), 403);
    ok(`${name} NO abre la INE con enlace ajeno`, await who("GET", ineLink), 403);
    for (const path of ["/workers", `/workers/${worker.id}`, `/projects/${project.id}/workers`, `/projects/${projects[0].id}/workers/available`]) {
      const res = await who("GET", path, undefined, H);
      assert.match(JSON.stringify(ok(`${name} ve ${path.replace(/[0-9a-f-]{36}/g, ":id")} sin datos privados`, res, 200)), /Juan Pérez/);
      assert.doesNotMatch(JSON.stringify(list(res)), PRIVATE);
    }
    ok(`${name} NO ve contratos del trabajador`, await who("GET", `/workers/${worker.id}/contracts`, undefined, H), 403);
    ok(`${name} NO sube documentos`, await who("POST", `/workers/${worker.id}/documents`, { documentType: "nss", textValue: "1" }, H), 403);
    ok(`${name} NO exporta la empresa`, await who("GET", "/export/pdf", undefined, H), 403);
    ok(`${name} NO exporta a Excel`, await who("GET", `/organizations/${org.id}/export`, undefined, H), 403);
    ok(`${name} NO borra la empresa`, await who("DELETE", `/organizations/${org.id}`, undefined, H), 403);
    ok(`${name} NO genera contratos`, await who("GET", "/quick-contract/form", undefined, H), 403);
    ok(`${name} NO ve opciones legales`, await who("GET", "/legal/options?contract_type=x", undefined, H), 403);
    ok(`${name} NO resume la obra`, await who("GET", `/projects/${project.id}/export-summary`, undefined, H), 403);
  }
  ok("residente corrige el puesto", await residente("PATCH", `/workers/${worker.id}`, { position: "Ayudante" }, H), 200);
  ok("residente NO cambia el sueldo", await residente("PATCH", `/workers/${worker.id}`, { weeklySalary: 1 }, H), 403);
  for (const path of ["costs", "financial-movements", "cost-history"]) {
    ok(`residente NO ve ${path}`, await residente("GET", `/projects/${project.id}/${path}`, undefined, H), 403);
    ok(`compras ve ${path}`, await compras("GET", `/projects/${project.id}/${path}`, undefined, H), 200);
  }
  for (const path of ["/projects", `/projects/${project.id}`, `/projects/${project.id}/resident-summary?skipWeather=1`]) {
    const name = path.replace(/[0-9a-f-]{36}/g, ":id");
    assert.doesNotMatch(JSON.stringify(ok(`residente ve ${name} sin montos`, await residente("GET", path, undefined, H), 200)), MONEY);
    assert.match(JSON.stringify(ok(`compras ve ${name} con montos`, await compras("GET", path, undefined, H), 200)), MONEY);
  }
  ok("residente consulta proveedores", await residente("GET", "/suppliers", undefined, H), 200);
  ok("residente NO crea proveedores", await residente("POST", "/suppliers", { name: "Y" }, H), 403);
  ok("compras crea proveedores", await compras("POST", "/suppliers", { name: "Aceros SA" }, H), 201);

  // --- Cambiar un permiso global crea la copia de la empresa ---
  const matrix = async () => ok("matriz de permisos", await admin("GET", "/permissions", undefined, H), 200).permissions;
  const find = (rows, role, resource) => rows.find((r) => r.role === role && r.resource === resource);
  const before = await matrix();
  const globalRow = find(before, "residente", "worker_documents");
  assert.equal(globalRow.canView, false);
  const copy = ok("dar documentos al residente", await admin("PATCH", `/permissions/${globalRow.id}`, { canView: true }, H), 200);
  assert.notEqual(copy.id, globalRow.id);
  const after = await matrix();
  assert.equal(after.length, before.length, "sin filas repetidas por puesto y recurso");
  assert.equal(find(after, "residente", "worker_documents").canView, true);
  ok("el residente ya abre la INE", await residente("GET", ineLink), 200);
  ok("repetir sobre la fila global actualiza la copia", await admin("PATCH", `/permissions/${globalRow.id}`, { canView: false }, H), 200);
  ok("el cambio aplica de inmediato en archivos", await residente("GET", ineLink), 403);
  const own = find(after, "admin", "organization");
  ok("el admin NO se quita la configuración", await admin("PATCH", `/permissions/${own.id}`, { canEdit: false }, H), 400);
  ok("residente NO cambia permisos", await residente("PATCH", `/permissions/${globalRow.id}`, { canView: true }, H), 403);

  // --- Sin puesto ---
  ok("invitar sin puesto", await admin("POST", "/organization/invite", { email: "z@prueba.local" }, H), 400);
  ok("invitar como member", await admin("POST", "/organization/invite", { email: "z@prueba.local", role: "member" }, H), 400);
  ok("invitar a quien quedará sin puesto", await admin("POST", "/organization/invite", { email: "member@prueba.local", role: "compras" }, H), 201);
  execFileSync("psql", [process.env.DATABASE_URL_PSQL ?? process.env.DATABASE_URL, "-qc",
    "UPDATE organization_invitations SET role = 'member' WHERE email = 'member@prueba.local'"]);
  const member = (current = await start("member@prueba.local", PORT0 + 5));
  for (const path of ["/projects", `/projects/${project.id}`, "/workers", "/suppliers", "/contracts", `/projects/${project.id}/costs`, "/organization/users", "/permissions"])
    ok(`member NO ve ${path.replace(/[0-9a-f-]{36}/g, ":id")}`, await member("GET", path, undefined, H), 403);
  ok("member NO firma archivos", await signAs(member, stored), 403);
  current = compras;

  // --- Un solo cargo aunque se repita la compra ---
  const summary = JSON.stringify(ok("pedido con total", await admin("GET", `/orders/${order.id}`, undefined, H), 200));
  assert.match(summary, /"orderTotal":4800\.5/);

  // --- El dinero no se duplica: simultáneos, reintentos y factura repetida ---
  {
    const post = (path, body, key) => admin("POST", path, body, key ? { ...H, "Idempotency-Key": key } : H);
    const veinte = (fn) => Promise.all(Array.from({ length: 20 }, fn));
    const count = (rs, status) => rs.filter((r) => r.status === status).length;
    const say = (text) => console.log(`✓ ${text}`);
    const newOrder = async (totalAmount) => {
      const o = ok("pedido para pagos", await post(`/projects/${project.id}/orders`, { items: [{ materialName: "Varilla", unit: "t", quantity: 1 }] }), 201);
      ok("su compra", await admin("PATCH", `/orders/${o.id}/status`, { status: "purchased", totalAmount, supplierId: supplier.id }, H), 200);
      return o.id;
    };
    const payment = (purchaseOrderId, amount) => ({ purchaseOrderId, supplierId: supplier.id, amount, paymentDate: "2026-12-23T18:00:00Z" });
    const get = async (path) => (await admin("GET", path, undefined, H)).json;

    const o1 = await newOrder(1000);
    const paid = await veinte(() => post("/supplier-payments", payment(o1, 600)));
    assert.deepEqual([count(paid, 201), count(paid, 400)], [1, 19]);
    assert.equal((await get(`/orders/${o1}`)).totalPaid, 600);
    say("20 pagos simultáneos de 600 sobre 1,000: entra uno");
    ok("no se baja el total por debajo de lo pagado", await admin("PATCH", `/orders/${o1}/status`, { status: "purchased", totalAmount: 599.99 }, H), 400);
    ok("pago al centavo", await post("/supplier-payments", payment(o1, 399.99)), 201);
    ok("dos centavos de más", await post("/supplier-payments", payment(o1, 0.02)), 400);
    ok("el último centavo", await post("/supplier-payments", payment(o1, 0.01)), 201);
    ok("monto con coma", await post("/supplier-payments", payment(o1, "1,000")), 400);

    const sub = ok("subcontrato", await post(`/projects/${project.id}/subcontracts`, { name: "Herrería", totalAmount: 50000 }), 201);
    const subPayment = { amount: 1000.1, type: "avance", date: "2026-12-23" };
    const subPaid = await veinte(() => post(`/subcontracts/${sub.id}/payments`, subPayment));
    assert.equal(count(subPaid, 201), 20);
    assert.equal((await get(`/subcontracts/${sub.id}`)).paidAmount, 20002);
    const removed = await Promise.all(subPaid.slice(0, 10).flatMap((r) => [0, 1].map(() =>
      admin("DELETE", `/subcontracts/${sub.id}/payments/${r.json.id}`, undefined, H))));
    assert.deepEqual([count(removed, 200), count(removed, 404)], [10, 10]);
    const subNow = await get(`/subcontracts/${sub.id}`);
    assert.deepEqual([subNow.paidAmount, subNow.payments.length], [10001, 10]);
    say("pagos y borrados simultáneos de subcontrato: el acumulado es la suma");

    const o2 = await newOrder(1000);
    const bill = { supplierId: supplier.id, totalAmount: 900, invoiceBase64: PDF.toString("base64") };
    const bills = await veinte(() => post(`/orders/${o2}/invoice`, bill));
    assert.deepEqual([count(bills, 201), count(bills, 409)], [1, 19]);
    const billed = await get(`/orders/${o2}`);
    assert.deepEqual([billed.orderInvoices.length, billed.orderTotal], [1, 1000]);
    say("misma factura 20 veces: una sola y el tope no sube");
    const foreign = "/files/contracts/00000000-0000-4000-8000-000000000000/ajeno.pdf";
    ok("factura con ruta ajena", await post(`/orders/${o2}/invoice`, { supplierId: supplier.id, totalAmount: 5, invoiceFileUrl: foreign }), 400);
    ok("compra con ruta ajena", await admin("PATCH", `/orders/${o2}/status`, { status: "purchased", totalAmount: 1000, invoiceUrl: foreign }, H), 400);
    ok("compra con su propia factura", await admin("PATCH", `/orders/${o2}/status`, { status: "purchased", totalAmount: 1000, invoiceUrl: billed.purchase.invoiceUrl }, H), 200);
    ok("pago con comprobante ajeno", await post("/supplier-payments", { ...payment(o2, 5), receiptUrl: foreign }), 400);

    const o3 = await newOrder(100000);
    const estimation = { amount: 10, estimationDate: "2026-12-01", pdfBase64: PDF.toString("base64") };
    const paidEst = ok("estimación por cobrar", await post(`/projects/${project.id}/estimations`, estimation), 201);
    for (const [name, status, path, body] of [
      ["pedido", 201, `/projects/${project.id}/orders`, { items: [{ materialName: "Arena", unit: "m3", quantity: 2 }] }],
      ["pago a proveedor", 201, "/supplier-payments", payment(o3, 10)],
      ["factura", 201, `/orders/${o3}/invoice`, { ...bill, totalAmount: 7 }],
      ["pago de subcontrato", 201, `/subcontracts/${sub.id}/payments`, subPayment],
      ["subcontrato", 201, `/projects/${project.id}/subcontracts`, { name: "Pintura", totalAmount: 5 }],
      ["estimación", 201, `/projects/${project.id}/estimations`, estimation],
      ["estimación cobrada", 200, `/projects/${project.id}/estimations/${paidEst.id}/mark-paid`, { amount: 10 }],
      ["ingreso", 201, `/projects/${project.id}/income`, { amount: 9, subtype: "anticipo", concept: "Anticipo" }],
    ]) {
      const key = crypto.randomUUID();
      const all = await veinte(() => post(path, body, key));
      assert.equal(count(all, status) + count(all, 409), 20, `${name}: ${all.map((r) => r.status)}`);
      const retry = await post(path, body, key);
      assert.equal(retry.status, status, `${name}: ${retry.bytes}`);
      // Mismo identificador en todas = una sola fila.
      for (const r of all) if (r.status === status) assert.deepEqual(r.json, retry.json);
      assert.equal((await post(path, { ...body, notes: "otro" }, key)).status, 422);
      say(`${name}: 21 envíos con la misma clave, un solo registro`);
    }
    const failedKey = crypto.randomUUID();
    const o4 = await newOrder(100);
    ok("pago mayor al pendiente", await post("/supplier-payments", payment(o4, 150), failedKey), 400);
    ok("se corrige el total", await admin("PATCH", `/orders/${o4}/status`, { status: "purchased", totalAmount: 200 }, H), 200);
    ok("la misma clave sirve tras un rechazo", await post("/supplier-payments", payment(o4, 150), failedKey), 201);
    ok("clave que no es UUID", await post("/supplier-payments", payment(o4, 1), "abc"), 400);
  }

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
