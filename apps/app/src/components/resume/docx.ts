// The resume as a Word file, made in the browser. A .docx is a zip of XML: `fflate` (which the app already
// has, to read Word files) makes the zip, and the XML is written here. One column whatever the look, with
// Word's own heading and list styles, so it opens clean, is easy to change, and programs that read
// resumes see plain headings, lines and dates in order. The look's colour is kept; its fonts are swapped
// for ones every computer has. Logos, icons and the photo stay out of it: the words beside them are all there.
import { strToU8, zipSync } from 'fflate';

import { LEVELS, PAPERS, detailShown, isBlock, isEmpty, itemSaid, joint, pairing, plain, rowSaid, runs, safeUrl, shapeOf, showDate, showRange, themeOf, type Bullet, type Doc, type Item, type Sec } from '@/data/resume-doc';
import { headerOf, headingOf } from '@/data/resume-layout';
import { readable } from '@/data/resume-templates';

const esc = (t: string) => t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FONT: Record<string, string> = { classic: 'Garamond', serif: 'Cambria', sans: 'Calibri', calm: 'Cambria', editorial: 'Georgia', warm: 'Georgia', mono: 'Consolas', studio: 'Calibri', plain: 'Calibri', technical: 'Calibri', bold: 'Calibri' };
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const tw = (mm: number) => Math.round((mm / 25.4) * 1440);

