---
title: "Overview"
description: "What the OceanStream Basemap is, what it is made of, and the ways to use it: a style URL, a viewer, plain tiles and a globe."
---

# OceanStream Basemap

An open basemap of the sea and the land. The seafloor and the land are drawn as continuous
shaded relief, with the coastline, depth contours, lakes, rivers and names over them. Every
file it is made of sits in public object storage behind a CDN, so nothing needs an
account or a key.

## What the map is made of

| Layer | Drawn as | From |
|---|---|---|
| Seafloor | shaded raster tiles, coloured continuously by depth | GEBCO 2026 everywhere, the EMODnet DTM in European seas, and survey grids where they are published: EMODnet HR, NOAA BlueTopo and CUDEM, Geoscience Australia's AusBathyTopo, GMRT |
| Land | shaded relief, tinted by land cover | Copernicus DEM, ESA WorldCover |
| Shoreline | a vector sea mask and coastline | OpenStreetMap |
| Lakes and rivers | lake fills and beds, observed surface water, a traced river network | HydroLAKES, Kartverket, JRC Global Surface Water, MERIT Hydro |
| Depth contours | vector lines with depth labels | GEBCO |
| Names | place and undersea feature names | Esri's ocean reference layer, Kartverket and GeoNames |

The sea comes in four archives, each one finer than the last:

| Archive | Zooms | Covers |
|---|---|---|
| `bathy_global` | z0–8 | the global ocean, from GEBCO |
| `bathy_eu` | z9–11 | the EMODnet extent |
| `bathy_gmrt` | z9–12 | outside Europe: national grids (CUDEM, AusBathyTopo), then GMRT's ship swaths, then GEBCO |
| `bathy_hr` | z12–15 | survey footprints only, each grid to the zoom its cells earn |

Each tile is completed from the sources beneath it wherever the best source has gaps, so a
survey ends in the regional grid and the regional grid in GEBCO, with nothing missing
between them. [07 — Continuous Bathymetry](/guide/build/bathymetry.html) explains how a
tile is rendered.

Earlier versions coloured the sea with classed vector depth polygons over a separate
hillshade. The polygons put a pixel staircase at every class edge, and their opaque fills
hid the relief. The sea is now rendered to raster tiles with the shading baked in. The
polygons are still built, but only for the depth readout when you click the viewer.

## Ways to use it

| You want | Use |
|---|---|
| The basemap in your own MapLibre map | the style URL, `https://basemap.oceanstream.io/style.json`; see [Use the Basemap in MapLibre](/guide/use/maplibre.html) |
| A map to look at, with nothing to install | [the viewer](https://basemap.oceanstream.io/viewer/index.html) |
| Plain tiles, for Leaflet, OpenLayers, Cesium or QGIS | `https://basemap.oceanstream.io/xyz/{z}/{x}/{y}.webp`, z0–13 everywhere and z14–15 where the surveys are; see [Use the Plain Tiles](/guide/use/plain-tiles.html) |
| The poles | [the globe](https://basemap.oceanstream.io/viewer/static/globe.html), the same relief on CesiumJS, where Antarctica and the Arctic are whole |
| The data itself | the PMTiles archives, `https://basemap.oceanstream.io/tiles/<name>.pmtiles` |
| To build it yourself, or change it | the `oceanbase` pipeline; see [Install](/guide/build/index.html) and [The Pipeline](/guide/build/pipeline.html) |

The viewer keeps its position in the address bar, so any view can be shared by copying
the URL. [Viewer URL Parameters](/reference/viewer-url.html) lists what else the URL can
carry, including your own layers.

## Credits

Several of the datasets are published under CC BY 4.0, where naming the source is a
condition of use. Every source in the style carries its own attribution, so a map that
loads `style.json` shows the credits without being told to.
[Attribution](/guide/use/maplibre.html#attribution) lists them.
