# OceanStream Basemap website

The site at [basemap.oceanstream.io](https://basemap.oceanstream.io): the homepage with its
live map, the guide and the reference of the
[OceanStream Basemap](https://github.com/OceanStreamIO/ocean-basemap). It is built with
[PostDoc](https://postdoc.dev).

The pipeline that makes the map, its viewer and its style are in
[ocean-basemap](https://github.com/OceanStreamIO/ocean-basemap). Report problems with the
map there, and problems with these pages here.

## Run it

Needs Node 22.18 or newer.

```bash
npm install
npm start          # http://localhost:3003
npm run check      # the configuration, every page and every internal link
npm run build      # into out/
```

## Where things are

| Path | What it holds |
|---|---|
| `docs/` | the pages, in Markdown |
| `postdoc.config.js` | the navigation and the site's settings |
| `src/layouts/index.ejs`, `src/css/home.css`, `src/js/home.js` | the homepage |
| `src/js/studio.js` | the homepage's live map, in MapLibre |
| `src/js/polar-caps.js` | the two polar caps on the homepage's globe |
| `src/includes/`, `src/css/brand.css`, `src/css/sidebar.css` | the header, the footer and the look of the inner pages |
| `scripts/capture-showcase.mjs` | remakes the homepage's pictures from the live map |
| `scripts/deploy.sh` | publishes the site; needs OceanStream's storage keys |

## License

[MIT](LICENSE), © 2026 Pine View Software AS. The OceanStream name and logo are not covered
by it. The map in the homepage's pictures carries its own credits; see
[Attribution](https://basemap.oceanstream.io/guide/use/maplibre.html#attribution).
