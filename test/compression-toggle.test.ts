import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { IIIClient } from "iii-sdk";

const ORIGINAL_HOME = process.env["HOME"];
const ORIGINAL_AUTO_COMPRESS = process.env["AGENTMEMORY_AUTO_COMPRESS"];

describe("runtime compression toggle", () => {
  let sandboxHome: string;

  beforeEach(() => {
    sandboxHome = mkdtempSync(join(tmpdir(), "agentmemory-toggle-"));
    process.env["HOME"] = sandboxHome;
    delete process.env["AGENTMEMORY_AUTO_COMPRESS"];
  });

  afterEach(() => {
    if (ORIGINAL_HOME === undefined) delete process.env["HOME"];
    else process.env["HOME"] = ORIGINAL_HOME;
    if (ORIGINAL_AUTO_COMPRESS === undefined) delete process.env["AGENTMEMORY_AUTO_COMPRESS"];
    else process.env["AGENTMEMORY_AUTO_COMPRESS"] = ORIGINAL_AUTO_COMPRESS;
    rmSync(sandboxHome, { recursive: true, force: true });
  });

  async function loadConfig() {
    vi.resetModules();
    return await import("../src/config.js");
  }

  it("persists the override file and keeps it across module reloads", async () => {
    process.env["AGENTMEMORY_AUTO_COMPRESS"] = "true";
    const cfg = await loadConfig();
    expect(cfg.isAutoCompressEnabled()).toBe(true);

    expect(cfg.setAutoCompressEnabled(false)).toBe(false);
    expect(cfg.isAutoCompressEnabled()).toBe(false);
    const overrideFile = join(sandboxHome, ".agentmemory", "auto-compress.override");
    expect(readFileSync(overrideFile, "utf-8")).toBe("false\n");

    const reloaded = await loadConfig();
    expect(reloaded.isAutoCompressEnabled()).toBe(false);
    expect(reloaded.setAutoCompressEnabled(true)).toBe(true);
    expect((await loadConfig()).isAutoCompressEnabled()).toBe(true);
  });

  it("validates auth, method and body on the REST endpoint", async () => {
    process.env["AGENTMEMORY_AUTO_COMPRESS"] = "true";
    vi.resetModules();
    const { registerCompressionApi } = await import("../src/triggers/compression.js");
    const functions = new Map<string, (req: unknown) => Promise<unknown>>();
    const sdk = {
      registerFunction: (id: string, fn: (req: unknown) => Promise<unknown>) => functions.set(id, fn),
      trigger: vi.fn(),
    } as unknown as IIIClient;
    registerCompressionApi(sdk, "test-token");
    const handler = functions.get("api::compression-enabled");
    expect(handler).toBeTypeOf("function");
    const auth = { authorization: "Bearer test-token" };

    await expect(handler!({ method: "POST", headers: {}, body: { enabled: false } }))
      .resolves.toMatchObject({ status_code: 401 });
    await expect(handler!({ method: "POST", headers: auth, body: { enabled: "no" } }))
      .resolves.toMatchObject({ status_code: 400 });
    await expect(handler!({ method: "GET", headers: auth }))
      .resolves.toMatchObject({ status_code: 405 });
    await expect(handler!({ method: "POST", headers: auth, body: { enabled: false } }))
      .resolves.toEqual({ status_code: 200, body: { enabled: false, flag: "AGENTMEMORY_AUTO_COMPRESS" } });

    const cfg = await import("../src/config.js");
    expect(cfg.isAutoCompressEnabled()).toBe(false);
  });
});
