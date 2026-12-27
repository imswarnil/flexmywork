// The public page at flexmywork.com/<handle>. It asks the app API for the one page a person chose to publish
// (`GET /api/public?handle=`, "Website" in services/app/API.md) and draws it in the look they picked, as one page.
// A project, a job and a certificate open as windows over it (window.js), each with an address of its own after
// the #, so it can be shared and Back closes it. Every text is set as text, never as markup. Nothing is kept in
// the browser, and nobody else is told who was looked at. The chat is a file of its own (chat.js), loaded when it
// is first opened. It says that it was read and what was opened, as names from a short list ("That it was read"
// below): counts, about nobody. In the app, the Website tab shows preview.html, which runs this same file and is handed its page.
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;
  var doc = document, P = root.FmwPage, D = root.FmwDesign, W = root.FmwWindow, el = W.el, button = W.button, firstName = P.firstName;
  // key: what is open over the page. about: the project a question is about. from: what was pressed to open it.
  var here = { handle: '', model: null, chat: null, preview: doc.body.hasAttribute('data-preview'), key: '', about: '', from: null };

  // ---- Small pieces ----
  function anchor(link, cls) {
    var a = el('a', cls, link.label);
    a.href = link.href;
    a.rel = 'nofollow ugc noopener noreferrer';
    if (here.preview) a.target = '_blank';
    a.addEventListener('click', function () { did('open:link'); did('step:opened'); });
    return a;
  }
  /** One picture. Its place is kept by the style sheet (every kind has a shape of its own), so nothing jumps when it arrives. */
  function picture(src, words, cls, eager) {
    var img = el('img', cls);
    img.alt = words;
    img.decoding = 'async';
    if (!eager) img.loading = 'lazy';
    img.src = src;
    return img;
  }
  /** A link that opens a window. It is a real address, so it can be copied and opened in another tab. */
  function opener(key, words, cls) {
    var a = el('a', cls, words);
    a.href = '#' + key;
    a.dataset.open = key;
    a.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      open(key, a);
    });
    return a;
  }
  /** A button that opens the chat, when the person switched that part on. */
  function chatButton(what, words, cls, about) {
    if (!here.chat || here.chat[what] !== true) return null;
    return button(words, cls, function (e) { here.about = about || ''; open(what, e.currentTarget); });
  }
  function resumeLink(model) {
    if (!model.resume) return null;
    var a = el('a', 'ws-btn', 'Resume (PDF)');
    a.href = model.resume;
    a.setAttribute('download', '');
    a.addEventListener('click', function () { did('open:resume'); did('step:opened'); });
    return a;
  }
  function linkList(model) {
    if (!model.links.length) return null;
    var ul = el('ul', 'ws-links');
    ul.setAttribute('aria-label', 'Links');
    model.links.forEach(function (l) { ul.appendChild(el('li', '', '', anchor(l))); });
    return ul;
  }
  function row(cls, all) {
    var box = el('div', cls);
    all.forEach(function (b) { if (b) box.appendChild(b); });
    return box.childNodes.length ? box : null;
  }

  // ---- The page ----
  function menu(model) {
    var name = el('a', 'ws-me', model.name), jumps = el('ul'), nav = el('nav', 'ws-nav');
    name.href = '#top';
    nav.setAttribute('aria-label', 'On this page');
    model.nav.forEach(function (n) {
      var a = el('a', '', n.label);
      a.href = '#' + n.id;
      jumps.appendChild(el('li', '', '', a));
    });
    var what = here.chat && here.chat.ask ? 'ask' : 'write', chat = chatButton(what, what === 'ask' ? 'Ask' : 'Write', 'ws-btn ws-btn-main');
    if (chat) chat.setAttribute('aria-label', (what === 'ask' ? 'Ask about ' : 'Write to ') + firstName(model.name));
    nav.appendChild(el('div', 'ws-wrap ws-nav-in', '', name, jumps.childNodes.length ? jumps : null, chat));
    // in the app's frame a # address would become a step of the app's own Back button
    if (here.preview) nav.addEventListener('click', function (e) {
      var a = e.target.closest('a'), to = a && doc.getElementById(a.getAttribute('href').slice(1));
      if (a) { e.preventDefault(); if (to) to.scrollIntoView(); }
    });
    return nav;
  }
  function hero(model) {
    // a name with one very long word is set smaller where a theme sets names very large (layout.css)
    var longest = Math.max.apply(null, model.name.split(/\s+/).map(function (w) { return w.length; })), fit = longest > 17 ? 3 : longest > 13 ? 2 : longest > 9 ? 1 : 0;
    var h1 = el('h1', fit ? 'ws-fit-' + fit : '', model.name), words = el('div', 'ws-hero-words'), who = firstName(model.name);
    if (model.headline) words.appendChild(el('p', 'ws-lead', model.headline));
    if (model.place) words.appendChild(el('p', 'ws-place', model.place));
    if (model.open) words.appendChild(el('div', 'ws-open', '', el('b', '', 'Open to work'), model.open.looking ? el('p', '', model.open.looking) : null));
    var acts = row('ws-actions', [chatButton('ask', 'Ask about ' + who, 'ws-btn ws-btn-main'), chatButton('write', 'Write to ' + who, 'ws-btn'), resumeLink(model)]), ul = linkList(model);
    if (acts) words.appendChild(acts);
    if (ul) words.appendChild(ul);
    var look = model.design.top, cls = 'ws-hero' + (model.photo ? ' ws-with-photo' : '') + (model.top ? ' ws-with-top' : '') + (look.layout ? ' ws-top-' + look.layout : '') + (look.picture ? ' ws-pic-' + look.picture : '');
    var top = el('header', cls, '', model.top ? picture(model.top, model.topAlt, 'ws-top-picture', true) : null,
      el('div', 'ws-wrap ws-hero-in', '', h1, words, model.photo ? picture(model.photo, model.photoAlt || model.name, 'ws-photo', true) : null));
    top.id = 'top';
    return top;
  }
  function section(id, title, body) {
    var h = el('h2', '', title), sec = el('section', 'ws-sec ws-sec-' + id, '', h, el('div', 'ws-sec-body', '', body));
    sec.id = id;
    h.id = id + '-title';
    sec.setAttribute('aria-labelledby', h.id);
    return sec;
  }
  function card(p, i, pictures) {
    var li = el('li', 'ws-card' + (p.key ? ' ws-opens' : ''));
    if (p.key && pictures) {
      var box = el('div', 'ws-cover' + (p.cover ? '' : ' ws-cover-none ws-cover-' + (i % 3)), p.cover ? '' : p.name, p.cover ? picture(p.cover, p.coverAlt) : null);
      if (!p.coverAlt) box.setAttribute('aria-hidden', 'true');   // it says nothing the name beside it does not
      if (here.model.design.rows && p.images.length > 1) box.appendChild(el('span', 'ws-more', p.images.length + ' pictures'));
      li.appendChild(box);
    }
    var words = el('div', 'ws-card-words');
    if (p.name) words.appendChild(el('h3', '', p.key ? '' : p.name, p.key ? opener(p.key, p.name, 'ws-over') : null));
    var small = [p.at, p.when].filter(Boolean).join(', ');
    if (small) words.appendChild(el('p', 'ws-small', small));
    if (p.summary || p.about) words.appendChild(el('p', 'ws-says', p.summary || p.about));
    if (p.tech.length) words.appendChild(el('p', 'ws-tech', p.tech.slice(0, p.key ? 5 : 30).join(', ')));
    if (!p.key && p.links.length) {
      var ul = el('ul', 'ws-links');
      p.links.forEach(function (l) { ul.appendChild(el('li', '', '', anchor(l))); });
      words.appendChild(ul);
    }
    li.appendChild(words);
    return li;
  }
  var DRAW = {
    about: function (m) { return section('about', 'About', el('p', 'ws-about', m.about)); },
    experience: function (m) {
      var jobs = el('ul', 'ws-jobs');
      m.experience.forEach(function (j) {
        var words = el('div', '', '', el('h3', '', '', opener(j.key, j.title, 'ws-over')));
        var small = [j.company, j.place].filter(Boolean).join(', '), on = j.projects.map(function (p) { return p.name; }).filter(Boolean);
        if (small) words.appendChild(el('p', 'ws-at', small));
        if (on.length) words.appendChild(el('p', 'ws-says', on.slice(0, 4).join(', ') + (on.length > 4 ? ' and ' + (on.length - 4) + ' more' : '')));
        jobs.appendChild(el('li', 'ws-job ws-opens', '', el('span', 'ws-when', j.when), words));
      });
      return section('experience', 'Work', jobs);
    },
    projects: function (m) {
      var pictures = m.cards.some(function (p) { return p.cover; }), cards = el('ul', 'ws-cards' + (pictures ? '' : ' ws-bare') + (m.cards.length === 1 ? ' ws-only' : ''));
      m.cards.forEach(function (p, i) { cards.appendChild(card(p, i, pictures)); });
      return section('projects', 'Projects', cards);
    },
    log: function (m) {
      var log = el('ul', 'ws-log');
      m.entries.forEach(function (e) {
        var time = el('time', 'ws-when', e.date), small = [e.kind, e.project].filter(Boolean).join(', ');
        if (e.machineDate) time.setAttribute('datetime', e.machineDate);
        log.appendChild(el('li', '', '', time, el('div', '', '', el('p', 'ws-entry', e.text), small ? el('p', 'ws-small', small) : null)));
      });
      return section('log', 'Recent work', log);
    },
    skills: function (m) {
      var skills = el('ul', 'ws-skills');
      m.skills.forEach(function (k) { skills.appendChild(el('li', '', '', el('span', '', k.name), k.level ? el('small', '', k.level) : null)); });
      return section('skills', 'Skills', skills);
    },
    education: function (m) {
      var ul = el('ul', 'ws-edu');
      m.education.forEach(function (e) { ul.appendChild(el('li', '', '', el('span', 'ws-when', e.when), el('div', '', '', el('h3', '', e.title), e.at ? el('p', 'ws-at', e.at) : null))); });
      return section('education', 'Education', ul);
    },
    certificates: function (m) {
      var ul = el('ul', 'ws-edu');
      m.certificates.forEach(function (c) { ul.appendChild(el('li', 'ws-opens', '', el('span', 'ws-when', c.when), el('div', '', '', el('h3', '', '', opener(c.key, c.title, 'ws-over'))))); });
      return section('certificates', 'Certificates', ul);
    },
    contact: function (m) {
      var who = firstName(m.name), write = chatButton('write', 'Write to ' + who, 'ws-btn ws-btn-main');
      var body = el('div', 'ws-contact', '', el('p', 'ws-say', write ? 'Have a role, a project or a question? Write here, and ' + who + ' answers here too.' : 'Have a role, a project or a question?'),
        row('ws-actions', [write, resumeLink(m)]), linkList(m));
      return section('contact', 'Get in touch', body);
    },
  };
  function foot(model) {
    var made = el('a', '', 'Flexmywork'), report = el('a', '', 'Report this page'), credit = el('span', '', 'Made from a real work log, with ');
    made.href = P.HOME;
    report.href = P.HOME + '/contact';   // the address we go to says nothing about whose page it was
    if (here.preview) made.target = report.target = '_blank';
    made.rel = report.rel = 'noopener noreferrer';
    credit.appendChild(made);
    credit.appendChild(doc.createTextNode('.'));
    var counted = el('span', '', 'We count visits here, never who came. '), more = el('a', '', 'Privacy');
    more.href = P.HOME + '/privacy';
    if (here.preview) more.target = '_blank';
    more.rel = 'noopener noreferrer';
    counted.appendChild(more);
    return el('footer', 'ws-wrap ws-foot', '', el('span', 'ws-foot-me', 'flexmywork.com/' + here.handle), credit, counted, report);
  }

  function tag(attr, name, words) {
    var meta = doc.querySelector('meta[' + attr + '="' + name + '"]');
    if (!meta) { meta = doc.createElement('meta'); meta.setAttribute(attr, name); doc.head.appendChild(meta); }
    meta.setAttribute('content', words);
  }
  /** Until we know that the person said yes, and always anywhere but on the real site, search engines are told no. */
  function robots(yes) { tag('name', 'robots', yes && location.origin === P.HOME ? 'index, follow' : 'noindex, nofollow'); }
  function describe(model) {
    tag('name', 'description', model.description);
    tag('property', 'og:title', model.title);
    tag('property', 'og:description', model.description);
    if (here.preview) return;
    var address = P.HOME + '/' + here.handle, link = doc.querySelector('link[rel="canonical"]');
    if (model.photo) tag('property', 'og:image', P.HOME + model.photo);
    tag('property', 'og:url', address);
    if (!link) { link = doc.createElement('link'); link.rel = 'canonical'; doc.head.appendChild(link); }
    link.href = address;
    robots(model.find);
  }
  /** One row of the page: a section, or two side by side, as wide and on the ground the person chose for the first. */
  function rowOf(cells, model) {
    var looks = cells.map(function (ids) { return model.design.sections[ids[0] === 'certificates' ? 'education' : ids[0]] || {}; }), first = looks[0];
    var inside = el('div', 'ws-row-in');
    cells.forEach(function (ids, i) {
      var cell = el('div', 'ws-cell ws-cell-' + ids[0]), s = looks[i];
      ids.forEach(function (id) {
        var sec = DRAW[id](model);
        if (s.title) sec.classList.add('ws-title-' + s.title);
        if (s.columns) sec.classList.add('ws-cols', 'ws-cols-' + s.columns);
        cell.appendChild(sec);
      });
      inside.appendChild(cell);
    });
    return el('div', 'ws-row' + (cells.length > 1 ? ' ws-row-two' : '') + (first.width ? ' ws-row-' + first.width : '') + (first.background ? ' ws-ground ws-ground-' + first.background : ''), '', inside);
  }
  // The style sheets of the look: only the ones this page wears, and the page waits for them, so it is never seen half dressed.
  var sheets = {};
  function dress(look, theme, then) {
    var need = D.files(look, theme).filter(function (f) { return sheets[f] !== true; }), left = need.length, done = false;
    var ready = function () { if (!done && --left <= 0) { done = true; then(); } };
    if (!need.length) { then(); return; }
    need.forEach(function (f) {
      var css = doc.createElement('link');
      css.rel = 'stylesheet';
      css.href = '/p/' + f + '?v=' + P.VERSION;
      css.onload = function () { sheets[f] = true; ready(); };
      css.onerror = function () { css.remove(); ready(); };   // the page is readable without it
      doc.head.appendChild(css);
    });
  }
  function draw() {
    var model = here.model, page = doc.getElementById('page'), look = model.design, main = el('main', look.rows ? 'ws-rows' : 'ws-wrap');
    describe(model);
    doc.body.className = ('ws ws-t-' + model.theme + ' ws-f-' + model.font + ' ws-a-' + model.accent + ' ' + D.classes(look)).trim();
    D.apply(look);
    if (look.rows) model.rows.forEach(function (cells) { main.appendChild(rowOf(cells, model)); });
    else model.nav.forEach(function (n) { main.appendChild(DRAW[n.id](model)); });
    if (!model.nav.length) main.appendChild(el('p', 'ws-empty', 'Nothing is on this page yet.'));
    page.textContent = '';
    page.appendChild(el('div', 'ws-shell', '', menu(model), hero(model), main, foot(model)));
    page.hidden = false;
    doc.getElementById('state').hidden = true;
    mark();
  }
  /** There is nothing to draw: say why, kindly, and where else to go. */
  function say(what) {
    var state = doc.getElementById('state');
    doc.title = what.title.replace(/\.$/, '') + ' · Flexmywork';
    robots(false);
    state.textContent = '';
    state.appendChild(el('h1', '', what.title));
    state.appendChild(el('p', '', what.text));
    if (what.again) { state.appendChild(button('Try again', 'ws-btn', function () { location.reload(); })); return; }
    var home = el('a', 'ws-btn', 'What is Flexmywork?');
    home.href = P.HOME;
    state.appendChild(home);
  }

  // ---- The menu marks where the reader is ----
  var marked = '', due = false, resting = 0;
  function mark() {
    due = false;
    var links = doc.querySelectorAll('.ws-nav ul a'), id = '', line = window.innerHeight * 0.35;
    if (!links.length) return;
    var end = window.scrollY > 0 && window.innerHeight + window.scrollY >= doc.documentElement.scrollHeight - 4;
    Array.prototype.forEach.call(links, function (a) {
      var sec = doc.getElementById(a.getAttribute('href').slice(1));
      if (sec && (end || sec.getBoundingClientRect().top <= line)) id = sec.id;
    });
    Array.prototype.forEach.call(links, function (a) {
      var on = a.getAttribute('href') === '#' + id;
      if (on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
      if (on && id !== marked) { var ul = a.closest('ul'); ul.scrollTo({ left: a.offsetLeft - ul.offsetLeft - 24 }); }
    });
    if (id !== marked) { clearTimeout(resting); if (id) resting = setTimeout(function () { did('saw:' + (id === 'certificates' ? 'education' : id)); }, 1000); }
    marked = id;
  }
  function moved() { if (!due) { due = true; requestAnimationFrame(mark); } }

  // ---- That it was read ----
  // Two seconds after the page is in view it says so once, and later what was opened, as names from the list in
  // services/app/src/sitestats.mjs. With it goes the name of the site the reader came from ("www.linkedin.com"), never the
  // whole address. No id is made and nothing is kept in the browser. The person's own look from the app (`#mine`) is not counted.
  var read = { on: false, visit: false, had: {}, wait: [], timer: 0 };
  function did(name) {
    if (!read.on || read.had[name]) return;
    read.had[name] = true;
    read.wait.push(name);
    if (!read.timer) read.timer = setTimeout(tell, read.visit ? 6000 : 2000);
  }
  function tell() {
    clearTimeout(read.timer);
    read.timer = 0;
    var first = !read.visit, names = read.wait.splice(0, 40);
    if (first && doc.visibilityState !== 'visible') { read.wait = names.concat(read.wait); return; }   // opened in a tab nobody has looked at yet
    if (!first && !names.length) return;
    read.visit = true;
    var body = { handle: here.handle, did: names };
    if (first) { body.visit = true; body.from = cameFrom(); }
    send('public-seen', body, true);
  }
  function cameFrom() { try { return new URL(doc.referrer).hostname; } catch (e) { return ''; } }
  function startCounting(mine) {
    if (mine || root.navigator.webdriver || cameFrom() === 'app.flexmywork.com') return;
    read.on = true;
    read.timer = setTimeout(tell, 2000);
    doc.addEventListener('visibilitychange', function () {
      if (doc.visibilityState === 'hidden') { if (read.visit) tell(); } else if (!read.visit && !read.timer) read.timer = setTimeout(tell, 2000);
    });
  }

  // ---- What is open, and what the address says ----
  // Opening adds a step to the browser's history, so Back closes. `n` in that step says it was made here, and
  // Close may then go back; a window opened by its own address has nothing behind it, and is closed in place.
  var win = null, leaving = false;
  function path() { return location.pathname + location.search; }
  function open(key, from) {
    here.from = from ? { node: from, key: key } : null;
    if (!here.preview) history.pushState({ n: ((history.state && history.state.n) || 0) + 1 }, '', '#' + key);
    show(key);
  }
  function instead(key) { if (!here.preview) history.replaceState(history.state, '', '#' + key); show(key); }
  function shut() {
    if (!here.preview && history.state && history.state.n) { if (!leaving) { leaving = true; history.back(); } return; }   // pressed twice is still one step
    if (!here.preview) history.replaceState(null, '', path());
    show('');
  }
  /** Makes the screen agree with `key`. `again` when the page behind was only drawn again. */
  function show(key, again) {
    var was = here.key, found = P.find(here.model, key), chatty = (key === 'ask' || key === 'write') && here.chat && here.chat[key] === true;
    here.key = found || chatty ? key : '';
    if (here.key && here.key !== was) {
      did('open:' + (found ? found.kind : key));
      if (found && found.kind === 'project') did('project:' + key.slice(8));
      did('step:opened');
    }
    doc.title = found ? (found.item.name || found.item.title) + ' · ' + here.model.name : here.model.title;
    if (found) {
      win = win || W.make({ anchor: anchor, opener: opener, shut: shut, go: instead, thumbs: function () { return here.model.design.rows; }, who: function () { return firstName(here.model.name); }, name: function () { return here.model.name; },
        ask: function (name) { return chatButton('ask', 'Ask about this project', 'ws-btn', name); } });
      win.show(found, again);
    } else if (win) win.hide();
    if (chatty) { if (!again) withChat(function (c) { if (here.key === key) c.open(key, here.about); }); } else if (chat && was !== here.key) chat.hide();
    if (was && !here.key) { if (afterShut) toPlace(); else backTo(was); }
  }
  /** To the section a quote in the chat came from, once the chat is shut. */
  var afterShut = '';
  function toPlace() {
    var node = doc.getElementById(afterShut), title = doc.getElementById(afterShut + '-title');
    afterShut = '';
    if (!node) return;
    node.scrollIntoView();
    if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
  }
  /** Where the reader was before the window opened: what they pressed, or the last thing they looked at. */
  function backTo(key) {
    var from = here.from && here.from.key === key && doc.contains(here.from.node) ? here.from.node : doc.querySelector('#page [data-open="' + key + '"]');
    if (from) from.focus();
  }

  // ---- The chat: its own two files, asked for only when it is opened ----
  var chat = null, waiting = [];
  function withChat(then) {
    if (chat) { then(chat); return; }
    waiting.push(then);
    if (waiting.length > 1) return;
    var css = doc.createElement('link'), js = doc.createElement('script'), left = 2;
    css.rel = 'stylesheet';
    css.href = '/p/chat.css?v=' + P.VERSION;
    js.src = '/p/chat.js?v=' + P.VERSION;
    // the panel is shown once its looks are there too
    var ready = function () {
      if (--left) return;
      if (root.FmwChat) chat = root.FmwChat.mount(chatWith());
      var calls = waiting; waiting = [];
      if (chat) calls.forEach(function (f) { f(chat); });
    };
    var failed = function () { waiting = []; css.remove(); js.remove(); if (here.key === 'ask' || here.key === 'write') shut(); };   // the next press tries again
    css.onload = ready; js.onload = ready; css.onerror = failed; js.onerror = failed;
    doc.head.appendChild(css);
    doc.head.appendChild(js);
  }
  function chatWith() {
    return { handle: here.handle, name: here.model ? here.model.name : '', settings: here.chat || {}, preview: here.preview, send: here.preview ? fromApp : fromChat, safeLink: P.safeLink, day: P.day,
      home: location.hostname === 'app.flexmywork.com' ? P.HOME : location.origin,
      dialog: W.dialog, shut: function () { if (here.key) shut(); else if (chat) chat.hide(); },
      photo: here.model ? here.model.photo : '',
      /** Where on the page a quote stands: `{ name, go }`, or null when that part is not shown. */
      place: function (id) {
        var part = here.model && here.model.nav.filter(function (n) { return n.id === id; })[0];
        return part || id === 'top' ? { name: part ? part.label : 'Top of the page', go: function () { afterShut = id; if (here.key) shut(); else if (chat) { chat.hide(); toPlace(); } } } : null;
      },
      project: function (slug) { return here.model && P.find(here.model, 'project-' + slug) ? function () { open('project-' + slug, null); } : null; } };
  }
  /** What the chat sends. That something was asked, or a message went, is counted; the words are not. */
  function fromChat(route, body) {
    if (route === 'public-ask') did('step:chatted');
    return send(route, body).then(function (out) {
      if (route === 'public-write' && out.ok && out.talk) { did('step:chatted'); did('step:wrote'); }
      return out;
    });
  }
  /** One call to the app API. CloudFront needs the SHA-256 of the body beside it. `last`: it may be sent while the page is being left. */
  function send(route, body, last) {
    var raw = JSON.stringify(body), odd = { ok: false, error: 'We could not reach the server. Try again in a minute.' };
    if (!root.crypto || !root.crypto.subtle) return Promise.resolve(odd);
    return root.crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)).then(function (sum) {
      var hex = Array.prototype.map.call(new Uint8Array(sum), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      return fetch('/api/' + route, { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json', 'x-amz-content-sha256': hex }, body: raw, keepalive: last === true });
    }).then(function (res) { return res.json(); }).then(function (out) { return out && typeof out === 'object' ? out : odd; }).catch(function () { return odd; });
  }

  // ---- In the app: the Website tab hands us the page, and answers the questions we pass on ----
  var asked = {}, count = 0, turns = 0;
  function fromApp(route, body) {
    if (route !== 'public-ask') return Promise.resolve({ ok: false, error: 'This is a preview, so nothing is sent. On your published page this reaches your inbox.' });
    return new Promise(function (done) { var id = ++count; asked[id] = done; window.parent.postMessage({ fmw: 'ask', q: body.q, id: id }, location.origin); });
  }
  function startPreview() {
    window.addEventListener('message', function (e) {
      if (e.origin !== location.origin || e.source !== window.parent || !e.data) return;
      if (e.data.fmw === 'answer' && asked[e.data.id]) { asked[e.data.id]({ ok: true, answer: e.data.answer, write: e.data.write === true }); delete asked[e.data.id]; return; }
      if (e.data.fmw !== 'page') return;
      var page = P.obj(e.data.page), turn = ++turns, model;
      here.handle = P.text(page.handle, 40) || 'your-handle';
      here.chat = e.data.chat && (e.data.chat.ask || e.data.chat.write) ? e.data.chat : null;
      if (!P.text(page.name, 200)) page.name = 'Your name';
      model = P.toModel(page, true);
      dress(model.design, model.theme, function () {
        if (turn !== turns) return;   // something newer is on its way
        var y = window.scrollY, first = !here.model;
        here.model = model;
        draw();
        if (!first) window.scrollTo({ top: y, behavior: 'instant' });
        show(here.key, true);
        if (chat) chat.update(chatWith());
      });
    });
    window.parent.postMessage({ fmw: 'ready' }, location.origin);
  }

  function start() {
    window.addEventListener('scroll', moved, { passive: true });
    window.addEventListener('resize', moved);
    if (here.preview) { startPreview(); return; }
    robots(false);
    // a private link is taken off the address at once, so the page can be shared without it
    var secret = P.talkFrom(location.hash);
    var mine = location.hash === '#mine';
    if (secret || mine) history.replaceState(null, '', path());
    here.handle = P.handleFrom(location.pathname, location.search);
    var openTalk = function () { if (secret) withChat(function (c) { c.talk(secret); }); };
    if (!here.handle) { say(P.sayFor(400)); return; }
    fetch('/api/public?handle=' + encodeURIComponent(here.handle), { credentials: 'omit', cache: 'no-store' }).then(function (res) {
      if (!res.ok) { say(P.sayFor(res.status, here.handle)); openTalk(); return null; }   // a talk outlives the page it began on
      return res.json().then(function (body) {
        if (!body || body.ok !== true || !body.page) { say(P.sayFor(0)); return; }
        if (!P.text(body.page.name, 200)) body.page.name = P.text(body.page.handle, 40);   // a page published before its name was filled in
        here.model = P.toModel(body.page);
        here.chat = body.chat && typeof body.chat === 'object' ? body.chat : null;
        dress(here.model.design, here.model.theme, function () {
          draw();
          startCounting(mine);
          window.addEventListener('popstate', function () { leaving = false; show(P.keyFrom(location.hash)); });
          show(P.keyFrom(location.hash));
          openTalk();
          var at = /^#[a-z]+$/.test(location.hash) && doc.getElementById(location.hash.slice(1));
          if (at && !here.key) at.scrollIntoView({ behavior: 'instant' });
        });
      });
    }).catch(function () { say(P.sayFor(0)); openTalk(); });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(typeof globalThis !== 'undefined' ? globalThis : this);
