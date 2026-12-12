---
title: "Use the Basemap in MapLibre"
description: "Load the OceanStream Basemap in your own MapLibre map from its style URL, pin a version, and keep the attribution its sources require."
---

# Use the Basemap in MapLibre

There is a style URL. Point MapLibre at it and you get the whole basemap — the same
layers the viewer draws, in the same order, with the attribution already in place:

```
https://oceanstream-bucket.s3.waw3-1.cloudferro.com/basemap/style.json
```

```html
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<script src="https://unpkg.com/pmtiles@3.2.0/dist/pmtiles.js"></script>
<script>
  // The archives are PMTiles, so register the protocol before the map reads them.
  const protocol = new pmtiles.Protocol();
  maplibregl.addProtocol('pmtiles', async (params, ac) => {
    const r = await protocol.tile(params, ac);
    if (params.type === 'json' || r?.data?.byteLength) return r;
    // The survey grids stop at the zoom their data reaches. A 404 makes MapLibre
    // enlarge the tile above; an empty tile would let the coarser GEBCO show through.
    if (/bathy_(hr|gmrt)[-.]/.test(params.url)) {
      throw Object.assign(new Error('Tile not in archive'), { status: 404 });
    }
    // The other archives leave out tiles with nothing in them: those are empty.
    return { data: new Uint8Array() };
  });

  const map = new maplibregl.Map({
    container: 'map',
    style: 'https://oceanstream-bucket.s3.waw3-1.cloudferro.com/basemap/style.json',
    center: [-9.2, 38.7], zoom: 8,
  });
</script>
```

Keep the protocol handler if you adapt the example. The archives leave out tiles, and
MapLibre has to be told what a missing tile means. In the survey and regional grids,
`bathy_hr` and `bathy_gmrt`, each source stops at the zoom its data reaches. Around Hawaii
that is z11, in an archive that goes to z12. There a missing tile has to be a 404, so
MapLibre enlarges the tile above. Answered with an empty tile instead, the survey vanishes
as you zoom in and GEBCO shows through, blurred. Every other archive only leaves out tiles
with nothing in them, such as land relief at sea, so there an empty tile is right.

## Which style URL

Two URLs, for two different needs:

| URL | changes | cached |
|---|---|---|
| `basemap/style.json` | follows the viewer | 5 minutes |
| `basemap/style/v1.json` | layers pinned as published; a breaking change becomes `v2.json`; only its archive URLs follow the viewer | 1 day |

Pin `v1.json` for anything you will not be watching. The layer ids and source-layer names
are the contract: `bathy-global`, `land-relief`, `sea-mask`, `place-names-no` and the
rest, as listed in the layer panel.

Layers are removed from time to time when they earn their keep no longer. `style.json`
follows; `v1.json` is what protects anyone who cannot absorb that.

The style is exported from the running viewer (`scripts/export-style.py`) rather than
maintained beside it, so the two cannot drift: what it contains is literally what the map
is holding after it loads, minus the viewer's own measuring and graticule layers.

## On a globe

The style draws on a globe as it is: set `projection: {type: 'globe'}` on the map. Its
archives are Web Mercator, though, which stops at 85.05° north and south. Past that,
MapLibre stretches the last row of each raster to the pole, so the Arctic Ocean and the
middle of Antarctica come out as streaks.

The poles are published separately, on a geographic grid that reaches 90°:

| Archive | Holds | Levels |
|---|---|---|
| `https://basemap.oceanstream.io/tiles/bathy_geo.pmtiles` | the sea, with an alpha edge at the coast | 0–6 |
| `https://basemap.oceanstream.io/tiles/land_geo.pmtiles` | the land and the ice sheets | 0–6 |

They are drawn from the same specifications as the Mercator archives, so the colours match
at the seam. MapLibre can't take them as a source, since it only tiles Web Mercator, but a
custom layer can draw them. The homepage's globe does that, for the two caps north and
south of 85°. Its code is in
[`src/js/polar-caps.js`](https://github.com/OceanStreamIO/ocean-basemap-website/blob/main/src/js/polar-caps.js).
Three things to know if you write your own:

- The grid has two square tiles at level 0, and its rows run from the north. PMTiles only
  stores square grids, so each level is stored one zoom down: level *L* is at
  `getZxy(L + 1, x, y)`. The archive records the offset as `zoom_offset` in its metadata.
- Draw the caps above the bathymetry rasters. Otherwise the stretched rows of the sea
  tiles show through the ice.
- Near a pole, MapLibre scales the globe up by 1/cos(latitude). A cap fills the screen by
  z2, so load the finer levels only as the camera comes closer.

[The globe](https://basemap.oceanstream.io/viewer/static/globe.html) shows the same
archives on CesiumJS, which tiles the geographic grid itself.

## Attribution

Every source in the style carries its own `attribution`, so a map that loads `style.json`
renders the credits without being told to. They are not decoration on our viewer: several
of the datasets are **CC BY 4.0**, where naming the source is a condition of use.

| Dataset | Used for | Terms |
|---|---|---|
| GEBCO | global bathymetry, contours, lake beds | free to use, credit requested |
| EMODnet Bathymetry | European and HR bathymetry | free to use, credit requested |
| GMRT (Ryan et al. 2009) | bathymetry outside Europe | CC BY 4.0 |
| AusBathyTopo (© Commonwealth of Australia, Geoscience Australia) | Australian bathymetry | CC BY 4.0 |
| NOAA CUDEM and BlueTopo | US bathymetry | public domain |
| Copernicus DEM (© DLR e.V., © Airbus DS) | land relief | free to use with the notice |
| ESA WorldCover | the land relief's tint | CC BY 4.0 |
| OpenStreetMap contributors | coastline, land, sea mask | ODbL |
| Natural Earth | low-zoom land, boundaries, ocean labels | public domain |
| HydroLAKES (HydroSHEDS) | lakes | CC BY 4.0 |
| JRC Global Surface Water | lagoons and estuaries | free to use, credit requested |
| MERIT Hydro | rivers | ODbL 1.0 |
| G-RUN ENSEMBLE | the rivers' discharge | CC BY 4.0 |
| Kartverket | Norwegian lakes, place names, kommuner | CC BY 4.0 |
| GeoNames | world place names | CC BY 4.0 |
| geoBoundaries | second-level administrative units | CC BY 4.0 |
| GSFM (Harris et al. 2014) | seamounts | published dataset, cite the authors |
| GEBCO Gazetteer (IHO-IOC SCUFN) | undersea feature names | free to use, credit requested |

Two archives merge sources and have to credit both halves: `places` is Kartverket for
Norway and GeoNames for everywhere else, and `boundaries` is geoBoundaries plus
Kartverket's kommuner. Each was once credited only to whichever came first in the file,
which names one CC BY dataset and silently omits another; a test now rejects that, and
another rejects any source with no attribution at all.

The names of seas, countries and cities come from Esri's World Ocean Reference, a service
of Esri's on Esri's own terms, which the style loads by default. To do without it, hide the
`esri-ocean-labels` layer and show `ocean-labels`, the undersea feature names from Natural
Earth and the gazetteer.

The optional overlays are third-party services on their own terms: Esri imagery and EOX
Sentinel-2 cloudless. They are off by default and carry their own attribution when switched
on.
