// The header: the mobile menu, the search dialog, and the header's height for the
// content that sticks below it.
function onRender(callback) {
  if (globalThis.PostDoc?.navigator) globalThis.PostDoc.navigator.registerOnRenderCallback(callback, { forPage: () => true });
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', callback, { once: true });
  else callback();
}

let controller, observer;

onRender(() => {
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;

  const header = document.querySelector('#topHeaderComponent');
  const menu = document.querySelector('#os-navigation');
  const toggle = document.querySelector('.menuButton');
  const search = document.querySelector('#mySearchModal');

  // While the mobile menu is open, the page behind it is inert, so the keyboard and
  // assistive technology stay in the menu.
  const pageParts = () => [...document.body.children].filter((element) => element !== header && element.tagName !== 'DIALOG' && element.tagName !== 'SCRIPT' && !element.classList.contains('os-skip'));
  const setMenuOpen = (open) => {
    menu?.classList.toggle('is-open', open);
    toggle?.setAttribute('aria-expanded', String(open));
    toggle?.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    document.documentElement.classList.toggle('os-menu-open', open);
    pageParts().forEach((element) => { element.inert = open; });
  };
  const closeMenu = () => { if (menu?.classList.contains('is-open')) setMenuOpen(false); };
  toggle?.addEventListener('click', () => setMenuOpen(!menu.classList.contains('is-open')), { signal });
  menu?.querySelectorAll('nav a').forEach((link) => link.addEventListener('click', closeMenu, { signal }));
  // The menu is only an overlay on narrow windows: widening the window closes it.
  matchMedia('(min-width: 993px)').addEventListener('change', (event) => { if (event.matches) closeMenu(); }, { signal });

  let searchTrigger;
  document.querySelectorAll('.searchBtn, .searchBarMobile, .notFoundSearch').forEach((button) => button.addEventListener('click', () => {
    searchTrigger = button;
    closeMenu();
    search.showModal();
    search.querySelector('input')?.focus();
  }, { signal }));
  document.querySelector('.os-search-close')?.addEventListener('click', () => search.close(), { signal });
  search?.addEventListener('close', () => (searchTrigger?.getClientRects().length ? searchTrigger : toggle)?.focus(), { signal });
  search?.addEventListener('click', (event) => {
    if (event.target !== search) return;
    const rect = search.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) search.close();
  }, { signal });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu?.classList.contains('is-open')) { closeMenu(); toggle.focus(); }
  }, { signal });
  document.addEventListener('click', (event) => { if (header && !header.contains(event.target)) closeMenu(); }, { signal });

  observer?.disconnect();
  if (header) {
    observer = new ResizeObserver(() => document.documentElement.style.setProperty('--pd-header-height', `${header.offsetHeight}px`));
    observer.observe(header);
  }

  // A table or code block that scrolls sideways can be scrolled with the keyboard too.
  const scrollables = [...document.querySelectorAll('#content table, #content pre')];
  const updateScrollables = () => scrollables.forEach((element) => {
    const scrolls = element.scrollWidth > element.clientWidth + 1;
    if (scrolls && !element.hasAttribute('tabindex')) { element.setAttribute('tabindex', '0'); element.dataset.osScrollable = ''; }
    else if (!scrolls && 'osScrollable' in element.dataset) { element.removeAttribute('tabindex'); delete element.dataset.osScrollable; }
  });
  updateScrollables();
  let resizeTimer;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(updateScrollables, 150); }, { signal });

  // The contents list's title links to the page's heading.
  const pageHeading = document.querySelector('#content h1[id]');
  const contentsTitle = document.querySelector('#toc > ul > li > a');
  if (pageHeading && contentsTitle) contentsTitle.setAttribute('href', `#${pageHeading.id}`);
});
