const $ = (id) => document.getElementById(id), ask = (kind) => chrome.runtime.sendMessage({ kind });
async function draw() {
  const { job } = (await ask('state')) || {};
  $('none').hidden = !!job; $('job').hidden = !job;
  if (job) { $('title').textContent = job.title; $('company').textContent = job.company; $('host').textContent = job.host; }
}
$('fill').onclick = async () => { const out = await ask('press'); if (out?.ok) window.close(); else $('said').textContent = out?.said || 'That did not work. Try again.'; };
$('forget').onclick = async () => { await ask('forget'); draw(); };
draw();
