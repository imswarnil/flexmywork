// The check that a person, not a script, sent a form: Cloudflare Turnstile.
// The page gets a token from Cloudflare's widget; here it is checked with Cloudflare, using a secret that
// lives only in the function's settings (scripts/set-turnstile-keys.sh). Without a secret the check is
// skipped, so everything works before the keys exist. Only the secret and the token are sent: nothing
// about the visitor. The token and the secret are never logged.
const VERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const MAX_TOKEN = 2048;

/** True when the form may go on. `secret` and `fetch` are passed by tests. */
export async function verifyCaptcha(token, { secret = process.env.TURNSTILE_SECRET, fetch = globalThis.fetch } = {}) {
  if (!secret) return true;
  if (typeof token !== "string" || !token || token.length > MAX_TOKEN) return false;
  try {
    const res = await fetch(VERIFY, {
      method: "POST", signal: AbortSignal.timeout(5000),
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token }).toString(),
    });
    if (res.status >= 500) throw Object.assign(new Error("busy"), { name: "CaptchaBusy" });
    const data = await res.json();
    if (data?.success === true) return true;
    if (data?.success === false) return false;
    throw Object.assign(new Error("odd"), { name: "CaptchaOddAnswer" });
  } catch (err) {
    // Cloudflare could not be asked. The form still works: the hidden field and the daily caps hold.
    console.error("captcha error", err?.name || "error");
    return true;
  }
}
