---
title: "The Pipeline"
description: "Every step of the oceanbase pipeline in the order a full run takes them, what each one makes, what publishes, and the settings for a build on your own machine."
---

# The Pipeline

The basemap is built in steps. Each step reads what the steps before it made from the data
directory, and writes its own results there. `oceanbase run` runs one step by name, or all
of them in order. Each step skips what it has already made, so an interrupted run picks up
where it stopped. To make an archive again, delete it first.

If you haven't installed the project yet, start with [Install](/guide/build/index.html).

## Running it

```bash
uv run oceanbase run bathymetry                 # one step
uv run oceanbase run all                        # every step, in order
uv run oceanbase run all --with emodnet         # with an opt-in step
uv run oceanbase run all --with all             # with every opt-in step
uv run oceanbase run all --skip-upload          # every step, publishing nothing
uv run oceanbase status                         # which archives exist
```

`emodnet` and `hr-bathymetry` are opt-in. They cover European seas only and download tens
of gigabytes, so `run all` leaves them out unless `--with` names them.

## Publishing, or not

Two steps publish: `xyz` sends the plain tile tree it renders, and `upload` copies the
archives. `--skip-upload` stops both, and the tree stays on disk in
`tiles/xyz.stage.mbtiles`. Without it, `xyz` looks for S3 credentials before it renders,
and stops at once if there are none, rather than after hours of rendering.
[Publish it](/guide/build/index.html#publish-it) lists the settings for a bucket of your
own.

## The rivers

The rivers the flat tree draws are picked from a network traced from MERIT Hydro.
Downloading MERIT Hydro needs registering on its site, so the traced network is published
as an open dataset, under ODbL 1.0. The `rivers` step downloads it, 2.8 GB, when no network
has been traced here. To trace it yourself, put the MERIT Hydro packages in
`$BASEMAP_MERIT_DIR` and run `oceanbase run merit-rivers` before `rivers`.

## The steps of `run all`

In the order they run:

| Step | What it does |
|---|---|
| `download` | Downloads GEBCO 2026's eight tiles from CEDA, merges them into one grid, and builds its overviews |
| `hillshade` | Shades GEBCO into a raster tile tree |
| `depth-polygons` | Classes GEBCO into depth zones and turns them into polygons. The map no longer draws them: the viewer reads them for its depth readout |
| `emodnet` | *Opt-in.* The EMODnet DTM, about 115 m, for European seas |
| `hr-bathymetry` | *Opt-in.* EMODnet's high-resolution survey grids, along European coasts |
| `contours` | Depth contours from GEBCO |
| `ocean-labels` | The names of undersea features, from Natural Earth and the IHO gazetteer |
| `seamounts` | Seamount outlines |
| `land-tiles` | Land, coastline and cities, from Natural Earth and OpenStreetMap |
| `sea-mask` | The sea as polygons, the complement of the OpenStreetMap land, which gives the raster sea its edge at the coast |
| `land-mask` | The same coastline as raster tiles, for a globe or another renderer that colours the sea itself |
| `lakes` | HydroLAKES lake outlines and shaded lake beds |
| `rivers` | Picks the rivers the map draws from the traced network, which it downloads if none was traced here, and builds their archive |
| `surface-water` | Observed surface water, 504 tiles and about 15 GB, so that lagoons and estuaries stop being land |
| `coastal-water` | The lagoons the OpenStreetMap coastline encloses as land, as an archive the map draws |
| `water-polygons` | The same observed water as polygons, so its edges stay sharp |
| `places` | Place names |
| `boundaries` | Country and internal boundary lines, from Natural Earth |
| `worldcover` | Stages ESA WorldCover 2021, at 74 m, which the land relief and the globe are tinted by. Public, and a few gigabytes |
| `hypsometric` | The land relief: the Copernicus DEM, shaded and tinted by land cover |
| `bathymetry` | The sea: four raster archives, each finer than the last. See [07 — Continuous Bathymetry](/guide/build/bathymetry.html) |
| `globe` | The same relief on a geographic grid, for 3D globes |
| `xyz` | The plain `{z}/{x}/{y}` tree, composited from the archives, then published unless `--skip-upload` is given |
| `upload` | Copies the archives to object storage. See [Publish it](/guide/build/index.html#publish-it) |

## Steps you run by name

These are not part of `run all`. Some stage inputs that later steps use when they find
them; the rest make one archive on request.

| Step | What it does |
|---|---|
| `merit-rivers` | Traces the river network from MERIT Hydro, in place of the published one |
| `gmrt` | Stages GMRT's grid for the sea archives |
| `cudem` | Stages NOAA NCEI's CUDEM tiles for the sea archives |
| `ausbathytopo` | Stages Geoscience Australia's AusBathyTopo 30 m models for the sea archives |
| `bluetopo` | Stages NOAA's BlueTopo for the sea archives |
| `reference` | Parked: the place names on a transparent tile tree of their own |

The sea archives beyond `bathy_global` are built only from the sources that are staged. A
build without any of these steps still has the whole sea, from GEBCO.

## Settings for a build of your own

The pipeline reads these from the environment:

| Variable | Does |
|---|---|
| `BASEMAP_DATA_DIR` | Where everything is downloaded and made, `~/basemap-data` unless set. See [Choose a data directory](/guide/build/index.html#choose-a-data-directory) |
| `BASEMAP_RENDER_WORKERS` | Processes for the raster renders, 8 unless set. Each takes about 1 GiB for the global and regional archives, and up to 3.5 GiB for the survey grids, so lower it on a smaller machine |
| `BASEMAP_TILE_PROCESSES` | Processes for `gdal2tiles`. Unless set, as many as the machine or container has cores |
| `BASEMAP_BATHY_ARCHIVES` | Builds only the sea archives named, such as `"bathy_global bathy_eu"` |
| `BASEMAP_RENDER_BBOX` | `west,south,east,north`: confines the land relief, the land cover, the observed water and the regional and survey sea archives to a box, which takes minutes instead of hours. The archives it makes hold only the box, so keep them apart from complete ones |
| `BASEMAP_LAND_COVER` | `off` draws the land without the land-cover tint |
| `BASEMAP_XYZ_STAGE_ONLY` | Keeps the flat tree on disk instead of publishing it. `--skip-upload` sets it for the run |
| `BASEMAP_XYZ_MAX_ZOOM` | The flat tree's deepest zoom, 13 unless set. Each zoom is four times the tiles of the one above: 89 million to z13 |
| `BASEMAP_OFFLINE` | Never connects out: every step finds its downloads on disk, or stops at once and names what is missing |

The variables for publishing are under [Publish it](/guide/build/index.html#publish-it).
