// The sidebar navigation: opens and closes sections and groups, remembers which are open
// for the session, filters the pages, and keeps the current page in view.
function onRender(callback) {
  if (globalThis.PostDoc?.navigator) globalThis.PostDoc.navigator.registerOnRenderCallback(callback, { forPage: () => true });
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', callback, { once: true });
  else callback();
}

const STORE = 'os-nav-open';
let controller;

onRender(() => {
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;

  const sidebar = document.querySelector('#left-sidebar');
  const nav = sidebar?.querySelector('.os-nav');
  if (!nav) return;

  const items = [...nav.querySelectorAll('[data-nav-id]')];
  const setOpen = (item, open) => {
    item.classList.toggle('is-open', open);
    item.querySelector(':scope > .os-nav-toggle')?.setAttribute('aria-expanded', String(open));
    const panel = item.querySelector(':scope > .os-nav-panel');
    if (panel) panel.hidden = !open;
  };
  const openIds = () => items.filter((item) => item.classList.contains('is-open')).map((item) => item.dataset.navId);
  const remember = () => { try { sessionStorage.setItem(STORE, JSON.stringify(openIds())); } catch {} };

  // Sections opened earlier in the session stay open, besides the current page's.
  let remembered = [];
  try { remembered = JSON.parse(sessionStorage.getItem(STORE) || '[]'); } catch {}
  items.forEach((item) => { if (remembered.includes(item.dataset.navId) && !item.classList.contains('is-open')) setOpen(item, true); });

  nav.querySelectorAll('.os-nav-toggle').forEach((toggle) => toggle.addEventListener('click', () => {
    const item = toggle.parentElement;
    setOpen(item, !item.classList.contains('is-open'));
    if (!nav.classList.contains('is-filtering')) remember();
  }, { signal }));

  // The current page's link, scrolled into the sidebar's view when it is below it,
  // without moving the page.
  const current = nav.querySelector('.os-nav-link[aria-current="page"]');
  if (current && sidebar.scrollHeight > sidebar.clientHeight) {
    const offset = current.getBoundingClientRect().top - sidebar.getBoundingClientRect().top + sidebar.scrollTop;
    if (offset + current.offsetHeight > sidebar.scrollTop + sidebar.clientHeight) sidebar.scrollTop = Math.max(0, offset - sidebar.clientHeight / 3);
  }

  // Filtering: every link whose title has the text, with its section and group open.
  const filter = sidebar.querySelector('.os-nav-filter');
  const status = nav.querySelector('.os-nav-status');
  let beforeFilter = null;
  let lastQuery = '';
  const applyFilter = () => {
    const query = filter.value.trim().toLowerCase();
    if (query === lastQuery) return;
    lastQuery = query;
    if (query && !beforeFilter) beforeFilter = openIds();
    nav.classList.toggle('is-filtering', Boolean(query));
    const links = [...nav.querySelectorAll('.os-nav-link')];
    links.forEach((link) => { link.hidden = Boolean(query) && !link.textContent.toLowerCase().includes(query); });
    // Groups first, so a section can tell whether any of its groups has a match.
    [...nav.querySelectorAll('.os-nav-group'), ...nav.querySelectorAll('.os-nav-section')].forEach((item) => {
      if (!query) { item.hidden = false; return; }
      const label = item.querySelector(':scope > .os-nav-toggle .os-nav-label')?.textContent.toLowerCase() ?? '';
      const hasMatch = label.includes(query) || [...item.querySelectorAll('.os-nav-link')].some((link) => !link.hidden)
        || [...item.querySelectorAll('.os-nav-group')].some((group) => !group.hidden);
      item.hidden = !hasMatch;
      if (hasMatch) {
        setOpen(item, true);
        if (label.includes(query)) item.querySelectorAll('.os-nav-link').forEach((link) => { link.hidden = false; });
      }
    });
    if (query) {
      const count = links.filter((link) => !link.hidden).length;
      if (status) status.textContent = count === 1 ? '1 page matches' : `${count} pages match`;
    } else {
      if (status) status.textContent = '';
      items.forEach((item) => setOpen(item, beforeFilter ? beforeFilter.includes(item.dataset.navId) : item.classList.contains('is-open')));
      beforeFilter = null;
    }
  };
  // The box's own clear button fires `search`, and some browsers only `change`.
  ['input', 'search', 'change'].forEach((type) => filter?.addEventListener(type, applyFilter, { signal }));
});
