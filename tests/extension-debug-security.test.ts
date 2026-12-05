import { afterEach, describe, expect, it, vi } from "vitest";
import { appendFile } from "node:fs";
import type * as Fs from "node:fs";
import { debugExtensionLog } from "../src/extension/debug-hooks.js";

vi.mock("node:fs", async (importOriginal) => ({
  ...(await importOriginal<typeof Fs>()),
  appendFile: vi.fn(),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("extension debug log security", () => {
  it("redacts nested credentials before writing to disk", () => {
    vi.stubEnv("PI_CURSOR_PROVIDER_DEBUG", "1");
    debugExtensionLog("security.test", {
      credentials: { access: "opaque-access-secret", refreshToken: "opaque-refresh-secret" },
      error: "Authorization: Bearer opaque-bearer-secret",
      model: "gemini-4-neon",
    });
    expect(appendFile).toHaveBeenCalledTimes(1);
    const [file, line, options] = vi.mocked(appendFile).mock.calls[0]!;
    expect(typeof file).toBe("string");
    const serialized = String(line);
    expect(serialized).not.toContain("opaque-access-secret");
    expect(serialized).not.toContain("opaque-refresh-secret");
    expect(serialized).not.toContain("opaque-bearer-secret");
    expect(JSON.parse(serialized).model).toBe("gemini-4-neon");
    expect(options).toMatchObject({ mode: 0o600 });
  });

  it("does not log when debugging is disabled", () => {
    vi.stubEnv("PI_CURSOR_PROVIDER_DEBUG", "0");
    debugExtensionLog("security.test", { access: "secret" });
    expect(appendFile).not.toHaveBeenCalled();
  });
});
