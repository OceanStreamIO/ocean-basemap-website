// The hero map: the published style on a globe, with a studio's controls over it.
//
// The style is the one users load, read from the same URL, so the homepage shows the
// basemap exactly as it is published. The controls only switch its layers on and off
// and move the camera; they never restyle it.

import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre finds its worker beside its own module, which Vite's pre-bundling moves, so
// the worker's address is given outright. The worker is a self-contained module.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { Protocol } from 'pmtiles';
import { addPolarCaps } from './polar-caps.js';

maplibregl.setWorkerUrl(workerUrl);

const STYLE_URL = 'https://basemap.oceanstream.io/style.json';

// The layers each switch turns on and off. "Survey grids" leaves GEBCO alone, which is
// the comparison the places are chosen for.
const GROUPS = {
  surveys: ['bathy-eu', 'bathy-gmrt', 'bathy-hr', 'depth-zones-eu', 'depth-zones-hr'],
  contours: ['depth-contours-major', 'depth-contours-minor', 'depth-contours-shelf', 'depth-contours-shallow', 'depth-labels', 'depth-labels-shelf'],
  relief: ['land-relief', 'land-relief-eu'],
  water: ['rivers', 'rivers-dry', 'lake-fill', 'lake-relief', 'lake-outline', 'coastal-water', 'lake-depth-labels'],
  labels: ['esri-ocean-labels', 'place-names-no']
};

// The finest depth polygons first: they exist only for this readout.
const DEPTH_LAYERS = ['depth-zones-hr', 'depth-zones-eu', 'depth-zones'];

// The raster archives are sparse, so a missing tile has to be an empty image that
// MapLibre can decode, rather than an error.
//
// Except for the survey and regional bathymetry, whose grids stop at the zoom their
// cells earn: GMRT around Hawaii stops at z11 in an archive that goes to z12. There a
// missing tile means "enlarge the one above", which MapLibre does only for a 404. A
// transparent tile counts as a tile it has, so the survey vanished and GEBCO's z8 showed
// through. The basemap's own viewer does the same (src/basemap/viewer/app.js).
const OVERZOOM_ARCHIVES = /\/(?:bathy_hr|bathy_gmrt)[-.]/;
const TRANSPARENT_PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNgYGBgAAAABQABeqhXUAAAAABJRU5ErkJggg=='),
  (character) => character.charCodeAt(0)
);

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  || document.documentElement.dataset.osMotion === 'reduce';
const coarsePointer = matchMedia('(pointer: coarse)').matches;
const narrow = () => matchMedia('(max-width: 760px)').matches;

// The protocol is registered once, and keeps the archives' headers and directories it
// has read for the next time the homepage is shown. Only the list of raster archives
// follows the style, which can change between two showings.
let rasterArchives = new Set();
let protocol;

function registerPMTiles(style) {
  rasterArchives = new Set(Object.values(style.sources)
    .filter((source) => source.type === 'raster' && source.url?.startsWith('pmtiles://'))
    .map((source) => source.url.slice('pmtiles://'.length)));
  if (protocol) return;
  protocol = new Protocol();

  maplibregl.addProtocol('pmtiles', async (params, abortController) => {
    const result = await protocol.tile(params, abortController);
    if (params.type === 'json' || result?.data?.byteLength) return result;
    const archive = params.url.slice('pmtiles://'.length).replace(/\/\d+\/\d+\/\d+$/, '');
    if (!rasterArchives.has(archive)) return { data: new Uint8Array() };
    if (OVERZOOM_ARCHIVES.test(archive)) {
      throw Object.assign(new Error('tile not in archive'), { status: 404 });
    }
    return { data: TRANSPARENT_PNG };
  });
}

