/**
 * Genera page.tsx bajo src/app/demo reexportando las rutas de (app).
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.join(__dirname, "..");
const appDir = path.join(frontendRoot, "src", "app", "(app)");
const demoRoot = path.join(frontendRoot, "src", "app", "demo");

function walk(dir, baseRel = "") {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const ent of entries) {
    const name = ent.name;
    const rel = baseRel ? path.join(baseRel, name) : name;
    const full = path.join(dir, name);
    if (ent.isDirectory()) {
      walk(full, rel);
    } else if (name === "page.tsx") {
      if (rel === "page.tsx") {
        continue;
      }
      const demoDir = path.join(demoRoot, path.dirname(rel));
      const demoPage = path.join(demoDir, "page.tsx");
      const relPosix = rel.split(path.sep).join("/");
      const relDir = path.posix.dirname(relPosix);
      const depthUnderDemo = relDir === "." ? 0 : relDir.split("/").filter(Boolean).length;
      const ups = "../".repeat(depthUnderDemo + 1);
      const importPath = `${ups}(app)/${relPosix.replace(/\.tsx$/, "")}`;
      fs.mkdirSync(demoDir, { recursive: true });
      const content = `export { default } from "${importPath}";\n`;
      fs.writeFileSync(demoPage, content, "utf8");
      console.log("wrote", path.relative(frontendRoot, demoPage));
    }
  }
}

walk(appDir);