export function docxOf(doc: Doc): Uint8Array {
  const d = doc.design, paper = PAPERS[d.paper], theme = themeOf(d.theme), font = FONT[pairing(d.fonts).id] ?? 'Calibri', accent = readable(d.accent).replace('#', '').toUpperCase();
  const margin = Math.max(12, d.margin), width = tw(paper.w - margin * 2), half = Math.round(Math.max(9.5, d.size) * 2), links: string[] = [];
  const said = (t?: string) => plain(t ?? '').trim();
  type Look = { b?: boolean; i?: boolean; color?: string; soft?: boolean };
  const run = (t: string, l: Look = {}) => {
    const p = `${l.b ? '<w:b/>' : ''}${l.i ? '<w:i/>' : ''}${l.color ? `<w:color w:val="${l.color}"/>` : l.soft ? '<w:color w:val="565C67"/>' : ''}`;
    return `<w:r>${p ? `<w:rPr>${p}</w:rPr>` : ''}${t.split('\n').map((x) => `<w:t xml:space="preserve">${esc(x)}</w:t>`).join('<w:br/>')}</w:r>`;
  };
  const text = (t: string | undefined, l: Look = {}) => runs((t ?? '').trim()).map((r) => {
    const one = run(r.t, { ...l, b: l.b || r.b, i: l.i || r.i });
    if (!r.href) return one;
    links.push(r.href);
    return `<w:hyperlink r:id="rIdL${links.length}">${one}</w:hyperlink>`;
  }).join('');
  const url = (t: string | undefined, l: Look = {}) => { const href = safeUrl(said(t)); if (!href) return text(t, l); links.push(href); return `<w:hyperlink r:id="rIdL${links.length}">${run(said(t), l)}</w:hyperlink>`; };
  const para = (inner: string, style?: string, more = '') => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${more}</w:pPr>${inner}</w:p>`;
  const TAB = `<w:tabs><w:tab w:val="right" w:pos="${width}"/></w:tabs>`, NEXT = '<w:keepNext/>', tab = '<w:r><w:tab/></w:r>';
  const two = (a: string, b: string, style: string) => para(b ? `${a}${tab}${b}` : a, style, `${NEXT}${TAB}`);
  const point = (inner: string) => para(inner, 'ListBullet');

  const entry = (s: Sec, it: Item) => {
    const dates = s.style?.dates !== false ? showRange(it, d.dates) : '', out: string[] = [], date = dates ? run(dates, { soft: true }) : '', place = said(it.place) ? text(it.place, { soft: true }) : '';
    const title = said(it.title) ? text(it.title, { b: true }) : '', org = said(it.org) ? text(it.org, { color: accent }) : '';
    if (theme.head === 'org' && title && org && ['experience', 'education', 'volunteering'].includes(s.kind)) out.push(two(text(it.org, { b: true }), date, 'Entry'), two(text(it.title, { i: true }), place, 'EntrySecond'));
    else if ((theme.head === 'line' || theme.head === 'left') && title) out.push(two([title, org && `${run(joint(it.title))}${text(it.org)}`, place && `${run(joint(it.org || it.title))}${place}`].filter(Boolean).join(''), date, 'Entry'));
    else { out.push(two(title || org, date, 'Entry')); if (title && (org || place)) out.push(two(org, place, 'EntrySecond')); }
    for (const b of it.bullets) if (!b.hidden && said(b.text)) out.push(point(`${text(b.text)}${b.date ? run(` (${showDate(b.date, d.dates)})`, { soft: true }) : ''}`));
    const more = [said(it.tech) && text(it.tech, { soft: true }), said(it.link) && url(it.link, { color: accent })].filter(Boolean).join(run(' | ', { soft: true }));
    if (more) out.push(para(more));
    return out.join('');
  };
  const section = (s: Sec) => {
    if (s.hidden || isEmpty(s)) return '';
    if (s.kind === 'divider') return para('', undefined, '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="CFD3DA"/></w:pBdr>');
    if (s.kind === 'spacer') return para('', undefined, `<w:spacing w:before="0" w:after="0" w:line="${Math.round((s.size ?? 18) * 20)}" w:lineRule="exact"/>`);
    const out: string[] = [], shape = shapeOf(s), rows = s.bullets.filter((b) => rowSaid(shape, b));
    if (s.style?.title !== 'none' && said(s.title)) out.push(para(text(s.title), 'Heading1'));
    for (const t of said(s.text) ? s.text.trim().split(/\n{2,}/) : []) out.push(para(text(t), s.kind === 'quote' ? 'Quote' : undefined));
    for (const it of s.items) if (itemSaid(it)) out.push(entry(s, it));
    if (rows.length && shape === 'tags') out.push(para(rows.map((b) => text(b.text)).join(run(', '))));
    else if (rows.length && shape === 'strip') out.push(para(rows.map((b) => (said(b.label) ? `${text(b.label, { b: true })}${run(': ', { b: true })}${text(b.text)}` : text(b.text))).join(run(' | ', { soft: true }))));
    else if (rows.length && shape) for (const b of rows) {
      const label = said(b.label) ? text(b.label, { b: true }) : '';
      if (shape === 'groups' || shape === 'facts') out.push(para(label ? `${label}${run(': ', { b: true })}${text(b.text)}` : text(b.text)));
      else if (shape === 'links') out.push(para(label ? `${label}${run(': ')}${url(b.text, { color: accent })}` : url(b.text, { color: accent })));
      else if (shape === 'rows') out.push(para(label ? `${text(b.text)}${run(', ')}${text(b.label, { soft: true })}` : text(b.text)));
      else if (shape === 'by') out.push(para(text(b.text, { soft: true }), undefined, '<w:ind w:left="284"/>'));
      else if (shape === 'bars' || shape === 'words') out.push(para(b.level ? `${text(b.text)}${run(`, ${LEVELS[b.level - 1]}`, { soft: true })}` : text(b.text)));
      else if (shape === 'tiles') out.push(point([text(b.text, { b: true }), said(b.label) && text(b.label)].filter(Boolean).join(run(' '))));
      else out.push(point(text(b.text)));
    }
    return out.join('');
  };
  const top = headerOf(d), heads = headingOf(d), centred = top === 'theme' ? theme.word.centre : top === 'centre', middle = centred ? '<w:jc w:val="center"/>' : '';
  const contact = doc.header.contact.filter((c) => !c.hidden && said(c.text));
  /** As on the page: the name of a link when it has one, else its address the short way. */
  const detailLink = (c: Bullet) => { const { text: t, name, href } = detailShown(c); if (!href) return text(c.text, { soft: true }); links.push(href); return `<w:hyperlink r:id="rIdL${links.length}">${run(name || t, { soft: true })}</w:hyperlink>`; };
  // A divider or a spacer with nothing after it is left out, as on the page.
  let printed = doc.sections.filter((s) => !s.hidden && !isEmpty(s));
  while (printed.length && isBlock(printed[printed.length - 1].kind)) printed = printed.slice(0, -1);
  const body = [
    said(doc.header.name) && para(text(doc.header.name), 'Title', middle), said(doc.header.title) && para(text(doc.header.title), 'Subtitle', middle),
    contact.length && para(contact.map(detailLink).join(run(' | ', { soft: true })), 'Contact', middle), ...printed.map(section),
  ].filter(Boolean).join('');
  // The name and the page number at the foot of every page after the first, for the templates that carry one.
  const folio = !!theme.folio && !!said(doc.header.name);
  const footer = `${HEAD}<w:ftr ${W}><w:p><w:pPr><w:jc w:val="right"/></w:pPr>${run(`${said(doc.header.name)}, page `, { soft: true })}<w:fldSimple w:instr=" PAGE ">${run('2', { soft: true })}</w:fldSimple></w:p></w:ftr>`;
  const document = `${HEAD}<w:document ${W}><w:body>${body}<w:sectPr>${folio ? '<w:footerReference w:type="default" r:id="rIdF1"/>' : ''}<w:pgSz w:w="${tw(paper.w)}" w:h="${tw(paper.h)}"/><w:pgMar w:top="${tw(margin)}" w:right="${tw(margin)}" w:bottom="${tw(margin)}" w:left="${tw(margin)}" w:header="0" w:footer="${folio ? tw(margin * 0.5) : 0}" w:gutter="0"/>${folio ? '<w:titlePg/>' : ''}</w:sectPr></w:body></w:document>`;

  const line = Math.round(240 * Math.min(1.15, d.line - 0.24)), gap = Math.round(d.gap * 20);
  const style = (id: string, name: string, p: string, r: string, based = 'Normal') => `<w:style w:type="paragraph" w:styleId="${id}"${id === 'Normal' ? ' w:default="1"' : ''}><w:name w:val="${name}"/>${id === 'Normal' ? '' : `<w:basedOn w:val="${based}"/>`}<w:qFormat/><w:pPr>${p}</w:pPr><w:rPr>${r}</w:rPr></w:style>`;
  const size = (n: number) => `<w:sz w:val="${n}"/><w:szCs w:val="${n}"/>`;
  const own = heads === 'theme', caps = own ? theme.word.caps : heads === 'caps', band = own ? theme.word.band : heads === 'band', rule = own ? theme.word.rule : heads === 'rule';
  const edge = rule ? `<w:bottom w:val="single" w:sz="6" w:space="1" w:color="${accent}"/>` : heads === 'bar' ? `<w:left w:val="single" w:sz="18" w:space="6" w:color="${accent}"/>` : '';
  const styles = `${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>${size(half)}<w:lang w:val="en-GB"/></w:rPr></w:rPrDefault></w:docDefaults>${[
    style('Normal', 'Normal', `<w:spacing w:after="40" w:line="${line}" w:lineRule="auto"/>`, ''),
    style('Title', 'Title', '<w:spacing w:after="20"/>', `<w:b/>${size(half * 2 + 8)}`), style('Subtitle', 'Subtitle', '<w:spacing w:after="40"/>', `<w:color w:val="${accent}"/>${size(half + 4)}`), style('Contact', 'Contact', '<w:spacing w:after="80"/>', ''),
    // The headings as the template sets them, or as they were chosen for the whole page.
    style('Heading1', 'heading 1', `<w:keepNext/>${edge ? `<w:pBdr>${edge}</w:pBdr>` : ''}${band ? '<w:shd w:val="clear" w:color="auto" w:fill="EEF0F3"/>' : ''}<w:spacing w:before="${gap}" w:after="90"/>${heads === 'theme' && theme.word.centre ? '<w:jc w:val="center"/>' : ''}<w:outlineLvl w:val="0"/>`, `<w:b/>${caps ? '<w:caps/>' : ''}<w:color w:val="${accent}"/>${size(caps ? half : half + 4)}`),
    style('Quote', 'Quote', `<w:pBdr><w:left w:val="single" w:sz="12" w:space="8" w:color="${accent}"/></w:pBdr><w:spacing w:before="60" w:after="30"/><w:ind w:left="284"/>`, ''),
    style('Entry', 'Entry', '<w:spacing w:before="110" w:after="0"/>', ''), style('EntrySecond', 'Entry second line', '<w:spacing w:after="30"/>', ''),
    style('ListBullet', 'List Bullet', '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="30"/><w:ind w:left="284" w:hanging="227"/>', ''),
  ].join('')}</w:styles>`;
  const numbering = `${HEAD}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="${d.bullets === 'dash' ? '\u2013' : '\u2022'}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="284" w:hanging="227"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PKG = 'http://schemas.openxmlformats.org/package/2006';
  const rels = `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${REL}/numbering" Target="numbering.xml"/>${folio ? `<Relationship Id="rIdF1" Type="${REL}/footer" Target="footer1.xml"/>` : ''}${links.map((l, i) => `<Relationship Id="rIdL${i + 1}" Type="${REL}/hyperlink" Target="${esc(l)}" TargetMode="External"/>`).join('')}</Relationships>`;
  const CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
  return zipSync(Object.fromEntries(Object.entries({
    '[Content_Types].xml': `${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${CT}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${CT}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${CT}.numbering+xml"/>${folio ? `<Override PartName="/word/footer1.xml" ContentType="${CT}.footer+xml"/>` : ''}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    '_rels/.rels': `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="${PKG}/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    'docProps/core.xml': `${HEAD}<cp:coreProperties xmlns:cp="${PKG}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(doc.name)}</dc:title><dc:creator>${esc(said(doc.header.name))}</dc:creator></cp:coreProperties>`,
    'word/document.xml': document, 'word/styles.xml': styles, 'word/numbering.xml': numbering, ...(folio && { 'word/footer1.xml': footer }), 'word/_rels/document.xml.rels': rels,
  }).map(([k, v]) => [k, strToU8(v)])));
}
