/**
 * Tier 2 — tauri-driver smoke.
 *
 * Drives the built capz binary (real Rust core, real webview, embedded
 * frontend) over WebDriver. Linux only; see e2e/README.md for prerequisites.
 * Missing prerequisites fail the run: a smoke that skips itself looks green
 * while testing nothing.
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test as base, expect } from "@playwright/test";
import { Driver, type Session } from "./webdriver";

type App = {
  /** Launch capz; a second call relaunches it with the same user data. */
  launch(): Promise<Session>;
  /** The persisted settings, as written to disk by the store plugin. */
  savedConfig(): { general?: { language?: string } } | undefined;
};

const test = base.extend<{ app: App }>({
  // eslint-disable-next-line no-empty-pattern
  app: async ({}, use, testInfo) => {
    // A fresh XDG home per test: always a first launch, never the user's data.
    const home = mkdtempSync(path.join(tmpdir(), "capz-e2e-"));
    const driver = await Driver.start({
      XDG_DATA_HOME: path.join(home, "data"),
      XDG_CONFIG_HOME: path.join(home, "config"),
      XDG_CACHE_HOME: path.join(home, "cache"),
    });
    let session: Session | undefined;
    await use({
      launch: async () => {
        await session?.close();
        session = undefined;
        session = await driver.launch();
        return session;
      },
      savedConfig: () => {
        try {
          const file = path.join(home, "data", "dev.baze.capz", "config.json");
          return JSON.parse(readFileSync(file, "utf8")).app;
        } catch {
          return undefined; // not written yet
        }
      },
    });
    if (testInfo.status !== testInfo.expectedStatus) {
      const shot = await session?.screenshot().catch(() => undefined);
      if (shot) {
        await testInfo.attach("screenshot", {
          body: Buffer.from(shot, "base64"),
          contentType: "image/png",
        });
      }
      await testInfo.attach("tauri-driver.log", { body: driver.log, contentType: "text/plain" });
    }
    await session?.close().catch(() => undefined);
    await driver.stop();
    // Best effort: WebKit's helpers can outlive the app briefly and still write
    // their shader cache here. A leftover temp dir is not a smoke failure.
    try {
      rmSync(home, { recursive: true, force: true });
    } catch {}
  },
});

const checkedLang = (s: Session) =>
  s.execute<string | null>(
    `return document.querySelector('button[role="radio"][aria-checked="true"]')?.lang ?? null`,
  );

/** Open onboarding the way Settings → "Re-run" does; it hosts the language
 *  picker. Retried because the event is lost until the page is listening. */
async function openLanguagePicker(s: Session) {
  await expect
    .poll(async () => {
      await s.invoke("show_onboarding_window");
      return checkedLang(s);
    })
    .not.toBeNull();
}

test("first launch opens a rendered editor window", async ({ app }) => {
  const s = await app.launch();
  await expect.poll(() => s.url()).toContain("/editor");
  await expect.poll(() => s.title()).toMatch(/capz/i);
  // Thai is the default language, so this also proves the UI hydrated.
  await expect.poll(() => s.execute<string>(`return document.body.innerText`)).toContain("วางภาพ");
});

test("the webview reaches Rust commands over real IPC", async ({ app }) => {
  const s = await app.launch();
  await expect.poll(() => s.execute(`return "__TAURI_INTERNALS__" in window`)).toBe(true);
  expect(await s.invoke("editor_current_image")).toBeNull();
  expect(await s.invoke("platform_info")).toMatchObject({ target: "linux" });
});

test("a settings change survives a restart", async ({ app }) => {
  let s = await app.launch();
  await openLanguagePicker(s);
  expect(await checkedLang(s)).toBe("th");
  await s.click('button[role="radio"][lang="en"]');
  await expect.poll(() => checkedLang(s)).toBe("en");
  await expect.poll(() => app.savedConfig()?.general?.language).toBe("en");

  s = await app.launch();
  await openLanguagePicker(s);
  await expect.poll(() => checkedLang(s)).toBe("en");
});
