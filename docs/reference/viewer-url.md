---
title: "Viewer URL Parameters"
description: "Everything the viewer's address can carry: the map position, your own layers, the panel's state, other archives and the palette candidates."
layout: api_reference/index
---

# Viewer URL Parameters

The viewer is a static page with no account and no server-side state. Everything it shows
can be set from its URL, so any view can be linked to exactly.

| Parameter | Example | What it does |
|---|---|---|
| `#zoom/lat/lon` | `#12/38.44/-9.21` | the map position |
| `overlay` | `?overlay=https://example.org/track.geojson` | draws your data over the basemap; repeat it for several layers |
| `hide` | `?hide=contours,rivers` | layer groups to switch off |
| `op` | `?op=land:60` | layer group opacities, in percent |
| `pmtiles` | `?pmtiles=https://example.org/basemap/tiles` | reads the archives from another base URL |
| `base` | `?base=https://example.org/basemap` | reads everything else from another base URL |
| `water` | `?water=h` | draws the sea in a candidate palette |
| `edge` | `?edge=vector` | draws observed water as polygons instead of the raster |
| `hr` | `?hr=<name>` | swaps the HR bathymetry for a preview archive |
| `try` | `?try=1` | swaps in preview archives rendered over one coast |
| `v` | `?v=2` | adds a cache-busting query to every archive request |

## Linking to a view

The map position lives in the hash, in the usual MapLibre form:

```
https://basemap.oceanstream.io/viewer/index.html#12/38.44/-9.21
```

That is `#zoom/latitude/longitude`. The hash updates as you pan, so any view can be copied
out of the address bar and shared.

## Adding your own layers

Add `?overlay=` with the URL of your data to draw it on top of the basemap. Repeat the
parameter for several layers:

```
?overlay=https://example.org/my-survey.pmtiles
?overlay=https://example.org/track.geojson&overlay=https://example.org/stations.geojson
```

| Format | What happens |
|---|---|
| Vector PMTiles | one toggle per layer in the archive, drawn as fill, line and circle |
| Raster PMTiles | drawn as it is, above the basemap |
| GeoJSON | split by geometry type, so points, lines and polygons all show |

Each overlay gets its own entry at the top of the layer panel, with a visibility toggle and
an opacity slider, and is drawn in a single colour that stands apart from everything in the
basemap.

The file has to be reachable by the browser, which means HTTPS and **CORS enabled on the
host**. For a PMTiles archive, range requests too (`Access-Control-Allow-Headers: Range`
and `Access-Control-Expose-Headers: Content-Range`). A file served without those headers
fails silently in the browser's network layer, and the overlay simply does not appear.
Nothing is uploaded to us: the URL is read by your browser, and anyone you send the link to
needs access to that URL as well.

This is also the route for lake bathymetry we do not hold. If you would rather have a lake
built into the basemap itself, see
[the lakes step](https://basemap.oceanstream.io/docs/pipeline/lakes.html). A survey added
there is rendered on the same ramp as everything else, instead of sitting on top in overlay
colours.

## The layer panel

Everything the panel can change goes in the query string, so a view arrives looking the
same. Only departures from the defaults are written: a URL that says nothing means the map
as published.

`hide` takes a comma-separated list of layer groups, and `op` a list of `group:percent`
pairs:

```
?hide=contours,reference-labels&op=land:60,rivers:40
```

| Group | Layers |
|---|---|
| `bathymetry` | `bathy-global`, `bathy-eu`, `bathy-gmrt`, `bathy-hr` |
| `land` | `land-fill`, `land-relief`, `land-relief-eu` |
| `coastline` | `coastline-line` |
| `water-features` | `lake-fill`, `coastal-water`, `water-polygons` |
| `lake-bathymetry` | `lake-relief` |
| `lake-outline` | `lake-outline` |
| `rivers` | `rivers`, `rivers-dry` |
| `contours` | `depth-contours-major`, `-minor`, `-shelf`, `-shallow` |
| `ocean-depths` | `depth-labels`, `depth-labels-shelf` |
| `lake-depths` | `lake-depth-labels` |
| `reference-labels` | `esri-ocean-labels` |
| `place-names-no` | `place-names-no` |
| `place-labels` | `ocean-labels`, `lake-labels`, `city-labels`; off by default |
| `satellite`, `satellite-esri` | third-party imagery; off by default |
| `graticule` | the viewer's own grid; off by default |

## Pointing the viewer at other tiles

`?pmtiles=` replaces the archive base URL, so a full local or staged build can be checked
in the deployed viewer:

```
?pmtiles=https://my-bucket.example.org/basemap/tiles
```

`?base=` does the same for everything else the viewer reads. Without either, a deployed
viewer reads the published archives, by their versioned names.

Our own archives are public and can be used directly, in this viewer or in any MapLibre
application:

```
https://basemap.oceanstream.io/tiles/<name>.pmtiles
```

`?v=` adds a query to every archive request. It is for the hour after an archive has been
republished under the same name, when a browser could otherwise read a cached header
against a body that no longer matches it.

## Comparing renders

These parameters swap archives for candidates published beside the live ones. They are how
a change is judged on the whole map before it is adopted.

- **`water`** draws the sea from a candidate palette: `a`, `b`, `c`, `d`, `e`, `f` or
  `h`. The candidates cover `bathy_global` and `bathy_eu` only, so `bathy_hr` is hidden
  while one is selected, rather than left showing the live palette inside its survey
  footprints.
- **`edge=vector`** draws observed water as polygons instead of the raster. The two are
  the same data at the same threshold.
- **`hr=<name>`** swaps the HR bathymetry for a preview of it, and nothing else.
- **`try=1`**, or `l1` to `l4`, swaps in preview archives rendered over one coast only.
  They hold nothing outside their box, so those layers are absent elsewhere.
