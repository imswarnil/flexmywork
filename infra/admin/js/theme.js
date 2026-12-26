// Dark or light, set before the page is drawn so it never flashes the other one. The choice made with the
// button in the console is kept on this computer; without one, the computer's own setting is followed.
(function () {
  var want = null;
  try { want = localStorage.getItem('fmw-admin-theme'); } catch (e) { /* no storage: follow the computer */ }
  if (want !== 'dark' && want !== 'light') want = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = want;
})();
