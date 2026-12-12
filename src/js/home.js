// The homepage's small parts: the copy buttons, the editor's tabs and the "Show it on
// the map" buttons. The map itself loads as a module of its own, so the words above it
// paint before MapLibre has arrived.
//
// PostDoc shows the site's pages in place rather than loading them, and a module runs
// only once. So all of this is set up again each time the homepage is shown, on that
// showing's elements, and taken down when the reader leaves it. Without that, coming
// back from the guide brought a homepage with no globe and no working buttons.

const isHomepage = (url) => /^\/(?:index\.html)?$/.test(url.pathname);

function onRender(callback) {
  if (globalThis.PostDoc?.navigator) globalThis.PostDoc.navigator.registerOnRenderCallback(callback, { forPage: isHomepage });
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', callback, { once: true });
  else callback();
}

function onLeave(callback) {
  globalThis.PostDoc?.navigator?.registerOnLeaveCallback(callback, { forPage: isHomepage });
}

// Aborted when the homepage is left, which removes the listeners below and the globe.
let controller;

const stop = () => {
  controller?.abort();
  controller = undefined;
};

onRender(() => {
  stop();
  controller = new AbortController();
  const { signal } = controller;

  // Every copy button carries what it copies. Where the clipboard is refused, the text
  // it stands for is selected instead: the URL on the button, or the code in the editor.
  for (const button of document.querySelectorAll('[data-copy]')) {
    const status = button.querySelector('.bm-copy-status');
    const shown = button.querySelector('.bm-copy-text')
      ?? button.closest('.bm-editor-panel')?.querySelector('.bm-editor-code pre')
      ?? button.closest('.bm-url')?.querySelector('.bm-url-text');
    let timer;

    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
        status.textContent = 'Copied';
      } catch {
        status.textContent = 'Press Ctrl+C to copy';
        if (shown) {
          const range = document.createRange();
          range.selectNodeContents(shown);
          getSelection().removeAllRanges();
          getSelection().addRange(range);
        }
      }
      button.classList.add('is-copied');
      clearTimeout(timer);
      timer = setTimeout(() => {
        status.textContent = '';
        button.classList.remove('is-copied');
      }, 2400);
    }, { signal });
  }

  // Tabs, with the arrow keys moving between them as the ARIA tabs pattern has it.
  for (const tabs of document.querySelectorAll('[data-tabs]')) {
    const list = [...tabs.querySelectorAll('[role="tab"]')];

    const select = (tab, focus) => {
      for (const other of list) {
        const selected = other === tab;
        other.setAttribute('aria-selected', String(selected));
        other.tabIndex = selected ? 0 : -1;
        document.getElementById(other.getAttribute('aria-controls')).hidden = !selected;
      }
      if (focus) tab.focus();
    };

    for (const tab of list) {
      tab.addEventListener('click', () => select(tab, false), { signal });
      tab.addEventListener('keydown', (event) => {
        const index = list.indexOf(tab);
        const next = {
          ArrowRight: list[(index + 1) % list.length],
          ArrowLeft: list[(index - 1 + list.length) % list.length],
          Home: list[0],
          End: list.at(-1)
        }[event.key];
        if (next) {
          event.preventDefault();
          select(next, true);
        }
      }, { signal });
    }
  }

  // Before-and-after pictures: the range input under the picture moves the divide.
  for (const range of document.querySelectorAll('.bm-compare-range')) {
    const compare = range.closest('.bm-compare');
    range.addEventListener('input', () => compare.style.setProperty('--split', `${range.value}%`), { signal });
  }

  const studio = document.querySelector('[data-studio]');
  if (!studio) return;

  for (const button of document.querySelectorAll('[data-fly]')) {
    button.addEventListener('click', () => {
      studio.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      studio.dispatchEvent(new CustomEvent('studio:fly', { detail: button.dataset.fly }));
    }, { signal });
  }

  import('./studio.js').then(({ startStudio }) => {
    if (!signal.aborted) startStudio(studio, signal);
  });
});

onLeave(stop);
