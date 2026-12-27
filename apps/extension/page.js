// Reading a form and writing into it. The page belongs to somebody else and is not trusted: only fields a person can see are
// filled, a field that has something in it is left as it is, and nothing is ever pressed.
(() => {
  const FMW = (globalThis.FMW ??= {});
  if (FMW.fillPage) return;
  const FIELDS = 'input, textarea, select';
  const trim = (v) => (v || '').replace(/\s+/g, ' ').trim().slice(0, 400);
  const seen = (el) => {
    if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2 && r.right + scrollX > 0 && r.bottom + scrollY > 0;
  };
  // A file field is often hidden behind a drawn button: then something around it must be on the screen.
  const inView = (el) => (el.type === 'file' ? seen(el) || [...(el.labels || [])].some(seen) || !!(el.parentElement && seen(el.parentElement)) : seen(el));
  const inside = (el) => el.shadowRoot || (el.localName.includes('-') && globalThis.chrome?.dom?.openOrClosedShadowRoot?.(el)) || null;
  /** Every field, also the ones inside a page's own building blocks, which an ordinary look does not find. */
  function every(root = document, out = []) {
    for (const el of root.querySelectorAll('*')) { if (el.matches(FIELDS)) out.push(el); const more = inside(el); if (more) every(more, out); }
    return out;
  }
  /** The words a building block carries for the field inside it. */
  function hostWords(el) { for (let r = el.getRootNode(), n = 0; r.host && n < 4; r = r.host.getRootNode(), n++) { const said = trim(r.host.getAttribute('label') || r.host.getAttribute('aria-label')); if (said) return said; } return ''; }
  const GENERIC = /^(svgs? not|attach|choose|upload|browse|select|add|drop|file)\b/i;
  const ids = (el, v) => trim(v.split(/\s+/).map((id) => el.getRootNode().getElementById?.(id)?.textContent || '').join(' '));
  /** The words of the nearest box around a field that holds no other field. */
  function around(el, group) {
    for (let box = el.parentElement, n = 0; box && n < 5 && box !== document.body && box.tagName !== 'FORM'; box = box.parentElement, n++) {
      if (group && box.tagName === 'LABEL') continue;   // the words of one choice, not the question
      if ([...box.querySelectorAll(FIELDS)].some((x) => x !== el && x.type !== 'hidden' && !(group && x.name === el.name))) return '';
      const copy = box.cloneNode(true);
      copy.querySelectorAll(`${FIELDS}, button, option, script, style${group ? ', label' : ''}`).forEach((x) => x.remove());
      if (trim(copy.textContent)) return trim(copy.textContent);
    }
    return '';
  }
  const ownLabel = (el) => trim([...(el.labels || [])].map((l) => { const c = l.cloneNode(true); c.querySelectorAll(`${FIELDS}, option`).forEach((x) => x.remove()); return c.textContent; }).join(' '));
  function labelOf(el) {
    if (el.type === 'radio') {
      const box = el.closest('fieldset, [role="radiogroup"]'), by = box?.getAttribute('aria-labelledby');
      return trim(box?.querySelector('legend')?.textContent) || (by && ids(el, by)) || trim(box?.getAttribute('aria-label')) || around(el, true);
    }
    const by = el.getAttribute('aria-labelledby');
    const said = (by && ids(el, by)) || ownLabel(el) || trim(el.getAttribute('aria-label')) || hostWords(el);
    // "Attach" says nothing: the words around the button do
    return el.type === 'file' && (!said || GENERIC.test(said)) ? trim(`${said} ${around(el, false)}`) : said || around(el, false);
  }
  /** The way a page that keeps its own copy of the values hears about a change. */
  function write(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : el instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, value);
    for (const type of ['input', 'change']) el.dispatchEvent(new Event(type, { bubbles: true }));
  }
  const accepts = (el, file) => { const a = (el.accept || '').toLowerCase(); return !a || a.split(',').map((x) => x.trim()).some((x) => x === '*/*' || x === file.type || file.name.toLowerCase().endsWith(x) || (x.endsWith('/*') && file.type.startsWith(x.slice(0, -1)))); };
  function attach(el, f) {
    const file = new File([Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0))], f.name, { type: f.type });
    if (!accepts(el, file)) return false;
    const box = new DataTransfer(); box.items.add(file); el.files = box.files;
    for (const type of ['input', 'change']) el.dispatchEvent(new Event(type, { bubbles: true }));
    return true;
  }
  /** A label short enough to read: up to its star, without the words a page keeps for later. */
  const short = (v) => trim(v).replace(/^svgs? not supported by this browser\.?\s*/i, '').replace(/^[*✱\s]+/, '').split(/\s*[*✱]/)[0].slice(0, 110);
  const needed = (el, label) => el.required || el.getAttribute('aria-required') === 'true' || /[*✱]/.test(label);
  const mark = (el) => { const at = el.type === 'file' && !seen(el) ? el.parentElement : el; at?.style.setProperty('outline', '2px solid #20a39e'); at?.style.setProperty('outline-offset', '2px'); };

  const done = new WeakSet();   // a field is filled once: one the person empties again stays empty
  /** Fills what it can and answers { filled: [label], left: [{ label, why, need, value }] } for the fields on the page now. `value`:
   *  what the person saved for a field we could not fill, for them to copy. */
  FMW.fillPage = (packet) => {
    const filled = [], left = [], groups = new Set(), fields = every();
    for (const el of fields) {
      if (['hidden', 'submit', 'button', 'image', 'reset', 'password'].includes(el.type) || el.disabled || el.readOnly || !inView(el)) continue;
      const label = labelOf(el), type = el.tagName === 'SELECT' ? 'select' : el.tagName === 'TEXTAREA' ? 'textarea' : el.type, file = type === 'file' && (/\bcover\b/i.test(FMW.words(`${label} ${el.id} ${el.name}`)) ? 'Cover letter' : FMW.RESUME.test(FMW.words(`${label} ${el.id} ${el.name}`)) ? 'Resume' : ''),
        name = file || short(label) || trim(el.placeholder) || trim(FMW.words(el.name)) || 'A field without a name', need = needed(el, label);
      if (type === 'radio') { const key = `${el.form?.id || ''} ${el.name}`; if (groups.has(key)) continue; groups.add(key); }
      if (type === 'checkbox') {   // several boxes under one question are one line; a box on its own is mostly a consent
        const box = el.closest('fieldset, [role="group"]'), kin = fields.filter((x) => x.type === 'checkbox' && ((el.name && x.name === el.name) || (box && box.contains(x))));
        if (kin.length < 2) { left.push({ label: short(ownLabel(el)) || name, why: 'consent', need }); continue; }
        const key = kin[0]; if (groups.has(key)) continue; groups.add(key);
        if (!kin.some((x) => x.checked)) left.push({ label: short(box?.querySelector('legend')?.textContent) || short(around(el, true)) || 'Boxes to tick', why: 'unknown', need });
        continue;
      }
      const m = FMW.matchField({ type, label, name: el.name, id: el.id, autocomplete: el.autocomplete, placeholder: el.placeholder }, packet.answers);
      const set = type === 'radio' ? fields.filter((r) => r.type === 'radio' && r.name === el.name && r.form === el.form) : [];
      const has = type === 'radio' ? set.some((r) => r.checked) : type === 'file' ? el.files.length > 0 : type === 'select' ? el.selectedIndex > 0 && !!el.value : !!el.value.trim();
      if (has || done.has(el)) { if (!has && !m.why) left.push({ label: name, why: 'empty', need, value: m.key === 'file' ? '' : FMW.valueOf(m, packet.fields) }); continue; }
      if (m.why) { left.push({ label: name, why: m.why, need }); continue; }
      let ok = false, value = '';
      if (m.key === 'file') ok = !!packet.file && attach(el, packet.file);
      else {
        value = FMW.valueOf(m, packet.fields);
        if (value && type === 'radio') { const at = FMW.pickOf(set.map((r) => ownLabel(r) || r.value), value); if (at >= 0 && seen(set[at].labels?.[0] || set[at])) { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'checked').set.call(set[at], true); for (const t of ['input', 'change']) set[at].dispatchEvent(new Event(t, { bubbles: true })); ok = true; mark(set[at]); } }
        else if (value && type === 'select') { const at = FMW.pickOf([...el.options].map((o) => o.textContent), value); if (at > 0 || (at === 0 && el.options[0].value)) { write(el, el.options[at].value); ok = true; } }
        // a list the page draws itself wants a press on one of its lines, which is left to the person
        else if (value && el.getAttribute('role') !== 'combobox' && !(el.maxLength > 0 && value.length > el.maxLength)) { write(el, value); ok = el.value === value; if (!ok) write(el, ''); }
      }
      if (ok) { done.add(el); filled.push(name); if (type !== 'radio') mark(el); } else left.push({ label: name, why: value ? 'choose' : 'empty', need, value });
    }
    return { filled, left };
  };
})();
