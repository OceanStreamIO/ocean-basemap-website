// Takes the homepage's pictures from its own hero map, so they show the basemap as the
// style publishes it today. Run it again when the map changes.
//
//   npx postdoc run --port 3013            # in another terminal
//   node scripts/capture-showcase.mjs http://localhost:3013
//
// It reads the places from the page itself (the `#studio-places` data the hero flies
// to), hides the hero's controls, and writes one WebP for each place, and one with the
// survey grids off, to src/public/assets/showcase/<id>.webp and <id>-gebco.webp. The
// homepage credits the sources under each picture, so MapLibre's credits are left out.
// It also writes the two wide pictures the homepage's dark bands are laid over:
// capabilities.webp, Japan and its trench, and ready.webp, Hawaii.

import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Builder } from 'selenium-webdriver';
import chrome from 'selenium-webdriver/chrome.js';

const base = process.argv[2] ?? 'http://localhost:3003';
const outDir = fileURLToPath(new URL('../src/public/assets/showcase/', import.meta.url));
const HEADER = 80;
const SURVEYS = ['bathy-eu', 'bathy-gmrt', 'bathy-hr'];

// The places' pictures are shown up to about 900 pixels wide, so they are taken at
// 1.5 pixels to the pixel: 1800 × 1140, with the view of a 1200 × 760 map.
const PLACES = { width: 1200, height: 760, scale: 1.5 };
// The capabilities band covers the page's width with this, under its cards.
const CAPABILITIES = { id: 'capabilities', center: [134.5, 37.2], zoom: 5.6, width: 1920, height: 1000, scale: 1 };
// The closing card shows this behind its words, fading in from the left.
const READY = { id: 'ready', center: [-158.1, 20.5], zoom: 6.4, width: 1600, height: 800, scale: 1 };

mkdirSync(outDir, { recursive: true });

const options = new chrome.Options().addArguments(
  '--headless=new', '--hide-scrollbars', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist', '--force-prefers-reduced-motion'
);
const driver = await new Builder().forBrowser('chrome').setChromeOptions(options).build();

// Waits until the map has drawn every tile in view, and stays that way for a moment.
async function settled(timeout = 90000) {
  const check = `
    const map = document.getElementById('studio-map')?.studioMap;
    return Boolean(map && map.loaded() && !map.isMoving() && map.areTilesLoaded());`;
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await driver.executeScript(check)) {
      await driver.sleep(800);
      if (await driver.executeScript(check)) return;
    }
    await driver.sleep(250);
  }
  throw new Error('the map did not settle');
}

// Opens the homepage with a hero of the given size, and leaves only the map in it.
async function openMap({ width, height, scale }) {
  // The hero is the window's height less the header.
  await driver.sendDevToolsCommand('Emulation.setDeviceMetricsOverride', {
    width, height: height + HEADER, deviceScaleFactor: scale, mobile: false
  });
  await driver.get(`${base}/`);
  await settled();
  await driver.executeScript(`
    const style = document.createElement('style');
    style.textContent = '.studio-intro, .studio-toolbar, .studio-panel, .studio-bottom, .studio-status, .studio-hint, .maplibregl-ctrl-attrib { display: none !important; }';
    document.head.append(style);
    document.getElementById('studio-map').studioMap.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });`);
}

async function jumpTo({ center, zoom }) {
  await driver.executeScript(`
    document.getElementById('studio-map').studioMap.jumpTo({ center: ${JSON.stringify(center)}, zoom: ${zoom}, bearing: 0, pitch: 0 });`);
  await settled();
}

async function capture(file, quality = 82) {
  const rect = await driver.executeScript(`
    const r = document.getElementById('studio-map').getBoundingClientRect();
    return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height };`);
  const { data } = await driver.sendAndGetDevToolsCommand('Page.captureScreenshot', {
    format: 'webp', quality, clip: { ...rect, scale: 1 }
  });
  writeFileSync(file, Buffer.from(data, 'base64'));
  console.log(`✓ ${file}`);
}

try {
  await openMap(PLACES);
  const places = JSON.parse(await driver.executeScript(`return document.getElementById('studio-places').textContent`));
  for (const place of places) {
    for (const [suffix, visibility] of [['', 'visible'], ['-gebco', 'none']]) {
      await driver.executeScript(`
        const map = document.getElementById('studio-map').studioMap;
        for (const id of ${JSON.stringify(SURVEYS)}) map.setLayoutProperty(id, 'visibility', '${visibility}');`);
      await jumpTo(place);
      await capture(`${outDir}${place.id}${suffix}.webp`);
    }
  }

  for (const band of [CAPABILITIES, READY]) {
    await openMap(band);
    await jumpTo(band);
    await capture(`${outDir}${band.id}.webp`, 78);
  }
} finally {
  await driver.quit();
}
