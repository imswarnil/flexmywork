#!/usr/bin/env node
// Builds the app for your own copy, into selfhost/web. Run it once, and again after an update.
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { CLIENT, HERE } from "./src/settings.mjs";

const out = join(HERE, "web");
rmSync(out, { recursive: true, force: true });
console.log("Building the app. This takes a minute or two.");
const { status } = spawnSync("pnpm", ["exec", "expo", "export", "--platform", "web", "--clear", "--output-dir", out], {
  cwd: join(HERE, "..", "apps", "app"), stdio: ["ignore", "ignore", "inherit"], shell: process.platform === "win32",
  env: { ...process.env, EXPO_PUBLIC_EDITION: "self", EXPO_PUBLIC_MODE: "live", EXPO_PUBLIC_API_BASE: "/api", EXPO_PUBLIC_AUTH_DOMAIN: "/", EXPO_PUBLIC_CLIENT_ID: CLIENT, EXPO_PUBLIC_GOOGLE_SIGNIN: "0", EXPO_NO_TELEMETRY: "1", CI: "1" },
});
if (status !== 0) { console.error("The build did not finish. Did you run pnpm install first?"); process.exit(1); }
console.log("Done. Start it with: node selfhost/server.mjs");
