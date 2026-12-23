/**
 * Singleton Playwright browser for PDF generation.
 * Reused across requests; closed on process shutdown.
 */

import type { Browser } from "playwright";

let browserPromise: Promise<Browser> | null = null;

export async function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    process.env.PLAYWRIGHT_BROWSERS_PATH =
      process.env.PLAYWRIGHT_BROWSERS_PATH || "0";
    const { chromium } = await import("playwright");

    console.log(
      JSON.stringify({
        scope: "pdf.browser.launch",
        executablePath: chromium.executablePath(),
        playwrightBrowsersPath: process.env.PLAYWRIGHT_BROWSERS_PATH ?? null,
        ts: new Date().toISOString(),
      })
    );

    browserPromise = chromium.launch({
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
      ],
    });
  }
  return browserPromise;
}

/**
 * Close shared browser (tests, graceful shutdown).
 */
export async function closePdfBrowser(): Promise<void> {
  if (!browserPromise) return;
  const pending = browserPromise;
  browserPromise = null;
  try {
    const browser = await pending;
    await browser.close();
  } catch {
    // ignore
  }
}

function registerShutdownHooks(): void {
  const onShutdown = () => {
    /** Al registrar un manejador Node ya no termina solo: hay que cerrar el proceso. */
    void closePdfBrowser().finally(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.once("SIGINT", onShutdown);
  process.once("SIGTERM", onShutdown);
}

registerShutdownHooks();
