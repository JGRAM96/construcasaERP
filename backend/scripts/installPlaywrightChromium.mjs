import { spawnSync } from "node:child_process";

process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH || "0";

const command =
  process.platform === "win32"
    ? "node_modules\\.bin\\playwright.cmd"
    : "node_modules/.bin/playwright";
const result = spawnSync(command, ["install", "chromium"], {
  stdio: "inherit",
  env: process.env,
  shell: process.platform === "win32",
});

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}
