---
title: "Use the Plain Tiles"
description: "The OceanStream Basemap as plain {z}/{x}/{y} tiles: the address, the tiles, what each zoom holds, and the settings for Leaflet, OpenLayers, MapLibre, Cesium and QGIS."
---

# Use the Plain Tiles

The basemap is also published as a plain tree of tiles, one picture for each
`{z}/{x}/{y}`, so any client that takes a tile URL can draw it, with no PMTiles reader and
no style. Leaflet, OpenLayers, QGIS and Cesium read it as it is.

```
https://basemap.oceanstream.io/xyz/{z}/{x}/{y}.webp
```

The tiles are made from the same archives the style draws, so the two maps show the same
seafloor. The difference is that everything here is flattened into one opaque picture.

## The address

| Part | Is | Runs |
|---|---|---|
| `{z}` | the zoom level | 0 to 13 everywhere; 14 and 15 only where the surveys are |
| `{x}` | the column | from 0 at 180° W, eastwards, to 2<sup>z</sup> − 1 |
| `{y}` | the row | from 0 at the top, about 85.05° N, southwards, to 2<sup>z</sup> − 1 |

This is the XYZ scheme that OpenStreetMap uses, and the default in every client below. A
client set to TMS counts the rows from the bottom and has to be switched back to XYZ.

## The tiles

