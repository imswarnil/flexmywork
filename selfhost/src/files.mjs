// The files people upload, in the data folder: files/users/<their id>/<kind>/<id>.<ending>. The app API gets the same
// four calls it has for the hosted version's bucket (services/app/src/bucket.mjs). An address to send or read a file
// works for a few minutes and is sealed with a secret only this server has: the file, the way, the type, the size and
// the name are all part of the seal, so none of them can be changed.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { LIMITS } from "../../services/app/src/limits.mjs";
import { fileKey } from "../../services/app/src/scope.mjs";

const PLACE = /^users\/([0-9A-Za-z-]{8,64})\/([a-z-]+)\/(\d{8}T\d{9}Z-[0-9a-f]{12})\.([a-z0-9]{2,5})$/;
const now = () => Math.floor(Date.now() / 1000);

export function openFiles({ folder, secret, origin }) {
  const seal = (parts) => createHmac("sha256", secret).update(JSON.stringify(parts)).digest("base64url");
  const pathOf = (key) => join(folder, ...key.split("/"));   // every part of `key` was checked by fileKey

  const address = (sub, way, f) => {
    const key = fileKey(sub, f.kind, f.id, f.ext), until = String(now() + LIMITS.fileUrlSeconds), size = String(f.size ?? ""), name = f.name || "file";
    const q = new URLSearchParams({ way, until, type: f.type, size, name, seal: seal([way, key, until, f.type, size, name]) });
    return `${origin}/files/${key}?${q}`;
  };

  /** What an address stands for, or null when it is not one of ours, was changed, or has run out. */
  function read(url, way) {
    const key = url.pathname.slice("/files/".length), m = PLACE.exec(key), g = (k) => url.searchParams.get(k) ?? "";
    if (!m) return null;
    try { if (fileKey(m[1], m[2], m[3], m[4]) !== key) return null; } catch { return null; }
    const given = Buffer.from(g("seal")), right = Buffer.from(seal([way, key, g("until"), g("type"), g("size"), g("name")]));
    if (g("way") !== way || given.length !== right.length || !timingSafeEqual(given, right) || !(Number(g("until")) > now())) return null;
    return { path: pathOf(key), type: g("type"), size: Number(g("size")), name: g("name") };
  }

  return {
    /** The folder as one person: what the app API is given (makeHandler({ filesFor })). */
    forPerson: (sub) => ({
      putUrl: (f) => address(sub, "put", f),
      getUrl: (f) => address(sub, "get", f),
      size: async (f) => { try { return (await stat(pathOf(fileKey(sub, f.kind, f.id, f.ext)))).size; } catch (err) { if (err.code === "ENOENT") return null; throw err; } },
      remove: (f) => rm(pathOf(fileKey(sub, f.kind, f.id, f.ext)), { force: true }),
    }),
    /** For user.mjs: a person's whole folder. */
    forget: (sub) => rm(dirname(dirname(pathOf(fileKey(sub, "avatar", "20260101T000000000Z-000000000000", "png")))), { recursive: true, force: true }),

    /** PUT and GET on /files/. Answers with a status; the bytes are never looked at, so they are only ever served in a way no browser runs. */
    async serve(req, res, url) {
      const end = (status, headers = {}) => { res.writeHead(status, { "cache-control": "no-store", ...headers }).end(); };
      if (req.method === "PUT") {
        const f = read(url, "put");
        if (!f) return end(400, { connection: "close" });
        if (req.headers["content-type"] !== f.type || req.headers["content-length"] !== String(f.size)) return end(400, { connection: "close" });
        const part = `${f.path}.${randomBytes(6).toString("hex")}.part`;
        await mkdir(dirname(f.path), { recursive: true, mode: 0o700 });
        try {
          await pipeline(req, createWriteStream(part, { flags: "wx", mode: 0o600 }));
          if ((await stat(part)).size !== f.size) throw new Error("short");
          await rename(part, f.path);
        } catch {
          await rm(part, { force: true });
          return res.destroyed ? undefined : end(400);
        }
        return end(200);
      }
      if (req.method !== "GET" && req.method !== "HEAD") return end(405);
      const f = read(url, "get"), there = f && await stat(f.path).catch(() => null);
      if (!there) return end(404);
      const name = encodeURIComponent(f.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
      res.writeHead(200, { "content-type": f.type, "content-length": there.size, "cache-control": "private, max-age=300",
        "content-disposition": `${f.type.startsWith("image/") ? "inline" : "attachment"}; filename*=UTF-8''${name}`,
        "content-security-policy": "default-src 'none'; sandbox; frame-ancestors 'none'" });
      if (req.method === "HEAD") return res.end();
      await pipeline(createReadStream(f.path), res).catch(() => {});
    },
  };
}
