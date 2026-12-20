// A synchronous head script restores the chosen appearance before first paint.
// No database, cookies, or network calls are involved.
(() => {
  const key = 'cfe-appearance';
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  const valid = value => value === 'light' || value === 'dark' ? value : 'system';
  let preference = 'system';
  try { preference = valid(window.localStorage.getItem(key)); } catch { /* storage can be blocked */ }
  function apply() {
    if (preference === 'system') delete root.dataset.theme;
    else root.dataset.theme = preference;
    const dark = preference === 'dark' || (preference === 'system' && media.matches);
    document.querySelectorAll('meta[name="theme-color"]').forEach(meta => {
      meta.setAttribute('content', dark ? '#1a1719' : '#f7f0df');
    });
    document.querySelectorAll('.theme-control select').forEach(select => { select.value = preference; });
  }
  apply();
  const init = () => {
    const controls = document.querySelectorAll('.theme-control');
    controls.forEach(control => {
      const select = control.querySelector('select');
      select.value = preference;
      select.addEventListener('change', () => {
        preference = valid(select.value);
        try {
          if (preference === 'system') window.localStorage.removeItem(key);
          else window.localStorage.setItem(key, preference);
        } catch { /* retain choice for this page */ }
        apply();
      });
      control.hidden = false;
    });
    apply();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true});
  else init();
  media.addEventListener('change', apply);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      preference = valid(event.newValue);
      apply();
    }
  });
})();
