// Runs before first paint so dark mode does not flash white. Kept as a file, not inline, so the
// Content-Security-Policy can forbid inline scripts.
(function () {
  try {
    var saved = localStorage.getItem('verba_theme');
    var dark =
      saved === 'dark' ||
      (saved !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0B0B0A' : '#EFECE6');
  } catch {
    // Storage is blocked: stay on the light theme.
  }
})();
