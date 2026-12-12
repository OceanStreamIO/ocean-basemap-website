---
title: "Changelog"
description: "The releases of the OceanStream Basemap, and what each one changed."
---

# Changelog

Each release of the basemap is numbered. The style keeps its own number in its URL,
`style/v1.json`, which changes only when a release breaks the style; see
[Reference](/reference/index.html).

## v1

Released on 12 December 2026. The first public release:

- **The style**: `style.json`, which follows the viewer, and `style/v1.json`, which keeps
  its layers as published. Both read archives pinned by a digest of their bytes.
- **The sea** in four archives: GEBCO 2026 everywhere to z8, the EMODnet DTM in European
  seas, national grids and GMRT's ship swaths elsewhere, and high-resolution survey grids
  to z15 inside their footprints.
- **The land** in shaded relief from the Copernicus DEM, tinted by ESA WorldCover.
- **Lakes and rivers**: lake fills and beds from HydroLAKES and Kartverket, observed
  water from JRC Global Surface Water, and a river network traced from MERIT Hydro.
- **Depth contours** from GEBCO, and names from Esri's ocean reference layer,
  Kartverket and GeoNames.
- **Plain tiles** at `xyz/{z}/{x}/{y}.webp`: z0–13 everywhere and z14–15 where the
  surveys are; see [Use the Plain Tiles](/guide/use/plain-tiles.html).
- **The viewer** and **the globe**.
