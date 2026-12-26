// The public page at /p/<handle>, and the page of one project at /p/<handle>/<project>. It asks the app API
// for the one page a person chose to publish (`GET /api/public?handle=`, "Website" in services/app/API.md)
// and draws it in the look they picked. Every text is set as text, never as markup. A link is used only when
// it is a plain web address, a picture only when it is one of ours. Nothing is kept in the browser, and
// nothing is asked of any other site. The chat is a file of its own (chat.js), loaded only when the person
// switched it on; the page works without it.
// In the app, the Website tab shows this same file in a frame (`#preview`) and hands it the page to draw.
// The first half is plain functions with no page in them, so they can be tested (test/p.test.mjs).
(function (root) {
  'use strict';

  var VERSION = '3';   // the ?v= of the files this one loads; change it together with index.html
  var THEMES = ['paper', 'ink', 'mono', 'serif', 'bold', 'grid', 'side', 'poster'];
  var FONTS = ['theme', 'grotesk', 'sans', 'space', 'serif', 'book', 'mono'];
  var ACCENTS = ['theme', 'orange', 'teal', 'blue', 'violet', 'rose', 'green', 'gold'];
  var ORDER = ['about', 'experience', 'projects', 'log', 'skills', 'education', 'contact'];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var KINDS = { shipped: 'Shipped', learned: 'Learned', helped: 'Helped' };
  var STATUS = { idea: 'An idea', building: 'Being built', shipped: 'Shipped', paused: 'Paused' };
  var HANDLE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
  var OURS = /^\/p\/media\/[0-9a-f]{16}\/[0-9a-f]{24}\.(png|jpg|webp|gif|pdf)$/;

  function text(value, max) {
    return typeof value === 'string' ? value.trim().slice(0, max || 4000) : '';
  }
  function list(value, max) {
    return Array.isArray(value) ? value.slice(0, max) : [];
  }
  function texts(value, max, each) {
    return list(value, max).map(function (v) { return text(v, each || 80); }).filter(Boolean);
  }
  function obj(value) { return value && typeof value === 'object' ? value : {}; }
  function one(value, from) { return from.indexOf(value) >= 0 ? value : from[0]; }

  function decode(raw) { try { return decodeURIComponent(raw).trim().toLowerCase(); } catch (e) { return ''; } }
  function query(search, name) { var m = new RegExp('[?&]' + name + '=([^&#]*)').exec(String(search || '')); return m ? m[1] : ''; }

  /** The handle in an address: `/p/<handle>` first, then `?h=`. "" when there is none or it cannot be one. */
  function handleFrom(pathname, search) {
    var parts = String(pathname || '').split('/').filter(Boolean);
    if (parts[0] === 'p' && parts.length > 3) return ''; // /p/<handle>/<project>/more is nobody's page
    var raw = parts[0] === 'p' && parts[1] && parts[1].indexOf('.') < 0 ? parts[1] : '';
    raw = decode(raw || query(search, 'h'));
    return raw.length >= 3 && raw.length <= 30 && HANDLE.test(raw) && raw.indexOf('--') < 0 ? raw : '';
  }
  /** The project in an address: `/p/<handle>/<project>`, then `?project=`. "" for the page itself. */
  function projectFrom(pathname, search) {
    var parts = String(pathname || '').split('/').filter(Boolean);
    var raw = decode(parts[0] === 'p' && parts[2] ? parts[2] : query(search, 'project'));
    return raw.length <= 70 && HANDLE.test(raw) ? raw : '';
  }

  /** A link as `{ href, label }`, or null. Only http and https, a real host, and no name or password in it. */
  function safeLink(value) {
    var raw = text(value, 500);
    if (!raw || /[\s<>"'`\\]/.test(raw)) return null;
    if (!/^https?:\/\//i.test(raw)) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^[\w-]+(\.[\w-]+)+:\d+(\/|$)/.test(raw)) return null; // mailto:, javascript: and the like
      if (!/^[\w-]+(\.[\w-]+)+([:/?#]|$)/.test(raw)) return null;
      raw = 'https://' + raw;
    }
    var url;
    try { url = new URL(raw); } catch (e) { return null; }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password || url.hostname.indexOf('.') < 0) return null;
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
    var raw = text(value, 3000), pdf = /\.pdf$/.test(raw.split('?')[0]);
    if ((kind === 'pdf') !== pdf && OURS.test(raw)) return '';
    if (OURS.test(raw)) return raw;
    return preview && (/^https:\/\/[a-z0-9.-]+\.s3\.ap-south-1\.amazonaws\.com\//.test(raw) || /^blob:/.test(raw) || /^data:image\/(png|jpeg|webp|gif);base64,/.test(raw) || /^\/[\w-][\w./-]*$/.test(raw)) ? raw : '';
  }

  /** "2024-03" or "2024" as "2024". Anything else as it came. */
  function year(value) {
    var m = /^(\d{4})(-\d{2}){0,2}$/.exec(text(value, 20));
    return m ? m[1] : text(value, 20);
  }
  /** "2021 to 2024", "2021 to now", or "" when there is no start. */
  function when(start, end) {
    var a = year(start), b = year(end);
    if (!a) return '';
    if (!b) return a + ' to now';
    return a === b ? a : a + ' to ' + b;
  }
  /** "2026-03-03" as "3 Mar 2026". Anything else as it came. */
  function day(value) {
    var raw = text(value, 20), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31) return raw;
    return +m[3] + ' ' + MONTHS[+m[2] - 1] + ' ' + m[1];
  }
  /** The date for a `<time>`: the same day when it is a real one, else "". */
  function machineDay(value) {
    var raw = text(value, 20);
    return day(raw) === raw ? '' : raw;
  }
  function firstName(name) { return text(name).split(/\s+/)[0] || 'this person'; }

  /** A project as it is drawn. The parts of a project page (`slug` and on) are there only when it has one. */
  function project(p, preview, at) {
    p = obj(p);
    var out = { name: text(p.name, 200), about: text(p.about), tech: texts(p.tech, 30), links: links(p.links, 10, p.linkNames) };
    var slug = decode(text(p.slug, 70));
    if (!slug || !HANDLE.test(slug)) return out;
    out.slug = slug;
    out.at = at || '';
    out.role = text(p.role, 200);
    out.summary = text(p.summary, 600);
    out.highlights = texts(p.highlights, 20, 600);
    out.outcome = text(p.outcome);
    out.when = p.start && !p.end && p.status === 'shipped' ? year(p.start) : when(p.start, p.end);
    out.status = Object.prototype.hasOwnProperty.call(STATUS, p.status) ? STATUS[p.status] : '';
    out.team = typeof p.teamSize === 'number' && p.teamSize > 0 && p.teamSize < 10000 ? (p.teamSize === 1 ? 'One person' : p.teamSize + ' people') : '';
    out.cover = media(p.cover, preview);
    out.images = list(p.images, 24).map(function (i) { i = obj(i); return { src: media(i.src, preview), caption: text(i.caption, 300) }; }).filter(function (i) { return i.src; });
    return out;
  }
  function named(p) { return !!(p.name || p.about); }

  /** The API's answer as the page to draw: only the parts we know, every text a plain string, every link checked. */
  function toModel(page, preview) {
    page = obj(page);
    preview = preview === true;
    var open = page.open && typeof page.open === 'object' ? { looking: text(page.open.looking, 600) } : null;
    var model = {
      theme: one(page.theme, THEMES), font: one(page.font, FONTS), accent: one(page.accent, ACCENTS),
      order: list(page.order, 20).concat(ORDER).filter(function (k, i, all) { return ORDER.indexOf(k) >= 0 && all.indexOf(k) === i; }),
      find: page.find === true && !preview,
      name: text(page.name, 200),
      headline: text(page.headline, 300),
      place: text(page.place, 200),
      photo: media(page.photo, preview),
      resume: media(page.resume, preview, 'pdf'),
      open: open,
      contact: page.contact === true,
      about: text(page.about, 6000),
      links: links(page.links, 20),
      experience: list(page.experience, 50).map(function (j) {
        j = obj(j);
        return {
          title: [text(j.role, 200), text(j.company, 200)].filter(Boolean).join(', '),
          meta: [text(j.industry, 200), text(j.place, 200)].filter(Boolean).join(' · '),
          when: when(j.start, j.end),
          projects: list(j.projects, 50).map(function (p) { return project(p, preview, text(j.company, 200)); }).filter(named),
        };
      }).filter(function (j) { return j.title || j.projects.length; }),
      projects: list(page.projects, 100).map(function (p) { return project(p, preview); }).filter(named),
      skills: list(page.skills, 200).map(function (k) {
        k = obj(k);
        return { name: text(k.name, 80), level: text(k.level, 40) };
      }).filter(function (k) { return k.name; }),
      entries: list(page.entries, 30).map(function (e) {
        e = obj(e);
        var kind = text(e.kind, 40);
        return { date: day(e.date), machineDate: machineDay(e.date), text: text(e.text), kind: Object.prototype.hasOwnProperty.call(KINDS, kind) ? KINDS[kind] : kind, project: text(e.project, 200), tags: texts(e.tags, 4, 40) };
      }).filter(function (e) { return e.text; }),
      education: list(page.education, 20).map(function (e) { e = obj(e); return { title: text(e.degree, 200) || text(e.school, 200), at: text(e.degree, 200) ? text(e.school, 200) : '', when: when(e.start, e.end || e.start) }; }).filter(function (e) { return e.title; }),
      certificates: list(page.certificates, 20).map(function (c) { c = obj(c); return { title: text(c.name, 200), at: '', when: year(c.date) }; }).filter(function (c) { return c.title; }),
    };
    // Every project with a page of its own is a card, the ones from a job too: they are the proudest part.
    var fromJobs = [];
    model.experience.forEach(function (j) { j.projects.forEach(function (p) { if (p.slug) fromJobs.push(p); }); });
    model.cards = fromJobs.concat(model.projects);
    model.title = model.name ? (model.headline ? model.name + ' · ' + model.headline : model.name) : 'Flexmywork';
    model.description = ([model.name, model.headline].filter(Boolean).join('. ') || 'A page made from a real work log') + '. Made from a real work log, with Flexmywork.';
    var has = { about: model.about ? 'About' : '', experience: model.experience.length ? 'Work' : '', projects: model.cards.length ? 'Projects' : '', log: model.entries.length ? 'Recent' : '', skills: model.skills.length ? 'Skills' : '',
      education: model.education.length + model.certificates.length ? 'Education' : '', contact: model.contact ? 'Contact' : '' };
    model.sections = model.order.filter(function (k) { return has[k]; });
    model.nav = model.sections.filter(function (k) { return k !== 'about'; }).map(function (k) { return { id: k, label: has[k] }; });
    return model;
  }
  /** The project a slug names on this page, or null. */
  function caseOf(model, slug) {
    for (var i = 0; i < model.cards.length; i++) if (slug && model.cards[i].slug === slug) return model.cards[i];
    return null;
  }

  /** What to say for an answer that is not a page. */
  function sayFor(status) {
    return status === 400 ? 'There is no page here.' : 'Try again in a minute.';
  }

  root.FmwPage = { handleFrom: handleFrom, projectFrom: projectFrom, safeLink: safeLink, media: media, when: when, day: day, firstName: firstName, toModel: toModel, caseOf: caseOf, sayFor: sayFor, THEMES: THEMES, VERSION: VERSION };
  if (typeof document === 'undefined') return;

  // ---- The page itself ----
  var doc = document;
  var here = { handle: '', model: null, chat: null, preview: false, slug: '' };

  /** One element. `words` is always set as text. */
  function el(tag, cls, words) {
    var node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (words != null && words !== '') node.textContent = words;
    for (var i = 3; i < arguments.length; i++) if (arguments[i]) node.appendChild(arguments[i]);
    return node;
  }
  function anchor(link, cls) {
    var a = el('a', cls, link.label);
    a.href = link.href;
    a.rel = 'noopener noreferrer nofollow';
    if (here.preview) a.target = '_blank';
    return a;
  }
  function picture(src, words, cls, eager) {
    var img = el('img', cls);
    img.alt = words;
    img.decoding = 'async';
    if (!eager) img.loading = 'lazy';
    img.src = src;
    return img;
  }
  function pathOf(slug) { return '/p/' + here.handle + (slug ? '/' + slug : ''); }
  /** Goes to a project's page, or back to the whole page, without loading anything again. */
  function visit(slug, back) {
    if (!back && !here.preview) history.pushState(null, '', pathOf(slug));
    here.slug = slug;
    drawAll();
    launcher();
    var top = doc.getElementById('top');
    window.scrollTo(0, 0);
    if (top) top.focus({ preventScroll: true });
  }
  function caseLink(p, cls, words) {
    var a = el('a', cls, words);
    a.href = here.preview ? '#' : pathOf(p.slug);
    a.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      visit(p.slug);
    });
    return a;
  }
  function section(id, title, body) {
    var sec = el('section', 'ws-sec ws-sec-' + id);
    var h = el('h2', '', title);
    sec.id = id;
    h.id = id + '-title';
    sec.setAttribute('aria-labelledby', h.id);
    sec.appendChild(h);
    sec.appendChild(el('div', 'ws-sec-body', '', body));
    return sec;
  }
  function techList(tech) {
    var ul = el('ul', 'ws-tech');
    ul.setAttribute('aria-label', 'Built with');
    tech.forEach(function (t) { ul.appendChild(el('li', '', t)); });
    return ul;
  }
  /** The cover: the picture they picked, or the name set large, so a card is never bare. */
  function cover(p, i, eager) {
    var box = el('div', 'ws-cover ws-cover-' + (i % 4));
    if (p.cover) box.appendChild(picture(p.cover, '', '', eager));
    else box.appendChild(el('span', '', p.name.split(/\s+/).slice(0, 2).join(' ')));
    box.setAttribute('aria-hidden', 'true');
    return box;
  }
  function projectItem(p, card, i) {
    var li = el('li', card ? 'ws-card' + (p.slug ? ' ws-case' : '') : '');
    if (p.slug && !card) {   // under a job: its name, one line, and the way to its page
      li.appendChild(el('h3', '', '', caseLink(p, '', p.name)));
      if (p.summary || p.about) li.appendChild(el('p', '', p.summary || p.about));
      return li;
    }
    if (p.slug) {
      li.appendChild(cover(p, i));
      li.appendChild(el('h3', '', '', caseLink(p, 'ws-over', p.name)));
      var small = [p.at, p.when].filter(Boolean).join(' · ');
      if (small) li.appendChild(el('p', 'ws-card-meta', small));
      if (p.summary || p.about) li.appendChild(el('p', '', p.summary || p.about));
      if (p.tech.length) li.appendChild(techList(p.tech.slice(0, 5)));
      return li;
    }
    if (p.name) li.appendChild(el('h3', '', p.name));
    if (p.about) li.appendChild(el('p', '', p.about));
    if (p.tech.length) li.appendChild(techList(p.tech));
    if (p.links.length) {
      var row = el('p', 'ws-plinks');
      p.links.forEach(function (l) { row.appendChild(anchor(l, 'ws-link')); });
      li.appendChild(row);
    }
    return li;
  }
  /** A button that opens the chat, when the person switched that part on. */
  function chatButton(what, words, cls, about) {
    var on = here.chat && here.chat[what === 'ask' ? 'ask' : 'write'] === true;
    if (!on) return null;
    var b = el('button', cls, words);
    b.type = 'button';
    b.addEventListener('click', function () { withChat(function (c) { c.open(what, about || ''); }); });
    return b;
  }
  function resumeLink(model, cls) {
    if (!model.resume) return null;
    var a = el('a', cls, 'Resume (PDF)');
    a.href = model.resume;
    a.setAttribute('download', '');
    return a;
  }
  function linkList(model, cls) {
    if (!model.links.length) return null;
    var ul = el('ul', cls);
    ul.setAttribute('aria-label', 'Links');
    model.links.forEach(function (l) { ul.appendChild(el('li', '', '', anchor(l))); });
    return ul;
  }

  function topBar(model, inCase) {
    var name;
    if (inCase) {
      name = el('a', 'ws-home', model.name);
      name.href = here.preview ? '#' : pathOf('');
      name.addEventListener('click', function (e) { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); visit(''); });
    } else name = el('b', '', model.name);
    var nav = el('nav', 'ws-wrap ws-nav', '', name);
    nav.setAttribute('aria-label', 'On this page');
    if (!inCase && model.nav.length) {
      var jumps = el('ul');
      model.nav.forEach(function (n) {
        var a = el('a', '', n.label);
        a.href = '#' + n.id;
        jumps.appendChild(el('li', '', '', a));
      });
      nav.appendChild(jumps);
    }
    return nav;
  }
  function actions(model, about) {
    var row = el('div', 'ws-actions');
    [chatButton('ask', about ? 'Ask about this project' : 'Ask about ' + firstName(model.name), 'ws-btn ws-btn-main', about),
      chatButton('write', 'Write to ' + firstName(model.name), 'ws-btn'), about ? null : resumeLink(model, 'ws-btn')].forEach(function (b) { if (b) row.appendChild(b); });
    return row.childNodes.length ? row : null;
  }
  function hero(model) {
    var words = el('div', 'ws-hero-words');
    if (model.place) words.appendChild(el('p', 'ws-kicker', model.place));
    var h1 = el('h1', '', model.name);
    h1.id = 'top';
    h1.tabIndex = -1;
    words.appendChild(h1);
    if (model.headline) words.appendChild(el('p', 'ws-lead', model.headline));
    if (model.open) {
      var open = el('div', 'ws-open', '', el('b', '', 'Open to work'));
      if (model.open.looking) open.appendChild(el('p', '', model.open.looking));
      words.appendChild(open);
    }
    var row = actions(model);
    if (row) words.appendChild(row);
    var ul = linkList(model, 'ws-links');
    if (ul) words.appendChild(ul);
    var head = el('header', 'ws-wrap ws-hero' + (model.photo ? ' ws-with-photo' : ''), '', words);
    if (model.photo) head.appendChild(picture(model.photo, model.name, 'ws-photo', true));
    return head;
  }
  var DRAW = {
    about: function (m) { return section('about', 'About', el('p', 'ws-about', m.about)); },
    experience: function (m) {
      var jobs = doc.createDocumentFragment();
      m.experience.forEach(function (j) {
        var art = el('article', 'ws-job');
        if (j.when) art.appendChild(el('span', 'ws-when', j.when));
        if (j.title) art.appendChild(el('h3', '', j.title));
        if (j.meta) art.appendChild(el('p', 'ws-meta', j.meta));
        if (j.projects.length) {
          var under = el('ul', 'ws-under');
          j.projects.forEach(function (p) { under.appendChild(projectItem(p, false)); });
          art.appendChild(under);
        }
        jobs.appendChild(art);
      });
      return section('experience', 'Work', jobs);
    },
    projects: function (m) {
      var cards = el('ul', 'ws-cards');
      m.cards.forEach(function (p, i) { cards.appendChild(projectItem(p, true, i)); });
      return section('projects', 'Projects', cards);
    },
    skills: function (m) {
      var skills = el('ul', 'ws-skills');
      m.skills.forEach(function (k) {
        var li = el('li', '', k.name);
        if (k.level) { li.appendChild(doc.createTextNode(' ')); li.appendChild(el('small', '', k.level)); }
        skills.appendChild(li);
      });
      return section('skills', 'Skills', skills);
    },
    log: function (m) {
      var log = el('ul', 'ws-log');
      m.entries.forEach(function (e) {
        var time = el('time', '', e.date);
        if (e.machineDate) time.setAttribute('datetime', e.machineDate);
        var small = el('small');
        if (e.kind) small.appendChild(el('b', '', e.kind));
        if (e.project) small.appendChild(el('span', '', e.project));
        e.tags.forEach(function (t) { small.appendChild(el('span', '', '#' + t)); });
        log.appendChild(el('li', '', '', time, el('div', '', '', el('p', '', e.text), small.childNodes.length ? small : null)));
      });
      return section('log', 'Recent work', log);
    },
    education: function (m) {
      var ul = el('ul', 'ws-edu');
      m.education.concat(m.certificates).forEach(function (e) {
        var li = el('li', '', '', el('h3', '', e.title));
        var small = [e.at, e.when].filter(Boolean).join(' · ');
        if (small) li.appendChild(el('p', 'ws-meta', small));
        ul.appendChild(li);
      });
      return section('education', !m.certificates.length ? 'Education' : m.education.length ? 'Education and certificates' : 'Certificates', ul);
    },
    contact: function (m) {
      var body = doc.createDocumentFragment(), who = firstName(m.name);
      var write = chatButton('write', 'Write to ' + who, 'ws-btn ws-btn-main');
      body.appendChild(el('p', 'ws-say', write ? 'Have a role, a project or a question? Write here, and ' + who + ' answers here too.' : 'Have a role, a project or a question?'));
      var row = el('div', 'ws-actions');
      [write, resumeLink(m, 'ws-btn')].forEach(function (b) { if (b) row.appendChild(b); });
      if (row.childNodes.length) body.appendChild(row);
      var ul = linkList(m, 'ws-links');
      if (ul) body.appendChild(ul);
      return section('contact', 'Get in touch', body);
    },
  };
  function foot(model) {
    var made = el('a', '', 'Flexmywork');
    made.href = 'https://flexmywork.com';
    made.rel = 'noopener';
    var credit = el('span', '', 'Made from a real work log, with ');
    credit.appendChild(made);
    credit.appendChild(doc.createTextNode('.'));
    var report = el('a', '', 'Report this page');
    report.href = 'https://flexmywork.com/contact';
    report.rel = 'noopener';
    return el('div', 'ws-wrap ws-foot-wrap', '', el('footer', 'ws-foot', '', el('span', '', model.name), credit, report));
  }

  function draw(model) {
    var main = el('main', 'ws-wrap');
    model.sections.forEach(function (k) { main.appendChild(DRAW[k](model)); });
    if (!model.sections.length) main.appendChild(el('p', 'ws-empty', 'Nothing is on this page yet.'));
    return el('div', 'ws-shell', '', el('div', 'ws-top', '', topBar(model, false), hero(model)), main, foot(model));
  }
  function drawCase(model, p) {
    var words = el('div', 'ws-hero-words');
    var back = el('a', 'ws-back', 'All projects of ' + firstName(model.name));
    back.href = here.preview ? '#' : pathOf('');
    back.addEventListener('click', function (e) { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); visit(''); });
    var h1 = el('h1', '', p.name);
    h1.id = 'top';
    h1.tabIndex = -1;
    words.appendChild(back);
    words.appendChild(h1);
    if (p.summary) words.appendChild(el('p', 'ws-lead', p.summary));
    var facts = el('dl', 'ws-facts');
    [['Role', p.role], ['At', p.at], ['When', p.when], ['Team', p.team], ['Now', p.status]].forEach(function (f) { if (f[1]) facts.appendChild(el('div', '', '', el('dt', '', f[0]), el('dd', '', f[1]))); });
    if (facts.childNodes.length) words.appendChild(facts);
    var row = actions(model, p.name);
    if (row) words.appendChild(row);

    var main = el('main', 'ws-wrap ws-case-body');
    var big = cover(p, model.cards.indexOf(p), true);
    big.className += ' ws-cover-big';
    main.appendChild(big);
    var shown = p.images.filter(function (i) { return i.src === p.cover; })[0];
    if (shown && shown.caption) main.appendChild(el('p', 'ws-cover-says', shown.caption));
    if (p.about) main.appendChild(section('about', 'What it is', el('p', 'ws-about', p.about)));
    if (p.highlights.length) {
      var did = el('ul', 'ws-did');
      p.highlights.forEach(function (h) { did.appendChild(el('li', '', h)); });
      main.appendChild(section('did', 'What ' + firstName(model.name) + ' did', did));
    }
    if (p.outcome) main.appendChild(section('outcome', 'What came of it', el('p', 'ws-about', p.outcome)));
    var shots = p.images.filter(function (i) { return i.src !== p.cover; });
    if (shots.length) {
      var gallery = el('div', 'ws-gallery');
      shots.forEach(function (i) {
        var fig = el('figure', '', '', picture(i.src, i.caption || 'A picture of ' + p.name));
        if (i.caption) fig.appendChild(el('figcaption', '', i.caption));
        gallery.appendChild(fig);
      });
      main.appendChild(section('gallery', 'Pictures', gallery));
    }
    if (p.tech.length) main.appendChild(section('tech', 'Built with', techList(p.tech)));
    if (p.links.length) {
      var ul = el('ul', 'ws-links');
      p.links.forEach(function (l) { ul.appendChild(el('li', '', '', anchor(l))); });
      main.appendChild(section('links', 'See it', ul));
    }
    var withPage = model.cards.filter(function (c) { return c.slug; }), next = withPage[(withPage.indexOf(p) + 1) % withPage.length];
    if (next && next !== p) main.appendChild(el('p', 'ws-next', '', el('span', '', 'Next project'), caseLink(next, '', next.name)));
    return el('div', 'ws-shell', '', el('div', 'ws-top', '', topBar(model, true), el('header', 'ws-wrap ws-hero ws-case-hero', '', words)), main, foot(model));
  }

  function tag(attr, name, words) {
    var meta = doc.querySelector('meta[' + attr + '="' + name + '"]');
    if (!meta) { meta = doc.createElement('meta'); meta.setAttribute(attr, name); doc.head.appendChild(meta); }
    meta.setAttribute('content', words);
  }
  /** The title, the description, the tags for sharing, the one address of this page, and whether search engines may list it. */
  function describe(model, p) {
    var title = p ? p.name + ' · ' + model.name : model.title;
    var words = p ? (p.summary || p.about || model.description).slice(0, 200) : model.description;
    doc.title = title;
    tag('name', 'description', words);
    tag('property', 'og:title', title);
    tag('property', 'og:description', words);
    var image = p ? p.cover : model.photo;
    if (image && !here.preview) { tag('property', 'og:image', new URL(image, location.origin).href); tag('name', 'twitter:card', p ? 'summary_large_image' : 'summary'); }
    if (here.preview) return;
    var address = location.origin + pathOf(p ? p.slug : '');
    tag('property', 'og:url', address);
    var link = doc.querySelector('link[rel="canonical"]');
    if (!link) { link = doc.createElement('link'); link.rel = 'canonical'; doc.head.appendChild(link); }
    link.href = address;
    tag('name', 'robots', model.find ? 'index, follow' : 'noindex, nofollow');
  }
  function drawAll() {
    var model = here.model, page = doc.getElementById('page'), state = doc.getElementById('state');
    var p = caseOf(model, here.slug);
    if (here.slug && !p && !here.preview) { here.slug = ''; history.replaceState(null, '', pathOf('')); }
    describe(model, p);
    doc.body.className = 'ws ws-t-' + model.theme + ' ws-f-' + model.font + ' ws-a-' + model.accent + (p ? ' ws-in-case' : '') + (here.preview ? ' ws-in-app' : '');
    page.textContent = '';
    page.appendChild(p ? drawCase(model, p) : draw(model));
    page.hidden = false;
    if (state) state.hidden = true;
  }
  function say(words, again) {
    var state = doc.getElementById('state');
    doc.title = words.replace(/\.$/, '') + ' · Flexmywork';
    tag('name', 'robots', 'noindex, nofollow');
    if (!state) return;
    state.hidden = false;
    state.textContent = words;
    if (again) {
      var button = el('button', '', 'Try again');
      button.type = 'button';
      button.addEventListener('click', function () { location.reload(); });
      state.appendChild(button);
    } else {
      var home = el('a', '', 'What is Flexmywork?');
      home.href = 'https://flexmywork.com';
      home.rel = 'noopener';
      state.appendChild(home);
    }
  }

  // ---- The chat: its own two files, asked for only when it is on ----
  var chat = null, waiting = [];
  function withChat(then) {
    if (chat) { then(chat); return; }
    waiting.push(then);
    if (waiting.length > 1) return;
    var css = doc.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/p/chat.css?v=' + VERSION;
    var js = doc.createElement('script');
    js.src = '/p/chat.js?v=' + VERSION;
    // the panel is shown once its looks are there too
    var left = 2, ready = function () {
      if (--left) return;
      if (root.FmwChat) chat = root.FmwChat.mount(here.chatWith());
      var calls = waiting; waiting = [];
      if (chat) calls.forEach(function (f) { f(chat); });
    };
    var failed = function () { left = 2; waiting = []; css.remove(); js.remove(); };   // the next press tries again
    css.onload = ready; js.onload = ready; css.onerror = failed; js.onerror = failed;
    doc.head.appendChild(css);
    doc.head.appendChild(js);
  }
  here.chatWith = function () {
    return { handle: here.handle, name: here.model ? here.model.name : '', settings: here.chat || {}, preview: here.preview, send: here.preview ? fromApp : send, safeLink: safeLink, day: day };
  };
  /** One call to the app API. CloudFront needs the SHA-256 of the body beside it. */
  function send(route, body) {
    var raw = JSON.stringify(body), odd = { ok: false, error: 'We could not reach the server. Try again in a minute.' };
    if (!root.crypto || !root.crypto.subtle) return Promise.resolve(odd);
    return root.crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)).then(function (sum) {
      var hex = Array.prototype.map.call(new Uint8Array(sum), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      return fetch('/api/' + route, { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json', 'x-amz-content-sha256': hex }, body: raw });
    }).then(function (res) { return res.json(); }).then(function (out) { return out && typeof out === 'object' ? out : odd; }).catch(function () { return odd; });
  }

  // ---- In the app: the Website tab hands us the page, and answers the questions we pass on ----
  var asked = {}, count = 0;
  function fromApp(route, body) {
    if (route !== 'public-ask') return Promise.resolve({ ok: false, error: 'This is a preview, so nothing is sent. On your published page this reaches your inbox.' });
    return new Promise(function (done) { var id = ++count; asked[id] = done; window.parent.postMessage({ fmw: 'ask', q: body.q, id: id }, location.origin); });
  }
  function startPreview() {
    here.preview = true;
    window.addEventListener('message', function (e) {
      if (e.origin !== location.origin || e.source !== window.parent || !e.data) return;
      if (e.data.fmw === 'answer' && asked[e.data.id]) { asked[e.data.id]({ ok: true, answer: e.data.answer, write: e.data.write === true }); delete asked[e.data.id]; return; }
      if (e.data.fmw !== 'page') return;
      var page = obj(e.data.page), y = window.scrollY, first = !here.model;
      here.handle = text(page.handle, 40);
      here.chat = e.data.chat && (e.data.chat.ask || e.data.chat.write) ? e.data.chat : null;
      if (!text(page.name, 200)) page.name = 'Your name';
      here.model = toModel(page, true);
      drawAll();
      if (!first) window.scrollTo(0, y);
      launcher();
      if (chat) chat.update(here.chatWith());
    });
    window.parent.postMessage({ fmw: 'ready' }, location.origin);
  }

  // ---- The small button that stays in the corner ----
  var watch = null;
  function launcher() {
    var old = doc.getElementById('chat-open');
    if (old) old.remove();
    if (!here.chat || !(here.chat.ask || here.chat.write)) return;
    var who = firstName(here.model.name), what = here.chat.ask ? 'ask' : 'write';
    var b = chatButton(what, (what === 'ask' ? 'Ask about ' : 'Write to ') + who, 'ws-launch');
    b.id = 'chat-open';
    doc.body.appendChild(b);
    // while the same buttons at the top (or in Contact) are in view, the one in the corner rests
    if (watch) watch.disconnect();
    if (!root.IntersectionObserver) return;
    var seen = [];
    watch = new root.IntersectionObserver(function (all) {
      all.forEach(function (one) { seen = seen.filter(function (n) { return n !== one.target; }); if (one.isIntersecting) seen.push(one.target); });
      b.toggleAttribute('data-rest', seen.length > 0);
    });
    Array.prototype.forEach.call(doc.querySelectorAll('.ws-actions'), function (n) { watch.observe(n); });
  }

  /** The private link to a talk ends in `#talk=<secret>`. It is taken off the address at once, so the page can be shared without it. */
  function talkFrom(hash) { var m = /^#talk=([A-Za-z0-9_-]{43})$/.exec(String(hash || '')); return m ? m[1] : ''; }

  function start() {
    if (location.hash === '#preview' && window.parent !== window) { startPreview(); return; }
    var secret = talkFrom(location.hash);
    if (secret) history.replaceState(null, '', location.pathname + location.search);
    here.handle = handleFrom(location.pathname, location.search);
    here.slug = projectFrom(location.pathname, location.search);
    window.addEventListener('popstate', function () { if (here.model) visitBack(); });
    var openTalk = function () { if (secret) withChat(function (c) { c.talk(secret); }); };
    if (!here.handle) { say(sayFor(400), false); return; }
    fetch('/api/public?handle=' + encodeURIComponent(here.handle), { credentials: 'omit' }).then(function (res) {
      if (!res.ok) { say(sayFor(res.status), res.status !== 400); openTalk(); return null; }   // a talk outlives the page it began on
      return res.json().then(function (body) {
        if (!body || body.ok !== true || !body.page) { say(sayFor(0), true); return; }
        if (!text(body.page.name, 200)) body.page.name = text(body.page.handle, 40);   // a page published before its name was filled in
        here.model = toModel(body.page);
        here.chat = body.chat && typeof body.chat === 'object' ? body.chat : null;
        drawAll();
        launcher();
        openTalk();
        if (!secret && location.hash.length > 1 && /^#[a-z]+$/.test(location.hash)) { var at = doc.getElementById(location.hash.slice(1)); if (at) at.scrollIntoView(); }
      });
    }).catch(function () { say(sayFor(0), true); openTalk(); });
  }
  function visitBack() {
    var slug = projectFrom(location.pathname, location.search);
    if (slug !== here.slug) visit(slug, true);
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(typeof globalThis !== 'undefined' ? globalThis : this);
