#!/usr/bin/env node
// The accounts of your own copy. There is no sign-up page: this command is the only way to make one.
//   node selfhost/user.mjs add you@example.com
//   node selfhost/user.mjs password you@example.com     a new password. Signs that person out everywhere
//   node selfhost/user.mjs remove you@example.com       the account, the log and the files, for good
//   node selfhost/user.mjs list
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { prepare, settings } from "./src/settings.mjs";

prepare();
const [what, email] = process.argv.slice(2), { stdin, stdout } = process;
let quiet = false;
const rl = createInterface({ input: stdin, terminal: stdin.isTTY, output: new Writable({ write(part, _, done) { if (!quiet) stdout.write(part); done(); } }) });
const typed = stdin.isTTY ? null : rl[Symbol.asyncIterator]();   // without a keyboard the answers are read line by line
async function ask(question, hidden) {
  if (!stdin.isTTY) return (await typed.next()).value ?? "";
  if (!hidden) return rl.question(question);
  stdout.write(question);
  quiet = true;
  try { return await rl.question(""); } finally { quiet = false; stdout.write("\n"); }
}
async function newPassword() {
  const first = await ask("Password, at least 10 characters (it does not show): ", true);
  if (stdin.isTTY && first !== await ask("The same again: ", true)) throw new Error("The two were not the same. Nothing was changed.");
  return first;
}

try {
  if (!["add", "password", "remove", "list"].includes(what) || (what !== "list" && !email)) throw new Error("Use: node selfhost/user.mjs add|password|remove <email>, or list");
  const { openData } = await import("./src/app.mjs"), { openAccounts } = await import("./src/signin.mjs");
  const { forgetPerson } = await import("./src/tables.mjs"), { openFiles } = await import("./src/files.mjs");
  const { store, keys, folder } = openData(settings().data), accounts = openAccounts(store);
  if (what === "list") for (const a of accounts.list()) console.log(`${a.email}   since ${a.created.slice(0, 10)}`);
  if (what === "add") { await accounts.add(email, await newPassword()); console.log("Done. You can sign in now."); }
  if (what === "password") { await accounts.password(email, await newPassword()); console.log("Done. Every open sign-in of this account has ended."); }
  if (what === "remove") {
    if (!accounts.find(email)) throw new Error("There is no account with that email.");
    if ((await ask("This removes the account, its log and its files for good. Type the email again to go on: ", false)).trim().toLowerCase() !== email.trim().toLowerCase()) throw new Error("Nothing was removed.");
    const id = accounts.remove(email);
    forgetPerson(store, id);
    await openFiles({ folder, secret: keys.files, origin: "" }).forget(id);
    console.log("Removed.");
  }
  store.close();
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
rl.close();
