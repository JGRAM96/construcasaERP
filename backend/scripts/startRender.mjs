import fs from "node:fs";
import { spawnSync } from "node:child_process";

process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH || "0";

const { chromium } = await import("playwright");
const executablePath = chromium.executablePath();

console.log(
  JSON.stringify({
    scope: "startup.playwright.check",
    executablePath,
    exists: fs.existsSync(executablePath),
    playwrightBrowsersPath: process.env.PLAYWRIGHT_BROWSERS_PATH,
    ts: new Date().toISOString(),
  })
);

if (!fs.existsSync(executablePath)) {
  console.warn(
    `[startup] Playwright Chromium not found at ${executablePath}. Installing before app start...`
  );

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
    console.error("[startup] Playwright Chromium install failed.");
    process.exit(result.status ?? 1);
  }
}

await import("../dist/app.js");
