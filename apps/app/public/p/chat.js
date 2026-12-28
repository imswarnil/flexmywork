// The chat on a public page: "Ask about <name>", "Write to <name>", and a talk opened by its private link.
// Loaded by p.js when it is first opened. It covers the page (a window like the others, window.js), with one column down
// the middle and the place to write at the bottom. It keeps nothing in the browser.
//   - Answers are quotes from what the person published, made by the server (services/app/src/siteask.mjs). Above them may stand a
//     sentence or two written from those quotes (sitewords.mjs); it says so, and the quotes are always there.
//     The panel says where each one comes from, and says plainly when there is none.
//   - Every text, theirs and ours, is set as text. In a message from the person of the page a plain web
//     address becomes a link; nothing a visitor typed ever does.
// The first half is plain functions, tested in test/p.test.mjs.
(function (root) {
  'use strict';

  function str(v, max) { return typeof v === 'string' ? v.slice(0, max || 4000) : ''; }
  function firstName(name) { return str(name).trim().split(/\s+/)[0] || 'this person'; }
  /** A text cut into plain parts and links. Only what `safeLink` takes becomes one. */
  function parts(words, safeLink) {
    var out = [], raw = str(words), re = /https?:\/\/[^\s<>"'`]+/gi, at = 0, m;
    while ((m = re.exec(raw))) {
      var url = m[0].replace(/[.,;:!?)\]]+$/, ''), link = safeLink(url);
      if (!link) continue;
      if (m.index > at) out.push({ text: raw.slice(at, m.index) });
      out.push({ text: link.label, href: link.href });
      at = m.index + url.length;
    }
    if (at < raw.length) out.push({ text: raw.slice(at) });
    return out;
  }
  /** Where a quote comes from, in a few words. */
  function sourceOf(item, day) {
    var from = { entry: 'From the work log', project: 'Project', job: 'Work', about: 'About', skill: 'Skill', education: 'Education', looking: 'Looking for', place: 'Based in', link: 'Link', resume: 'Resume' }[item.kind] || '';
    if (item.kind === 'entry') return [item.date ? day(item.date) : from, str(item.where, 200)].filter(Boolean).join(' · ');
    if (item.kind === 'project') return [str(item.title, 200), str(item.where, 200), str(item.when, 40), str(item.with, 200)].filter(Boolean).join(' · ');
    return [from, str(item.when, 40)].filter(Boolean).join(' · ');
  }
  /** The time of a message: "3 Mar 2026, 14:05", in the reader's own time. */
  function clock(iso, day) {
    var d = new Date(str(iso, 40));
    if (isNaN(d.getTime())) return '';
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    return day(d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate())) + ', ' + two(d.getHours()) + ':' + two(d.getMinutes());
  }
  /** What is wrong with the form, or "". The server checks it all again. */
  function wrong(f) {
    if (!f.name.trim()) return 'Write your name first.';
    if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(f.email.trim())) return 'Write your email address, so there is a way to reach you.';
    if (!f.text.trim()) return 'Write something first.';
    return '';
  }

  /** The part of the page a quote came from: the id of its section. A project and a link say it their own way. */
  function sectionOf(kind) { return { entry: 'log', project: 'projects', job: 'experience', about: 'about', skill: 'skills', education: 'education', looking: 'top', place: 'top', resume: 'top' }[kind] || ''; }
  /** An answer as text to copy: each quote, with where it stands. */
  function asText(items, day, from) {
    return items.map(function (i) { var where = i.kind === 'prepared' ? '' : sourceOf(i, day); return str(i.text) + (where ? '\n(' + where + ')' : ''); }).concat(from ? ['From ' + from] : []).join('\n\n');
  }

  root.FmwChat = { sectionOf: sectionOf, asText: asText, parts: parts, sourceOf: sourceOf, clock: clock, wrong: wrong, firstName: firstName };
  if (typeof document === 'undefined') return;

  var doc = document;
  function el(tag, cls, words) {
    var node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (words != null && words !== '') node.textContent = words;
    for (var i = 3; i < arguments.length; i++) if (arguments[i]) node.appendChild(arguments[i]);
    return node;
  }
  function button(words, cls, press) {
    var b = el('button', cls, words);
    b.type = 'button';
    b.addEventListener('click', press);
    return b;
  }

  /** Draws the panel once. `it`: handle, name, settings {ask, write, suggest, captcha}, preview, send, safeLink, day, home (the site's address),
   *  dialog (a window, from window.js), shut (close was pressed), project(slug) (opens that project, or null). */
  root.FmwChat.mount = function (it) {
    var who = firstName(it.name), view = '', secret = '', talk = null, timer = 0, looks = 0, wrote = '';
    var shut = function () { it.shut(); };
    var panel = it.dialog('wc', 'wc-title', shut);
    panel.setAttribute('aria-describedby', 'wc-sub');
    var title = el('h2', '', ''), sub = el('p', 'wc-sub', '');
    title.id = 'wc-title';
    title.tabIndex = -1;
    sub.id = 'wc-sub';
    var column = el('div', 'wc-column'), body = el('div', 'wc-body', '', column), foot = el('div', 'wc-foot'), tools = el('div', 'wc-tools');
    panel.appendChild(el('header', 'wc-head', '', face('wc-face'), el('div', 'wc-who', '', title, sub), tools, button('Close', 'wc-text', shut)));
    panel.appendChild(body);
    panel.appendChild(foot);
    /** The person's picture, or the first letter of their name. It says whose page this is, not who is typing. */
    function face(cls) {
      var box = el('span', cls, it.photo ? '' : who.charAt(0).toUpperCase());
      if (it.photo) { var img = el('img'); img.src = it.photo; img.alt = ''; box.appendChild(img); }
      box.setAttribute('aria-hidden', 'true');
      return box;
    }

    /** Puts the window away. What was asked and typed is still there when it is opened again. */
    function hide() { clearTimeout(timer); panel.hide_(); }
    function show(next, focus) {
      panel.show_();
      view = next;
      clearTimeout(timer);
      (focus || title).focus({ preventScroll: true });
    }
    function clear() { column.textContent = ''; foot.textContent = ''; tools.textContent = ''; panel.dataset.view = ''; }
    function down() { body.scrollTop = body.scrollHeight; }
    function problem(words) { var p = el('p', 'wc-problem', words); p.setAttribute('role', 'alert'); return p; }

    /** A box to write in that grows with its words (the style sheet copies them into a hidden twin), and a round button. Enter sends, Shift and Enter makes a new line. */
    function composer(words, max, send) {
      var form = el('form', 'wc-composer'), box = el('textarea'), grow = el('div', 'wc-grow', '', box), go = el('button', 'wc-go', '\u2191');
      box.rows = 1;
      box.maxLength = max;
      box.placeholder = words;
      box.setAttribute('aria-label', words);
      go.type = 'submit';
      go.setAttribute('aria-label', 'Send');
      go.disabled = true;
      var fit = function () {
        var low = body.scrollHeight - body.scrollTop - body.clientHeight < 8;   // the end stays in view while the box grows
        grow.dataset.words = box.value; go.disabled = !box.value.trim() || form.dataset.busy === 'yes';
        if (low && body.scrollTop > 0) down();
      };
      box.addEventListener('input', fit);
      box.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!go.disabled) form.requestSubmit(); } });
      grow.addEventListener('click', function () { box.focus(); });
      form.appendChild(grow);
      form.appendChild(go);
      form.addEventListener('submit', function (e) { e.preventDefault(); var text = box.value.trim(); if (text && form.dataset.busy !== 'yes') send(text); });
      return { form: form, box: box, fit: fit, set: function (text) { box.value = text; fit(); }, busy: function (yes) { form.dataset.busy = yes ? 'yes' : ''; fit(); } };
    }

    // ---- Who is asking or writing, if they want to say ----
    var as = '';
    function whoRow(words) {
      var box = el('div', 'wc-as'), label = el('span', '', words), all = [['recruiter', 'A recruiter'], ['manager', 'A hiring manager'], ['other', 'Someone else']].map(function (w) {
        var b = button(w[1], '', function () { as = as === w[0] ? '' : w[0]; mark(); });
        b.dataset.who = w[0];
        return b;
      });
      function mark() { all.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.who === as ? 'true' : 'false'); }); }
      label.id = 'wc-as';
      box.setAttribute('role', 'group');
      box.setAttribute('aria-labelledby', label.id);
      box.appendChild(label);
      all.forEach(function (b) { box.appendChild(b); });
      mark();
      return box;
    }

    // ---- Ask ----
    var asked = el('div', 'wc-log'), field = null, busy = false, turn = 0, half = '';
    asked.setAttribute('role', 'log');
    asked.setAttribute('aria-live', 'polite');
    asked.setAttribute('aria-label', 'Questions and answers');
    function drawAsk(about) {
      clear();
      panel.dataset.view = 'ask';
      title.textContent = 'Ask about ' + who;
      sub.textContent = 'Answers come from this page only';
      if (it.settings.write) tools.appendChild(button('Write to ' + who, 'wc-text', function () { drawWrite(''); }));
      var some = (Array.isArray(it.settings.suggest) ? it.settings.suggest : []).slice(0, 6), empty = !asked.childNodes.length;
      if (about) some = ['Tell me about ' + about].concat(some.filter(function (q) { return q !== 'Tell me about ' + about; })).slice(0, 5);
      var chips = el('ul', 'wc-chips');
      chips.setAttribute('aria-label', 'Questions you could ask');
      some.forEach(function (q) { chips.appendChild(el('li', '', '', button(str(q, 200), '', function () { ask(str(q, 200)); }))); });
      if (empty) column.appendChild(el('div', 'wc-start', '', face('wc-face wc-face-big'), el('h3', '', 'What would you like to know about ' + who + '?'),
        el('p', '', 'You get the words ' + who + ' published here, each with the place it comes from. Nothing is made up, and it is not ' + who + ' typing.' + (it.settings.write ? ' To reach ' + who + ', write a message.' : '')), some.length ? chips : null, whoRow('You are, if you want to say:')));
      else { column.appendChild(asked); if (about) column.appendChild(chips); fresh(); }
      field = composer('Ask about ' + who, 300, ask);
      field.set(half);
      field.box.addEventListener('input', function () { half = field.box.value; });
      field.busy(busy);
      foot.appendChild(field.form);
      foot.appendChild(el('p', 'wc-hint', 'Quotes from this page only. If it is not here, we say so.'));
      show('ask', field.box);
      if (empty) body.scrollTop = 0; else down();
    }
    /** "New conversation": what was asked is gone, and an answer still on its way is not shown. */
    function fresh() {
      tools.insertBefore(button('New conversation', 'wc-text', function () { turn += 1; busy = false; half = ''; asked.textContent = ''; drawAsk(''); }), tools.firstChild);
    }
    /** One quote, on a card that leads to the place it stands on the page. */
    function quote(item) {
      var box = el('blockquote', 'wc-quote'), link = item.kind === 'link' ? it.safeLink(item.text) : null;
      if (item.kind === 'link' && !link) return null;
      box.appendChild(link ? el('p', '', '', anchor(link)) : el('p', '', str(item.text)));
      if (item.kind === 'prepared') return box;
      var from = sourceOf(item, it.day), open = item.kind === 'project' && it.project(str(item.slug, 70)), place = it.place(sectionOf(item.kind)), go = open || (place && place.go);
      var foot = el('footer', '', '', from ? el('span', '', from) : null);
      if (go) {
        var b = button(open ? 'Open the project' : 'See it under ' + place.name, 'wc-see', go);
        if (place && place.name === 'Top of the page' && !open) b.textContent = 'See it on the page';
        foot.appendChild(b);
      }
      if (foot.childNodes.length) box.appendChild(foot);
      return box;
    }
    function anchor(link) {
      var a = el('a', '', link.label || link.text);
      a.href = link.href;
      a.rel = 'nofollow ugc noopener noreferrer';
      a.target = '_blank';
      return a;
    }
    function copyButton(words) {
      return button('Copy', 'wc-small', function (e) {
        var b = e.currentTarget, say = function (now) { b.textContent = now; setTimeout(function () { b.textContent = 'Copy'; }, 2000); };
        if (navigator.clipboard) navigator.clipboard.writeText(words).then(function () { say('Copied'); }, function () { say('Could not copy'); }); else say('Could not copy');
      });
    }
    function ask(q) {
      if (!q || busy) return;
      var now = turn, first = !asked.childNodes.length;
      busy = true;
      half = '';
      if (first) { column.textContent = ''; column.appendChild(asked); fresh(); }
      var chips = column.querySelector('.wc-chips');
      if (chips) chips.remove();
      if (field) { field.set(''); field.busy(true); field.box.focus({ preventScroll: true }); }
      var mine = el('p', 'wc-mine', '', el('span', 'wc-unseen', 'You asked: '));
      mine.appendChild(doc.createTextNode(q));
      asked.appendChild(mine);
      var dots = el('span', 'wc-dots', '', el('i'), el('i'), el('i'));
      dots.setAttribute('aria-hidden', 'true');
      var wait = el('div', 'wc-turn', '', face('wc-face'), el('p', 'wc-wait', '', dots, el('span', '', 'Looking through the page')));
      asked.appendChild(wait);
      down();
      it.send('public-ask', { handle: it.handle, q: q, as: as }).then(function (out) {
        if (now !== turn) return;   // a new conversation was begun
        busy = false;
        wait.remove();
        var said = el('div', 'wc-said'), after = el('div', 'wc-after');
        if (!out.ok) said.appendChild(problem(str(out.error, 300) || 'That did not work. Try again.'));
        else {
          var a = out.answer && typeof out.answer === 'object' ? out.answer : {}, items = (Array.isArray(a.items) ? a.items : []).slice(0, 6).map(function (i) { return i && typeof i === 'object' ? i : {}; });
          if (a.kind === 'none' || !items.length) {
            said.appendChild(el('p', '', 'Nothing on this page answers that.'));
            if (it.settings.write) after.appendChild(button('Ask ' + who + ' this', 'wc-pass', function () { drawWrite(q); }));
          } else {
            var words = str(a.phrased, 700);
            if (words) { said.appendChild(el('p', 'wc-words', words)); said.appendChild(el('p', 'wc-by', 'Written by software from these lines of the page:')); }
            else said.appendChild(el('p', 'wc-by', a.kind === 'prepared' ? who + ' wrote this answer beforehand:' : 'From ' + who + (/s$/i.test(who) ? '\u2019' : '\u2019s') + ' page:'));
            items.forEach(function (i) { var b = quote(i); if (b) said.appendChild(b); });
            if (a.more > 0) said.appendChild(el('p', 'wc-by', 'And ' + a.more + ' more on the page.'));
            after.appendChild(copyButton((words ? words + '\n\n' : '') + asText(items, it.day, it.home.replace(/^https?:\/\//, '') + '/' + it.handle)));
          }
        }
        if (after.childNodes.length) said.appendChild(after);
        var row = el('div', 'wc-turn', '', face('wc-face'), said);
        asked.appendChild(row);
        if (field) field.busy(false);
        // from the question down, so a long answer is read from its start
        if (view === 'ask') body.scrollTop = Math.max(0, mine.offsetTop - 20);
      });
    }

    // ---- Write ----
    function input(name, label, more) {
      var i = el(more && more.tall ? 'textarea' : 'input');
      i.name = name;
      i.id = 'wc-' + name;
      if (more) Object.keys(more).forEach(function (k) { if (k !== 'tall' && k !== 'hint') i[k] = more[k]; });
      var l = el('label', '', label);
      l.htmlFor = i.id;
      var hint = more && more.hint ? el('small', '', more.hint) : null;
      if (hint) { hint.id = i.id + '-hint'; i.setAttribute('aria-describedby', hint.id); }
      return { box: el('div', 'wc-field', '', l, i, hint), i: i };
    }
    function drawWrite(q) {
      clear();
      title.textContent = 'Write to ' + who;
      sub.textContent = 'It goes to ' + who + '\u2019s inbox, and the answer comes here';
      if (it.settings.ask) tools.appendChild(button('Back to questions', 'wc-text', function () { drawAsk(''); }));
      column.appendChild(el('p', 'wc-intro', 'A person reads this. You get a private link to come back to, and the answer appears there.'));
      var form = el('form', 'wc-write');
      form.noValidate = true;
      form.id = 'wc-form';
      var name = input('name', 'Your name', { maxLength: 80, autocomplete: 'name' });
      var email = input('email', 'Your email', { type: 'email', maxLength: 254, autocomplete: 'email', hint: 'Shown only to ' + who + '.' });
      var company = input('company', 'Company, if there is one', { maxLength: 100, autocomplete: 'organization' });
      var words = input('text', 'Your message', { tall: true, rows: 5, maxLength: 2000 });
      if (q) words.i.value = q + (/[?.!]$/.test(q) ? '' : '?');
      else if (wrote) words.i.value = wrote;
      // a field nobody sees: only a program fills it in
      var trap = input('website', 'Leave this empty', { autocomplete: 'off', tabIndex: -1 });
      trap.box.className = 'wc-trap';
      trap.box.setAttribute('aria-hidden', 'true');
      company.box.appendChild(whoRow('You are, if you want to say:'));
      [name.box, email.box, company.box, words.box, trap.box].forEach(function (b) { form.appendChild(b); });
      var check = captcha(form), said = el('div'), go = el('button', 'wc-send', 'Send');
      go.type = 'submit';
      go.setAttribute('form', form.id);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        said.textContent = '';
        var f = { handle: it.handle, name: name.i.value, email: email.i.value, company: company.i.value, text: words.i.value, website: trap.i.value, as: as };
        var bad = wrong(f) || (check.need() ? 'Please confirm you are not a robot first.' : '');
        if (bad) { said.appendChild(problem(bad)); (!f.name.trim() ? name : /email/.test(bad) ? email : words).i.focus(); return; }
        wrote = f.text;
        f.captcha = check.token();
        go.disabled = true;
        go.textContent = 'Sending';
        it.send('public-write', f).then(function (out) {
          go.disabled = false;
          go.textContent = 'Send';
          check.reset();
          if (!out.ok || !out.talk) { said.appendChild(out.ok ? el('p', '', 'Sent.') : problem(str(out.error, 300) || 'That did not work. Try again.')); return; }
          wrote = '';
          secret = str(out.secret, 60);
          talk = out.talk;
          drawTalk(true);
        });
      });
      column.appendChild(form);
      foot.appendChild(said);
      foot.appendChild(el('div', 'wc-end', '', go));
      show('write', name.i);
      body.scrollTop = 0;
    }
    /** Cloudflare Turnstile, only when the server says the form needs it. The one other site this page can ask. */
    function captcha(form) {
      var site = str(it.settings.captcha, 100), token = '', id = null, box;
      if (!site || it.preview) return { need: function () { return false; }, token: function () { return ''; }, reset: function () {} };
      box = el('div', 'wc-captcha');
      form.appendChild(box);
      var draw = function () { if (doc.contains(box) && root.turnstile) id = root.turnstile.render(box, { sitekey: site, callback: function (t) { token = t; }, 'expired-callback': function () { token = ''; }, 'error-callback': function () { token = ''; } }); };
      if (root.turnstile) setTimeout(draw, 0);
      else {
        var js = doc.createElement('script');
        js.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        js.async = true;
        js.onload = draw;
        doc.head.appendChild(js);
      }
      return { need: function () { return id !== null && !token; }, token: function () { return token; }, reset: function () { token = ''; if (id !== null && root.turnstile) root.turnstile.reset(id); } };
    }

    // ---- A talk ----
    function bubble(m) {
      var mine = m.from !== 'person', box = el('div', mine ? 'wc-msg wc-out' : 'wc-msg wc-in'), p = el('p');
      if (mine) p.textContent = str(m.text);
      else parts(m.text, it.safeLink).forEach(function (x) { p.appendChild(x.href ? anchor(x) : doc.createTextNode(x.text)); });
      box.appendChild(p);
      box.appendChild(el('small', '', (mine ? 'You' : firstName(talk.name)) + ' · ' + clock(m.at, it.day)));
      return box;
    }
    function drawTalk(first) {
      clear();
      var name = firstName(talk.name);
      title.textContent = 'You and ' + name;
      sub.textContent = talk.state === 'closed' ? 'This talk is closed.' : name + ' answers here';
      if (first) {
        var keep = el('div', 'wc-keep', '', el('b', '', 'Your message is on its way.'), el('p', '', 'Keep your private link: it is the way back to this talk, and to the answer. Whoever has it can read the talk.'));
        keep.appendChild(copyLink());
        column.appendChild(keep);
      }
      var log = el('div', 'wc-log wc-talk');
      log.setAttribute('role', 'log');
      log.setAttribute('aria-live', 'polite');
      (Array.isArray(talk.messages) ? talk.messages : []).forEach(function (m) { log.appendChild(bubble(m || {})); });
      column.appendChild(log);
      if (talk.state === 'open' && !talk.full) {
        var said = el('div'), more = composer('Your message to ' + name, 2000, function (text) {
          more.busy(true);
          said.textContent = '';
          it.send('public-say', { secret: secret, text: text }).then(function (out) {
            more.busy(false);
            if (!out.ok || !out.talk) { said.appendChild(problem(str(out.error, 300) || 'That did not work. Try again.')); return; }
            talk = out.talk;
            drawTalk(false);
          });
        });
        foot.appendChild(said);
        foot.appendChild(more.form);
      } else if (talk.full) foot.appendChild(el('p', 'wc-by', 'This talk is full. You can start a new one from the page.'));
      var row = el('div', 'wc-row');
      if (!first) row.appendChild(copyLink());
      row.appendChild(button(talk.quiet ? 'Email me when ' + name + ' answers' : 'Do not email me about this talk', 'wc-text', function () {
        it.send('public-quiet', { secret: secret, quiet: !talk.quiet }).then(function (out) { if (out.ok && out.talk) { talk = out.talk; drawTalk(first); } });
      }));
      foot.appendChild(row);
      show('talk');
      down();
      if (first) body.scrollTop = 0;
      looks = 0;
      again();
    }
    function copyLink() {
      var url = it.home + '/' + str(talk.handle, 40) + '#talk=' + secret;
      return button('Copy your private link', 'wc-text', function (e) {
        var b = e.currentTarget, done = function (words) { b.textContent = words; setTimeout(function () { b.textContent = 'Copy your private link'; }, 2500); };
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { done('Copied'); }, function () { byHand(b, url); }); else byHand(b, url);
      });
    }
    function byHand(b, url) { var i = el('input', 'wc-url'); i.value = url; i.readOnly = true; i.setAttribute('aria-label', 'Your private link'); b.replaceWith(i); i.select(); }
    /** Looks for an answer while the talk is open and in view: every half minute, then more slowly. */
    function again() {
      clearTimeout(timer);
      if (view !== 'talk' || !panel.open || it.preview) return;
      timer = setTimeout(function () {
        if (doc.visibilityState !== 'visible') { again(); return; }
        looks += 1;
        it.send('public-talk', { secret: secret }).then(function (out) {
          if (view !== 'talk' || !panel.open) return;
          if (out.ok && out.talk && (out.talk.messages.length !== talk.messages.length || out.talk.state !== talk.state)) {
            var box = foot.querySelector('textarea'), typed = box ? box.value : '', held = box && doc.activeElement === box;
            talk = out.talk;
            drawTalk(false);
            box = foot.querySelector('textarea');
            if (box) { box.value = typed; box.dispatchEvent(new Event('input')); if (held) box.focus(); }
          } else again();
        });
      }, looks < 20 ? 30000 : 120000);
    }
    function openTalk(s) {
      secret = s;
      clear();
      title.textContent = 'Your talk';
      sub.textContent = '';
      column.appendChild(el('p', 'wc-wait', 'Looking.'));
      show('open');
      it.send('public-talk', { secret: s }).then(function (out) {
        if (out.ok && out.talk) { talk = out.talk; drawTalk(false); return; }
        column.textContent = '';
        column.appendChild(problem(str(out.error, 300) || 'That did not work. Try again.'));
      });
    }

    return {
      open: function (what, about) {
        if (what === 'ask' && it.settings.ask) drawAsk(about || '');
        else if (it.settings.write) { if (talk && secret) drawTalk(false); else drawWrite(about ? 'About ' + about + ': ' : ''); }
      },
      talk: openTalk,
      hide: hide,
      /** The page changed (in the app's preview): the panel starts again with what is true now. */
      update: function (now) {
        it = now; who = firstName(now.name);
        turn += 1; busy = false;
        if (!panel.open) { asked.textContent = ''; return; }
        if (view === 'ask') { if (it.settings.ask) { asked.textContent = ''; var had = doc.activeElement; drawAsk(''); if (had && doc.contains(had)) had.focus(); } else it.shut(); }
        else if (!it.settings.write) it.shut();
      },
    };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
