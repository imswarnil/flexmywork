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
/** How much of the question's words an entry holds, 0 to 1. The whole phrase found as it is counts a little more. */
export function wordScore(q, hay) {
  const asked = words(q);
  if (!asked.length) return 0;
  const lower = hay.toLowerCase(), have = new Set(words(hay));
  const hit = asked.filter((w) => have.has(w) || (w.length > 3 && lower.includes(w))).length / asked.length;
  return Math.min(1, hit * 0.85 + (hit && lower.includes(q.toLowerCase().trim()) ? 0.15 : 0));
}
