import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Minimal W3C WebDriver client for tauri-driver. Playwright doesn't speak
 * WebDriver, and the smoke needs only a handful of endpoints, so this uses
 * fetch instead of pulling in WebdriverIO.
 */
const DRIVER_URL = "http://127.0.0.1:4444";
const ELEMENT_KEY = "element-6066-11e4-a52e-4f735466cecf";

/** Named after the Cargo package ("app"), not the product. */
const APP_BINARY = path.join(__dirname, "..", "..", "src-tauri", "target", "debug", "app");

async function request<T>(method: string, route: string, body?: unknown): Promise<T> {
  const res = await fetch(DRIVER_URL + route, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${route} → ${res.status}: ${text}`);
  return (JSON.parse(text) as { value: T }).value;
}

/** A tauri-driver process. The app it launches inherits `env`. */
export class Driver {
  log = "";
  private constructor(private proc: ChildProcess) {
    const append = (d: Buffer) => (this.log += d.toString());
    proc.stdout?.on("data", append);
    proc.stderr?.on("data", append);
    proc.on("error", (e) => (this.log += `spawn failed: ${e.message}\n`));
  }

  static async start(env: Record<string, string>): Promise<Driver> {
    if (!existsSync(APP_BINARY)) {
      throw new Error(`${APP_BINARY} not found; run: pnpm tauri build --debug --no-bundle`);
    }
    const driver = new Driver(spawn("tauri-driver", [], { env: { ...process.env, ...env } }));
    for (let i = 0; i < 50; i++) {
      // Any HTTP answer means it is listening.
      if (await fetch(`${DRIVER_URL}/status`).then(() => true, () => false)) return driver;
      await new Promise((r) => setTimeout(r, 200));
    }
    await driver.stop();
    throw new Error(`tauri-driver did not start:\n${driver.log}`);
  }

  /** Launch the app and attach to its window. */
  async launch(): Promise<Session> {
    const { sessionId } = await request<{ sessionId: string }>("POST", "/session", {
      capabilities: {
        alwaysMatch: { browserName: "wry", "tauri:options": { application: APP_BINARY } },
      },
    });
    return new Session(sessionId);
  }

  async stop() {
    if (this.proc.exitCode !== null || this.proc.pid === undefined) return;
    const exited = new Promise((r) => this.proc.once("exit", r));
    this.proc.kill();
    await exited;
  }
}

export class Session {
  constructor(private id: string) {}

  private call<T>(method: string, route: string, body?: unknown) {
    return request<T>(method, `/session/${this.id}${route}`, body);
  }

  title() {
    return this.call<string>("GET", "/title");
  }
  url() {
    return this.call<string>("GET", "/url");
  }
  /** Base64 PNG. */
  screenshot() {
    return this.call<string>("GET", "/screenshot");
  }

  /** Run a function body in the page and return its result. */
  execute<T>(script: string, args: unknown[] = []) {
    return this.call<T>("POST", "/execute/sync", { script, args });
  }

  /** Call a real Rust command over Tauri IPC. */
  async invoke<T>(command: string, args: Record<string, unknown> = {}): Promise<T> {
    const r = await this.call<{ ok?: T; error?: string }>("POST", "/execute/async", {
      script: `const [cmd, args, done] = arguments;
        window.__TAURI_INTERNALS__.invoke(cmd, args)
          .then((ok) => done({ ok }), (e) => done({ error: String(e) }));`,
      args: [command, args],
    });
    if (r.error !== undefined) throw new Error(`invoke ${command}: ${r.error}`);
    return r.ok as T;
  }

  async click(css: string) {
    const el = await this.call<Record<string, string>>("POST", "/element", {
      using: "css selector",
      value: css,
    });
    await this.call("POST", `/element/${el[ELEMENT_KEY]}/click`, {});
  }

  /** End the session, which terminates the app, and wait until it is gone: a
   *  relaunch while it lives would only hand over to it (single instance). */
  async close() {
    await this.call("DELETE", "");
    for (let i = 0; i < 50; i++) {
      if (spawnSync("pgrep", ["-f", APP_BINARY]).status === 1) return;
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error("capz is still running 10s after its session ended");
  }
}
