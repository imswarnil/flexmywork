// The chat on a public page: "Ask about <name>", "Write to <name>", and a talk opened by its private link.
// Loaded by p.js only when it is needed. It draws one panel and keeps nothing in the browser.
//   - Answers are quotes from what the person published, made by the server (services/app/src/siteask.mjs).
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

  root.FmwChat = { parts: parts, sourceOf: sourceOf, clock: clock, wrong: wrong, firstName: firstName };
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

  /** Draws the panel once. `it`: handle, name, settings {ask, write, suggest, captcha}, preview, send, safeLink, day. */
  root.FmwChat.mount = function (it) {
    var who = firstName(it.name), view = '', lastFocus = null, secret = '', talk = null, timer = 0, looks = 0, wrote = '';
    var panel = el('section', 'wc');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-labelledby', 'wc-title');
    panel.hidden = true;
    var title = el('h2', '', ''), sub = el('p', 'wc-sub', '');
    title.id = 'wc-title';
    title.tabIndex = -1;
    var shut = button('Close', 'wc-close', close);
    var body = el('div', 'wc-body'), foot = el('div', 'wc-foot');
    panel.appendChild(el('header', 'wc-head', '', el('div', '', '', title, sub), shut));
    panel.appendChild(body);
    panel.appendChild(foot);
    panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    doc.body.appendChild(panel);

    function close() {
      panel.hidden = true;
      doc.body.classList.remove('wc-on');
      clearTimeout(timer);
      if (lastFocus && doc.contains(lastFocus)) lastFocus.focus(); else { var b = doc.getElementById('chat-open'); if (b) b.focus(); }
    }
    function show(next, focus) {
      if (panel.hidden) { lastFocus = doc.activeElement; panel.hidden = false; doc.body.classList.add('wc-on'); }
      view = next;
      clearTimeout(timer);
      if (focus) focus.focus({ preventScroll: true }); else title.focus({ preventScroll: true });
    }
    function clear() { body.textContent = ''; foot.textContent = ''; }
    function down() { body.scrollTop = body.scrollHeight; }
    function problem(words) { var p = el('p', 'wc-problem', words); p.setAttribute('role', 'alert'); return p; }

    // ---- Ask ----
    var asked = el('div', 'wc-log'), chips, field, busy = false;
    asked.setAttribute('role', 'log');
    asked.setAttribute('aria-live', 'polite');
    function drawAsk(about) {
      clear();
      title.textContent = 'Ask about ' + who;
      sub.textContent = 'Answers come from what ' + who + ' published. For anything else, write to ' + who + '.';
      if (!it.settings.write) sub.textContent = 'Answers come from what ' + who + ' published here.';
      body.appendChild(asked);
      var some = (Array.isArray(it.settings.suggest) ? it.settings.suggest : []).slice(0, 6);
      if (about) some = ['Tell me about ' + about].concat(some.filter(function (q) { return q !== 'Tell me about ' + about; })).slice(0, 5);
      chips = el('ul', 'wc-chips');
      chips.setAttribute('aria-label', 'Questions you could ask');
      some.forEach(function (q) { chips.appendChild(el('li', '', '', button(str(q, 200), '', function () { ask(str(q, 200)); }))); });
      if (!asked.childNodes.length || about) body.appendChild(chips);
      var form = el('form', 'wc-ask');
      field = el('input');
      field.type = 'text';
      field.maxLength = 300;
      field.autocomplete = 'off';
      field.placeholder = 'Type a question';
      field.setAttribute('aria-label', 'Your question about ' + who);
      var go = el('button', '', 'Ask');
      go.type = 'submit';
      form.appendChild(field);
      form.appendChild(go);
      form.addEventListener('submit', function (e) { e.preventDefault(); ask(field.value.trim()); });
      foot.appendChild(form);
      if (it.settings.write) foot.appendChild(button('Write to ' + who, 'wc-text', function () { drawWrite(''); }));
      show('ask', field);
      down();
    }
    function quote(item) {
      var box = el('blockquote', 'wc-quote');
      if (item.kind === 'link') {
        var link = it.safeLink(item.text);
        if (!link) return null;
        box.appendChild(el('p', '', '', anchor(link)));
      } else box.appendChild(el('p', '', str(item.text)));
      var from = item.kind === 'prepared' ? '' : sourceOf(item, it.day);
      if (from) box.appendChild(el('footer', '', from));
      return box;
    }
    function anchor(link) {
      var a = el('a', '', link.label || link.text);
      a.href = link.href;
      a.rel = 'noopener noreferrer nofollow';
      a.target = '_blank';
      return a;
    }
    function ask(q) {
      if (!q || busy) return;
      busy = true;
      if (chips) chips.remove();
      field.value = '';
      asked.appendChild(el('p', 'wc-mine', q));
      var wait = el('p', 'wc-wait', 'Looking.');
      asked.appendChild(wait);
      down();
      it.send('public-ask', { handle: it.handle, q: q }).then(function (out) {
        busy = false;
        wait.remove();
        var said = el('div', 'wc-said');
        if (!out.ok) said.appendChild(problem(str(out.error, 300) || 'That did not work. Try again.'));
        else {
          var a = out.answer && typeof out.answer === 'object' ? out.answer : {}, items = Array.isArray(a.items) ? a.items : [];
          if (a.kind === 'none' || !items.length) {
            said.appendChild(el('p', '', 'Nothing on this page answers that.'));
            if (it.settings.write) said.appendChild(button('Ask ' + who + ' this', 'wc-pass', function () { drawWrite(q); }));
          } else {
            said.appendChild(el('p', 'wc-by', a.kind === 'prepared' ? who + ' answered this:' : who + ' published:'));
            items.slice(0, 6).forEach(function (i) { var b = quote(i || {}); if (b) said.appendChild(b); });
            if (a.more > 0) said.appendChild(el('p', 'wc-by', 'And ' + a.more + ' more on the page.'));
          }
        }
        asked.appendChild(said);
        // from the question down, so a long answer is read from its start
        if (view === 'ask') { var mine = said.previousSibling; body.scrollTop = Math.max(0, (mine ? mine.offsetTop : said.offsetTop) - 12); }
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
      sub.textContent = 'It goes to the inbox of ' + who + ', and the answer comes here. You get a private link to come back to.';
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
      [name.box, email.box, company.box, words.box, trap.box].forEach(function (b) { form.appendChild(b); });
      var check = captcha(form), said = el('div'), go = el('button', 'wc-send', 'Send');
      go.type = 'submit';
      go.setAttribute('form', form.id);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        said.textContent = '';
        var f = { handle: it.handle, name: name.i.value, email: email.i.value, company: company.i.value, text: words.i.value, website: trap.i.value };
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
      body.appendChild(form);
      foot.appendChild(said);
      foot.appendChild(el('div', 'wc-end', '', go, it.settings.ask ? button('Back to questions', 'wc-text', function () { drawAsk(''); }) : null));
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
      sub.textContent = talk.state === 'closed' ? 'This talk is closed.' : name + ' answers here. Come back with your private link.';
      if (first) {
        var keep = el('div', 'wc-keep', '', el('b', '', 'Your message is on its way.'), el('p', '', 'Keep your private link: it is the way back to this talk, and to the answer. Whoever has it can read the talk.'));
        keep.appendChild(copyLink());
        body.appendChild(keep);
      }
      var log = el('div', 'wc-log wc-talk');
      log.setAttribute('role', 'log');
      log.setAttribute('aria-live', 'polite');
      (Array.isArray(talk.messages) ? talk.messages : []).forEach(function (m) { log.appendChild(bubble(m || {})); });
      body.appendChild(log);
      if (talk.state === 'open' && !talk.full) {
        var form = el('form', 'wc-ask'), words = el('textarea'), go = el('button', '', 'Send'), said = el('div');
        words.rows = 2;
        words.maxLength = 2000;
        words.placeholder = 'Write more';
        words.setAttribute('aria-label', 'Your message to ' + name);
        go.type = 'submit';
        form.appendChild(words);
        form.appendChild(go);
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var text = words.value.trim();
          if (!text) return;
          go.disabled = true;
          said.textContent = '';
          it.send('public-say', { secret: secret, text: text }).then(function (out) {
            go.disabled = false;
            if (!out.ok || !out.talk) { said.appendChild(problem(str(out.error, 300) || 'That did not work. Try again.')); return; }
            talk = out.talk;
            drawTalk(false);
          });
        });
        foot.appendChild(said);
        foot.appendChild(form);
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
      var url = location.origin + '/p/' + str(talk.handle, 40) + '#talk=' + secret;
      return button('Copy your private link', 'wc-text', function (e) {
        var b = e.currentTarget, done = function (words) { b.textContent = words; setTimeout(function () { b.textContent = 'Copy your private link'; }, 2500); };
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { done('Copied'); }, function () { byHand(b, url); }); else byHand(b, url);
      });
    }
    function byHand(b, url) { var i = el('input', 'wc-url'); i.value = url; i.readOnly = true; i.setAttribute('aria-label', 'Your private link'); b.replaceWith(i); i.select(); }
    /** Looks for an answer while the talk is open and in view: every half minute, then more slowly. */
    function again() {
      clearTimeout(timer);
      if (view !== 'talk' || panel.hidden || it.preview) return;
      timer = setTimeout(function () {
        if (doc.visibilityState !== 'visible') { again(); return; }
        looks += 1;
        it.send('public-talk', { secret: secret }).then(function (out) {
          if (view !== 'talk' || panel.hidden) return;
          if (out.ok && out.talk && (out.talk.messages.length !== talk.messages.length || out.talk.state !== talk.state)) {
            var box = foot.querySelector('textarea'), half = box ? box.value : '', held = box && doc.activeElement === box;
            talk = out.talk;
            drawTalk(false);
            box = foot.querySelector('textarea');
            if (box) { box.value = half; if (held) box.focus(); }
          } else again();
        });
      }, looks < 20 ? 30000 : 120000);
    }
    function openTalk(s) {
      secret = s;
      clear();
      title.textContent = 'Your talk';
      sub.textContent = '';
      body.appendChild(el('p', 'wc-wait', 'Looking.'));
      show('open');
      it.send('public-talk', { secret: s }).then(function (out) {
        if (out.ok && out.talk) { talk = out.talk; drawTalk(false); return; }
        body.textContent = '';
        body.appendChild(problem(str(out.error, 300) || 'That did not work. Try again.'));
      });
    }

    return {
      open: function (what, about) {
        if (what === 'ask' && it.settings.ask) drawAsk(about || '');
        else if (it.settings.write) { if (talk && secret) drawTalk(false); else drawWrite(about ? 'About ' + about + ': ' : ''); }
      },
      talk: openTalk,
      /** The page changed (in the app's preview): the panel starts again with what is true now. */
      update: function (now) {
        it = now; who = firstName(now.name);
        if (panel.hidden) { asked.textContent = ''; return; }
        if (view === 'ask') { if (it.settings.ask) { asked.textContent = ''; var had = doc.activeElement; drawAsk(''); if (had && doc.contains(had)) had.focus(); } else close(); }
        else if (!it.settings.write) close();
      },
    };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
