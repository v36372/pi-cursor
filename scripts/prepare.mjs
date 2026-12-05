import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
if (existsSync(join(root, "dist/index.js"))) process.exit(0);

const win = process.platform === "win32";
const tsup = join(root, "node_modules", ".bin", win ? "tsup.cmd" : "tsup");
const useLocal = existsSync(tsup);
// Pi installs git packages without devDependencies. Use the same pinned esbuild
// version as the audited dev graph, without resolving an ancestor's tsup or TS.
const result = spawnSync(
  useLocal ? tsup : win ? "npx.cmd" : "npx",
  useLocal
    ? []
    : [
        "--yes",
        "--package=esbuild@0.28.2",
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
  { stdio: "inherit", cwd: root, shell: win },
);
process.exit(result.status ?? 1);
