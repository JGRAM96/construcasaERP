import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const databaseUrl = process.env.BACKUP_DATABASE_URL || process.env.DIRECT_DATABASE_URL;

if (!databaseUrl) {
  console.error("Missing BACKUP_DATABASE_URL or DIRECT_DATABASE_URL.");
  process.exit(1);
}

const parsed = new URL(databaseUrl);
const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
const outDir = path.resolve(process.cwd(), "..", "backups", "supabase", timestamp);
fs.mkdirSync(outDir, { recursive: true });

const env = {
  ...process.env,
  PGHOST: parsed.hostname,
  PGPORT: parsed.port || "5432",
  PGDATABASE: parsed.pathname.replace(/^\//, "") || "postgres",
  PGUSER: decodeURIComponent(parsed.username),
  PGPASSWORD: decodeURIComponent(parsed.password),
  PGSSLMODE: parsed.searchParams.get("sslmode") || "require",
};

function runPgDump(label, args) {
  const outFile = path.join(outDir, `${label}.sql`);
  const result = spawnSync(
    "pg_dump",
    [
      "--no-owner",
      "--no-privileges",
      "--schema=public",
      ...args,
      "--file",
      outFile,
    ],
    {
      stdio: "inherit",
      env,
      shell: process.platform === "win32",
    }
  );

  if (result.status !== 0) {
    console.error(`pg_dump failed for ${label}. Is PostgreSQL client installed?`);
    process.exit(result.status ?? 1);
  }

  return outFile;
}

const schemaFile = runPgDump("schema", ["--schema-only"]);
const dataFile = runPgDump("data", ["--data-only", "--inserts"]);

const manifest = {
  createdAt: new Date().toISOString(),
  schema: "public",
  files: {
    schema: path.basename(schemaFile),
    data: path.basename(dataFile),
  },
  notes: [
    "Logical backup of public schema only.",
    "Supabase Auth managed schemas and Storage objects are not included here.",
    "Run npm run backup:storage to download Supabase Storage objects.",
  ],
};

fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));

console.log(`Backup written to ${outDir}`);
