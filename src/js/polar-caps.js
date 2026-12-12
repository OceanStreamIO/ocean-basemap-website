// The two polar caps, which the map's own archives cannot reach.
//
// Every archive in the style is Web Mercator, which stops at 85.05° north and south.
// On a globe MapLibre fills the rest by stretching the last row of pixels to the pole,
// which draws streaks where the Arctic Ocean and the Antarctic ice sheet should be.
// The basemap is also published on a geographic grid for 3D globes, `bathy_geo` and
// `land_geo` (`oceanbase run globe`), which reach 90° and are rendered from the same
// specifications. This layer draws the caps from those, through MapLibre's own globe
// projection, so they turn and tilt with the map and meet the Mercator tiles at the rim.
//
// The geographic grid has two square tiles at level 0, and its rows run from the north.
// Only the row against each pole is read. A level's row becomes one texture: longitude
// across, and latitude from the pole to just past the rim down. The coarsest level loads
// first; finer ones load as the camera comes closer, since near a pole MapLibre scales
// the globe up by 1/cos(latitude) and the cap soon fills the screen.

import { PMTiles } from 'pmtiles';

const BASE = 'https://basemap.oceanstream.io/tiles/';
// Drawn in this order: the sea tiles stop at the coast with an alpha edge, over the land.
const ARCHIVES = { land: 'land_geo', sea: 'bathy_geo' };

// A little below Mercator's edge, 85.0511°, so no gap shows between the two.
const RIM = 85;
// The degrees of latitude each texture holds, from the pole.
const SPAN = 5.2;
const WIDTH = 2048;
const HEIGHT = 256;
// Level 2 has tiles of 45°, level 5 of 5.625°, the finest whose one row covers the cap.
const MIN_LEVEL = 2;
const MAX_LEVEL = 5;
const SEGMENTS = 256;
const RINGS = 12;

const POLES = [1, -1];
// What each cap is drawn from. No land reaches the north one: the northernmost there is,
// Kaffeklubben Island off Greenland, is at 83.7°N. The south one is the ice sheet, with
// a few pixels of sea at the Ross Ice Shelf's grounding line.
const KINDS = new Map([[1, ['sea']], [-1, ['land', 'sea']]]);

// The archives are opened once, and keep their headers and directories for the next
// time the homepage is shown. The versioned names are immutable, so the browser keeps
// the tiles too; the fixed names are the fallback when there is no manifest.
let opened;
function openArchives() {
  opened ??= fetch(`${BASE}versions.json`)
    .then((response) => (response.ok ? response.json() : {}))
    .catch(() => ({}))
    .then((manifest) => Promise.all(Object.entries(ARCHIVES).map(async ([kind, name]) => {
      const archive = new PMTiles(BASE + (manifest.archives?.[name]?.path ?? `${name}.pmtiles`));
      // A geographic pyramid is twice as wide as it is tall, and PMTiles' grid is square,
      // so the archive stores each level one zoom down and records by how much.
      const metadata = await archive.getMetadata();
      return [kind, { archive, offset: Number(metadata?.zoom_offset ?? 1) }];
    })))
    .then(Object.fromEntries);
  return opened;
}

// One level's polar row as an image: the pole at the top for the north, at the bottom
// for the south. Null when the archive has nothing there.
async function capImage({ archive, offset }, pole, level, signal) {
  const columns = 2 ** (level + 1);
  const row = pole > 0 ? 0 : 2 ** level - 1;
  // The tile rows from the pole out to SPAN degrees.
  const rows = 256 * Math.min(1, SPAN / (180 / 2 ** level));
  const canvas = typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(WIDTH, HEIGHT)
    : Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT });
  const context = canvas.getContext('2d');
  const width = WIDTH / columns;
  let drawn = 0;
  await Promise.all(Array.from({ length: columns }, async (_, x) => {
    const tile = await archive.getZxy(level + offset, x, row, signal);
    if (!tile?.data || signal.aborted) return;
    const bitmap = await createImageBitmap(new Blob([tile.data], { type: 'image/webp' }));
    context.drawImage(bitmap, 0, pole > 0 ? 0 : 256 - rows, 256, rows, x * width, 0, width, HEIGHT);
    bitmap.close();
    drawn += 1;
  }));
  return drawn ? canvas : null;
}

