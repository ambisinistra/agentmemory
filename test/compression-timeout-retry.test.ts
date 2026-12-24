import { describe, expect, it } from "vitest";
import { needsCompression, pendingCompression } from "../src/functions/compression-state.js";

describe("needsCompression", () => {
  const base = {
    id: "obs-1",
    sessionId: "session-1",
    timestamp: "2026-12-24T00:00:00.000Z",
    title: "run_shell_command",
  } as unknown as Parameters<typeof needsCompression>[0];

  it("does not retry observations that failed with compression_timeout", () => {
    expect(needsCompression({
      ...base,
      compression: { ...pendingCompression(1), status: "failed", error: "compression_timeout" },
    } as typeof base)).toBe(false);
    expect(needsCompression({
      ...base,
      compression: { ...pendingCompression(1), status: "failed", error: "parse_failed" },
    } as typeof base)).toBe(true);
    expect(needsCompression({
      ...base,
      compression: pendingCompression(),
    } as typeof base)).toBe(true);
  });
});
