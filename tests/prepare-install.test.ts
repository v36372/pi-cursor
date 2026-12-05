import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import type * as Fs from "node:fs";

const mocks = vi.hoisted(() => ({ existsSync: vi.fn(), spawnSync: vi.fn() }));
vi.mock("node:fs", async (original) => ({
  ...(await original<typeof Fs>()),
  existsSync: mocks.existsSync,
}));
vi.mock("node:child_process", () => ({ spawnSync: mocks.spawnSync }));

const prepareScript = "../scripts/prepare.mjs";
const runPrepare = () => import(prepareScript);

beforeEach(() => {
  vi.resetModules();
  mocks.existsSync.mockReset();
  mocks.spawnSync.mockReset().mockReturnValue({ status: 0 });
  vi.spyOn(process, "exit").mockImplementation((code) => {
    throw new Error(`prepare exit ${code}`);
  });
});
afterEach(() => vi.restoreAllMocks());

describe("git package preparation", () => {
  it("does not download build tools when a packaged bundle already exists", async () => {
    mocks.existsSync.mockReturnValueOnce(true);
    await expect(runPrepare()).rejects.toThrow("prepare exit 0");
    expect(mocks.spawnSync).not.toHaveBeenCalled();
  });

  it("uses the local toolchain for development checkouts", async () => {
    mocks.existsSync.mockReturnValueOnce(false).mockReturnValueOnce(true);
    await expect(runPrepare()).rejects.toThrow("prepare exit 0");
    expect(mocks.spawnSync).toHaveBeenCalledWith(
      expect.stringMatching(/node_modules[/\\]\.bin[/\\]tsup(?:\.cmd)?$/),
      [],
      expect.objectContaining({ stdio: "inherit" }),
    );
  });

  it("uses pinned esbuild without tsup/TypeScript when dev dependencies are omitted", async () => {
    mocks.existsSync.mockReturnValue(false);
    await expect(runPrepare()).rejects.toThrow("prepare exit 0");
    const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    expect(mocks.spawnSync).toHaveBeenCalledWith(
      process.platform === "win32" ? "npx.cmd" : "npx",
      [
        "--yes",
        `--package=esbuild@${manifest.resolutions.esbuild}`,
        "--",
        "esbuild",
        "src/index.ts",
        "--bundle",
        "--format=esm",
        "--platform=node",
        "--target=node22",
        "--minify",
        "--outfile=dist/index.js",
        "--external:@earendil-works/pi-ai",
        "--external:@earendil-works/pi-coding-agent",
        "--external:@bufbuild/protobuf",
      ],
      expect.objectContaining({ stdio: "inherit", shell: process.platform === "win32" }),
    );
  });

  it.each([2, null])("fails closed when the builder exits with %s", async (status) => {
    mocks.existsSync.mockReturnValue(false);
    mocks.spawnSync.mockReturnValue({ status });
    await expect(runPrepare()).rejects.toThrow(`prepare exit ${status ?? 1}`);
  });
});
