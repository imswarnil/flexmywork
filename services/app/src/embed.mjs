// The log as memory (docs/architecture.md): one embedding per entry, made by Amazon Bedrock and kept on
// the entry's row as base64 of a Float32Array. A few thousand vectors compare in milliseconds, so there
// is no vector database. Everything here may fail without harm: an entry is saved without a vector and
// filled in later, and search falls back to words.
import { LIMITS } from "./limits.mjs";

const MODEL = process.env.EMBED_MODEL || "amazon.titan-embed-text-v2:0";
const REGION = process.env.EMBED_REGION || process.env.AWS_REGION || "ap-south-1";
export const DIMENSIONS = 512;

let client;
/** One call to Bedrock, as the function's own role (never the person's narrowed one). */
async function invoke(modelId, body, signal) {
  const { BedrockRuntimeClient, InvokeModelCommand } = await import("@aws-sdk/client-bedrock-runtime");   // part of the Lambda runtime
  client ||= new BedrockRuntimeClient({ region: REGION, maxAttempts: 1 });
  const out = await client.send(new InvokeModelCommand({ modelId, contentType: "application/json", accept: "application/json", body }), { abortSignal: signal });
  return Buffer.from(out.body).toString("utf8");
}

/** Text in, a normalised vector out, or null when it cannot be made now. Never throws, never logs the text. */
export const makeEmbed = (send = invoke) => async (text) => {
  try {
    const body = JSON.stringify({ inputText: text.slice(0, LIMITS.embedText), dimensions: DIMENSIONS, normalize: true });
    const out = JSON.parse(await send(MODEL, body, AbortSignal.timeout(LIMITS.embedMs)));
    const v = out.embedding;
    if (!Array.isArray(v) || v.length !== DIMENSIONS || !v.every(Number.isFinite)) return null;
    return Float32Array.from(v);
  } catch (err) {
    console.error("embed error", err?.name || "error");
    return null;
  }
};

export const pack = (vector) => Buffer.from(vector.buffer, vector.byteOffset, vector.byteLength).toString("base64");
export function unpack(text) {
  if (typeof text !== "string") return null;
  const bytes = Buffer.from(text, "base64");
  if (bytes.length !== DIMENSIONS * 4) return null;
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
}
/** How alike two normalised vectors are: 1 the same, 0 unrelated. */
export function cosine(a, b) {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

const words = (text) => [...new Set(String(text).toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}+#.-]*/gu) || [])].map((w) => w.replace(/[.-]+$/, "")).filter((w) => w.length > 1);
/** A word without its ending, so "reports" and "reporting" find "report", and "shipped" finds "ship". */
function stem(raw) {
  let w = raw;
  if (w.length > 5 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (w.length > 4 && /(ss|x|ch|sh)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && /[^su]s$/.test(w)) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
  if (w.length > 3 && w.at(-1) === w.at(-2) && !/[sl]$/.test(w)) w = w.slice(0, -1);
  return w.length > 4 && w.endsWith("e") ? w.slice(0, -1) : w;
}
// Words that ask a question and say nothing of what it is about. They count only when there is nothing else.
const ASKING = new Set("what when where which who whom why how did do does done was were is are am the an and or of to in on at for from with by about my me we our it that this these those have has had any all some show tell list find".split(" "));
/** How much of the question's words an entry holds, 0 to 1. The word as it is counts most, one of its other forms a little less, the whole phrase a little more. */
export function wordScore(q, hay) {
  const all = words(q), about = all.filter((w) => !ASKING.has(w)), asked = about.length ? about : all;
  if (!asked.length) return 0;
  const lower = hay.toLowerCase(), have = new Set(words(hay)), stems = new Set([...have].map(stem));
  const hit = asked.reduce((n, w) => n + (have.has(w) || (w.length > 3 && lower.includes(w)) ? 1 : stems.has(stem(w)) ? 0.9 : 0), 0) / asked.length;
  return Math.min(1, hit * 0.85 + (hit && lower.includes(q.toLowerCase().trim()) ? 0.15 : 0));
}
