const $ = (id) => document.getElementById(id), ask = (kind, more = {}) => chrome.runtime.sendMessage({ kind, ...more });
$('open').href = chrome.runtime.getManifest().content_scripts[0].matches[0].replace(/\*$/, 'jobs');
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
draw();
