// The settings of a copy you run yourself, read from the environment (and selfhost/.env when it is there).
// Each has a safe default: only this computer can reach the server until you say otherwise.
import { existsSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";

export const HERE = fileURLToPath(new URL("..", import.meta.url));   // the selfhost folder
export const CLIENT = "flexmywork-self";   // the name the app and this server know each other by. Not a secret.

/** Must run before anything of services/ is loaded: those files read their settings once, when they load. */
export function prepare() {
  const file = join(HERE, ".env");
  if (existsSync(file)) process.loadEnvFile(file);
  process.env.APP_CLIENT = CLIENT;
  process.env.POOL_ID = "selfhost";
  process.env.FETCH_AGENT ||= "SelfHostedWorkLog/1.0 (reads one page when a person adds its link)";   // a copy is not our bot, and does not say it is
  // Nothing that belongs to the hosted version may be switched on by a setting that is lying around.
  for (const k of ["PLAN_LIMITS", "FILES_BUCKET", "SITE_MEDIA_BUCKET", "SITECHAT_KEY", "SITECHAT_MAIL", "GIPHY_KEY", "OAUTH_SECRET", "EDGE_SECRET", "CONNECTOR_ONLY", "DATA_ROLE_ARN", "TURNSTILE_SECRET"]) delete process.env[k];
}

const local = (host) => ["localhost", "127.0.0.1", "[::1]"].includes(host);

/** The settings, or an error that says in plain words what to change. */
export function settings(env = process.env) {
  const port = Number(env.FMW_PORT || 8210), host = env.FMW_HOST || "127.0.0.1";
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("FMW_PORT is a number from 1 to 65535.");
  let url;
  try { url = new URL(env.FMW_ORIGIN || `http://localhost:${port}`); } catch { /* said below */ }
  if (!url || !["http:", "https:"].includes(url.protocol) || url.pathname !== "/" || url.search || url.hash || url.username) throw new Error("FMW_ORIGIN is the address people open, like https://log.example.com, with nothing after it.");
  if (url.protocol === "http:" && !local(url.hostname) && env.FMW_ALLOW_HTTP !== "yes") {
    throw new Error("FMW_ORIGIN starts with http://, so passwords and your log would travel in the open. Put the server behind https (docs/self-hosting.md) and use an https:// address. To go on anyway, on a network you trust, set FMW_ALLOW_HTTP=yes.");
  }
  const data = env.FMW_DATA || "data";
  return { port, host, origin: url.origin, secure: url.protocol === "https:", data: isAbsolute(data) ? data : join(HERE, data), web: join(HERE, "web"), proxy: env.FMW_TRUST_PROXY === "yes" };
}
