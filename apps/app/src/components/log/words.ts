// What was typed, as the text to keep and the #tags in it. No screen here, so it can be tested alone.

/** For a new entry: every #tag comes out of the text and becomes a tag. */
export function parse(typed: string) {
  return { clean: typed.replace(/#[\w-]+/g, '').replace(/\s+/g, ' ').trim(), tags: (typed.match(/#[\w-]+/g) ?? []).map((t) => t.slice(1).toLowerCase()) };
}

/** For an entry changed in place. New lines stay, and only a #tag typed just now comes out: one that was in
 *  the text before, or a number like #42, is part of what the person wrote. */
export function retype(before: string, typed: string, tags: string[]) {
  const had = new Set(before.match(/#[A-Za-z][\w-]*/g) ?? []), fresh: string[] = [];
  const text = typed
    .replace(/(^|\s)(#[A-Za-z][\w-]*)/g, (all, gap: string, tag: string) => { if (had.has(tag)) return all; fresh.push(tag.slice(1).toLowerCase()); return gap.includes('\n') ? gap : ''; })
    .replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
  return { text, tags: [...new Set([...tags, ...fresh])].slice(0, 10) };
}
