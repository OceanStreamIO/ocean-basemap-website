---
title: "Install"
description: "Clone the OceanStream Basemap's repository, install the oceanbase command and the tools it calls, choose a data directory, and make a first build of the sea."
---

# Install

Every archive the basemap is made of is built by `oceanbase`, a command-line program in
the project's repository. With it you can rebuild the map from its sources, change the
colours or the sources, and publish the result to a bucket of your own. You don't need any
of this to use the published map: for that, see
[Use the Basemap in MapLibre](/guide/use/maplibre.html).

## What you need

| Tool | Version | Used for |
|---|---|---|
| Git | any | cloning the repository |
| uv | a current release | installing the Python packages and running `oceanbase` |
| Python | 3.11 or newer | the pipeline itself; uv downloads one if you have none |
| GDAL | 3.12 or newer, with its command-line tools | warping, merging, shading and contouring the grids |
| tippecanoe | 2.x, with `tile-join` | the vector archives |
| AWS CLI | any | publishing to a bucket; nothing else needs it |

The Python packages bring their own copy of the GDAL library, but the pipeline also calls
GDAL's programs: `gdaldem`, `gdalwarp`, `gdalbuildvrt`, `gdal_contour`, `gdal_rasterize`,
`ogr2ogr` and `ogrinfo`, and the Python scripts `gdal_calc.py`, `gdal_merge.py`,
`gdal_polygonize.py` and `gdal2tiles.py`. Those have to be on your `PATH`.

### On macOS

With [Homebrew](https://brew.sh/):

```bash
brew install git uv gdal tippecanoe
```

### On Linux

Install uv with its own installer:

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

Use your distribution's GDAL if it is 3.12 or newer. Otherwise
[conda-forge](https://conda-forge.org/) has current releases, scripts included:

```bash
conda install -c conda-forge gdal
```

tippecanoe is built from source. On Debian and Ubuntu:

```bash
sudo apt-get install build-essential libsqlite3-dev zlib1g-dev
git clone https://github.com/felt/tippecanoe.git
cd tippecanoe
make -j
sudo make install
```

### Check them

```bash
gdalinfo --version      # GDAL 3.12 or newer
tippecanoe --version    # tippecanoe v2.x
uv --version
```

## Clone and install

```bash
git clone https://github.com/OceanStreamIO/ocean-basemap.git
cd ocean-basemap
uv sync
```

`uv sync` makes a virtual environment in `.venv` with the pipeline's Python packages, the
tools for its tests, and the `oceanbase` command. Run the command through uv:

```bash
uv run oceanbase --help
```

or activate the environment once per shell, and leave out `uv run`:

```bash
source .venv/bin/activate
oceanbase --help
```

The examples on these pages use `uv run`.

### Run the tests

```bash
uv run pytest
```

They take about a minute and need no data directory. If they pass, the installation is
complete.

## Choose a data directory

Everything the pipeline downloads and makes goes under one directory: `basemap-data` in
your home directory, made by the first step you run. To put it somewhere else, such as a
larger disk, set `BASEMAP_DATA_DIR`:

```bash
export BASEMAP_DATA_DIR=/Volumes/big-disk/basemap-data
mkdir -p "$BASEMAP_DATA_DIR"
uv run oceanbase status
```

A directory you name has to exist already. If it doesn't, every step stops instead of
writing to the disk underneath, which is what you want when the drive it's on isn't
mounted. Every command also takes `--data-dir` instead of the variable.

`status` lists the archives a full build makes and which of them exist; on a new directory,
none do. The directory fills up like this:

```
basemap-data/
└── gebco2026/
    ├── GEBCO_2026.tif     the merged GEBCO grid
    ├── GEBCO_2026.tif.ovr its overviews, which the low zooms are read from
    ├── work/              downloads and intermediate files, step by step
    └── tiles/             the archives, one .pmtiles file each
```

Give it room. The GEBCO download alone is 7.5 GB, and the merged grid another 3 GB. The
land relief reads about 26,500 Copernicus DEM files, 125 GB, and checks the free space
before it starts. The observed surface water is another 15 GB.

## A first build: the sea

The smallest build that draws a map is the global sea, z0–8, from GEBCO alone. It takes
three steps:

```bash
uv run oceanbase run download
uv run oceanbase run land-tiles
uv run oceanbase run bathymetry
```

1. **`download`** fetches GEBCO 2026's eight tiles from CEDA, merges them into
   `GEBCO_2026.tif`, and builds the merged grid's overviews.
2. **`land-tiles`** downloads Natural Earth and the OpenStreetMap land polygons, and builds
   the land and coastline archive. The sea tiles are cut along that coastline.
3. **`bathymetry`** renders `bathy_global.pmtiles`. The regional and survey archives are
   built only when their sources are on disk, so this run skips them.

Each step skips what it has already made, so a step that stops can be run again. To make
an archive again, delete it first.

## Look at it

```bash
uv run oceanbase viewer
```

This starts a server on [http://localhost:9191/](http://localhost:9191/) and opens the
viewer from the repository. The viewer reads its archives from your `tiles/` directory.
Layers whose archives you haven't built stay empty. `--port` changes the port, and
`--no-open` keeps the browser closed.

## Build the rest

`run all` runs every step in order, from the downloads to publishing:

```bash
uv run oceanbase run all --skip-upload
```

`--skip-upload` keeps everything on your disk; without it, the run ends by publishing.
[The Pipeline](/guide/build/pipeline.html) lists the steps, what each one downloads and
makes, and the settings for a smaller or a faster build.

## Publish it

Two steps publish: `upload` copies the archives to S3-compatible object storage with the
AWS CLI, and `xyz` sends the plain tile tree it renders. Both send to OceanStream's bucket
unless told otherwise, so set your own first:

| Variable | Is |
|---|---|
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | the bucket's credentials |
| `BASEMAP_S3_ENDPOINT` | the S3 API endpoint, such as `https://s3.example.org` |
| `BASEMAP_S3_BUCKET` | the bucket |
| `BASEMAP_S3_PREFIX` | the folder in the bucket, `basemap` unless set |
| `BASEMAP_S3_REGION` | the region requests are signed for |
| `BASEMAP_S3_PUBLIC_BASE` | the public address of that folder, if it isn't the bucket's own |
| `BASEMAP_XYZ_PREFIX` | the folder the plain tile tree goes to, `basemap/xyz` unless set |

To serve the archives to browsers, the bucket has to allow anonymous reads of that folder,
and its CORS rules have to allow your map's origin. PMTiles are read by range request, so
the rules also have to allow the `Range` header and expose `Content-Range`.
