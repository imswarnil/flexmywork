#!/usr/bin/env node
// Starts your own copy of the app. How to set it up: docs/self-hosting.md
import { prepare, settings } from "./src/settings.mjs";

// The API writes a line for each call, made for the hosted version's counters. Here they would only be noise.
const log = console.log;
console.log = (...a) => { if (!(typeof a[0] === "string" && a[0].startsWith('{"_aws"'))) log(...a); };

try {
  prepare();
  const set = settings();
  const { makeServer } = await import("./src/app.mjs");
  const { server, accounts } = makeServer(set);
  server.on("error", (err) => { console.error(err.code === "EADDRINUSE" ? `Port ${set.port} is already used. Set FMW_PORT to another one.` : err.message); process.exit(1); });
  server.listen(set.port, set.host, () => {
    console.log(`Flexmywork is running. Open ${set.origin}`);
    if (!accounts.list().length) console.log("There is no account yet. Make one: node selfhost/user.mjs add you@example.com");
  });
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => { server.close(() => process.exit(0)); server.closeIdleConnections(); setTimeout(() => process.exit(0), 5000).unref(); });
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
