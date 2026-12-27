// Asks for the details, fills the form, and says on the page what was filled and what was not. It goes on looking for a while,
// because many forms are drawn late or come in steps. It never presses anything: sending is the person's.
(async () => {
  const FMW = globalThis.FMW;
  if (FMW.running) { FMW.running(); return; }
  FMW.running = () => {};
  const { packet } = (await chrome.runtime.sendMessage({ kind: 'take' }).catch(() => null)) || {};
  if (!packet) { FMW.running = null; return; }

  const WHY = { sensitive: 'We never answer this one', consent: 'Yours to tick', empty: 'You have not saved this one', choose: 'Pick this in the list of the page', unknown: 'Yours to answer' };
  const css = new CSSStyleSheet();
  css.replaceSync(`:host { all: initial; position: fixed; right: 20px; bottom: 20px; z-index: 2147483647; color-scheme: light dark;
      --ink: #16181d; --soft: #5a5d66; --line: #e7e3da; --edge: #d5d0c4; --page: #fff; --sunken: #f3f1ec; --need: #b93c0c; }
    @media (prefers-color-scheme: dark) { :host { --ink: #f3f2ee; --soft: #a9acb5; --line: #33363c; --edge: #3a3d44; --page: #1a1c1f; --sunken: #26282d; --need: #ff9d75; } }
    .box { width: 348px; max-width: calc(100vw - 32px); max-height: min(64vh, 560px); display: flex; flex-direction: column; overflow: hidden; box-sizing: border-box; border: 1px solid var(--line); border-radius: 18px; background: var(--page); color: var(--ink); font: 400 14.5px/1.5 system-ui, sans-serif; box-shadow: 0 18px 48px -8px rgba(16, 17, 19, .34); }
    .box.new { animation: rise .42s cubic-bezier(.2, 1.12, .32, 1) both; } @keyframes rise { from { opacity: 0; transform: translateY(26px) scale(.95); } }
    .head { padding: 14px 14px 12px 18px; border-bottom: 1px solid var(--line); } .in { padding: 14px 18px 18px; overflow: auto; overscroll-behavior: contain; }
    h2 { margin: 0; font-size: 16px; } p { margin: 0; } h3 { margin: 16px 0 4px; font-size: 14.5px; } ul { margin: 0; padding: 0; list-style: none; } li { padding: 9px 0; border-top: 1px solid var(--line); overflow-wrap: anywhere; } li:first-child { border-top: 0; } small { display: block; color: var(--soft); font-size: 13px; }
    .row { display: flex; justify-content: space-between; align-items: center; gap: 8px; } .foot { margin-top: 14px; } .words { min-width: 0; } .need { color: var(--need); font-weight: 600; }
    .bar { height: 6px; margin: 0 0 12px; border-radius: 3px; overflow: hidden; background: var(--sunken); } .bar i { display: block; height: 100%; border-radius: 3px; background: #20a39e; }
    button { min-height: 38px; padding: 0 14px; border: 1px solid var(--edge); border-radius: 9px; background: var(--page); color: inherit; font: inherit; font-weight: 600; cursor: pointer; } button:hover { background: var(--sunken); } .small { min-height: 30px; padding: 0 10px; font-size: 13px; flex: none; } button:focus-visible { outline: 2px solid #ff5a1f; outline-offset: 2px; }
    @media (prefers-reduced-motion: reduce) { .box.new { animation: none; } }`);
  const el = (tag, text, more = {}) => Object.assign(document.createElement(tag), text === undefined ? {} : { textContent: text }, more);
  const host = el('div'), root = host.attachShadow({ mode: 'closed' }), all = [];
  root.adoptedStyleSheets = [css];
  let closed = false, told = 0, was = '';

  const top = window === window.top, begun = Date.now();
  const copy = (value) => { const b = el('button', 'Copy', { className: 'small', title: value }); b.onclick = async () => { try { await navigator.clipboard.writeText(value); b.textContent = 'Copied'; } catch { b.textContent = value; } }; return b; };
  /** The card: a line at the top that stays, and what is under it scrolls. It moves only when it first comes. */
  function card(title, ...inside) {
    const box = el('div', undefined, { className: host.isConnected ? 'box' : 'box new' }), head = el('div', undefined, { className: 'row head' }), shut = el('button', 'Close', { className: 'small' }), body = el('div', undefined, { className: 'in' });
    box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Flexmywork Apply');
    shut.onclick = () => { closed = true; host.remove(); };
    head.append(el('h2', title), shut); body.append(...inside); box.append(head, body);
    const at = root.querySelector('.in')?.scrollTop || 0;
    show(box); body.scrollTop = at;
  }
  function show(box) { root.replaceChildren(box); if (!host.isConnected) document.documentElement.append(host); }
  /** Nothing to fill yet. Said out loud, because silence looks like it is broken. */
  function wait() {
    if (closed || !top || was === 'wait' || Date.now() - begun < 2500 || [...document.querySelectorAll('iframe')].some((f) => /greenhouse|lever|ashby|smartrecruiters|workable|recruitee/.test(f.src))) return;
    was = 'wait';
    card('No form here yet', el('p', 'If this page has an Apply button, press it. We fill in the form as soon as it opens.'));
  }
  function draw(left) {
    if (closed) return;
    const now = JSON.stringify([all, left]);
    if (now === was) return;
    was = now;
    const parts = [], bar = el('div', undefined, { className: 'bar' }), part = el('i');
    part.style.width = `${Math.round((100 * all.length) / (all.length + left.length))}%`; bar.append(part);
    parts.push(bar, el('p', 'Nothing was sent. Read it all through, then send it yourself with the button of this page.'));
    if (left.length) {
      const list = el('ul');
      for (const x of [...left].sort((a, b) => Number(!!b.need) - Number(!!a.need)).slice(0, 40)) {
        const li = el('li', undefined, { className: 'row' }), said = el('div', x.label, { className: 'words' }), why = el('small', x.value ? `${WHY[x.why] || WHY.unknown}: ${x.value.slice(0, 80)}` : WHY[x.why] || WHY.unknown);
        if (x.need) why.prepend(el('span', 'Needed. ', { className: 'need' }));
        said.append(why); li.append(said); if (x.value) li.append(copy(x.value)); list.append(li);
      }
      parts.push(el('h3', `Left for you: ${left.length}`), list);
    }
    const foot = el('div', undefined, { className: 'row foot' }), again = el('button', 'Fill what is new');
    again.onclick = () => look(); foot.append(again); parts.push(foot);
    card(`${all.length} ${all.length === 1 ? 'field' : 'fields'} filled`, ...parts);
  }
  function look() {
    if (Date.now() > stop) return end();
    const { filled, left } = FMW.fillPage(packet);
    all.push(...filled);
    const yours = left.filter((x) => !['type', 'off'].includes(x.why));
    if (all.length) draw(yours); else wait();
    if (filled.length || (told && told !== yours.length)) { told = yours.length; chrome.runtime.sendMessage({ kind: 'filled', filled: all.length, left: yours.length }).catch(() => {}); }   // numbers only; from here on only this page has the details
  }
  const stop = Date.now() + 30 * 60 * 1000;
  let timer = 0;
  const watch = new MutationObserver((list) => { if (list.every((m) => m.target === host)) return; clearTimeout(timer); timer = setTimeout(look, 500); });
  const again = setInterval(() => { if (document.visibilityState === 'visible') look(); }, 2000);   // a page's own building blocks change without our hearing of it
  const end = () => { clearInterval(again); watch.disconnect(); FMW.running = null; };
  FMW.running = () => { closed = false;  was = ''; look(); };
  watch.observe(document.documentElement, { childList: true, subtree: true });
  look();
})();
