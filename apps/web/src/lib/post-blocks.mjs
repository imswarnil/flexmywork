// The blocks the console's writer adds to Markdown (a video, columns, a card, a button, a gallery, a wide
// picture, a note) are drawn by the reader the console's preview uses, `mdPage` in
// services/admin/src/blog.mjs, so the preview and the site show the same thing. Everything else in a post
// stays Markdown and goes to Astro, which also makes the headings for "In this note".
// mdPage escapes all that was typed before it adds any markup.
const { mdPage } = await import(/* @vite-ignore */ new URL('../../../../services/admin/src/blog.mjs', import.meta.url).href);
const { fenced } = await import(/* @vite-ignore */ new URL('../../../../services/api/src/emails/md.mjs', import.meta.url).href);

const HOME = 'https://flexmywork.com';
/** One block as HTML on one line, so that Markdown leaves it alone. The preview has no links into the site: here they work. */
function draw(text) {
  const html = mdPage(text.replace(/\]\(\/(?!\/)/g, `](${HOME}/`)).replace(new RegExp(`href="${HOME}(/[^"]*)" target="_blank" rel="noopener noreferrer"`, 'g'), 'href="$1"');
  return `\n${html.replace(/<a class="linkcard".*?<\/a>/gs, (a) => `<div>${a}</div>`).replace(/\n/g, '&#10;')}\n`;
}
/** HTML typed in a post is shown as text, never run. The console refuses it when a post is saved; this is the second lock. */
const plain = (line) => line.split(/(`+[^`]*`+)/).map((part, i) => (i % 2 ? part : part.replace(/<(?=[a-z/!?])(?!https:|mailto:)/gi, '&lt;'))).join('');
export function withBlocks(body) {
  const lines = String(body).split('\n'), out = [];
  for (let i = 0; i < lines.length; i++) {
    const code = lines[i].match(/^ {0,3}(```+|~~~+)/);
    if (code) { // code is shown as it was typed
      out.push(lines[i]);
      while (++i < lines.length) { out.push(lines[i]); if (lines[i].trim().startsWith(code[1])) break; }
      continue;
    }
    const block = lines[i].startsWith(':::') ? fenced(lines, i) : null;
    if (block) { out.push(draw(lines.slice(i, block.next).join('\n'))); i = block.next - 1; continue; }
    if (!lines[i].trim() || (i && lines[i - 1].trim())) { out.push(plain(lines[i])); continue; }
    // the start of a paragraph: is all of it one of the special ones?
    let end = i; while (end < lines.length && lines[end].trim()) end++;
    const html = draw(lines.slice(i, end).join('\n'));
    if (/^\n<(figure|p class="cta|div><a class="linkcard|aside class="callout)/.test(html)) { out.push(html); i = end - 1; } else out.push(plain(lines[i]));
  }
  return out.join('\n');
}
