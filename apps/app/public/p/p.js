// The public page at /p/<handle>. It asks the app API for the one page a person chose to publish
// (`GET /api/public?handle=`, "Website" in services/app/API.md) and draws it in the theme they picked.
// Every text is set as text, never as markup. A link is used only when it is a plain web address.
// Nothing is kept in the browser, and nothing is asked of any other site.
// The first half is plain functions with no page in them, so they can be tested (test/p.test.mjs).
(function (root) {
  'use strict';

  var THEMES = ['paper', 'ink', 'mono', 'serif', 'bold', 'grid'];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var KINDS = { shipped: 'Shipped', learned: 'Learned', helped: 'Helped' };
  var HANDLE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

  function text(value, max) {
    return typeof value === 'string' ? value.trim().slice(0, max || 4000) : '';
  }
  function list(value, max) {
    return Array.isArray(value) ? value.slice(0, max) : [];
  }
  function texts(value, max, each) {
    return list(value, max).map(function (v) { return text(v, each || 80); }).filter(Boolean);
  }

  /** The handle in an address: `/p/<handle>` first, then `?h=`. "" when there is none or it cannot be one. */
  function handleFrom(pathname, search) {
    var parts = String(pathname || '').split('/').filter(Boolean);
    if (parts[0] === 'p' && parts.length > 2) return ''; // /p/<handle>/more is nobody's page
    var raw = parts[0] === 'p' && parts[1] && parts[1].indexOf('.') < 0 ? parts[1] : '';
    if (!raw) {
      var m = /[?&]h=([^&#]*)/.exec(String(search || ''));
      raw = m ? m[1] : '';
    }
    try { raw = decodeURIComponent(raw); } catch (e) { return ''; }
    raw = raw.trim().toLowerCase();
    return raw.length >= 3 && raw.length <= 30 && HANDLE.test(raw) && raw.indexOf('--') < 0 ? raw : '';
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
  function links(value, max) {
    var seen = {};
    return list(value, max).map(safeLink).filter(function (l) {
      if (!l || seen[l.href]) return false;
      seen[l.href] = true;
      return true;
    });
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

  function project(p) {
    p = p && typeof p === 'object' ? p : {};
    return { name: text(p.name, 200), about: text(p.about), tech: texts(p.tech, 30), links: links(p.links, 10) };
  }
  function named(p) { return !!(p.name || p.about); }

  /** The API's answer as the page to draw: only the parts we know, every text a plain string, every link checked. */
  function toModel(page) {
    page = page && typeof page === 'object' ? page : {};
    var model = {
      theme: THEMES.indexOf(page.theme) >= 0 ? page.theme : 'paper',
      name: text(page.name, 200),
      headline: text(page.headline, 300),
      place: text(page.place, 200),
      about: text(page.about, 6000),
      links: links(page.links, 20),
      experience: list(page.experience, 50).map(function (j) {
        j = j && typeof j === 'object' ? j : {};
        return {
          title: [text(j.role, 200), text(j.company, 200)].filter(Boolean).join(', '),
          meta: [text(j.industry, 200), text(j.place, 200)].filter(Boolean).join(' · '),
          when: when(j.start, j.end),
          projects: list(j.projects, 50).map(project).filter(named),
        };
      }).filter(function (j) { return j.title || j.projects.length; }),
      projects: list(page.projects, 100).map(project).filter(named),
      skills: list(page.skills, 200).map(function (k) {
        k = k && typeof k === 'object' ? k : {};
        return { name: text(k.name, 80), level: text(k.level, 40) };
      }).filter(function (k) { return k.name; }),
      entries: list(page.entries, 30).map(function (e) {
        e = e && typeof e === 'object' ? e : {};
        var kind = text(e.kind, 40);
        return { date: day(e.date), machineDate: machineDay(e.date), text: text(e.text), kind: KINDS[kind] || kind, project: text(e.project, 200), tags: texts(e.tags, 4, 40) };
      }).filter(function (e) { return e.text; }),
    };
    model.title = model.name ? (model.headline ? model.name + ' · ' + model.headline : model.name) : 'Flexmywork';
    model.description = ([model.name, model.headline].filter(Boolean).join('. ') || 'A page made from a real work log') + '. Made from a real work log, with Flexmywork.';
    model.nav = [
      model.experience.length ? { id: 'work', label: 'Work' } : null,
      model.projects.length ? { id: 'projects', label: 'Projects' } : null,
      model.skills.length ? { id: 'skills', label: 'Skills' } : null,
      model.entries.length ? { id: 'log', label: 'Log' } : null,
    ].filter(Boolean);
    return model;
  }

  /** What to say for an answer that is not a page. */
  function sayFor(status) {
    return status === 400 ? 'There is no page here.' : 'Try again in a minute.';
  }

  root.FmwPage = { handleFrom: handleFrom, safeLink: safeLink, when: when, day: day, toModel: toModel, sayFor: sayFor, THEMES: THEMES };
  if (typeof document === 'undefined') return;

  // ---- The page itself ----
  var doc = document;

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
    return a;
  }
  function section(id, title, body) {
    var sec = el('section', 'ws-sec');
    var h = el('h2', '', title);
    sec.id = id;
    h.id = id + '-title';
    sec.setAttribute('aria-labelledby', h.id);
    sec.appendChild(h);
    sec.appendChild(el('div', 'ws-sec-body', '', body));
    return sec;
  }
  function projectItem(p, card) {
    var li = el('li', card ? 'ws-card' : '');
    if (p.name) li.appendChild(el('h3', '', p.name));
    if (p.about) li.appendChild(el('p', '', p.about));
    if (p.tech.length) {
      var tech = el('ul', 'ws-tech');
      tech.setAttribute('aria-label', 'Built with');
      p.tech.forEach(function (t) { tech.appendChild(el('li', '', t)); });
      li.appendChild(tech);
    }
    if (p.links.length) {
      var row = el('p', 'ws-plinks');
      p.links.forEach(function (l) { row.appendChild(anchor(l, 'ws-link')); });
      li.appendChild(row);
    }
    return li;
  }

  function draw(model) {
    var frag = doc.createDocumentFragment();
    var top = el('div', 'ws-top');
    var nav = el('nav', 'ws-wrap ws-nav', '', el('b', '', model.name));
    nav.setAttribute('aria-label', 'On this page');
    if (model.nav.length) {
      var jumps = el('ul');
      model.nav.forEach(function (n) {
        var a = el('a', '', n.label);
        a.href = '#' + n.id;
        jumps.appendChild(el('li', '', '', a));
      });
      nav.appendChild(jumps);
    }
    var hero = el('header', 'ws-wrap ws-hero');
    if (model.place) hero.appendChild(el('p', 'ws-kicker', model.place));
    hero.appendChild(el('h1', '', model.name));
    if (model.headline) hero.appendChild(el('p', 'ws-lead', model.headline));
    if (model.links.length) {
      var ul = el('ul', 'ws-links');
      ul.setAttribute('aria-label', 'Links');
      model.links.forEach(function (l) { ul.appendChild(el('li', '', '', anchor(l))); });
      hero.appendChild(ul);
    }
    top.appendChild(nav);
    top.appendChild(hero);
    frag.appendChild(top);

    var main = el('main', 'ws-wrap');
    if (model.about) main.appendChild(section('about', 'About', el('p', 'ws-about', model.about)));
    if (model.experience.length) {
      var jobs = doc.createDocumentFragment();
      model.experience.forEach(function (j) {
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
      main.appendChild(section('work', 'Work', jobs));
    }
    if (model.projects.length) {
      var cards = el('ul', 'ws-cards');
      model.projects.forEach(function (p) { cards.appendChild(projectItem(p, true)); });
      main.appendChild(section('projects', 'Projects', cards));
    }
    if (model.skills.length) {
      var skills = el('ul', 'ws-skills');
      model.skills.forEach(function (k) {
        var li = el('li', '', k.name);
        if (k.level) { li.appendChild(doc.createTextNode(' ')); li.appendChild(el('small', '', k.level)); }
        skills.appendChild(li);
      });
      main.appendChild(section('skills', 'Skills', skills));
    }
    if (model.entries.length) {
      var log = el('ul', 'ws-log');
      model.entries.forEach(function (e) {
        var time = el('time', '', e.date);
        if (e.machineDate) time.setAttribute('datetime', e.machineDate);
        var small = el('small');
        if (e.kind) small.appendChild(el('b', '', e.kind));
        if (e.project) small.appendChild(el('span', '', e.project));
        e.tags.forEach(function (t) { small.appendChild(el('span', '', '#' + t)); });
        log.appendChild(el('li', '', '', time, el('div', '', '', el('p', '', e.text), small.childNodes.length ? small : null)));
      });
      main.appendChild(section('log', 'From the work log', log));
    }
    frag.appendChild(main);

    var made = el('a', '', 'Flexmywork');
    made.href = 'https://flexmywork.com';
    made.rel = 'noopener';
    var credit = el('span', '', 'Made from a real work log, with ');
    credit.appendChild(made);
    credit.appendChild(doc.createTextNode('.'));
    frag.appendChild(el('div', 'ws-wrap', '', el('footer', 'ws-foot', '', el('span', '', model.name), credit)));
    return frag;
  }

  function describe(words) {
    var meta = doc.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', words);
  }
  function show(model) {
    var page = doc.getElementById('page'), state = doc.getElementById('state');
    doc.title = model.title;
    describe(model.description);
    doc.body.className = 'ws ws-t-' + model.theme;
    page.textContent = '';
    page.appendChild(draw(model));
    page.hidden = false;
    if (state) state.hidden = true;
  }
  function say(words, again) {
    var state = doc.getElementById('state');
    doc.title = words.replace(/\.$/, '') + ' · Flexmywork';
    if (!state) return;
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

  function start() {
    var handle = handleFrom(location.pathname, location.search);
    if (!handle) { say(sayFor(400), false); return; }
    fetch('/api/public?handle=' + encodeURIComponent(handle), { credentials: 'omit' }).then(function (res) {
      if (!res.ok) { say(sayFor(res.status), res.status !== 400); return null; }
      return res.json().then(function (body) {
        if (!body || body.ok !== true || !body.page) { say(sayFor(0), true); return; }
        if (!text(body.page.name, 200)) body.page.name = text(body.page.handle, 40);   // a page published before its name was filled in
        show(toModel(body.page));
      });
    }).catch(function () { say(sayFor(0), true); });
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(typeof globalThis !== 'undefined' ? globalThis : this);
