// The public page at flexmywork.com/<handle>, first part: the API's answer made into the page to draw. Plain
// functions with nothing of a browser in them, tested in test/p.test.mjs. Every text comes out as a plain
// string, a link only when it is a web address (and always https), a picture only when it is one of ours.
(function (root) {
  'use strict';

  var VERSION = '8';   // the ?v= of every file of the page; change it here, in index.html and in preview.html
  var HOME = 'https://flexmywork.com';
  var D = root.FmwDesign, THEMES = Object.keys(D.STYLES);   // design.js comes first
  var FONTS = ['theme', 'grotesk', 'sans', 'space', 'serif', 'book', 'mono'];
  var ACCENTS = ['theme', 'orange', 'teal', 'blue', 'violet', 'rose', 'green', 'gold'];
  var ORDER = ['about', 'experience', 'projects', 'log', 'skills', 'education', 'contact'];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var KINDS = { worked: 'Worked', learned: 'Learned', challenge: 'Challenge', shipped: 'Worked', helped: 'Worked' };
  var STATUS = { idea: 'An idea', building: 'Being built', shipped: 'Shipped', paused: 'Paused' };
  var WORD = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
  var OURS = /^\/p\/media\/[0-9a-f]{16}\/[0-9a-f]{24}\.(png|jpg|webp|gif|pdf)$/;

  function text(value, max) { return typeof value === 'string' ? value.trim().slice(0, max || 4000) : ''; }
  function list(value, max) { return Array.isArray(value) ? value.slice(0, max) : []; }
  function texts(value, max, each) { return list(value, max).map(function (v) { return text(v, each || 80); }).filter(Boolean); }
  function obj(value) { return value && typeof value === 'object' ? value : {}; }
  function one(value, from) { return from.indexOf(value) >= 0 ? value : from[0]; }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function decode(raw) { try { return decodeURIComponent(raw).trim().toLowerCase(); } catch (e) { return ''; } }
  function slugOf(words) { return words.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, ''); }

  /** The handle in an address: `/<handle>`, the older `/p/<handle>`, or `/p/?h=` for trying things out. "" when there is none. */
  function handleFrom(pathname, search) {
    var parts = String(pathname || '').split('/').filter(Boolean), raw = '', m;
    if (parts[0] === 'p') {
      if (parts.length > 3) return '';
      if (parts[1] && parts[1].indexOf('.') < 0) raw = parts[1];
      else { m = /[?&]h=([^&#]*)/.exec(String(search || '')); raw = m ? m[1] : ''; }
    } else if (parts.length === 1) raw = parts[0];
    raw = decode(raw);
    return raw.length >= 3 && raw.length <= 30 && WORD.test(raw) && raw.indexOf('--') < 0 ? raw : '';
  }
  /** What the part after the # asks for: a window (`project-…`, `job-…`, `certificate-…`), the chat (`ask`, `write`), or "". */
  function keyFrom(hash) {
    var raw = decode(String(hash || '').replace(/^#/, ''));
    return raw.length <= 90 && (/^(project|job|certificate)-[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(raw) || raw === 'ask' || raw === 'write') ? raw : '';
  }
  /** The private link to a talk ends in `#talk=<secret>`. */
  function talkFrom(hash) { var m = /^#talk=([A-Za-z0-9_-]{43})$/.exec(String(hash || '')); return m ? m[1] : ''; }

  /** A link as `{ href, label }`, or null. A real host, no name or password in it, and always https. */
  function safeLink(value) {
    var raw = text(value, 500);
    if (!raw || /[\s<>"'`\\]/.test(raw)) return null;
    if (!/^https?:\/\//i.test(raw)) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^[\w-]+(\.[\w-]+)+:\d+(\/|$)/.test(raw)) return null; // mailto:, javascript: and the like
      if (!/^[\w-]+(\.[\w-]+)+([:/?#]|$)/.test(raw)) return null;
      raw = 'https://' + raw;
    }
    var url;
    try { url = new URL(raw.replace(/^http:/i, 'https:')); } catch (e) { return null; }
    if (url.protocol !== 'https:' || url.username || url.password || url.hostname.indexOf('.') < 0) return null;
    var label = (url.host + url.pathname + url.search).replace(/^www\./, '').replace(/\/$/, '');
    return { href: url.href, label: label.length > 60 ? label.slice(0, 57) + '...' : label };
  }
  function links(value, max, names) {
    var seen = {};
    return list(value, max).map(function (v, i) {
      var l = safeLink(v), name = text(list(names, max)[i], 60);
      return l && name ? { href: l.href, label: name } : l;
    }).filter(function (l) {
      if (!l || seen[l.href]) return false;
      seen[l.href] = true;
      return true;
    });
  }
  /** A picture (or the resume) from our own public folder. In the app's preview also the person's own private file. */
  function media(value, preview, kind) {
    // the drawn pictures of the made-up person are SVG: only in the app's preview, and only ever as an <img>, where nothing in one can run
    var raw = text(value, 3000), pdf = /\.pdf$/.test(raw.split('?')[0]);
    if ((kind === 'pdf') !== pdf && OURS.test(raw)) return '';
    if (OURS.test(raw)) return raw;
    return preview && (/^https:\/\/[a-z0-9.-]+\.s3\.ap-south-1\.amazonaws\.com\//.test(raw) || /^blob:/.test(raw) || /^data:image\/(png|jpeg|webp|gif);base64,/.test(raw) || /^data:image\/svg\+xml[;,]/.test(raw) || /^\/[\w-][\w./-]*$/.test(raw)) ? raw : '';
  }

  /** "2024-03" or "2024" as "2024". Anything else as it came. */
  function year(value) {
    var m = /^(\d{4})(-\d{2}){0,2}$/.exec(text(value, 20));
    return m ? m[1] : text(value, 20);
  }
  /** "2024-03" as "Mar 2024", "2024" as it is. */
  function month(value) {
    var raw = text(value, 20), m = /^(\d{4})-(\d{2})(-\d{2})?$/.exec(raw);
    return m && +m[2] >= 1 && +m[2] <= 12 ? MONTHS[+m[2] - 1] + ' ' + m[1] : raw;
  }
  function span(a, b) { return !a ? '' : !b ? a + ' to now' : a === b ? a : a + ' to ' + b; }
  /** "2021 to 2024", "2021 to now", or "" when there is no start. */
  function when(start, end) { return span(year(start), year(end)); }
  /** The same with months, for the windows. */
  function between(start, end) { return span(month(start), month(end)); }
  /** "2026-03-03" as "3 Mar 2026". Anything else as it came. */
  function day(value) {
    var raw = text(value, 20), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31) return raw;
    return +m[3] + ' ' + MONTHS[+m[2] - 1] + ' ' + m[1];
  }
  /** The date for a `<time>`: the same day when it is a real one, else "". */
  function machineDay(value) { var raw = text(value, 20); return day(raw) === raw ? '' : raw; }
  function firstName(name) { return text(name).split(/\s+/)[0] || 'this person'; }

  /** A project as it is drawn. It opens as a window (`key`) only when the API gave it a slug. */
  function project(p, preview, at) {
    p = obj(p);
    var out = { name: text(p.name, 200), about: text(p.about), tech: texts(p.tech, 30), links: links(p.links, 10, p.linkNames) };
    var slug = decode(text(p.slug, 70));
    if (!slug || !WORD.test(slug)) return out;
    var done = p.start && !p.end && p.status === 'shipped';
    out.key = 'project-' + slug;
    out.at = at || '';
    out.role = text(p.role, 200);
    out.summary = text(p.summary, 600);
    out.highlights = texts(p.highlights, 20, 600);
    out.outcome = text(p.outcome);
    out.problem = text(p.problem);
    out.features = texts(p.features, 20, 400);
    // the picture beside each line of what it does, in the same order; '' for none
    out.featureShots = list(p.featureShots, 20).map(function (s) { return media(s, preview); });
    out.results = list(p.results, 6).map(function (r) {
      r = obj(r);
      return { label: text(r.label), value: text(r.value) || text(r.after), before: text(r.value) ? '' : text(r.before), how: text(r.how) };
    }).filter(function (r) { return r.label && r.value; });
    out.learned = text(p.learned);
    out.when = done ? year(p.start) : when(p.start, p.end);
    out.dates = done ? month(p.start) : between(p.start, p.end);
    out.status = has(STATUS, p.status) ? STATUS[p.status] : '';
    out.team = typeof p.teamSize === 'number' && p.teamSize > 0 && p.teamSize < 10000 ? (p.teamSize === 1 ? 'One person' : p.teamSize + ' people') : '';
    out.cover = media(p.cover, preview);
    // the cover first, then the rest, each once
    var images = list(p.images, 24).map(function (i) { i = obj(i); return { src: media(i.src, preview), caption: text(i.caption, 300), alt: text(i.alt, 200) }; }).filter(function (i) { return i.src; });
    var first = images.filter(function (i) { return i.src === out.cover; })[0] || (out.cover ? { src: out.cover, caption: '', alt: '' } : null);
    out.coverAlt = first ? first.alt : '';
    out.images = (first ? [first] : []).concat(images.filter(function (i) { return i !== first; }));
    return out;
  }
  function named(p) { return !!(p.name || p.about); }
  /** Gives each of a list its own address: `job-engineer-northwind`, and `-2` for a second one of the same name. */
  function keyed(kind, items, words) {
    var used = {};
    items.forEach(function (i) {
      var base = kind + '-' + (slugOf(words(i)) || 'one'), key = base, n = 2;
      while (used[key]) { key = base + '-' + n; n += 1; }
      used[key] = true;
      i.key = key;
    });
    return items;
  }

  /** The API's answer as the page to draw: only the parts we know. */
  function toModel(page, preview) {
    page = obj(page);
    preview = preview === true;
    var model = {
      theme: one(page.theme, THEMES), font: one(page.font, FONTS), accent: one(page.accent, ACCENTS),
      find: page.find === true && !preview,
      name: text(page.name, 200), headline: text(page.headline, 300), place: text(page.place, 200),
      photo: media(page.photo, preview), photoAlt: text(page.photoAlt, 200), top: media(page.top, preview), topAlt: text(page.topAlt, 200), resume: media(page.resume, preview, 'pdf'),
      open: page.open && typeof page.open === 'object' ? { looking: text(page.open.looking, 600) } : null,
      contact: page.contact === true,
      about: text(page.about, 6000),
      links: links(page.links, 20),
      experience: keyed('job', list(page.experience, 50).map(function (j) {
        j = obj(j);
        var role = text(j.role, 200), company = text(j.company, 200);
        return { title: role || company, company: role ? company : '', industry: text(j.industry, 200), place: text(j.place, 200), when: when(j.start, j.end), dates: between(j.start, j.end),
          projects: list(j.projects, 50).map(function (p) { return project(p, preview, company); }).filter(named) };
      }).filter(function (j) { return j.title || j.projects.length; }), function (j) { return j.title + ' ' + j.company; }),
      projects: list(page.projects, 100).map(function (p) { return project(p, preview); }).filter(named),
      skills: list(page.skills, 200).map(function (k) { k = obj(k); return { name: text(k.name, 80), level: text(k.level, 40) }; }).filter(function (k) { return k.name; }),
      entries: list(page.entries, 30).map(function (e) {
        e = obj(e);
        var kind = text(e.kind, 40);
        return { date: day(e.date), machineDate: machineDay(e.date), text: text(e.text), kind: has(KINDS, kind) ? KINDS[kind] : kind, project: text(e.project, 200), tags: texts(e.tags, 4, 40) };
      }).filter(function (e) { return e.text; }),
      education: list(page.education, 20).map(function (e) { e = obj(e); return { title: text(e.degree, 200) || text(e.school, 200), at: text(e.degree, 200) ? text(e.school, 200) : '', when: when(e.start, e.end || e.start) }; }).filter(function (e) { return e.title; }),
      certificates: keyed('certificate', list(page.certificates, 20).map(function (c) { c = obj(c); return { title: text(c.name, 200), when: year(c.date), date: day(c.date) }; }).filter(function (c) { return c.title; }), function (c) { return c.title; }),
    };
    model.design = D.clean(page.design, model.theme, model.font, model.accent);
    // Every project with a window is a card, the ones from a job too: they are the proudest part.
    var fromJobs = [];
    model.experience.forEach(function (j) { j.projects.forEach(function (p) { if (p.key) fromJobs.push(p); }); });
    model.cards = fromJobs.concat(model.projects);
    model.title = model.name ? (model.headline ? model.name + ' · ' + model.headline : model.name) : 'Flexmywork';
    model.description = ([model.name, model.headline].filter(Boolean).join('. ') || 'A page made from a real work log') + '. Made from a real work log, with Flexmywork.';
    var parts = { about: model.about ? 'About' : '', experience: model.experience.length ? 'Work' : '', projects: model.cards.length ? 'Projects' : '', log: model.entries.length ? 'Recent' : '', skills: model.skills.length ? 'Skills' : '',
      education: model.education.length ? 'Education' : '', certificates: model.certificates.length ? 'Certificates' : '', contact: model.contact ? 'Contact' : '' };
    var order = list(page.order, 20).concat(ORDER).filter(function (k, i, all) { return ORDER.indexOf(k) >= 0 && all.indexOf(k) === i; });
    order.splice(order.indexOf('education') + 1, 0, 'certificates');   // the person orders the two as one
    model.nav = order.filter(function (k) { return parts[k]; }).map(function (k) { return { id: k, label: parts[k] }; });
    model.rows = D.rows(model.nav.map(function (n) { return n.id; }), model.design);
    return model;
  }
  /** What a key opens on this page: its kind, the ones beside it, and where it stands among them. Null for nothing. */
  function find(model, key) {
    var kind = String(key || '').split('-')[0], from = { project: model.cards, job: model.experience, certificate: model.certificates };
    if (!has(from, kind)) return null;
    var all = from[kind].filter(function (i) { return i.key; });
    for (var i = 0; i < all.length; i++) if (all[i].key === key) return { kind: kind, all: all, at: i, item: all[i] };
    return null;
  }

  /** What to say for an answer that is not a page. */
  function sayFor(status, handle) {
    if (status !== 400) return { title: 'This page did not load.', text: 'Try again in a minute.', again: true };
    return { title: 'There is no page here.', text: (handle ? 'Nobody has published a page at flexmywork.com/' + handle + '. ' : '') + 'Check the spelling, or ask the person who gave you the address.', again: false };
  }

  root.FmwPage = { handleFrom: handleFrom, keyFrom: keyFrom, talkFrom: talkFrom, safeLink: safeLink, media: media, when: when, between: between, day: day, firstName: firstName, toModel: toModel, find: find, sayFor: sayFor, text: text, obj: obj,
    THEMES: THEMES, FONTS: FONTS, ACCENTS: ACCENTS, VERSION: VERSION, HOME: HOME };
})(typeof globalThis !== 'undefined' ? globalThis : this);