function formatPosition({ lng, lat }) {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(3)}° ${ns}  ${Math.abs(lng).toFixed(3)}° ${ew}`;
}

function formatDepth(properties) {
  const values = [properties.min_depth, properties.max_depth]
    .map(Number)
    .filter(Number.isFinite)
    .map((value) => Math.abs(value))
    .sort((a, b) => a - b);
  if (!values.length) return '';
  const metres = (value) => value.toLocaleString('en-GB');
  return values.length === 2 && values[0] !== values[1]
    ? `${metres(values[0])}–${metres(values[1])} m`
    : `${metres(values[0])} m`;
}

// The signal ends this showing of the map: the homepage aborts it when the reader leaves,
// and the map, its observer and the listeners it put on the window go with it.
export async function startStudio(studio, signal = new AbortController().signal) {
  const container = studio.querySelector('#studio-map');
  const places = JSON.parse(studio.querySelector('#studio-places').textContent);
  const intro = studio.querySelector('.studio-intro');
  const toolbar = studio.querySelector('.studio-toolbar');

  // The introduction covers the left of the map on wide screens and the toolbar its
  // right edge, so the camera centres on the space between them.
  const padding = () => {
    if (narrow()) return { top: 0, bottom: 60, left: 0, right: 0 };
    const box = container.getBoundingClientRect();
    // The places and the readouts take the bottom 72 pixels.
    return {
      top: 16,
      bottom: 76,
      left: Math.max(0, intro.getBoundingClientRect().right - box.left),
      right: Math.max(0, box.right - toolbar.getBoundingClientRect().left)
    };
  };

  // The world view's zoom is worked out from that space, so the globe fills most of it
  // on any screen. A globe's radius is the world's width at that zoom over 2π, scaled
  // by the cosine of the centre's latitude, as MapLibre keeps the scale at the centre.
  const WORLD_CENTER = [-30, 28];
  const worldZoom = () => {
    const box = container.getBoundingClientRect();
    const pad = padding();
    const space = Math.min(box.width - pad.left - pad.right, box.height - pad.top - pad.bottom);
    const radius = (narrow() ? 0.46 : 0.5) * space;
    const zoom = Math.log2((radius * 2 * Math.PI) / (512 * Math.cos((WORLD_CENTER[1] * Math.PI) / 180)));
    return Math.min(3, Math.max(0.8, zoom));
  };
  const world = { id: 'world', center: WORLD_CENTER, get zoom() { return worldZoom(); } };
  const hint = studio.querySelector('.studio-hint');
  let hintTimer;

  const showHint = (text, duration = 1600) => {
    hint.textContent = text;
    hint.classList.add('is-shown');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hint.classList.remove('is-shown'), duration);
  };

  let style;
  try {
    const response = await fetch(STYLE_URL, { signal });
    if (!response.ok) throw new Error(`${response.status}`);
    style = await response.json();
  } catch (error) {
    // Left before the style arrived.
    if (signal.aborted) return;
    showHint('The map could not be loaded', 60000);
    console.error('[studio] style', error);
    return;
  }
  if (signal.aborted) return;

  registerPMTiles(style);
  style.projection = { type: 'globe' };
  // A glow around the globe that fades as the camera comes down to the sea.
  style.sky = { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.9, 4, 0.6, 6, 0] };

  const map = new maplibregl.Map({
    container,
    style,
    center: world.center,
    zoom: world.zoom,
    maxZoom: 16,
    attributionControl: false,
    scrollZoom: false,
    cooperativeGestures: coarsePointer,
    fadeDuration: 150
  });
  // For the capture script, which waits on the map before taking a picture.
  container.studioMap = map;

  let observer;
  signal.addEventListener('abort', () => {
    observer?.disconnect();
    clearTimeout(hintTimer);
    // Frees the WebGL context, which browsers allow only a few of at a time.
    map.remove();
  }, { once: true });

  map.setPadding(padding());
  // The credits fold behind their button, and open where nothing else is: above the
  // status bar on wide screens, at the top left of the map on phones.
  let attribution;
  const placeAttribution = () => {
    if (attribution) map.removeControl(attribution);
    attribution = new maplibregl.AttributionControl({ compact: true });
    map.addControl(attribution, narrow() ? 'top-left' : 'bottom-right');
  };
  placeAttribution();
  matchMedia('(max-width: 760px)').addEventListener('change', placeAttribution, { signal });
  const closeCredits = () => {
    const credits = container.querySelector('.maplibregl-ctrl-attrib');
    credits?.classList.remove('maplibregl-compact-show');
    credits?.removeAttribute('open');
  };
  map.once('load', closeCredits);
  map.getCanvas().setAttribute('aria-label', 'Map of the OceanStream Basemap. Use the arrow keys to pan and the plus and minus keys to zoom.');

  // Scroll-wheel zoom waits for a click on the map, so the page still scrolls past it.
  let active = false;
  let wheelHinted = false;
  const activate = () => {
    if (active || coarsePointer) return;
    active = true;
    studio.dataset.active = '';
    map.scrollZoom.enable();
    showHint('Scroll to zoom');
  };
  const deactivate = () => {
    active = false;
    delete studio.dataset.active;
    map.scrollZoom.disable();
  };
  container.addEventListener('pointerdown', activate);
  map.getCanvas().addEventListener('focus', activate);
  studio.addEventListener('pointerleave', deactivate);
  container.addEventListener('wheel', () => {
    if (!active && !coarsePointer && !wheelHinted) {
      wheelHinted = true;
      showHint('Click the map to zoom with the wheel', 2200);
    }
  }, { passive: true });

  // A slow turn of the globe until someone touches it, and only while the hero is on
  // screen, so the page does not keep drawing a map nobody is looking at.
  let spinning = !reducedMotion();
  let inView = true;
  const spin = () => {
    if (!spinning || !inView || map.getZoom() > 3 || map.isMoving()) return;
    const center = map.getCenter();
    map.easeTo({ center: [center.lng - 6, center.lat], duration: 1000, easing: (t) => t });
  };
  // The toolbar's play and pause. It shows what the globe will do, and is off past the
  // zoom where the globe stops turning.
  const spinButton = studio.querySelector('[data-action="spin"]');
  const showSpin = () => {
    spinButton.toggleAttribute('data-spinning', spinning);
    spinButton.setAttribute('aria-label', spinning ? 'Pause the rotation' : 'Rotate the globe');
    spinButton.disabled = map.getZoom() > 3;
  };
  const stopSpinning = () => {
    spinning = false;
    showSpin();
  };
  const toggleSpinning = () => {
    spinning = !spinning;
    showSpin();
    if (spinning) spin();
    else map.stop();
  };
  observer = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) spin();
  });
  observer.observe(studio);
  map.on('moveend', spin);
  map.on('zoomend', showSpin);
  showSpin();
  for (const type of ['pointerdown', 'wheel', 'touchstart', 'keydown']) {
    container.addEventListener(type, stopSpinning, { passive: true });
  }

  // Layer switches.
  const setGroup = (group, visible) => {
    for (const id of GROUPS[group]) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    }
    const input = studio.querySelector(`[data-group="${group}"]`);
    if (input) input.checked = visible;
    if (group === 'surveys') compare.setAttribute('aria-pressed', String(!visible));
  };
  for (const input of studio.querySelectorAll('[data-group]')) {
    input.addEventListener('change', () => setGroup(input.dataset.group, input.checked));
  }

  // The caption names the data at the place in view, and compares it with GEBCO.
  const caption = studio.querySelector('.studio-caption');
  const compare = studio.querySelector('.studio-compare');
  compare.addEventListener('click', () => {
    setGroup('surveys', compare.getAttribute('aria-pressed') === 'true');
  });

  const chips = [...studio.querySelectorAll('.studio-place')];
  const flyTo = (id) => {
    const place = id === 'world' ? world : places.find((candidate) => candidate.id === id);
    if (!place) return;
    stopSpinning();
    for (const chip of chips) chip.setAttribute('aria-pressed', String(chip.dataset.place === id));
    // Bring the chosen place's button into its row, which scrolls sideways on phones.
    const chosen = chips.find((chip) => chip.dataset.place === id);
    const row = chosen.parentElement;
    row.scrollTo({ left: chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2, behavior: reducedMotion() ? 'auto' : 'smooth' });
    setGroup('surveys', true);

    if (id === 'world') {
      caption.hidden = true;
    } else {
      caption.querySelector('.studio-caption-name').textContent = place.name;
      caption.querySelector('.studio-caption-source').textContent = `${place.source}, ${place.detail}`;
      caption.hidden = false;
    }

    const camera = { center: place.center, zoom: place.zoom, bearing: 0, pitch: 0, padding: padding() };
    if (reducedMotion()) map.jumpTo(camera);
    else map.flyTo({ ...camera, speed: 1.4, curve: 1.5, essential: false });
  };
  for (const chip of chips) chip.addEventListener('click', () => flyTo(chip.dataset.place));
  studio.addEventListener('studio:fly', (event) => flyTo(event.detail));

  // Toolbar.
  const layersButton = studio.querySelector('[data-action="layers"]');
  const panel = studio.querySelector('#studio-layers');
  // The layer panel and the credits share the map's corners, so opening one closes the other.
  const setPanel = (open) => {
    if (open) closeCredits();
    panel.hidden = !open;
    layersButton.setAttribute('aria-expanded', String(open));
  };
  const compass = studio.querySelector('.studio-compass');
  const globeButton = studio.querySelector('[data-action="globe"]');

  studio.querySelector('.studio-toolbar').addEventListener('click', (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'zoom-in') map.zoomIn();
    if (action === 'zoom-out') map.zoomOut();
    if (action === 'north') map.resetNorthPitch();
    if (action === 'layers') setPanel(panel.hidden);
    if (action === 'spin') toggleSpinning();
    if (action === 'globe') {
      const globe = globeButton.getAttribute('aria-pressed') !== 'true';
      globeButton.setAttribute('aria-pressed', String(globe));
      map.setProjection({ type: globe ? 'globe' : 'mercator' });
    }
  });
  container.addEventListener('toggle', (event) => {
    if (event.target.matches?.('.maplibregl-ctrl-attrib') && event.target.open) setPanel(false);
  }, true);
  studio.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) {
      setPanel(false);
      layersButton.focus();
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (!panel.hidden && !panel.contains(event.target) && !layersButton.contains(event.target)) setPanel(false);
  }, { signal });

  // Readouts: zoom always, position and depth under a mouse.
  const zoomReadout = studio.querySelector('.studio-zoom');
  const coordsReadout = studio.querySelector('.studio-coords');
  const depthReadout = studio.querySelector('.studio-depth');
  const updateZoom = () => { zoomReadout.textContent = `z ${map.getZoom().toFixed(1)}`; };
  map.on('zoom', updateZoom);
  map.on('rotate', () => { compass.style.transform = `rotate(${-map.getBearing()}deg)`; });
  updateZoom();

  let pending = null;
  map.on('mousemove', (event) => {
    pending = event;
    requestAnimationFrame(() => {
      if (!pending) return;
      const { point, lngLat } = pending;
      pending = null;
      coordsReadout.textContent = formatPosition(lngLat);
      const layers = DEPTH_LAYERS.filter((id) => map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none');
      const feature = map.queryRenderedFeatures(point, { layers })[0];
      depthReadout.textContent = feature ? formatDepth(feature.properties) : '';
    });
  });
  container.addEventListener('mouseleave', () => {
    coordsReadout.textContent = '—';
    depthReadout.textContent = '';
  });

  window.addEventListener('resize', () => map.setPadding(padding()), { signal });
  map.once('load', () => {
    // The poles, which the Mercator archives stop short of.
    container.studioPolarCaps = addPolarCaps(map, { signal });
    studio.dataset.ready = '';
    spin();
  });
}
