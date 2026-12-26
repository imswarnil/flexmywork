// infra/cf-rewrite.js as it is published: with the site's own names filled in from services/app/src/names.mjs.
//   node infra/build-rewrite.mjs            prints the code
//   node infra/build-rewrite.mjs names      prints the names, one a line
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { RESERVED } from "../services/app/src/names.mjs";
import { HANDLE } from "../services/app/src/scope.mjs";

/** Only names that could be a handle matter: anything else is never taken for one. */
export const names = [...RESERVED].filter((name) => HANDLE.test(name)).sort();
const MARK = "var NAMES = [];", MOST = 10240;   // a CloudFront Function may be 10 KB
export function build() {
  const code = readFileSync(new URL("./cf-rewrite.js", import.meta.url), "utf8");
  if (code.split(MARK).length !== 2) throw new Error(`cf-rewrite.js must hold "${MARK}" once`);
  const out = code.replace(MARK, `var NAMES = '${names.join(" ")}'.split(' ');`);
  if (Buffer.byteLength(out) > MOST) throw new Error("too large for a CloudFront Function");
  return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) process.stdout.write(process.argv[2] === "names" ? `${names.join("\n")}\n` : build());
