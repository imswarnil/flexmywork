// The files bucket, as one person. Every address made here is signed with that person's narrowed sign-in
// (scope.mjs), which AWS lets reach only users/<their id>/ in the bucket: put, get and delete, no listing.
// The bytes of a file never pass through the function: the app is given an address to PUT to, and later
// an address to GET from. The function itself only looks at an object (HEAD) and removes it, by calling
// an address it signs the same way. Nothing here is logged but error names.
import { LIMITS } from "./limits.mjs";
import { presign } from "./sign.mjs";
import { fileKey, filesBucket, credentialsFor } from "./scope.mjs";

const REGION = process.env.AWS_REGION || "ap-south-1";
const failed = (name) => Object.assign(new Error(name), { name });

/** `send` is fetch; tests pass their own. `file` is a FILE# row: { kind, id, ext, type, size, name }. */
export function makeFiles({ sub, bucket, credentials, region = REGION, send = fetch }) {
  const host = `${bucket}.s3.${region}.amazonaws.com`;
  const sign = (method, f, more = {}) => presign({ method, host, path: `/${fileKey(sub, f.kind, f.id, f.ext)}`, region, credentials, expires: LIMITS.fileUrlSeconds, ...more });
  const own = async (method, f) => send(sign(method, f, { expires: 60 }), { method, signal: AbortSignal.timeout(LIMITS.fileMs) });
  return {
    /** Where the app may PUT this one file: the type and the exact length are part of what is signed. */
    putUrl: (f) => sign("PUT", f, { headers: { "content-type": f.type, "content-length": String(f.size) } }),
    /** Where the file may be read. The type we recorded is the type it is served as; anything but a picture downloads. */
    getUrl: (f) => sign("GET", f, { query: { "response-content-type": f.type,
      "response-content-disposition": `${f.type.startsWith("image/") ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name || "file").replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}` } }),
    /** The stored object's size, or null when it is not there. Without the right to list, AWS says 403 for a missing object. */
    async size(f) {
      const res = await own("HEAD", f);
      if (res.status === 403 || res.status === 404) return null;
      if (res.status !== 200) throw failed("FilesError");
      const n = Number(res.headers.get("content-length"));
      return Number.isFinite(n) ? n : null;
    },
    /** Removing what is not there is fine. */
    async remove(f) {
      const res = await own("DELETE", f);
      if (res.status !== 204 && res.status !== 200 && res.status !== 404) throw failed(res.status === 403 ? "FilesDenied" : "FilesError");
    },
  };
}

/** The bucket as this one person, or null while files are not switched on. Tests pass their own (makeHandler({ filesFor })). */
export async function filesFor(sub) {
  const bucket = filesBucket();
  return bucket ? makeFiles({ sub, bucket, credentials: await credentialsFor(sub) }) : null;
}
