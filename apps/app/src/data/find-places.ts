// Finding a place in the list while somebody types. Plain code without the app around it, so it can be tested.
export type Place = { /** As it is filled in: "Pune, India". */ name: string; city: string; land: string; keys: string[] };
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const landOf = (place: string) => (place.includes(',') ? plain(place.slice(place.lastIndexOf(',') + 1)) : '');

/** The list as it is kept in the file: names by size, some with a second way to write them. */
export const placesFrom = (raw: (string | string[])[]): Place[] => raw.map((r) => { const [name, also] = Array.isArray(r) ? r : [r]; return { name, city: name.split(',')[0], land: landOf(name), keys: [plain(name), ...(also ? [plain(also)] : [])] }; });

/** The closest few. First names that start with what was typed, the person's own country before others, the largest first; then a word inside the name. */
export function findPlaces(all: Place[], typed: string, home = '', most = 6): Place[] {
  const q = plain(typed);
  if (q.length < 2) return [];
  const first: Place[] = [], near: Place[] = [], inside: Place[] = [];
  for (const p of all) {
    if (p.keys.some((k) => k.startsWith(q))) (home && p.land === home ? near : first).push(p);
    else if (inside.length < most && p.keys.some((k) => k.includes(` ${q}`))) inside.push(p);
  }
  return [...near, ...first, ...inside].slice(0, most);
}
/** The part after the last comma, which is what is being typed in a box for several places. */
export const lastPart = (text: string) => { const at = text.lastIndexOf(',') + 1; return { before: text.slice(0, at), now: text.slice(at).trim() }; };
