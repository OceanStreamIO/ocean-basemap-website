// The Guide and Contents panels on narrow windows: each button opens and closes its
// panel, the panel keeps the keyboard inside it, the page behind it doesn't scroll, and
// Escape or a tap outside closes it.
function onRender(callback) {
  if (globalThis.PostDoc?.navigator) globalThis.PostDoc.navigator.registerOnRenderCallback(callback, { forPage: () => true });
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', callback, { once: true });
  else callback();
}

let controller;

onRender(() => {
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;

  const pairs = [
    ['#sideMenuButton', '#left-sidebar', '#closeLeftSidebarButton'],
    ['#modalButton', '.right-sidebar-container', '.right-sidebar-close-button']
  ];
  const panels = pairs.map(([buttonSelector, panelSelector, closeSelector]) => ({
    button: document.querySelector(buttonSelector),
    panel: document.querySelector(panelSelector),
    close: document.querySelector(closeSelector)
  })).filter(({ button, panel }) => button && panel);

  const shut = ({ button, panel }, focusButton = false) => {
    panel.classList.remove('open');
    button.setAttribute('aria-expanded', 'false');
    if (!panels.some((entry) => entry.panel.classList.contains('open'))) document.body.classList.remove('overflow-hidden');
    if (focusButton) button.focus();
  };
  const shutAll = () => panels.forEach((entry) => shut(entry));
  // On a wider window the panels are columns beside the page, which scrolls again.
  matchMedia('(min-width: 993px)').addEventListener('change', (event) => { if (event.matches) shutAll(); }, { signal });

  for (const entry of panels) {
    const { button, panel, close } = entry;
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', () => {
      if (panel.classList.contains('open')) { shut(entry); return; }
      shutAll();
      panel.classList.add('open');
      button.setAttribute('aria-expanded', 'true');
      document.body.classList.add('overflow-hidden');
      (close || panel.querySelector('a, input, button'))?.focus();
    }, { signal });
    close?.addEventListener('click', () => shut(entry, true), { signal });
    panel.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => shut(entry), { signal }));
    document.addEventListener('click', (event) => {
      if (panel.classList.contains('open') && !panel.contains(event.target) && !button.contains(event.target)) shut(entry);
    }, { signal });
    document.addEventListener('keydown', (event) => {
      if (!panel.classList.contains('open')) return;
      if (event.key === 'Escape') { shut(entry, true); return; }
      if (event.key !== 'Tab') return;
      const stops = [...panel.querySelectorAll('button, a, input, [tabindex="0"]')].filter((element) => element.getClientRects().length);
      const first = stops[0], last = stops.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }, { signal });
  }
});
