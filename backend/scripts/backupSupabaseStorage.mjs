import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey);
const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
const outDir = path.resolve(process.cwd(), "..", "backups", "supabase-storage", timestamp);
fs.mkdirSync(outDir, { recursive: true });

const manifest = {
  createdAt: new Date().toISOString(),
  buckets: [],
};

function safeSegment(segment) {
  return segment.replace(/[<>:"\\|?*\x00-\x1F]/g, "_").replace(/\.\./g, "__");
}

function localPathFor(bucketName, objectPath) {
  const parts = objectPath.split("/").filter(Boolean).map(safeSegment);
  return path.join(outDir, safeSegment(bucketName), ...parts);
}

async function listAll(bucketName, prefix = "") {
  const results = [];
  let offset = 0;
  const limit = 1000;

  while (true) {
    const { data, error } = await supabase.storage.from(bucketName).list(prefix, {
      limit,
      offset,
      sortBy: { column: "name", order: "asc" },
    });

    if (error) throw error;
    if (!data || data.length === 0) break;

    results.push(...data);
    if (data.length < limit) break;
    offset += limit;
  }

  return results;
}

async function downloadTree(bucketName, prefix = "") {
  const entries = await listAll(bucketName, prefix);
  let downloaded = 0;

  for (const entry of entries) {
    const objectPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    const looksLikeFolder = !entry.id && !entry.metadata;

    if (looksLikeFolder) {
      downloaded += await downloadTree(bucketName, objectPath);
      continue;
    }

    const { data, error } = await supabase.storage.from(bucketName).download(objectPath);
    if (error) throw error;

    const target = localPathFor(bucketName, objectPath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const buffer = Buffer.from(await data.arrayBuffer());
    fs.writeFileSync(target, buffer);
    downloaded += 1;
  }

  return downloaded;
}

const { data: buckets, error: bucketsError } = await supabase.storage.listBuckets();
if (bucketsError) {
  console.error(bucketsError.message);
  process.exit(1);
}

for (const bucket of buckets ?? []) {
  console.log(`Backing up bucket: ${bucket.name}`);
  const files = await downloadTree(bucket.name);
  manifest.buckets.push({
    name: bucket.name,
    public: bucket.public,
    files,
  });
}

fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));
console.log(`Storage backup written to ${outDir}`);
