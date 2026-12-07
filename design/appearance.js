const switches = document.querySelectorAll('[data-theme-switch]');
const root = document.documentElement;
let theme = 'dark';
try {
  if (localStorage.getItem('rs-appearance') === 'light') theme = 'light';
} catch {
  // The toggle still works when storage is unavailable.
}
function renderAppearance() {
  root.dataset.theme = theme;
  for (const control of switches) {
    control.hidden = false;
    control.textContent = theme === 'dark' ? 'Light appearance' : 'Dark appearance';
  }
}
for (const control of switches) {
  control.addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    renderAppearance();
    try { localStorage.setItem('rs-appearance', theme); } catch {}
  });
}
renderAppearance();
