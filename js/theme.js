(function () {
  const KEY = 'bloknotik_theme';

  function getTheme() {
    try {
      return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  }

  function applyTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    if (next === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* ignore */
    }
    document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
      const dark = next === 'dark';
      btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
      btn.setAttribute(
        'data-tooltip',
        dark ? 'Светлая тема' : 'Тёмная тема'
      );
      btn.setAttribute(
        'aria-label',
        dark ? 'Включить светлую тему' : 'Включить тёмную тему'
      );
    });
  }

  function toggleTheme() {
    applyTheme(getTheme() === 'dark' ? 'light' : 'dark');
  }

  applyTheme(getTheme());

  document.addEventListener('click', function (e) {
    const btn = e.target.closest('[data-theme-toggle]');
    if (!btn) return;
    toggleTheme();
  });

  window.Theme = {
    get: getTheme,
    set: applyTheme,
    toggle: toggleTheme,
  };
})();
