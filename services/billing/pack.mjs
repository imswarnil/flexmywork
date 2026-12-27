// Puts the function together in a folder that is then zipped (scripts/deploy-billing.sh): our code, the
// shared files it uses, and the official SDK with what it needs, exactly as the lockfile pins them. Nothing is
// built and no install script runs, so the same commit always gives the same files.
//   node services/billing/pack.mjs <empty folder>
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url)), SERVICES = dirname(HERE), out = process.argv[2];
if (!out || !existsSync(out)) { console.error("Usage: node services/billing/pack.mjs <empty folder>"); process.exit(1); }

for (const f of ["billing/index.mjs", "billing/package.json", "billing/src", "api/src/token.mjs", "app/src/plan-limits.mjs", "app/src/boost-rules.mjs"]) { mkdirSync(dirname(join(out, f)), { recursive: true }); cpSync(join(SERVICES, f), join(out, f), { recursive: true }); }

const lock = readFileSync(join(SERVICES, "..", "pnpm-lock.yaml"), "utf8"), done = new Set();
/** Copies one package and what it depends on, after checking that the installed version is the pinned one. */
function take(name, from) {
  if (done.has(name)) return;
  done.add(name);
  const root = createRequire(join(from, "package.json")).resolve.paths(name).map((p) => join(p, name)).find((p) => existsSync(join(p, "package.json")));
  if (!root) throw new Error(`${name} is not installed: run pnpm install --frozen-lockfile`);
  const dir = realpathSync(root), pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  if (!lock.includes(`${name}@${pkg.version}`)) throw new Error(`${name} ${pkg.version} is not the version in the lockfile`);
  // what runs, and the licence: no types, maps, sources or notes
  cpSync(dir, join(out, "node_modules", name), { recursive: true, filter: (f) => !f.slice(dir.length).split(sep).some((p) => p === "node_modules" || p === "src" || p === "bin") && !/\.(map|md|ts|mts|cts|tsx)$/.test(f) });
  console.log(`    ${name} ${pkg.version}`);
  for (const dep of Object.keys(pkg.dependencies || {})) take(dep, dir);
}
take("dodopayments", HERE);
