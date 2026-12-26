(function () {
  window.addEventListener(
    'error',
    function (ev) {
      var src = (ev && ev.filename) || '';
      var stack = (ev && ev.error && ev.error.stack) || '';
      if (
        src.indexOf('chrome-extension://') === 0 ||
        src.indexOf('moz-extension://') === 0 ||
        stack.indexOf('chrome-extension://') !== -1 ||
        stack.indexOf('moz-extension://') !== -1
      ) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
      }
    },
    true,
  );
  try {
    var t = localStorage.getItem('verba_theme');
    var dark =
      t === 'dark' ||
      (t !== 'light' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) {
      document.documentElement.classList.add('dark');
      document.documentElement.dataset.theme = 'dark';
    }
  } catch (_e) {
    // ignore storage errors
  }
})();
