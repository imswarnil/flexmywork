// One command of the app API's tests, on SQLite in place of a Map. See app-api.mjs.
import { openStore, run } from "../src/tables.mjs";

const store = openStore(":memory:");
export function onSqlite(rows, cmd, pk) {
  const t = cmd.input.TableName;
  store.db.exec("DELETE FROM rows");
  for (const row of rows.values()) if (row.pk === pk) store.set(t, row);
  const out = run(store, cmd, (table, asked) => { if (table !== t || asked !== pk) throw new Error("another partition"); });
  if (/^(Put|Update|Delete)Command$/.test(cmd.constructor.name)) {
    const key = cmd.input.Key ?? cmd.input.Item, at = `${key.pk}|${key.sk}`, now = store.get(t, key.pk, key.sk);
    if (now) rows.set(at, now); else rows.delete(at);
  }
  return out;
}
