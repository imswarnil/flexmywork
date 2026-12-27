// The windows over the public page: a project, a job, a certificate. One native <dialog>, filled again for each.
// p.js decides what is open and what the address says; this file draws it and reports what was pressed.
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;
  var doc = document;

  /** One element. `words` is always set as text; anything after it is put inside. */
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

  /** What every window of the page does: Esc and a press outside ask to close, and the page behind stays still. */
  function dialog(cls, titleId, onShut) {
    var box = el('dialog', cls), outside = false;
    box.setAttribute('aria-labelledby', titleId);
    function isOutside(e) { var r = box.getBoundingClientRect(); return e.target === box && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); }
    box.addEventListener('cancel', function (e) { if (e.target === box && e.cancelable) { e.preventDefault(); onShut(); } });   // when it may not be stopped, 'close' follows
    box.addEventListener('close', function () { if (box.wanted) { box.wanted = false; onShut(); } });   // closed by the browser itself
    box.addEventListener('pointerdown', function (e) { outside = isOutside(e); });
    box.addEventListener('click', function (e) { if (outside && isOutside(e)) onShut(); outside = false; });
    box.show_ = function () { box.wanted = true; if (!box.open) box.showModal(); };
    box.hide_ = function () { box.wanted = false; if (box.open) box.close(); };
    doc.body.appendChild(box);
    return box;
  }

  function facts(rows) {
    var dl = el('dl', 'win-facts');
    rows.forEach(function (r) { if (r[1]) dl.appendChild(el('div', '', '', el('dt', '', r[0]), typeof r[1] === 'string' ? el('dd', '', r[1]) : el('dd', '', '', r[1]))); });
    return dl.childNodes.length ? dl : null;
  }
  function part(title, body) { return el('section', 'win-part', '', el('h3', '', title), body); }

  /** The pictures, one at a time, with what each shows. */
  function gallery(images, name, thumbs) {
    var small = [], at = 0, img = el('img'), says = el('figcaption'), count = el('span'), fig = el('figure', 'win-pictures', '', el('div', 'win-stage', '', img));
    function show(step) {
      at = (at + step + images.length) % images.length;
      img.src = images[at].src;
      img.alt = images[at].alt || images[at].caption || 'A picture of ' + name;
      says.textContent = images[at].caption;
      small.forEach(function (b, i) { if (i === at) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      count.textContent = 'Picture ' + (at + 1) + ' of ' + images.length;
    }
    if (images.length > 1) {
      var back = button('\u2190', '', function () { show(-1); }), on = button('\u2192', '', function () { show(1); });
      back.setAttribute('aria-label', 'Previous picture');
      on.setAttribute('aria-label', 'Next picture');
      count.setAttribute('aria-live', 'polite');
      fig.appendChild(el('div', 'win-turn', '', back, on, count));
    }
    fig.appendChild(says);
    if (thumbs && images.length > 1) {
      var strip = el('div', 'win-strip');
      images.forEach(function (one, i) {
        var pic = el('img'), b = button('', '', function () { show(i - at); });
        pic.src = one.src; pic.alt = ''; pic.loading = 'lazy';
        b.setAttribute('aria-label', 'Picture ' + (i + 1) + (one.alt || one.caption ? ': ' + (one.alt || one.caption) : ''));
        b.appendChild(pic);
        small.push(b);
        strip.appendChild(b);
      });
      fig.appendChild(strip);
      fig.className += ' win-sized';
    }
    show(0);
    return fig;
  }

  /**
   * `it` gives: anchor(link), opener(key, words) for a link to another window, who (first name), ask(name) for a button or null,
   * go(key) for the one beside this, shut().
   */
  root.FmwWindow = { el: el, button: button, dialog: dialog, make: function (it) {
    var box = dialog('win', 'win-title', it.shut), now = null;
    var NAMES = { project: 'Project', job: 'Job', certificate: 'Certificate' };

    var DRAW = {
      project: function (p, body) {
        if (p.summary) body.appendChild(el('p', 'win-lead', p.summary));
        if (p.images.length) body.appendChild(gallery(p.images, p.name, it.thumbs()));
        var story = el('div', 'win-story'), side = el('div', 'win-side');
        if (p.about) story.appendChild(part('What it is', el('p', 'win-text', p.about)));
        if (p.problem) story.appendChild(part('The problem', el('p', 'win-text', p.problem)));
        if (p.features.length) {
          var does = el('ul', 'win-did');
          p.features.forEach(function (f, i) {
            var line = el('li', '', f), src = p.featureShots[i];
            if (src) {
              var shot = el('img', 'win-shot');
              shot.src = src; shot.alt = ''; shot.loading = 'lazy';
              line.appendChild(shot);
            }
            does.appendChild(line);
          });
          story.appendChild(part('What it does', does));
        }
        if (p.highlights.length) {
          var did = el('ul', 'win-did');
          p.highlights.forEach(function (h) { did.appendChild(el('li', '', h)); });
          story.appendChild(part('What ' + it.who() + ' did', did));
        }
        if (p.outcome) story.appendChild(part('What came of it', el('p', 'win-text', p.outcome)));
        if (p.results.length) {
          var figures = el('dl', 'win-results');
          p.results.forEach(function (r) {
            var one = el('div', '', '', el('dt', '', r.label), el('dd', '', r.value));
            if (r.before) one.appendChild(el('dd', 'win-from', 'from ' + r.before));
            if (r.how) one.appendChild(el('dd', 'win-how', r.how));
            figures.appendChild(one);
          });
          story.appendChild(part('In figures', figures));
        }
        if (p.learned) story.appendChild(part('What ' + it.who() + ' learned', el('p', 'win-text', p.learned)));
        var where = null;
        if (p.links.length) {
          where = el('ul');
          p.links.forEach(function (l) { where.appendChild(el('li', '', '', it.anchor(l))); });
        }
        var rows = facts([['Role', p.role], ['At', p.at], ['When', p.dates], ['Team', p.team], ['Status', p.status], ['Built with', p.tech.join(', ')], [p.links.length > 1 ? 'Links' : 'Link', where]]);
        if (rows) side.appendChild(rows);
        var ask = it.ask(p.name);
        if (ask) side.appendChild(ask);
        body.appendChild(el('div', 'win-cols' + (story.childNodes.length ? '' : ' win-alone'), '', story.childNodes.length ? story : null, side.childNodes.length ? side : null));
      },
      job: function (j, body) {
        var rows = facts([['Company', j.company], ['When', j.dates], ['Place', j.place], ['Field', j.industry]]);
        if (rows) { rows.className += ' win-row'; body.appendChild(rows); }
        if (!j.projects.length) return;
        var ul = el('ul', 'win-list');
        j.projects.forEach(function (p) {
          var li = el('li', '', '', el('h4', '', p.key ? '' : p.name, p.key ? it.opener(p.key, p.name) : null));
          if (p.summary || p.about) li.appendChild(el('p', '', p.summary || p.about));
          if (p.tech.length) li.appendChild(el('p', 'win-soft', p.tech.join(', ')));
          ul.appendChild(li);
        });
        body.appendChild(part('What ' + it.who() + ' worked on', ul));
      },
      certificate: function (c, body) {
        var rows = facts([['Held by', it.name()], ['Date', c.date]]);
        if (rows) { rows.className += ' win-row'; body.appendChild(rows); }
      },
    };

    /** Shows one. `quiet` when the page behind was only drawn again: where the reader is stays as it was. */
    function show(found, quiet) {
      var same = quiet && box.open && now && now.item.key === found.item.key, top = box.scrollTop;
      now = found;
      var n = found.all.length, title = el('h2', '', found.item.name || found.item.title), body = el('div', 'win-body', '', title);
      title.id = 'win-title';
      title.tabIndex = -1;
      DRAW[found.kind](found.item, body);
      var bar = el('div', 'win-bar', '', el('span', 'win-count', NAMES[found.kind] + (n > 1 ? ' ' + (found.at + 1) + ' of ' + n : '')));
      if (n > 1) { bar.appendChild(button('Previous', 'win-btn', function () { step(-1); })); bar.appendChild(button('Next', 'win-btn', function () { step(1); })); }
      bar.appendChild(button('Close', 'win-btn win-shut', it.shut));
      box.textContent = '';
      box.dataset.kind = found.kind;
      box.appendChild(bar);
      box.appendChild(body);
      box.show_();
      box.scrollTop = same ? top : 0;
      if (!same) title.focus({ preventScroll: true });
    }
    function step(by) { it.go(now.all[(now.at + by + now.all.length) % now.all.length].key); }
    box.addEventListener('keydown', function (e) {
      if (!now || now.all.length < 2 || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); }
    });
    return { show: show, hide: function () { box.hide_(); }, isOpen: function () { return box.open; } };
  } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
