// Lets the app API's own tests (services/app/test) run on the SQLite tables of this folder. Those tests keep their
// rows in plain Maps and change them by hand, so before each command the partition it reaches is copied from the Map
// into SQLite, the command runs there, and what it left is copied back. Who may reach what stays with the fake.
//   node --import ./selfhost/test/app-api.mjs --test "services/app/test/*.test.mjs"
import { registerHooks } from "node:module";

const FAKE = "/services/app/test/fake.mjs", RUN = "function run(rows, cmd, pk) {";
registerHooks({
  load(url, context, next) {
    const out = next(url, context);
    if (!url.endsWith(FAKE)) return out;
    const source = String(out.source);
    if (source.split(RUN).length !== 2) throw new Error("services/app/test/fake.mjs has changed: teach selfhost/test/app-api.mjs its new shape");
    return { ...out, source: `import { onSqlite as run } from ${JSON.stringify(new URL("./on-sqlite.mjs", import.meta.url).href)};\n${source.replace(RUN, "function inMemory(rows, cmd, pk) {")}` };
  },
});
