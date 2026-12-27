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
  css.replaceSync(`:host { all: initial; position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; }
    .box { width: 320px; max-width: calc(100vw - 32px); max-height: 60vh; overflow: auto; box-sizing: border-box; padding: 16px; border: 1px solid #d9d6cd; border-radius: 14px; background: #fff; color: #14161a; font: 400 14.5px/1.45 system-ui, sans-serif; box-shadow: 0 12px 32px rgba(20, 22, 26, .18); }
    h2 { margin: 0; font-size: 16px; } p { margin: 6px 0 0; } h3 { margin: 12px 0 4px; font-size: 14.5px; } ul { margin: 0; padding: 0; list-style: none; } li { padding: 4px 0; border-top: 1px solid #eceae3; overflow-wrap: anywhere; } small { display: block; color: #5b5f69; font-size: 13px; }
    .row { display: flex; justify-content: space-between; align-items: center; gap: 8px; } .foot { margin-top: 12px; } .words { min-width: 0; } .need { color: #b93c0c; font-weight: 600; } .small { min-height: 30px; padding: 0 10px; font-size: 13px; flex: none; } button { min-height: 36px; padding: 0 12px; border: 1px solid #d9d6cd; border-radius: 9px; background: #fff; color: inherit; font: inherit; font-weight: 600; cursor: pointer; } button:focus-visible { outline: 2px solid #ff5a1f; outline-offset: 2px; }`);
  const el = (tag, text, more = {}) => Object.assign(document.createElement(tag), text === undefined ? {} : { textContent: text }, more);
  const host = el('div'), root = host.attachShadow({ mode: 'closed' }), all = [];
  root.adoptedStyleSheets = [css];
  let closed = false, told = 0, was = '';

  const top = window === window.top, begun = Date.now();
  const copy = (value) => { const b = el('button', 'Copy', { className: 'small', title: value }); b.onclick = async () => { try { await navigator.clipboard.writeText(value); b.textContent = 'Copied'; } catch { b.textContent = value; } }; return b; };
  function show(box) { root.replaceChildren(box); if (!host.isConnected) document.documentElement.append(host); }
  /** Nothing to fill yet. Said out loud, because silence looks like it is broken. */
  function wait() {
    if (closed || !top || was === 'wait' || Date.now() - begun < 2500 || [...document.querySelectorAll('iframe')].some((f) => /greenhouse|lever|ashby|smartrecruiters|workable|recruitee/.test(f.src))) return;
    was = 'wait';
    const box = el('div', undefined, { className: 'box' }), head = el('div', undefined, { className: 'row' }), shut = el('button', 'Close', { className: 'small' });
    box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Flexmywork Apply');
    shut.onclick = () => { closed = true; host.remove(); };
    head.append(el('h2', 'No form here yet'), shut);
    box.append(head, el('p', "If this page has an Apply button, press it. We fill in the form as soon as it opens."));
    show(box);
  }
  function draw(left) {
    if (closed) return;
    const now = JSON.stringify([all, left]);
    if (now === was) return;
    was = now;
    const box = el('div', undefined, { className: 'box' }), head = el('div', undefined, { className: 'row' }), shut = el('button', 'Close', { className: 'small' });
    box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Flexmywork Apply');
    shut.onclick = () => { closed = true; host.remove(); };
    head.append(el('h2', `${all.length} ${all.length === 1 ? 'field' : 'fields'} filled`), shut);
    box.append(head, el('p', 'Nothing was sent. Read it all through, then send it yourself with the button of this page.'));
    if (left.length) {
      const list = el('ul');
      for (const x of [...left].sort((a, b) => Number(!!b.need) - Number(!!a.need)).slice(0, 40)) {
        const li = el('li', undefined, { className: 'row' }), said = el('div', x.label, { className: 'words' }), why = el('small', x.value ? `${WHY[x.why] || WHY.unknown}: ${x.value.slice(0, 80)}` : WHY[x.why] || WHY.unknown);
        if (x.need) why.prepend(el('span', 'Needed. ', { className: 'need' }));
        said.append(why); li.append(said); if (x.value) li.append(copy(x.value)); list.append(li);
      }
      box.append(el('h3', `Left for you: ${left.length}`), list);
    }
    const foot = el('div', undefined, { className: 'row foot' }), again = el('button', 'Fill what is new');
    again.onclick = () => look(); foot.append(again); box.append(foot);
    show(box);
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