// The cap as triangles from the rim to the pole, in Web Mercator coordinates, which is
// what MapLibre's projectTile() takes. North of 85.05° those run past the top of the
// world square, and its globe projection turns them into the right latitudes. The pole
// itself has no Mercator coordinate, so its vertices carry the flag MapLibre's shader
// uses to put a vertex exactly on a pole.
function capMesh(pole) {
  const positions = [];
  const uvs = [];
  const flags = [];
  for (let ring = 0; ring <= RINGS; ring += 1) {
    const last = ring === RINGS;
    const lat = RIM + ((90 - RIM) * ring) / RINGS;
    const phi = ((last ? 89.99 : lat) * Math.PI) / 180;
    const y = 0.5 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / (2 * Math.PI);
    const fromPole = (90 - lat) / SPAN;
    for (let i = 0; i <= SEGMENTS; i += 1) {
      const u = i / SEGMENTS;
      positions.push(u, pole > 0 ? y : 1 - y);
      uvs.push(u, pole > 0 ? fromPole : 1 - fromPole);
      flags.push(last ? pole : 0);
    }
  }
  const indices = [];
  const stride = SEGMENTS + 1;
  for (let ring = 0; ring < RINGS; ring += 1) {
    for (let i = 0; i < SEGMENTS; i += 1) {
      const a = ring * stride + i;
      const b = a + stride;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return {
    positions: new Float32Array(positions),
    uvs: new Float32Array(uvs),
    flags: new Float32Array(flags),
    indices: new Uint16Array(indices)
  };
}

// With u_flat set, the cap is that colour wherever the texture has anything: the land
// as the style draws it with the relief switched off.
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D u_texture;
uniform vec4 u_flat;
in vec2 v_uv;
out vec4 fragColor;
void main() {
  vec4 color = texture(u_texture, v_uv);
  fragColor = u_flat.a > 0.0 ? vec4(u_flat.rgb, 1.0) * color.a : color;
}`;

function vertexSource(shaderData) {
  return `#version 300 es
${shaderData.vertexShaderPrelude}
${shaderData.define}
in vec2 a_pos;
in vec2 a_uv;
in float a_pole;
out vec2 v_uv;
void main() {
  // MapLibre's flags for a vertex on the north and on the south pole.
  vec2 raw = vec2(0.0, a_pole > 0.5 ? -32768.0 : (a_pole < -0.5 ? 32767.0 : 0.0));
  gl_Position = projectTile(a_pos, raw);
  v_uv = a_uv;
}`;
}

function compile(gl, shaderData) {
  const shader = (type, source) => {
    const object = gl.createShader(type);
    gl.shaderSource(object, source);
    gl.compileShader(object);
    if (!gl.getShaderParameter(object, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(object));
    return object;
  };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, vertexSource(shaderData)));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  const uniform = (name) => gl.getUniformLocation(program, name);
  return {
    program,
    attributes: { a_pos: gl.getAttribLocation(program, 'a_pos'), a_uv: gl.getAttribLocation(program, 'a_uv'), a_pole: gl.getAttribLocation(program, 'a_pole') },
    uniforms: Object.fromEntries([
      'u_projection_matrix', 'u_projection_fallback_matrix', 'u_projection_tile_mercator_coords',
      'u_projection_clipping_plane', 'u_projection_transition', 'u_texture', 'u_flat'
    ].map((name) => [name, uniform(name)]))
  };
}

// How large a pole's cap is on screen, in device pixels from the pole to the rim, or 0
// when it is out of sight.
function capRadius(map, pole) {
  const center = map.getCenter();
  // Degrees from the centre of the view to the pole: past 90 it is behind the globe.
  if (90 - pole * center.lat > 95) return 0;
  const tip = map.project([center.lng, pole * 89.99]);
  // A rim point a quarter turn round, which the view does not foreshorten.
  const side = map.project([center.lng + 90, pole * RIM]);
  const radius = Math.hypot(tip.x - side.x, tip.y - side.y);
  const canvas = map.getCanvas();
  const [width, height] = [canvas.clientWidth, canvas.clientHeight];
  if (tip.x < -radius || tip.y < -radius || tip.x > width + radius || tip.y > height + radius) return 0;
  return radius * devicePixelRatio;
}

// The coarsest level whose texture is enlarged no more than half again on screen.
function levelFor(radius) {
  const pixelsPerDegree = radius / (90 - RIM);
  // A level-L tile has 256 pixels for 180/2^L degrees.
  const level = Math.ceil(Math.log2((pixelsPerDegree * 180) / 256 / 1.5));
  return Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, level));
}

// The style's colour for the land under the relief, as RGBA from 0 to 1.
function landColor(map, layer) {
  const value = map.getLayer(layer) ? map.getPaintProperty(layer, 'fill-color') : undefined;
  const hex = typeof value === 'string' && /^#([0-9a-f]{6})$/i.exec(value)?.[1];
  if (!hex) return [0.82, 0.85, 0.84, 1];
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).concat(1);
}

export function addPolarCaps(map, { signal, landLayer = 'land-relief', landFill = 'land-fill' } = {}) {
  const loads = new Map();        // `${kind}/${pole}/${level}` → promise
  const textures = new Map();     // `${kind}/${pole}` → { level, texture }
  const meshes = new Map();       // pole → { vao, count }
  const programs = new Map();     // shader variant → compiled program
  let gl;
  let pending = 0;

  const upload = (key, level, image) => {
    const current = textures.get(key);
    if (current && current.level >= level) return;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    // Every texel row converges on the pole, so the mipmaps keep it from shimmering.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    // A finer level replaces the coarser one rather than adding to it.
    if (current) gl.deleteTexture(current.texture);
    textures.set(key, { level, texture });
    map.triggerRepaint();
  };

  const load = (kind, pole, level) => {
    const id = `${kind}/${pole}/${level}`;
    if (loads.has(id) || (textures.get(`${kind}/${pole}`)?.level ?? -1) >= level) return;
    pending += 1;
    loads.set(id, openArchives()
      .then((archives) => capImage(archives[kind], pole, level, signal))
      .then((image) => { if (image && gl && !signal?.aborted) upload(`${kind}/${pole}`, level, image); })
      .catch((error) => { if (!signal?.aborted) console.warn(`[studio] polar cap ${id}`, error); })
      .finally(() => { pending -= 1; }));
  };

  const update = () => {
    for (const pole of POLES) {
      const radius = capRadius(map, pole);
      if (!radius) continue;
      const level = levelFor(radius);
      for (const kind of KINDS.get(pole)) {
        // A fine level is many tiles, so the coarsest comes first and shows at once.
        if (level > MIN_LEVEL + 1) load(kind, pole, MIN_LEVEL);
        load(kind, pole, level);
      }
    }
  };

  const mesh = (pole, attributes) => {
    if (meshes.has(pole)) return meshes.get(pole);
    const data = capMesh(pole);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    for (const [name, array, size] of [['a_pos', data.positions, 2], ['a_uv', data.uvs, 2], ['a_pole', data.flags, 1]]) {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, array, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(attributes[name]);
      gl.vertexAttribPointer(attributes[name], size, gl.FLOAT, false, 0, 0);
    }
    const indices = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const entry = { vao, count: data.indices.length };
    meshes.set(pole, entry);
    return entry;
  };

  const layer = (kind) => ({
    id: `polar-${kind}`,
    type: 'custom',
    renderingMode: '2d',
    onAdd(_map, context) {
      gl = context;
    },
    render(context, options) {
      // Switched off, the relief leaves the land flat, and the cap stays to show that:
      // without it, the stretched rows of the sea tiles show on the ice.
      const flat = kind === 'land' && map.getLayoutProperty(landLayer, 'visibility') === 'none';
      const caps = POLES.map((pole) => [pole, textures.get(`${kind}/${pole}`)]).filter(([, entry]) => entry);
      if (!caps.length) return;
      const { shaderData, defaultProjectionData: projection } = options;
      if (!programs.has(shaderData.variantName)) programs.set(shaderData.variantName, compile(context, shaderData));
      const { program, attributes, uniforms } = programs.get(shaderData.variantName);
      context.useProgram(program);
      context.uniformMatrix4fv(uniforms.u_projection_matrix, false, new Float32Array(projection.mainMatrix));
      context.uniformMatrix4fv(uniforms.u_projection_fallback_matrix, false, new Float32Array(projection.fallbackMatrix));
      context.uniform4f(uniforms.u_projection_tile_mercator_coords, ...projection.tileMercatorCoords);
      context.uniform4f(uniforms.u_projection_clipping_plane, ...projection.clippingPlane);
      context.uniform1f(uniforms.u_projection_transition, projection.projectionTransition);
      context.uniform1i(uniforms.u_texture, 0);
      context.uniform4f(uniforms.u_flat, ...(flat ? landColor(map, landFill) : [0, 0, 0, 0]));
      context.disable(context.DEPTH_TEST);
      context.disable(context.STENCIL_TEST);
      context.disable(context.CULL_FACE);
      context.enable(context.BLEND);
      context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA);
      context.activeTexture(context.TEXTURE0);
      for (const [pole, { texture }] of caps) {
        const { vao, count } = mesh(pole, attributes);
        context.bindTexture(context.TEXTURE_2D, texture);
        context.bindVertexArray(vao);
        context.drawElements(context.TRIANGLES, count, context.UNSIGNED_SHORT, 0);
      }
      context.bindVertexArray(null);
      context.bindTexture(context.TEXTURE_2D, null);
    },
    onRemove() {
      for (const { texture } of textures.values()) gl?.deleteTexture(texture);
      textures.clear();
      for (const { vao } of meshes.values()) gl?.deleteVertexArray(vao);
      meshes.clear();
      for (const { program } of programs.values()) gl?.deleteProgram(program);
      programs.clear();
    }
  });

  // Both caps go over the last of the Mercator rasters and under the lines and the
  // names. MapLibre stretches every raster's edge row to the pole, the sea's as well as
  // the land's: a few sea pixels at the Ross Ice Shelf's grounding line, on the sea's
  // edge row, became a blue wedge across the ice to the South Pole while the land cap
  // sat under the bathymetry. Over all of them, the caps hide every stretched row.
  const layers = map.getStyle().layers;
  const last = layers.findLastIndex((entry) => entry.type === 'raster' && /^bathy-/.test(entry.id));
  const before = last >= 0 ? layers[last + 1]?.id : undefined;
  map.addLayer(layer('land'), before);
  map.addLayer(layer('sea'), before);

  map.on('moveend', update);
  map.on('resize', update);
  signal?.addEventListener('abort', () => {
    map.off('moveend', update);
    map.off('resize', update);
  }, { once: true });
  update();

  // For the capture script and the checks, which wait for the caps as for the tiles.
  return { get pending() { return pending; } };
}
