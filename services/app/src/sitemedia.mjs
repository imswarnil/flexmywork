// The pictures (and the resume) of a public page. A person's own files stay in their private bucket, which
// is never public. What they pick for the page is COPIED, at the moment it is published, to another bucket
// that CloudFront serves at /p/media/, and removed from there when it leaves the page.
//
//   - Both steps are made with the person's own narrowed sign-in (scope.mjs): it can read only their
//     private folder and write only their public one, p/media/<16 letters made from their id>/.
//   - The name of a copy is random, so nothing about the file or the person is in its address.
//   - The bytes are checked and cleaned on the way (sitepicture.mjs).
//   - The SITE row says what is out there (`media`: file id -> name). It is written BEFORE a copy is made,
//     and a name leaves it only AFTER its copy is gone, so nothing public is ever lost track of.
//   - Off until SITE_MEDIA_BUCKET is set (infra/create-site-media.sh): the page then has no pictures.
import { randomBytes } from "node:crypto";
import { LIMITS } from "./limits.mjs";
import { presign } from "./sign.mjs";
import { credentialsFor, mediaBucket, mediaFolder } from "./scope.mjs";
import { get, patch } from "./store.mjs";
import { readyFile, urlOf, bucket } from "./files.mjs";
import { forPublic } from "./sitepicture.mjs";

const REGION = process.env.AWS_REGION || "ap-south-1";
const NAME = /^[0-9a-f]{24}\.(?:png|jpg|webp|gif|pdf)$/;
const failed = (name) => Object.assign(new Error(name), { name });

/** The public bucket as one person. `send` is fetch; tests pass their own. */
export function makeMedia({ sub, bucket: name, credentials, region = REGION, send = fetch }) {
  const host = `${name}.s3.${region}.amazonaws.com`;
  const path = (file) => { if (!NAME.test(file)) throw failed("bad media"); return `/${mediaFolder(sub)}/${file}`; };
  const go = (method, file, more = {}, body) => send(presign({ method, host, path: path(file), region, credentials, expires: 60, ...more }), { method, headers: more.headers, body, signal: AbortSignal.timeout(LIMITS.siteMediaMs) });
  return {
    address: path,
    async read(url) {
      const res = await send(url, { method: "GET", signal: AbortSignal.timeout(LIMITS.siteMediaMs) });
      if (res.status !== 200) throw failed("FilesError");
      return Buffer.from(await res.arrayBuffer());
    },
    async put(file, bytes, type) {
      // kept by browsers and by CloudFront for five minutes at most: a picture taken off the page is gone soon after
      const headers = { "content-type": type, "cache-control": `public, max-age=${LIMITS.publicCacheSeconds}`, "content-disposition": type === "application/pdf" ? 'attachment; filename="resume.pdf"' : "inline" };
      const res = await go("PUT", file, { headers }, bytes);
      if (res.status !== 200) throw failed(res.status === 403 ? "MediaDenied" : "MediaError");
    },
    async remove(file) {
      const res = await go("DELETE", file);
      if (res.status !== 204 && res.status !== 200 && res.status !== 404) throw failed(res.status === 403 ? "MediaDenied" : "MediaError");
    },
  };
}
/** The public bucket as this person, or null while it is not switched on. Tests pass their own (makeHandler({ mediaFor })). */
export async function mediaFor(sub) {
  const name = mediaBucket();
  return name ? makeMedia({ sub, bucket: name, credentials: await credentialsFor(sub) }) : null;
}

/** What a page wants to show: file ids with the kind each must be. */
export function wanted(site, profile, projects) {
  const s = site.sections, out = new Map();
  if (s.photo.show && profile?.avatar) out.set(profile.avatar, "avatar");
  if (s.cover?.show && s.cover.fileId) out.set(s.cover.fileId, "page-cover");
  // only pictures the person ticked, and only of projects that have their own page here
  const picked = new Set(s.pictures.show ? s.pictures.items : []);
  for (const p of projects) for (const i of p.images || []) if (picked.has(i.fileId) && out.size < LIMITS.sitePictures) out.set(i.fileId, "project-image");
  if (s.resume.show && s.resume.fileId) out.set(s.resume.fileId, "document");
  return out;
}

/**
 * Makes the public folder hold exactly `want`, and answers file id -> address for the copies that are there.
 * One picture that cannot be copied is left off the page; the rest go on. In `media` a finished copy is
 * under its file's id; one that is on its way, or could not be cleared, is under "!" and its name, so the
 * next time it is removed and never shown.
 */
export async function settle(ctx, row, want) {
  const { db, sub } = ctx, media = ctx.media ? await ctx.media() : null;
  const had = row?.media || {}, out = new Map();
  if (!media) return out;
  const files = want.size ? await bucket(ctx) : null, now = { ...had }, make = [];
  if (files) for (const [id, kind] of want) {
    if (now[id]) continue;
    const file = await readyFile(ctx, id, kind);
    if (!file || (kind === "document" && file.type !== "application/pdf")) continue;
    const name = `${randomBytes(12).toString("hex")}.${file.ext}`;
    now[`!${name}`] = name;
    make.push({ file, name });
  }
  if (make.length) await patch(db, sub, "SITE", { media: { ...now } }, { touch: false });
  const quietly = async (what) => { try { await what(); return true; } catch (err) { console.error("site media error", err?.name || "error"); return false; } };
  for (let i = 0; i < make.length; i += 4) await Promise.all(make.slice(i, i + 4).map(async ({ file, name }) => {
    const done = await quietly(async () => {
      const bytes = forPublic(await media.read(await urlOf(ctx, file)), file.type);
      if (!bytes) throw failed("NotAPicture");
      await media.put(name, bytes, file.type);
    });
    if (done) { delete now[`!${name}`]; now[file.id] = name; }
    else if (await quietly(() => media.remove(name))) delete now[`!${name}`];   // half a copy is no copy
  }));
  let gone = 0;
  for (const [id, name] of Object.entries(had)) if (!want.has(id) && (await quietly(() => media.remove(name)))) { delete now[id]; gone += 1; }
  if (make.length || gone) await patch(db, sub, "SITE", { media: Object.keys(now).length ? now : "" }, { touch: false });
  for (const id of want.keys()) if (now[id]) out.set(id, media.address(now[id]));
  return out;
}

/** Takes every copy down. True when none is left. */
export async function clear(ctx, row) {
  const names = Object.keys(row?.media || {});
  if (!names.length) return true;
  if (!(await ctx.media?.())) { console.error("site media error", "NotSwitchedOn"); return true; }   // the bucket is gone, and what was in it
  await settle(ctx, row, new Map());
  return !Object.keys((await get(ctx.db, ctx.sub, "SITE"))?.media || {}).length;
}
