// How the console looks, set before the page is drawn so nothing flashes or jumps: dark or light, how wide the sidebar
// and the page are. The choices are kept on this computer. Without one, dark or light follows the computer's own setting.
(function () {
  var root = document.documentElement;
  function kept(name, allowed, usual) { try { var v = localStorage.getItem('fmw-admin-' + name); return allowed.indexOf(v) >= 0 ? v : usual; } catch (e) { return usual; } }
  root.dataset.theme = kept('theme', ['dark', 'light'], window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  root.dataset.side = kept('side', ['full', 'icons', 'hidden'], 'full');
  root.dataset.width = kept('width', ['wide', 'narrow'], 'narrow');
})();
