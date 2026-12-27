// The language models we ask, and the one call that asks them, on Amazon Bedrock through its "Geo India" addresses, so a
// request is answered in Mumbai or Hyderabad and nowhere else. There are two sizes:
//
//   light   small jobs: tidying an entry or a line
//   heavy   jobs that weigh many things: fitting a resume to a job, a plan
//
// Which job goes to which is said in writer-tasks.mjs. Both are Claude Haiku 4.5 for now: AWS does not offer this account
// the newer ones ("not available for this account", 28 December 2026). When it does, the rows to put here are
//   light   in.anthropic.claude-haiku-5-5    0.11 and 0.55   more: { output_config: { effort: "low" }, thinking: { type: "disabled" } }
//   heavy   in.anthropic.claude-sonnet-5-6   2.2 and 11      more: { output_config: { effort: "low" } }
// and the same ids go into infra/app-api-role-policy.json. When the heavy one is another model and is not there, the light
// one answers in its place; never the other way round, so nothing can cost more than was set aside for it. Prices are US$
// for a million tokens from AWS's price list for Mumbai. Change an id and its price together: credits are counted from
// them. `more` is what a request to that model needs besides the text. Nothing is logged but the name of an error and why, in a word.
const HAIKU = { id: "in.anthropic.claude-haiku-4-5-20251001-v1:0", in: 1.1, out: 5.5, more: {} };
export const MODELS = { light: HAIKU, heavy: HAIKU };
const REGION = "ap-south-1";
/** Off unless the function's setting WRITER is `on`. A copy somebody runs themselves has no such setting. */
export const writerOn = () => process.env.WRITER === "on";

/** How many tokens a text is at the most, near enough to set a price aside: other scripts take more than Latin letters. */
export const tokensOf = (text) => { let n = 0; for (const c of text) n += c.charCodeAt(0) < 128 ? 0.34 : 1.2; return Math.ceil(n); };
export const priceOf = (size, tokensIn, tokensOut) => (tokensIn * MODELS[size].in + tokensOut * MODELS[size].out) / 1e6;

/** Why AWS said no, as one of a few fixed words: its own sentence holds account numbers, so it is never logged. */
export function whyNot(err) {
  const said = String(err?.message || "");
  for (const [word, sign] of [["marketplace-permission", /marketplace actions|aws-marketplace:/i], ["subscription-pending", /still being processed|agreement/i], ["payment", /payment/i], ["use-case-form", /use case/i], ["region", /unsupported countr|geo|location|region/i],
    ["retention", /retention/i], ["organization-rule", /service control policy|explicit deny/i], ["role-policy", /not authorized to perform/i], ["not-available", /not available|access is denied|legacy|end of its life/i]]) if (sign.test(said)) return word;
  return "unknown";
}

let client;
async function invoke(modelId, body, signal) {
  const { BedrockRuntimeClient, InvokeModelCommand } = await import("@aws-sdk/client-bedrock-runtime");   // part of the Lambda runtime
  client ||= new BedrockRuntimeClient({ region: REGION, maxAttempts: 1 });
  const out = await client.send(new InvokeModelCommand({ modelId, contentType: "application/json", accept: "application/json", body }), { abortSignal: signal });
  return Buffer.from(out.body).toString("utf8");
}

const bodyOf = (model, { system, user, most }) => JSON.stringify({
  anthropic_version: "bedrock-2023-05-31", max_tokens: most, system, messages: [{ role: "user", content: user }], ...model.more,
});

/**
 * Asks. `size` is light or heavy, `most` the most tokens it may write, `ms` the time it has.
 * Answers { text, usd, size }: `text` is null when there is nothing to use (no answer in time, refused, cut off),
 * and `usd` is what we pay for it either way, as far as we were told. Never throws.
 */
export const makeModel = (send = invoke, models = MODELS) => async (ask) => {
  const until = Date.now() + ask.ms;
  let usd = 0;
  for (const size of ask.size === "heavy" && models.heavy.id !== models.light.id ? ["heavy", "light"] : [ask.size]) {
    const left = until - Date.now();
    if (left < 2500 && size !== ask.size) break;   // too late for the second one
    try {
      const out = JSON.parse(await send(models[size].id, bodyOf(models[size], ask), AbortSignal.timeout(Math.max(1, left))));
      usd += priceOf(size, out.usage?.input_tokens || 0, out.usage?.output_tokens || 0);
      const text = (out.content || []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();
      if (out.stop_reason === "end_turn" && text) return { text, usd, size };
      console.error("model stop", size, /^[a-z_]{1,40}$/.test(out.stop_reason || "") ? out.stop_reason : "other");
    } catch (err) { console.error("model error", size, err?.name || "error", whyNot(err)); }
  }
  return { text: null, usd, size: ask.size };
};
