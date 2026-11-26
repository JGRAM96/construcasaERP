#!/usr/bin/env node
/**
 * Escaneo heurístico de uso de Prisma frente a multi-tenant / aislamiento por organización.
 *
 * No sustituye revisión humana ni pruebas; detecta patrones típicamente inseguros.
 *
 * Uso:
 *   node scripts/scanPrismaTenantSafety.mjs
 *   node scripts/scanPrismaTenantSafety.mjs --json
 *   node scripts/scanPrismaTenantSafety.mjs --verbose   # incluye findFirst/findMany sin organizationId literal
 *   node scripts/scanPrismaTenantSafety.mjs --strict    # exit 1 si hay cualquier hallazgo (incl. warn)
 *   npm run scan:prisma-tenant
 *
 * Excepciones en código (línea del llamado o la anterior):
 *   // prisma-tenant:allow
 *
 * Criterios (resumen):
 * - Modelos con tenant directo: project, worker, supplier, financialMovement, contractTemplateCustom,
 *   organizationUser, organizationInvitation.
 * - contract: exige presencia de organizationId en el objeto de argumentos (u OR en deleteMany controlado).
 * - findUnique sin organizationId → warn (id único puede ser válido tras otra comprobación).
 * - update/delete/upsert sin organizationId → error.
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_ROOT = path.resolve(__dirname, "..");
const SRC_DIR = path.join(BACKEND_ROOT, "src");

/** Modelos Prisma (camelCase cliente) con columna organizationId relevante para tenant. */
const DIRECT_ORG_MODELS = new Set([
  "project",
  "worker",
  "supplier",
  "financialMovement",
  "contractTemplateCustom",
  "organizationUser",
  "organizationInvitation",
]);

/** Contract: organizationId opcional en schema → exige filtro explícito en lecturas/escrituras. */
const CONTRACT_MODEL = "contract";

const MUTATING_METHODS = new Set([
  "update",
  "updateMany",
  "delete",
  "deleteMany",
  "upsert",
]);

const READ_METHODS = new Set([
  "findUnique",
  "findFirst",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
]);

const PRISMA_CALL_RE =
  /(?:prisma|tx)\s*\.\s*(\w+)\s*\.\s*(\w+)\s*\(\s*/gs;

/**
 * Heurística: presencia de organizationId en el objeto de args (incluye forma abreviada `organizationId,`).
 */
function looksTenantScoped(argText) {
  if (!argText) return false;
  if (/\borganizationId\b/.test(argText)) return true;
  if (/\borganization_id\b/.test(argText)) return true;
  return false;
}

function extractFirstObjectArg(source, openParenIndex) {
  let i = openParenIndex + 1;
  const len = source.length;
  while (i < len && /\s/.test(source[i])) i++;
  if (source[i] !== "{") return null;

  let depth = 0;
  let inStr = null;
  const start = i;
  for (let j = i; j < len; j++) {
    const c = source[j];
    const prev = source[j - 1];
    if (inStr) {
      if (c === inStr && prev !== "\\") inStr = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      inStr = c;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) return source.slice(start, j + 1);
    }
  }
  return null;
}

const SKIP_PATH_SUBSTRINGS = [
  "/tests/",
  "\\tests\\",
  "/scripts/",
  "\\scripts\\",
  "prismaOrganizationMiddleware.ts",
  "organization.middleware.ts",
  "organizationAccess.ts",
  "organizationContext.ts",
  "/bootstrap/",
  "\\bootstrap\\",
  "/system/seeds/",
  "\\system\\seeds\\",
  "seedRolePermissions.ts",
  "importSystemData.ts",
  "checkSchema.ts",
];

function shouldSkipFile(filePath) {
  const norm = filePath.replace(/\\/g, "/");
  return SKIP_PATH_SUBSTRINGS.some((s) => norm.includes(s.replace(/\\/g, "/")));
}

function walkTsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, name.name);
    if (name.isDirectory()) {
      if (name.name === "node_modules" || name.name === "dist") continue;
      walkTsFiles(p, out);
    } else if (name.name.endsWith(".ts")) {
      out.push(p);
    }
  }
  return out;
}

/** Línea del match o línea anterior con comentario `// prisma-tenant:allow|skip`. */
function pragmaSkipsFinding(source, index) {
  const lineStart = Math.max(0, source.lastIndexOf("\n", Math.max(0, index - 1)) + 1);
  let lineEnd = source.indexOf("\n", index);
  if (lineEnd === -1) lineEnd = source.length;
  const line = source.slice(lineStart, lineEnd);
  if (/prisma-tenant:\s*(allow|skip)/i.test(line)) return true;
  if (lineStart <= 0) return false;
  const prevEnd = lineStart - 2;
  const prevStart = source.lastIndexOf("\n", prevEnd) + 1;
  const prevLine = source.slice(prevStart, prevEnd + 1);
  return /prisma-tenant:\s*(allow|skip)/i.test(prevLine);
}

