// A signed address for one object in S3 (AWS Signature Version 4, in the query string), made by hand
// with node:crypto so the function needs no extra package. Nothing is asked of AWS to make one: the
// address is only as strong as the sign-in it is made with, which here is always one person's narrowed
// one (scope.mjs), so an address can never name anything outside that person's folder.
import { createHash, createHmac } from "node:crypto";

const hmac = (key, text) => createHmac("sha256", key).update(text).digest();
const hex = (text) => createHash("sha256").update(text).digest("hex");
/** As AWS wants it: everything but letters, digits and - _ . ~ is escaped. */
export const enc = (v) => encodeURIComponent(v).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/**
 * `headers` are ones the request must then carry exactly as given here (content-type, content-length);
 * `query` is added to the address and signed with it (response-content-type and the like).
 */
export function presign({ method, host, path, region, credentials, expires, headers = {}, query = {}, now = new Date(), service = "s3" }) {
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, ""), day = stamp.slice(0, 8);   // 20130524T000000Z
  const scope = `${day}/${region}/${service}/aws4_request`;
  const signed = Object.entries({ ...headers, host }).map(([k, v]) => [k.toLowerCase(), String(v).trim().replace(/\s+/g, " ")]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const names = signed.map(([k]) => k).join(";");
  const all = { ...query, "X-Amz-Algorithm": "AWS4-HMAC-SHA256", "X-Amz-Credential": `${credentials.accessKeyId}/${scope}`, "X-Amz-Date": stamp, "X-Amz-Expires": String(expires), "X-Amz-SignedHeaders": names };
  if (credentials.sessionToken) all["X-Amz-Security-Token"] = credentials.sessionToken;
  const qs = Object.entries(all).map(([k, v]) => [enc(k), enc(v)]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join("&");
  const uri = path.split("/").map(enc).join("/");
  const request = [method, uri, qs, ...signed.map(([k, v]) => `${k}:${v}`), "", names, "UNSIGNED-PAYLOAD"].join("\n");
  const toSign = ["AWS4-HMAC-SHA256", stamp, scope, hex(request)].join("\n");
  const key = [day, region, service, "aws4_request"].reduce((k, part) => hmac(k, part), `AWS4${credentials.secretAccessKey}`);
  return `https://${host}${uri}?${qs}&X-Amz-Signature=${hmac(key, toSign).toString("hex")}`;
}
