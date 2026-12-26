// Who is calling /api/mcp or /api/v1: the `Authorization: Bearer` header, an access token or a personal API
// key of ours (grants.mjs). The app's own sign-in token is not taken here, nor one of these by the app's routes.
import { whoHas } from "./grants.mjs";

/** `{ who, sent }`: who is null when there is no good token, and `sent` says whether one was there at all. */
export async function caller(event, tableFor) {
  const token = String(event?.headers?.authorization || "").match(/^Bearer\s+(\S+)$/i)?.[1];
  return { sent: !!token, who: token ? await whoHas(tableFor, token) : null };
}
