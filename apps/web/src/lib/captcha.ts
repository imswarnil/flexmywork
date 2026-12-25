// The check that a person is sending a form: Cloudflare Turnstile, in managed mode.
// The site key is public and comes in when the site is built (PUBLIC_TURNSTILE_SITE_KEY). Without it
// nothing here does anything, and the API skips its side of the check too.
// Cloudflare's script is loaded only when a form is first used, never just because a page was opened.
//
//   watchCaptcha(form)         load the widget the first time something in the form gets the focus
//   await captchaToken(form)   a token for one call to the API, or '' (no key, or none came in time)
//   resetCaptcha(form)         ask for a new check, after the API said the token was not good
const SITE_KEY: string = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY ?? '';
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const WAIT_MS = 10000;

type Widget = { id: string; token: string; waiting: ((t: string) => void)[] };
const widgets = new WeakMap<HTMLFormElement, Promise<Widget | null>>();
let script: Promise<any> | undefined;

const api = () => (script ??= new Promise((ok) => {
  const s = document.createElement('script');
  s.src = SCRIPT; s.async = true;
  s.onload = () => ok((window as any).turnstile ?? null);
  s.onerror = () => { script = undefined; s.remove(); ok(null); };   // blocked or offline: the next try loads it again
  document.head.append(s);
}));

function widget(form: HTMLFormElement): Promise<Widget | null> {
  let w = widgets.get(form);
  if (!w) {
    w = api().then((ts) => {
      if (!ts) { widgets.delete(form); return null; }
      const box = document.createElement('div');
      box.dataset.captcha = '';
      const before = form.querySelector('[role=status], .msg');
      if (before) before.before(box); else form.append(box);
      const state: Widget = { id: '', token: '', waiting: [] };
      const give = (t: string) => { if (state.waiting.length) { state.waiting.splice(0).forEach((f) => f(t)); if (t) ts.reset(state.id); } else state.token = t; };
      state.id = ts.render(box, {
        sitekey: SITE_KEY, appearance: 'interaction-only', size: 'flexible', theme: form.dataset.captchaTheme || 'light',
        callback: give,
        'expired-callback': () => { state.token = ''; ts.reset(state.id); },
        'error-callback': () => { state.token = ''; give(''); return true; },
      });
      return state;
    });
    widgets.set(form, w);
  }
  return w;
}

export function watchCaptcha(form: HTMLFormElement | null) {
  if (!SITE_KEY || !form) return;
  form.addEventListener('focusin', () => { widget(form); }, { once: true });
}

/** A token works once: after one is handed out the widget starts a new check, ready for the next call. */
export async function captchaToken(form: HTMLFormElement | null): Promise<string> {
  if (!SITE_KEY || !form) return '';
  const late = new Promise<string>((ok) => setTimeout(() => ok(''), WAIT_MS));
  const got = widget(form).then((w) => {
    if (!w) return '';
    if (w.token) { const t = w.token; w.token = ''; (window as any).turnstile?.reset(w.id); return t; }
    return new Promise<string>((ok) => {
      w.waiting.push(ok);
      setTimeout(() => { const i = w.waiting.indexOf(ok); if (i >= 0) w.waiting.splice(i, 1); }, WAIT_MS);
    });
  });
  return Promise.race([got, late]);
}

export async function resetCaptcha(form: HTMLFormElement | null) {
  if (!SITE_KEY || !form) return;
  const w = await widgets.get(form);
  if (w) { w.token = ''; (window as any).turnstile?.reset(w.id); }
}