function scanFile(filePath, findings, verboseReads) {
  if (shouldSkipFile(filePath)) return;
  const source = fs.readFileSync(filePath, "utf8");
  PRISMA_CALL_RE.lastIndex = 0;
  let m;
  while ((m = PRISMA_CALL_RE.exec(source)) !== null) {
    if (pragmaSkipsFinding(source, m.index)) continue;
    const model = m[1];
    const method = m[2];
    const callParen = m.index + m[0].lastIndexOf("(");
    const argObj = extractFirstObjectArg(source, callParen);

    const relative = path.relative(BACKEND_ROOT, filePath);
    const line =
      1 + source.slice(0, m.index).split(/\r?\n/).length - 1;

    let scoped = looksTenantScoped(argObj || "");

    // Invitación: deleteMany por token, o por id+email tras validar fila.
    if (model === "organizationInvitation" && method === "deleteMany") {
      const a = argObj || "";
      if (/\btoken\b/.test(a)) scoped = true;
      if (/\bid\b/.test(a) && /\bemail\b/.test(a)) scoped = true;
    }

    // Borrado masivo de contratos con OR (p. ej. export) suele incluir rama { organizationId } en variable.
    if (
      model === CONTRACT_MODEL &&
      method === "deleteMany" &&
      /\bOR\s*:/.test(argObj || "")
    ) {
      scoped = true;
    }

    // Contract: cualquier lectura/mutación debe llevar validación explícita de org
    if (model === CONTRACT_MODEL) {
      const needsOrg =
        READ_METHODS.has(method) || MUTATING_METHODS.has(method);
      if (needsOrg && !scoped) {
        findings.push({
          severity: "error",
          rule: "contract_without_org_scope",
          message:
            `${model}.${method}: posible acceso a Contract sin organizationId / filtro por proyecto-org en \`where\``,
          file: relative,
          line,
        });
      }
      continue;
    }

    if (!DIRECT_ORG_MODELS.has(model)) continue;

    if (method === "findUnique") {
      if (!scoped) {
        findings.push({
          severity: "warn",
          rule: "findUnique_without_org_in_where",
          message: `${model}.findUnique: el \`where\` no incluye organizationId (revisar si el id ya fue resuelto con membresía)`,
          file: relative,
          line,
        });
      }
      continue;
    }

    if (MUTATING_METHODS.has(method)) {
      if (!scoped) {
        findings.push({
          severity: "error",
          rule: "mutate_without_tenant_filter",
          message: `${model}.${method}: falta filtro por organizationId (o patrón equivalente) en el argumento`,
          file: relative,
          line,
        });
      }
    }

    if (
      verboseReads &&
      (method === "findFirst" || method === "findMany") &&
      !scoped &&
      model !== "organizationUser"
    ) {
      findings.push({
        severity: "warn",
        rule: "read_without_explicit_org",
        message: `${model}.${method}: sin \`organizationId\` literal en el argumento (revisar middleware Prisma + ALS o añadir filtro explícito)`,
        file: relative,
        line,
      });
    }
  }
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log(`Usage: node scripts/scanPrismaTenantSafety.mjs [paths...] [options]

Options:
  --json       Salida JSON
  --verbose,-v Incluye avisos en findFirst/findMany sin organizationId literal
  --strict     Exit 1 si hay warn o error
  --help,-h    Esta ayuda

Sin --verbose: solo error + findUnique (warn). Exit 1 si hay errores.`);
    process.exit(0);
  }
  const json = args.includes("--json");
  const strict = args.includes("--strict");
  const verboseReads = args.includes("--verbose") || args.includes("-v");
  const roots = args.filter(
    (a) => !a.startsWith("--") && a !== "-v"
  );
  const scanRoots =
    roots.length > 0
      ? roots.map((r) => path.resolve(BACKEND_ROOT, r))
      : [SRC_DIR];

  const findings = [];
  for (const root of scanRoots) {
    const files = walkTsFiles(root);
    for (const f of files) scanFile(f, findings, verboseReads);
  }

  findings.sort((a, b) =>
    a.file === b.file ? a.line - b.line : a.file.localeCompare(b.file)
  );

  if (json) {
    console.log(JSON.stringify({ findings, count: findings.length }, null, 2));
  } else {
    const errors = findings.filter((f) => f.severity === "error");
    const warns = findings.filter((f) => f.severity === "warn");
    console.log(
      `Prisma tenant safety scan — ${findings.length} hallazgos (${errors.length} error, ${warns.length} warn)\n`
    );
    for (const f of findings) {
      console.log(
        `[${f.severity.toUpperCase()}] ${f.file}:${f.line} — ${f.rule}\n  ${f.message}\n`
      );
    }
  }

  const exitErrors = strict
    ? findings.length
    : findings.filter((f) => f.severity === "error").length;
  process.exitCode = exitErrors > 0 ? 1 : 0;
}

main();
