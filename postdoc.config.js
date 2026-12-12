export default {
  baseDir: '.',
  contentPath: './docs',
  testsPath: './test',
  outputPath: './out',

  directories: {
    layouts: './src/layouts',
    includes: './src/includes',
    vitePublic: './src/public'
  },

  vite: {
    server: {
      port: 3003,
      strictPort: true
    }
  },

  pwa: {
    enabled: false
  },

  apidocs: false,

  nightwatch: {
    headless: true,
    browser: ['chrome'],
    parallel: false
  },

  appSettings: {
    name: 'OceanStream Basemap',
    // The public release. Nothing was public before it, so the numbering starts here
    // rather than at the build's internal tree numbers. The header's chip links to
    // the changelog.
    version: '1',
    // The header's version chip, which opens the changelog. Hidden until v2: with one
    // release there is nothing to tell apart.
    versionChip: false,
    github: 'https://github.com/OceanStreamIO/ocean-basemap',
    editLink: {
      repo: 'OceanStreamIO/ocean-basemap-website',
      branch: 'main'
    },

    headerNav: [
      {title: 'Guide', url: '/guide/index.html'},
      {title: 'Reference', url: '/reference/index.html'},
      {title: 'Viewer', url: 'https://basemap.oceanstream.io/viewer/index.html'},
      {title: 'Blog', url: 'https://oceanstream.io/blog/'},
      {title: 'About', url: 'https://oceanstream.io/about/'}
    ],

    footerNav: [
      {title: 'Guide', url: '/guide/index.html'},
      {title: 'Reference', url: '/reference/index.html'},
      {title: 'Viewer', url: 'https://basemap.oceanstream.io/viewer/index.html'},
      {title: 'Blog', url: 'https://oceanstream.io/blog/'},
      {title: 'About', url: 'https://oceanstream.io/about/'}
    ],

    nav: [
      {
        title: 'Getting Started',
        children: [
          {title: 'Overview', url: '/guide/index.html'}
        ]
      },
      {
        title: 'Use the Basemap',
        children: [
          {title: 'In MapLibre', url: '/guide/use/maplibre.html'},
          {title: 'As Plain Tiles', url: '/guide/use/plain-tiles.html'}
        ]
      },
      {
        title: 'Build It Yourself',
        children: [
          {title: 'Install', url: '/guide/build/index.html'},
          {title: 'The Pipeline', url: '/guide/build/pipeline.html'},
          {
            title: 'Bathymetry',
            children: [
              {title: '07 — Continuous Bathymetry', url: '/guide/build/bathymetry.html'}
            ]
          }
        ]
      },
      {
        title: 'About',
        children: [
          {title: 'Changelog', url: '/about/changelog.html'}
        ]
      }
    ],

    apiNav: [
      {
        title: 'Reference',
        children: [
          {title: 'Overview', url: '/reference/index.html'},
          {title: 'Viewer URL Parameters', url: '/reference/viewer-url.html'}
        ]
      }
    ]
  },

  markdown: {
    options: {
      async: true,
      useMermaid: true,
      // Plain heading ids, as the MkDocs pages had, so links such as
      // `/guide/use/maplibre.html#attribution` read and port as they are.
      gfmHeadingId: {
        prefix: ''
      }
    },
    syntaxHighlight: {
      theme: {
        light: 'github-light-high-contrast',
        dark: 'github-dark-high-contrast'
      }
    }
  }
};
