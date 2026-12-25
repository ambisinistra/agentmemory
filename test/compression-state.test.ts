import { describe, expect, it } from "vitest";
import { needsAutoCompression, needsCompression, pendingCompression } from "../src/functions/compression-state.js";

type Obs = Parameters<typeof needsCompression>[0];

const base = {
  id: "obs-1",
  sessionId: "session-1",
  timestamp: "2026-12-24T00:00:00.000Z",
  title: "run_shell_command",
} as unknown as Obs;

const failed = (error: string) => ({
  ...base,
  compression: { ...pendingCompression(1), status: "failed", error },
}) as unknown as Obs;

describe("needsAutoCompression", () => {
  it("only picks up unfinished work, never failed rows", () => {
    expect(needsAutoCompression({ ...base, compression: pendingCompression() } as Obs)).toBe(true);
    expect(needsAutoCompression({ ...base, compression: { ...pendingCompression(), status: "complete" } } as Obs)).toBe(false);
    for (const error of ["compression_timeout", "compression_failed", "parse_failed", "validation_failed"]) {
      expect(needsAutoCompression(failed(error))).toBe(false);
    }
  });
});

describe("needsCompression", () => {
  it("lets explicit retries pick up pending and failed rows", () => {
    expect(needsCompression({ ...base, compression: pendingCompression() } as Obs)).toBe(true);
    for (const error of ["compression_timeout", "compression_failed", "parse_failed", "validation_failed"]) {
      expect(needsCompression(failed(error))).toBe(true);
    }
    expect(needsCompression({ ...base, compression: { ...pendingCompression(), status: "complete" } } as Obs)).toBe(false);
  });
});

describe("raw observations", () => {
  it("stay eligible for both predicates", () => {
    const raw = { id: "raw-1", hookType: "post_tool_use" } as unknown as Obs;
    expect(needsAutoCompression(raw)).toBe(true);
    expect(needsCompression(raw)).toBe(true);
  });
});
