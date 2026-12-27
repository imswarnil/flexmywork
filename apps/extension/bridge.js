// Runs on the app's own address only. It passes one application from the app to the extension and says that the extension is
// here. It reads nothing on the page and hands nothing about the person back, only how many fields were filled.
(() => {
  if (globalThis.fmwBridge?.()) return;   // one on a page is enough: two would open two forms
  globalThis.fmwBridge = () => !!chrome.runtime?.id;
  const here = (data) => window.postMessage({ from: 'fmw-extension', ...data }, location.origin);
  const hello = () => here({ kind: 'here', version: chrome.runtime.getManifest().version });
  window.addEventListener('message', async (e) => {
    if (e.source !== window || e.origin !== location.origin || !e.data || e.data.to !== 'fmw-extension' || !chrome.runtime?.id) return;   // no id: a newer one of us took over
    if (e.data.kind === 'hello') hello();
    if (e.data.kind === 'packet') {
      let ok = false;
      try { ok = (await chrome.runtime.sendMessage({ kind: 'packet', packet: e.data.packet }))?.ok === true; } catch { /* the extension was reloaded: the app shows its own panel */ }
      here({ kind: 'answer', ok });
    }
  });
  chrome.runtime.onMessage.addListener((m) => { if (m?.kind === 'report') here({ kind: 'report', state: m.state, filled: m.filled, left: m.left }); });
  hello();
})();
