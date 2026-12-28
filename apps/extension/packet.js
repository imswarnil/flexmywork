// What the app may hand over for one application, checked field by field, and where it may be filled in. No browser calls in
// here, so that the tests can run it (apps/app/test/extension.test.mjs). Plain script: it puts what it has on `FMW`.
(() => {
  const FMW = (globalThis.FMW ??= {});
  const KEEP_MS = 30 * 60 * 1000;             // a packet nobody used is dropped after this
  const FILE_MAX = 5 * 1024 * 1024;
  const TEXTS = { firstName: 80, lastName: 80, fullName: 170, email: 160, phone: 40, city: 80, country: 80, location: 170, linkedin: 300, github: 300, website: 300, notice: 80, payNow: 80, payWanted: 80, permission: 200, relocate: 120, nowCompany: 120, nowTitle: 120 };
  const TYPES = { 'application/pdf': 'pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx' };
  // The hiring systems we know: host -> how a posting's address becomes the address of its form.
  const add = (re, end) => (u) => { if (re.test(u.pathname) && !u.pathname.endsWith(end)) u.pathname = `${u.pathname.replace(/\/+$/, '')}${end}`; };
  const SYSTEMS = [
    // Many companies have Greenhouse send its posting on to their own site, where we may not fill. The form alone is always here.
    [/^(job-boards|boards)(\.eu)?\.greenhouse\.io$/, (u) => { const m = /^\/([^/]+)\/jobs\/(\d+)\/?$/.exec(u.pathname); if (!m) return; u.host = u.host.replace(/^boards/, 'job-boards'); u.pathname = '/embed/job_app'; u.search = `?for=${m[1]}&token=${m[2]}`; u.hash = ''; }],
    [/^jobs\.lever\.co$/, add(/^\/[^/]+\/[0-9a-f-]{36}\/?$/i, '/apply')],
    [/^jobs\.ashbyhq\.com$/, add(/^\/[^/]+\/[0-9a-f-]{36}\/?$/i, '/application')],
    [/^(jobs|careers)\.smartrecruiters\.com$/, (u) => { if (/^\/[^/]+\/\d+[^/]*\/?$/.test(u.pathname)) u.searchParams.set('oga', 'true'); }],   // "one-click apply": opens on the form
    [/^apply\.workable\.com$/, add(/^\/[^/]+\/j\/[^/]+\/?$/i, '/apply/')],
    [/^(?!(www|api|app|docs|support)\.)[a-z0-9-]+\.recruitee\.com$/, add(/^\/o\/[^/]+\/?$/i, '/c/new')],
  ];
  const system = (host) => SYSTEMS.find(([re]) => re.test(host));
  const text = (v, max) => typeof v === 'string' && v.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v);
  const object = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const only = (o, keys) => Object.keys(o).every((k) => keys.includes(k));
  const address = (v) => { try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password ? u : null; } catch { return null; } };

  /** The packet as we keep it, or null when anything in it is not as it should be. Nothing unknown is carried along. */
  function checkPacket(p) {
    if (!object(p) || p.v !== 1 || !only(p, ['v', 'url', 'title', 'company', 'fields', 'answers', 'file'])) return null;
    if (!text(p.url, 2000) || !address(p.url) || !text(p.title, 200) || !text(p.company, 200) || !object(p.fields) || !Array.isArray(p.answers) || p.answers.length > 30) return null;
    if (!Object.entries(p.fields).every(([k, v]) => Object.hasOwn(TEXTS, k) && text(v, TEXTS[k]))) return null;
    if (!p.answers.every((x) => object(x) && only(x, ['q', 'a']) && text(x.q, 300) && text(x.a, 2000))) return null;
    let file = null;
    if (p.file !== null && p.file !== undefined) {
      const f = p.file;
      if (!object(f) || !only(f, ['name', 'type', 'data']) || !Object.hasOwn(TYPES, f.type) || !text(f.name, 160) || !/^[^/\\]+$/.test(f.name) || !f.name.toLowerCase().endsWith(`.${TYPES[f.type]}`)) return null;
      if (typeof f.data !== 'string' || f.data.length > Math.ceil(FILE_MAX / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(f.data)) return null;
      file = { name: f.name, type: f.type, data: f.data };
    }
    return { v: 1, url: address(p.url).href, title: p.title, company: p.company, fields: { ...p.fields }, answers: p.answers.map((x) => ({ q: x.q, a: x.a })), file };
  }

  /** Is this page the one the job is on? The exact host, and on a host many companies share, the same company too. */
  function samePlace(job, page) {
    const a = address(job), b = address(page), house = (u) => u.host.replace(/^job-boards\./, 'boards.');   // Greenhouse's old and new name
    if (!a || !b || house(a) !== house(b)) return false;
    if (!system(a.host) || a.host.endsWith('.recruitee.com')) return true;
    const parts = (u) => u.pathname.split('/').filter(Boolean).map((x) => x.toLowerCase());
    const company = (u) => { const p = parts(u);
      if (u.host.endsWith('.greenhouse.io') && p[0] === 'embed') return (u.searchParams.get('for') || '').toLowerCase();
      if (u.host.endsWith('.smartrecruiters.com') && p[0] === 'oneclick-ui') return p[p.indexOf('company') + 1];
      return p[0]; };
    return !!company(a) && company(a) === company(b);
  }
  /** Where the form is: the posting's own address, or the page beside it that holds the form. */
  function formOf(url) { const u = address(url); if (!u) return ''; system(u.host)?.[1](u); return u.href; }

  Object.assign(FMW, { KEEP_MS, FILE_MAX, TEXTS, checkPacket, samePlace, formOf, known: (url) => { const u = address(url); return !!u && !!system(u.host); } });
})();
