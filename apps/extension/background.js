// Holds one application at a time, in memory only (storage.session is never written to the disk): from the moment the app hands it
// over until the form is filled, its tab is closed or half an hour has gone by. It opens the job's page and puts the filler there.
// The app is told how it went in numbers only (how many fields), never what is on the page.
/* global FMW */
importScripts('packet.js');

const KEY = 'job', LAST = 'last', ALARM = 'drop';
// The app's addresses are said once, in the manifest (scripts/pack-extension.sh can add your own).
const APPS = chrome.runtime.getManifest().content_scripts[0].matches.map((m) => m.replace(/\/\*$/, ''));
const badge = (text) => { chrome.action.setBadgeBackgroundColor({ color: '#ff5a1f' }); chrome.action.setBadgeText({ text }); };
const drop = async () => { badge(''); await chrome.storage.session.remove(KEY); await chrome.alarms.clear(ALARM); };
async function held() {
  const job = (await chrome.storage.session.get(KEY))[KEY];
  if (job && Date.now() > job.until) { await drop(); return null; }
  return job || null;
}
const FILES = ['match.js', 'page.js', 'fill.js'];

/** Tells the app's tab how it went: `state` is press (the person has to press our button there) or filled. */
async function report(tabId, said) {
  const last = (await chrome.storage.session.get(LAST))[LAST];
  if (last?.tabId === tabId) chrome.tabs.sendMessage(last.app, { kind: 'report', ...said }).catch(() => {});
}
const count = (n) => (Number.isInteger(n) && n >= 0 && n < 1000 ? n : 0);

async function put(tabId) {
  // Every frame we may enter: some careers pages hold the hiring system's form in one. Each frame is checked again when it asks.
  try { await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: FILES }); return true; } catch { return false; }
}
async function take(packet, sender) {
  if (sender.frameId !== 0 || !APPS.includes(sender.origin)) return { ok: false };
  const good = FMW.checkPacket(packet);
  if (!good) return { ok: false };
  await drop();
  const tab = await chrome.tabs.create({ url: 'about:blank', active: true, openerTabId: sender.tab?.id });
  await chrome.storage.session.set({ [KEY]: { packet: good, tabId: tab.id, until: Date.now() + FMW.KEEP_MS }, [LAST]: { tabId: tab.id, app: sender.tab.id } });
  badge('1');
  await chrome.alarms.create(ALARM, { delayInMinutes: FMW.KEEP_MS / 60000 });
  await chrome.tabs.update(tab.id, { url: FMW.formOf(good.url) });
  return { ok: true };
}
const hostOf = (url) => { try { const u = new URL(url); return u.protocol === 'https:' ? u.host : ''; } catch { return ''; } };
/** A frame asks for the details. Only the job's own page gets them, a page the person
 *  said yes to by its name, or a hiring system's form inside such a page. */
async function give(sender) {
  const job = await held();
  if (!job || !sender.tab || !(sender.tab.id === job.tabId || sender.tab.id === job.pressed)) return null;
  const top = sender.frameId === 0 ? sender.url : sender.tab.url;
  const ours = FMW.samePlace(job.packet.url, top || '') || (sender.tab.id === job.pressed && !!job.agreed && hostOf(top) === job.agreed);
  return ours && (sender.frameId === 0 || FMW.known(sender.url)) ? job.packet : null;
}
/** The button in the toolbar: the person says "this page". On another site than the job's link we name it and ask first (`agreed`). */
async function press(agreed) {
  const job = await held(), [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!job) return { said: 'Nothing is waiting. Press Apply on a job in Flexmywork first.' };
  const host = hostOf(tab?.url), own = !!host && FMW.samePlace(job.packet.url, tab.url);
  if (!host) return { said: 'We can only fill in on a secure page of a website.' };
  if (!own && agreed !== host) return { ask: host };
  await chrome.storage.session.set({ [KEY]: { ...job, pressed: tab.id, agreed: own ? '' : host }, [LAST]: { tabId: tab.id, app: (await chrome.storage.session.get(LAST))[LAST]?.app } });
  return (await put(tab.id)) ? { ok: true } : { said: 'The browser does not let us onto this page.' };
}

const popup = chrome.runtime.getURL('popup.html');
chrome.runtime.onMessage.addListener((m, sender, answer) => {
  if (sender.id !== chrome.runtime.id || !m) return;
  const fromPopup = sender.url === popup;
  const run = { packet: () => take(m.packet, sender), take: async () => ({ packet: await give(sender) }), filled: async () => { await report(sender.tab?.id, { state: 'filled', filled: count(m.filled), left: count(m.left) }); if (m.filled > 1 && (await give(sender))) await drop(); return {}; },
    ...(fromPopup ? { state: async () => { const j = await held(); return { job: j && { title: j.packet.title, company: j.packet.company, host: new URL(j.packet.url).host } }; }, press: () => press(m.agreed), forget: async () => { await drop(); return {}; } } : {}) }[m.kind];
  if (!run) return;
  run().then(answer, () => answer({}));
  return true;
});
chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (info.status !== 'complete') return;
  const job = await held();
  // By itself only on the hiring systems named in the manifest. Any other page waits for the person's press.
  if (!job || job.tabId !== tabId || tab.url === 'about:blank') return;
  if (tab.url && FMW.known(tab.url) && FMW.samePlace(job.packet.url, tab.url)) put(tabId);
  else report(tabId, { state: 'press' });   // a page we may not see: the app says where our button is
});
chrome.tabs.onRemoved.addListener(async (tabId) => { if ((await held())?.tabId === tabId) drop(); });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === ALARM) drop(); });
// Just added or reloaded: the app's open tabs hear of it without being loaded again.
chrome.runtime.onInstalled.addListener(async () => { for (const t of await chrome.tabs.query({ url: APPS.map((a) => `${a.replace(/:\d+$/, '')}/*`) }).catch(() => [])) chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['bridge.js'] }).catch(() => {}); });
