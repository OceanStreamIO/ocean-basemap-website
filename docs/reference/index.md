---
title: "Reference"
description: "The addresses the OceanStream Basemap is published at, and what each one is for."
layout: api_reference/index
---

# Reference

Everything the basemap serves is a file in object storage, read through a CDN at
`basemap.oceanstream.io`. There is no tile server, no database and no application behind
it, and none of it needs an account or a key.

## Addresses

| What | URL | Cached for |
|---|---|---|
| Style | `https://basemap.oceanstream.io/style.json` | 5 minutes |
| Style, pinned | `https://basemap.oceanstream.io/style/v1.json` | 1 day |
| Plain tiles | `https://basemap.oceanstream.io/xyz/{z}/{x}/{y}.webp`, z0–13, and z14–15 where the surveys are | 1 day |
| Plain tiles, viewer | `https://basemap.oceanstream.io/viewer/static/xyz.html` | 5 minutes |
| Archives | `https://basemap.oceanstream.io/tiles/<name>.pmtiles`, the current build | 5 minutes |
| Archives, pinned | `https://basemap.oceanstream.io/tiles/v/<name>-<digest>.pmtiles`, never reused | 1 year |
| Which digest is current | `https://basemap.oceanstream.io/tiles/versions.json` | 5 minutes |
| Viewer | `https://basemap.oceanstream.io/viewer/index.html` | 5 minutes |
| Globe | `https://basemap.oceanstream.io/viewer/static/globe.html` | 5 minutes |

`style.json` follows the viewer. `style/v1.json` keeps its layers as they were published;
a breaking change becomes `v2.json`, and only its archive URLs follow the viewer. Both
read the pinned archives, so a style saved today keeps drawing today's data however often
the map is rebuilt.

## Pages

- [Use the Plain Tiles](/guide/use/plain-tiles.html): the tile tree's scheme, what each
  zoom holds, and the settings for each client.
- [Viewer URL Parameters](/reference/viewer-url.html): the map position, your own layers,
  the panel's state, and the parameters for comparing renders.
