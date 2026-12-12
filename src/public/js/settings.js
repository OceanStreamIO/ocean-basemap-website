// Display settings: text size, theme, font, line spacing, motion and link style. The
// choices are kept in localStorage and applied as data-os-* attributes on <html>, which
// brand.css reads. settings_bootstrap.ejs applies them before the first paint.
function onRender(callback) {
  if (globalThis.PostDoc?.navigator) globalThis.PostDoc.navigator.registerOnRenderCallback(callback, { forPage: () => true });
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', callback, { once: true });
  else callback();
}

const KEY = 'os-settings';
const DEFAULTS = { size: 'medium', theme: 'system', font: 'figtree', spacing: 'normal', motion: 'system', links: 'default' };
const FONTS = {
  figtree: "'Figtree', sans-serif",
  'source-sans': "'Source Sans 3', sans-serif",
  'ibm-plex': "'IBM Plex Sans', sans-serif",
  outfit: "'Outfit', sans-serif",
  manrope: "'Manrope', sans-serif",
  jakarta: "'Plus Jakarta Sans', sans-serif",
  system: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
};
const darkScheme = matchMedia('(prefers-color-scheme: dark)');

function load() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
  // The font chosen with the header's earlier font switcher carries over.
  if (!saved.font) {
    try {
      const earlier = localStorage.getItem('os-article-font') || localStorage.getItem('fontFamily');
      const key = earlier && Object.keys(FONTS).find((name) => FONTS[name] === earlier);
      if (key) saved.font = key;
    } catch {}
  }
  const settings = { ...DEFAULTS };
  for (const key of Object.keys(DEFAULTS)) if (typeof saved[key] === 'string') settings[key] = saved[key];
  return settings;
}

function save(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
    localStorage.removeItem('os-article-font');
    localStorage.removeItem('fontFamily');
  } catch {}
}

const resolveTheme = (theme) => theme === 'system' ? (darkScheme.matches ? 'dark' : 'light') : theme;

function apply(settings) {
  const root = document.documentElement;
  for (const key of ['size', 'spacing', 'motion', 'links']) {
    if (settings[key] !== DEFAULTS[key]) root.setAttribute(`data-os-${key}`, settings[key]);
    else root.removeAttribute(`data-os-${key}`);
  }
  if (settings.font !== DEFAULTS.font && FONTS[settings.font]) {
    root.setAttribute('data-os-font', settings.font);
    root.style.setProperty('--pd-font-family', FONTS[settings.font]);
  } else {
    root.removeAttribute('data-os-font');
    root.style.removeProperty('--pd-font-family');
  }
  const theme = resolveTheme(settings.theme);
  root.setAttribute('data-theme', theme);
  try { localStorage.setItem('theme', theme); } catch {}
  const toggle = document.querySelector('#modeToggle');
  if (toggle) toggle.checked = theme === 'dark';
}

let settings = load();
let controller;

darkScheme.addEventListener('change', () => { if (settings.theme === 'system') apply(settings); });

onRender(() => {
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;

  settings = load();
  apply(settings);

  // The header's theme switch is a shortcut for the theme setting.
  document.querySelector('#modeToggle')?.addEventListener('change', (event) => {
    settings.theme = event.target.checked ? 'dark' : 'light';
    save(settings);
  }, { signal });

  const dialog = document.querySelector('#os-settings');
  const button = document.querySelector('.os-settings-button');
  if (!dialog || !button) return;

  const form = dialog.querySelector('form');
  const fill = () => {
    for (const [key, value] of Object.entries(settings)) {
      const radio = form.querySelector(`input[name="${key}"][value="${value}"]`);
      if (radio) radio.checked = true;
    }
  };

  button.addEventListener('click', () => {
    fill();
    document.querySelector('.menuButton')?.getAttribute('aria-expanded') === 'true' && document.querySelector('.menuButton').click();
    dialog.showModal();
    dialog.querySelector('input:checked')?.focus();
  }, { signal });

  form.addEventListener('change', (event) => {
    const { name, value } = event.target;
    if (name in DEFAULTS) {
      settings[name] = value;
      save(settings);
      apply(settings);
    }
  }, { signal });

  dialog.querySelector('.os-settings-reset')?.addEventListener('click', () => {
    settings = { ...DEFAULTS };
    save(settings);
    apply(settings);
    fill();
  }, { signal });

  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  }, { signal });
  dialog.addEventListener('close', () => button.focus(), { signal });
});
