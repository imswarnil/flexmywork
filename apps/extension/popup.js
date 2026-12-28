const $ = (id) => document.getElementById(id), ask = (kind, more = {}) => chrome.runtime.sendMessage({ kind, ...more });
const APP = chrome.runtime.getManifest().content_scripts[0].matches[0].replace(/\*$/, '');
$('open').href = `${APP}jobs`;
// "Save this job": the app opens with this page's address filled in, and the person presses there to have it read. The address goes
// behind the #, which a browser never sends to a server. It is known to us only because they opened this window on that page.
async function offer() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  let page = null;
  try { page = new URL(tab?.url); } catch { return; }
  if (page.protocol !== 'https:' || page.username || page.href.startsWith(APP) || page.href.length > 1500) return;
  $('page').textContent = page.host; $('save').hidden = false;
  $('keep').onclick = async () => { await chrome.tabs.create({ url: `${APP}jobs?add=link#link=${encodeURIComponent(page.href)}` }); window.close(); };
}
let there = '';
async function draw() {
  const { job } = (await ask('state')) || {};
  $('none').hidden = !!job; $('job').hidden = !job; $('ask').hidden = true; $('fill').hidden = false;
  if (job) { $('title').textContent = job.title; $('company').textContent = job.company; $('host').textContent = job.host; $('letter').textContent = [...(job.company || job.title).trim()][0]?.toUpperCase() || ''; }
}
async function press(agreed) {
  $('said').textContent = ''; $('fill').disabled = $('yes').disabled = true;
  const out = await ask('press', { agreed }).catch(() => null);
  $('fill').disabled = $('yes').disabled = false;
  if (out?.ok) return window.close();
  if (out?.ask) { there = out.ask; $('there').textContent = there; $('ask').hidden = false; $('fill').hidden = true; return; }
  $('said').textContent = out?.said || 'That did not work. Try again.';
}
$('fill').onclick = () => press();
$('yes').onclick = () => press(there);
$('forget').onclick = async () => { await ask('forget'); draw(); };
draw(); offer();