| | |
|---|---|
| Format | WebP, lossy, with no transparency |
| Size | 256 × 256 pixels |
| Projection | Web Mercator (EPSG:3857), to 85.05° north and south |
| Zooms | z0–13 everywhere, z14–15 inside the survey footprints |
| A tile that isn't there | HTTP 404, which every client draws as nothing |
| Caching | `Cache-Control: public, max-age=86400`, a day |
| Cross-origin | `Access-Control-Allow-Origin: *`, so canvas and WebGL clients can read the pixels |
| Text | none; see [What is not in the tiles](#what-is-not-in-the-tiles) |

## Zoom levels

Every zoom halves the size of a pixel. The tree is complete to z13, which is 89,478,485
tiles. Past z13 it continues only inside the footprints of the high-resolution surveys, to
z15, which is under a million more.

| Zoom | One pixel at the equator | at 45° | at 60° | Tiles |
|---|---|---|---|---|
| 0 | 157 km | 111 km | 78 km | 1 |
| 1 | 78 km | 55 km | 39 km | 4 |
| 2 | 39 km | 28 km | 20 km | 16 |
| 3 | 20 km | 14 km | 9.8 km | 64 |
| 4 | 9.8 km | 6.9 km | 4.9 km | 256 |
| 5 | 4.9 km | 3.5 km | 2.4 km | 1,024 |
| 6 | 2.4 km | 1.7 km | 1.2 km | 4,096 |
| 7 | 1.2 km | 865 m | 611 m | 16,384 |
| 8 | 611 m | 432 m | 306 m | 65,536 |
| 9 | 306 m | 216 m | 153 m | 262,144 |
| 10 | 153 m | 108 m | 76 m | 1,048,576 |
| 11 | 76 m | 54 m | 38 m | 4,194,304 |
| 12 | 38 m | 27 m | 19 m | 16,777,216 |
| 13 | 19 m | 14 m | 9.6 m | 67,108,864 |
| 14 | 9.6 m | 6.8 m | 4.8 m | survey footprints only |
| 15 | 4.8 m | 3.4 m | 2.4 m | survey footprints only |

Which source draws a tile depends on its zoom. Where the finest source for a place has
nothing, the tile is completed from the one below it, so the map has no holes.

| Zooms | The sea | The land |
|---|---|---|
| z0–8 | GEBCO 2026, a 15 arc-second grid, about 460 m | Copernicus DEM, shaded and tinted |
| z9–11 | the EMODnet DTM in European seas; elsewhere national grids such as NOAA's CUDEM and Geoscience Australia's AusBathyTopo, then GMRT's ship swaths | the same; in Europe, from z11, a finer rendering of it |
| z12–13 | high-resolution survey grids, where there are any; elsewhere the grids above, stretched | in Europe, the finer rendering to z12; elsewhere stretched from z10 |
| z14–15 | the survey grids' own cells, and nothing outside them | stretched |

A pixel finer than the grid beneath it is that grid stretched. The contours, the coastline
and the outlines of lakes and rivers are different: they are drawn at every zoom at the
tile's own size, so they stay one pixel wide. That is what z13 adds over z12 away from the
surveys.

## Tell your client where the tree stops

Past z13 a client should stretch the z13 tile rather than ask for tiles that do not exist.
Each library does this once it knows where the tree stops:

| Client | Setting |
|---|---|
| Leaflet | `maxNativeZoom: 13` |
| OpenLayers | `maxZoom: 13` on the `XYZ` source |
| MapLibre | `maxzoom: 13` on the raster source |
| Cesium | `maximumLevel: 13` on the `UrlTemplateImageryProvider` |
| QGIS | Max. Zoom Level 13 |

Without it, a client asks for z14 everywhere, gets a 404 outside the surveys, and draws an
empty map.

## The survey zooms

Inside the survey footprints the tree goes on to z15, with the surveys' own pixels. To use
them, add the same URL a second time, as a layer that starts at z14 and stops at z15, over
the first one. Where a z14 or z15 tile exists it is drawn; where it does not, the layer
draws nothing and the stretched z13 tile beneath shows through.

Don't raise the first layer's maximum zoom to 15 instead. The client would then ask for
z14 and z15 everywhere and, where a tile is missing, draw nothing, or whatever coarser tile
it happens to have.

Your browser's console reports the missing survey tiles as 404s. They are expected.

## Examples

Each example is a whole page: save it as a file and open it in a browser.

### Leaflet

```html
<meta charset="utf-8">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>

<div id="map" style="height: 480px"></div>
<script>
  const url = 'https://basemap.oceanstream.io/xyz/{z}/{x}/{y}.webp';
  const map = L.map('map').setView([36.74, -122.03], 10);

  // Every tile to z13; past it, Leaflet stretches the z13 tile.
  L.tileLayer(url, {
    maxNativeZoom: 13,
    maxZoom: 16,
    attribution: 'GEBCO, EMODnet, Copernicus DEM © DLR e.V., © Airbus DS, © OpenStreetMap contributors, MERIT Hydro (ODbL), G-RUN'
  }).addTo(map);

  // z14 and z15, only where the surveys are.
  L.tileLayer(url, { minZoom: 14, maxNativeZoom: 15, maxZoom: 16 }).addTo(map);
</script>
```

### OpenLayers

```html
<meta charset="utf-8">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/ol@10.11.0/ol.css">
<script src="https://cdn.jsdelivr.net/npm/ol@10.11.0/dist/ol.js"></script>

<div id="map" style="height: 480px"></div>
<script>
  new ol.Map({
    target: 'map',
    layers: [
      new ol.layer.Tile({
        source: new ol.source.XYZ({
          url: 'https://basemap.oceanstream.io/xyz/{z}/{x}/{y}.webp',
          maxZoom: 13,
          attributions: 'GEBCO, EMODnet, Copernicus DEM © DLR e.V., © Airbus DS, © OpenStreetMap contributors, MERIT Hydro (ODbL), G-RUN'
        })
      })
    ],
    view: new ol.View({ center: ol.proj.fromLonLat([-122.03, 36.74]), zoom: 10 })
  });
</script>
```

### MapLibre, without the style

The [style URL](/guide/use/maplibre.html) is the better way into MapLibre: it keeps the
names and contours as vectors you can switch off. If you want the plain tiles anyway:

```html
<meta charset="utf-8">
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>

<div id="map" style="height: 480px"></div>
<script>
  const tiles = ['https://basemap.oceanstream.io/xyz/{z}/{x}/{y}.webp'];

  new maplibregl.Map({
    container: 'map',
    center: [-122.03, 36.74],
    zoom: 10,
    style: {
      version: 8,
      sources: {
        // Every tile to z13; past it, MapLibre stretches the z13 tile.
        basemap: {
          type: 'raster', tiles, tileSize: 256, maxzoom: 13,
          attribution: 'GEBCO, EMODnet, Copernicus DEM © DLR e.V., © Airbus DS, © OpenStreetMap contributors, MERIT Hydro (ODbL), G-RUN'
        },
        // z14 and z15, only where the surveys are.
        surveys: { type: 'raster', tiles, tileSize: 256, minzoom: 14, maxzoom: 15 }
      },
      layers: [
        { id: 'basemap', type: 'raster', source: 'basemap' },
        { id: 'surveys', type: 'raster', source: 'surveys' }
      ]
    }
  });
</script>
```

### QGIS

In the Browser panel, right-click **XYZ Tiles** and choose **New Connection…**, then fill
in:

| Field | Value |
|---|---|
| Name | OceanStream Basemap |
| URL | `https://basemap.oceanstream.io/xyz/{z}/{x}/{y}.webp` |
| Min. Zoom Level | 0 |
| Max. Zoom Level | 13 |

Double-click the new connection to add it to the map.

## What is not in the tiles

Nothing in the tiles is text. The depth contours are drawn in, but their numbers are not,
and there are no names. Add them as layers on top: the style URL has both as vectors, and
[the plain-tiles viewer](https://basemap.oceanstream.io/viewer/static/xyz.html) stacks
Esri's World Ocean Reference over the tree for the names, and the contour archive for the
depths. Keeping text out of the tiles is what lets you choose your own names, in your
own language, or none.

## Credits

Use the credit line from the examples, and keep it visible on the map. Several of the
sources are published under CC BY 4.0, where naming them is a condition of use;
[Attribution](/guide/use/maplibre.html#attribution) lists them and their terms.
