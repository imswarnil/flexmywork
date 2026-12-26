// The public page, its look: the person's choice (`page.design`, made by services/app/src/sitefile.mjs) turned into
// class names we know, and colours into numbers that can be read. Nothing from the page is ever put into a style
// sheet as it came: a name must be one of the lists here, and a colour is six hex digits, read as numbers and
// written again. The first half is plain functions, tested in test/design.test.mjs.
(function (root) {
  'use strict';

  /** The same list as STYLES in services/app/src/sitefile.mjs; a test keeps them equal. The first variation is the theme as it comes. */
  var STYLES = {
    paper: ['warm', 'sage', 'sky'], ink: ['ember', 'violet', 'forest'], mono: ['teal', 'blue', 'plum'], serif: ['claret', 'navy', 'moss'],
    bold: ['blue', 'tomato', 'pine'], grid: ['teal', 'peach', 'night'], side: ['violet', 'sand', 'navy'], poster: ['yellow', 'coral', 'mint'],
    brutal: ['sun', 'bubblegum', 'mint'], magazine: ['classic', 'sand', 'noir'], swiss: ['red', 'blue', 'black'], bento: ['candy', 'slate', 'clay'],
    terminal: ['green', 'amber', 'printout'], glass: ['dawn', 'mint', 'dusk'], studio: ['lime', 'copper', 'ice'], retro: ['desktop', 'plum', 'homepage'],
    newspaper: ['daily', 'salmon', 'evening'], play: ['crayon', 'sorbet', 'jungle'], atelier: ['ivory', 'olive', 'midnight'], gradient: ['sunset', 'ocean', 'grape'],
    blueprint: ['blue', 'white', 'carbon'], card: ['plain', 'blush', 'night'],
  };
  /** The first eight are in themes.css. Every other one is a file of its own, themes/<name>.css, asked for only by a page that wears it. */
  var FIRST = ['paper', 'ink', 'mono', 'serif', 'bold', 'grid', 'side', 'poster'];
  var FACES = ['grotesk', 'sans', 'space', 'serif', 'book', 'mono', 'plex', 'source', 'lora'];
  /** One word for each choice, and the start of its class name. */
  var ONE = { mode: [['light', 'dark'], 'm'], headings: [FACES, 'h'], text: [FACES, 'b'], size: [['small', 'large'], 'z'], corners: [['square', 'soft', 'round'], 'r'], space: [['tight', 'roomy'], 's'], width: [['narrow', 'normal', 'wide', 'full'], 'w'], menu: [['hide'], 'n'] };
  var TOP = { layout: ['left', 'centre', 'split', 'cover', 'compact'], picture: ['portrait', 'square', 'round', 'wide'] };
  var PART = { width: ['wide', 'full'], background: ['tint', 'card', 'accent', 'contrast'], title: ['side', 'above', 'centre', 'none'] };
  var COLUMNS = { about: 3, experience: 2, projects: 3, log: 3, skills: 3, education: 2 };
  /** What some themes do with the sections until the person says otherwise. */
  var OWN = {
    bento: { experience: { beside: true }, skills: { beside: true }, contact: { beside: true } },
    newspaper: { log: { columns: 3 }, skills: { columns: 2 }, education: { beside: true } },
    brutal: { log: { columns: 2 }, education: { beside: true } },
    studio: { education: { beside: true } }, swiss: { log: { columns: 3 } }, gradient: { log: { columns: 2 }, education: { beside: true } }, glass: { skills: { beside: true } }, blueprint: { log: { columns: 2 }, education: { beside: true } }, play: { log: { columns: 3 } },
  };
  var NAMED = { orange: '#c2410c', teal: '#0f766e', blue: '#2456c9', violet: '#6d3fc0', rose: '#b3264e', green: '#2f6f3a', gold: '#f2b705' };
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }

  // ---- Colours, as numbers ----
  function hex(v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : ''; }
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); }
  function write(c) { return '#' + c.map(function (n) { return ('0' + Math.max(0, Math.min(255, Math.round(n))).toString(16)).slice(-2); }).join(''); }
  function lum(h) { var c = rgb(h).map(function (v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  /** `part` of the first colour in the second. */
  function mix(a, b, part) { var x = rgb(a), y = rgb(b); return write(x.map(function (n, i) { return n * part + y[i] * (1 - part); })); }
  /** What is written on a colour: white when it reads, else nearly black, else black. */
  function onto(h) { return contrast('#ffffff', h) >= 4.5 ? '#ffffff' : contrast('#14161a', h) >= 4.5 ? '#14161a' : '#000000'; }
  /** The colour, moved towards black or white until it reads on every ground given. */
  function readable(h, grounds) {
    var ok = function (c) { return grounds.every(function (g) { return contrast(c, g) >= 4.5; }); }, end = lum(grounds[0]) > 0.18 ? '#000000' : '#ffffff';
    for (var i = 0; i <= 20; i++) { var c = mix(end, h, i / 20); if (ok(c)) return c; }
    return onto(grounds[0]);
  }
  /** Every colour of one side (light or dark) from the few a person chose. `base` is the theme's own side. */
  function side(base, own) {
    var out = {}, bg = own.background || base.bg, ground = !!own.background, ink = own.text || (contrast(base.ink, bg) >= 7 ? base.ink : onto(bg));
    if (!ground && !own.text && !own.accent) return out;
    ink = readable(ink, [bg]);
    var card = ground ? mix(ink, bg, 0.05) : base.card;
    // a section may stand on the accent mixed into the ground (.ws-ground-tint in layout.css): the words must read there too
    var tint = mix(own.accent || base.solid, bg, 0.11);
    // a ground of a middle colour leaves no room: there black or white only just reads, and cards and tints stay the ground itself
    var best = readable(ink, [bg, card, tint]);
    if ([bg, card, tint].some(function (g) { return contrast(best, g) < 4.5; })) { if (ground) card = bg; tint = bg; }
    out.tint = tint;
    if (ground || own.text) {
      ink = readable(ink, [bg, card, tint]);
      out.bg = bg; out.ink = ink; out.card = card;
      out.soft = readable(mix(ink, bg, 0.72), [bg, card, tint]);
      out.line = mix(ink, bg, 0.18);
    }
    var accent = own.accent || base.solid;
    out.accent = readable(own.accent || base.accent, [bg, card, tint]);
    out.solid = out.band = accent;
    out.on = out['band-on'] = onto(accent);
    return out;
  }
  var VARS = ['bg', 'ink', 'soft', 'line', 'card', 'accent', 'solid', 'on', 'band', 'band-on', 'tint'];
  /** One of the theme's colours as it stands in the style sheet: `#rrggbb`, or `light-dark(#rrggbb, #rrggbb)`. */
  function sides(words) { var m = /^\s*(?:light-dark\(\s*(#[0-9a-f]{6})\s*,\s*(#[0-9a-f]{6})\s*\)|(#[0-9a-f]{6}))\s*$/i.exec(words || ''); return m ? [(m[1] || m[3]).toLowerCase(), (m[2] || m[3]).toLowerCase()] : null; }
  /** The page's colours: `{ 'bg': 'light-dark(#…, #…)' }`. `theme(name)` gives the theme's own. `only` is 'light' or 'dark' when the page is always that. */
  function paint(design, theme, only) {
    var day = obj(design.colours), night = obj(design.dark), out = {};
    if (!Object.keys(day).length && !Object.keys(night).length) return out;
    // a page that is always dark takes the colours for the dark, and what is missing there from the others
    if (only === 'dark') { night = Object.assign({}, day, night); day = night; }
    if (only === 'light') night = day;
    var base = [{}, {}];
    VARS.forEach(function (v) { var s = sides(theme(v)) || sides(v === 'bg' || v === 'card' || v === 'on' ? '#ffffff' : '#14161a'); base[0][v] = s[0]; base[1][v] = s[1]; });
    base.forEach(function (b) { b.tint = mix(b.solid, b.bg, 0.11); });
    // an accent chosen for the light is used in the dark too, moved until it reads
    if (day.accent && !night.accent) night = Object.assign({ accent: contrast(day.accent, night.background || base[1].bg) >= 3 ? day.accent : readable(day.accent, [night.background || base[1].bg]) }, night);
    var a = side(base[0], day), b = side(base[1], night);
    VARS.forEach(function (v) { if (a[v] || b[v]) out[v] = 'light-dark(' + (a[v] || base[0][v]) + ', ' + (b[v] || base[1][v]) + ')'; });
    return out;
  }

  // ---- The choice, with only what we know in it ----
  function clean(value, theme, font, accent) {
    var d = obj(value), out = { variation: '', words: {}, top: {}, sections: {}, colours: {}, dark: {} };
    if (has(STYLES, theme) && STYLES[theme].indexOf(d.variation) > 0) out.variation = d.variation;
    Object.keys(ONE).forEach(function (k) { if (ONE[k][0].indexOf(d[k]) >= 0) out.words[k] = d[k]; });
    Object.keys(TOP).forEach(function (k) { var v = obj(d.top)[k]; if (TOP[k].indexOf(v) >= 0) out.top[k] = v; });
    ['colours', 'dark'].forEach(function (k) { ['accent', 'background', 'text'].forEach(function (c) { var h = hex(obj(d[k])[c]); if (h) out[k][c] = h; }); });
    var parts = obj(d.sections), chosen = false;
    ['about', 'experience', 'projects', 'log', 'skills', 'education', 'contact'].forEach(function (id) {
      var from = has(parts, id) ? obj(parts[id]) : {}, own = has(OWN, theme) && OWN[theme][id] || {}, s = {};
      Object.keys(PART).forEach(function (k) { if (PART[k].indexOf(from[k]) >= 0) { s[k] = from[k]; chosen = true; } });
      if (has(COLUMNS, id) && typeof from.columns === 'number' && from.columns >= 1 && from.columns <= COLUMNS[id] && from.columns % 1 === 0) { s.columns = from.columns; chosen = true; } else if (own.columns) s.columns = own.columns;
      if (typeof from.beside === 'boolean') { s.beside = from.beside; chosen = true; } else if (own.beside) s.beside = true;
      out.sections[id] = s;
    });
    out.isNew = FIRST.indexOf(theme) < 0;
    // the older font and colour names are classes made for the first eight themes; on the others they become the newer choices
    if (out.isNew || out.variation) {
      if (FACES.indexOf(font) >= 0) { out.words.headings = out.words.headings || font; out.words.text = out.words.text || font; }
      if (has(NAMED, accent) && !out.colours.accent) out.colours.accent = NAMED[accent];
    }
    /** The page is laid out in rows. The first eight themes keep the shape they always had until a section is changed. */
    out.rows = out.isNew || chosen;
    return out;
  }
  /** The classes of the body. */
  function classes(d) {
    var all = Object.keys(d.words).map(function (k) { return 'ws-' + ONE[k][1] + '-' + d.words[k]; });
    if (d.variation) all.push('ws-v-' + d.variation);
    return all.join(' ');
  }
  /** The style sheets this look needs beside the ones every page has. */
  function files(d, theme) {
    var out = [];
    if (d.isNew) out.push('themes/' + theme + '.css'); else if (d.variation) out.push('themes/more.css');
    if (d.rows || classes(d) || Object.keys(d.top).length) out.push('layout.css');
    return out;
  }
  /** The sections in rows: `[[['about'], ['experience']], …]`. Two at most stand side by side, and certificates stay with education. */
  function rows(ids, d) {
    var cells = [], out = [];
    ids.forEach(function (id) { if (id === 'certificates' && cells.length && cells[cells.length - 1][0] === 'education') cells[cells.length - 1].push(id); else cells.push([id]); });
    cells.forEach(function (cell) {
      var last = out[out.length - 1], look = d.sections[cell[0] === 'certificates' ? 'education' : cell[0]] || {};
      if (look.beside && last && last.length === 1) last.push(cell); else out.push([cell]);
    });
    return out;
  }

  root.FmwDesign = { STYLES: STYLES, NAMED: NAMED, FIRST: FIRST, clean: clean, classes: classes, files: files, rows: rows, paint: paint, contrast: contrast, readable: readable, side: side };
  if (typeof document === 'undefined') return;

  // The chosen colours go into one rule of a style sheet made here, one named colour at a time, so nothing is inline.
  var sheet = null;
  root.FmwDesign.apply = function (d) {
    var body = document.body, now = getComputedStyle(body), scheme = now.colorScheme, own = null;
    if (sheet) while (sheet.cssRules.length) sheet.deleteRule(0);
    body.classList.remove('ws-own');
    var made = paint(d, function (v) { return now.getPropertyValue('--ws-' + v); }, scheme === 'dark' || scheme === 'light' ? scheme : '');
    if (!Object.keys(made).length || !root.CSSStyleSheet || !document.adoptedStyleSheets) return;
    if (!sheet) { sheet = new CSSStyleSheet(); document.adoptedStyleSheets = [sheet]; }
    sheet.insertRule('.ws.ws-own {}');
    own = sheet.cssRules[0].style;
    Object.keys(made).forEach(function (v) { own.setProperty('--ws-' + v, made[v]); });
    body.classList.add('ws-own');
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
