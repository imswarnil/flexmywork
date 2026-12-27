// Holds one application at a time, in memory only (storage.session is never written to the disk): from the moment the app hands it
// over until the form is filled, its tab is closed or half an hour has gone by. It opens the job's page and puts the filler there.
/* global FMW */
importScripts('packet.js');

const KEY = 'job', ALARM = 'drop';
// The app's addresses are said once, in the manifest (scripts/pack-extension.sh can add your own).
const APPS = chrome.runtime.getManifest().content_scripts[0].matches.map((m) => m.replace(/\/\*$/, ''));
const drop = async () => { await chrome.storage.session.remove(KEY); await chrome.alarms.clear(ALARM); };
async function held() {
  const job = (await chrome.storage.session.get(KEY))[KEY];
  if (job && Date.now() > job.until) { await drop(); return null; }
  return job || null;
}
const FILES = ['match.js', 'page.js', 'fill.js'];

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
  await chrome.storage.session.set({ [KEY]: { packet: good, tabId: tab.id, until: Date.now() + FMW.KEEP_MS } });
  await chrome.alarms.create(ALARM, { delayInMinutes: FMW.KEEP_MS / 60000 });
  await chrome.tabs.update(tab.id, { url: FMW.formOf(good.url) });
  return { ok: true };
}
/** A frame asks for the details. Only the job's own page gets them, or a hiring system's form inside that page. */
async function give(sender) {
  const job = await held();
  if (!job || !sender.tab || !(sender.tab.id === job.tabId || sender.tab.id === job.pressed)) return null;
  const top = sender.frameId === 0 ? sender.url : sender.tab.url, ours = FMW.samePlace(job.packet.url, top || '');
  return ours && (sender.frameId === 0 || FMW.known(sender.url)) ? job.packet : null;
}
async function press() {   // the button in the toolbar: the person says "this page"
  const job = await held(), [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!job) return { said: 'Nothing is waiting. Press Apply on a job in Flexmywork first.' };
  if (!tab?.url || !FMW.samePlace(job.packet.url, tab.url)) return { said: `This is not the page of the job. We only fill in on ${new URL(job.packet.url).host}.` };
  await chrome.storage.session.set({ [KEY]: { ...job, pressed: tab.id } });
  return (await put(tab.id)) ? { ok: true } : { said: 'The browser does not let us onto this page.' };
}

const popup = chrome.runtime.getURL('popup.html');
chrome.runtime.onMessage.addListener((m, sender, answer) => {
  if (sender.id !== chrome.runtime.id || !m) return;
  const fromPopup = sender.url === popup;
  const run = { packet: () => take(m.packet, sender), take: async () => ({ packet: await give(sender) }), filled: async () => { if (await give(sender)) await drop(); return {}; },
    ...(fromPopup ? { state: async () => { const j = await held(); return { job: j && { title: j.packet.title, company: j.packet.company, host: new URL(j.packet.url).host } }; }, press, forget: async () => { await drop(); return {}; } } : {}) }[m.kind];
  if (!run) return;
  run().then(answer, () => answer({}));
  return true;
});
chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (info.status !== 'complete') return;
  const job = await held();
  // By itself only on the hiring systems named in the manifest. Any other page waits for the person's press.
  if (job && job.tabId === tabId && tab.url && FMW.known(tab.url) && FMW.samePlace(job.packet.url, tab.url)) put(tabId);
});
chrome.tabs.onRemoved.addListener(async (tabId) => { if ((await held())?.tabId === tabId) drop(); });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === ALARM) drop(); });
