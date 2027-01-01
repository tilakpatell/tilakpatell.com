import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { configDefaults } from 'vitest/config'
import iconsApart from './scripts/icons-apart.mjs'
import prerender from './scripts/prerender.mjs'
import packs from './scripts/packs.mjs'
import assetManifest from './scripts/assets-manifest.mjs'
import siteHashes from './scripts/site-hashes.mjs'
import librarySlice from './scripts/library-slice.mjs'
import dataSlice from './scripts/data-slice.mjs'
import rapierWasm from './scripts/rapier-wasm.mjs'
import { shellGroup } from './scripts/shell-chunk.mjs'
import themeSheets from './scripts/theme-sheets.mjs'

// React and the router (the `vendor` chunk below)
const VENDOR = /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler|cookie|set-cookie-parser)[\\/](?!.*server)/

// the shell's modules that stay with the entry, out of the `shell` chunk
const SHELL_KEEP = ['src/App.jsx', 'src/components/jumps/styles.js', 'src/components/ambience/Ambience.jsx', 'src/components/HomeLanded.jsx', 'src/components/tour/TourHost.jsx', 'src/components/games/PadHost.jsx', 'src/components/Guide.jsx', 'src/components/universe/online/PartyHost.jsx']

// Archivo's latin file (the one every page's words start in, the welcome's
// title among them) asked for with the page itself, not found later in the
// CSS, so the title is set in it from the first paint: a preload put at the
// head of index.html once the build has named the file. Its stand-in while
// it loads is metric-matched (src/index.css's Archivo Fallback).
function preloadArchivo() {
  return {
    name: 'preload-archivo',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        const file = Object.keys(bundle || {}).find((n) => /(^|\/)archivo-latin-wdth-normal-[\w-]+\.woff2$/.test(n));
        return file ? [{ tag: 'link', attrs: { rel: 'preload', href: `/${file}`, as: 'font', type: 'font/woff2', crossorigin: '' }, injectTo: 'head-prepend' }] : [];
      },
    },
  };
}

export default defineConfig({
  // each react-icons icon a module of its own, so the entry chunk carries
  // only the icons the nav and footer draw (scripts/icons-apart.mjs)
  // and the fan themes' rules out of the entry's stylesheet into a sheet each,
  // fetched as a theme is worn (scripts/theme-sheets.mjs),
  // and after a build, a page of its own for each route, for links shared
  // and search (scripts/prerender.mjs), and each world's install pack
  // (scripts/packs.mjs), and the heavy assets' manifest, only the entries
  // still true of public/ (scripts/assets-manifest.mjs)
  // (and the object library's slice of the asset manifest as a virtual
  // module, so the galaxy's chunk carries a few paths and not 16 MB:
  // scripts/library-slice.mjs, lane D3; and the game UI's
  // two big records fetched as JSON, not parsed in its chunks:
  // scripts/data-slice.mjs, lane FL1)
  // (and Rapier's wasm import sent to the shim that streams the binary:
  // scripts/rapier-wasm.mjs, lane X3)
  plugins: [librarySlice(), dataSlice(), rapierWasm(), iconsApart(), react(), prerender(), packs(), assetManifest(), siteHashes(), preloadArchivo(), themeSheets()],
  // (the icons' modules import react-icons' own GenIcon: bundled up front in dev)
  // (scanned from the site's own page only: the tool pages under scripts/ and
  // .claude/ import aliases and packages the site doesn't, and a failed scan
  // leaves react-dom bundled twice, the page blank; and every dependency
  // found only as a browser asks for it, each a re-bundle and a "504
  // (Outdated Optimize Dep)" reload, which took CI's Multiplayer check's page
  // from under it, 2026-10-10)
  // (Rapier's two packages left out of the optimizer: prebundled, their wasm
  // import would be met before scripts/rapier-wasm.mjs could send it to the
  // shim; both are plain ES modules and serve as they are)
  optimizeDeps: { entries: ['index.html'], include: ['react-icons/lib'], exclude: ['@dimforge/rapier3d', '@dimforge/rapier3d-simd'] },
  base: '/',
  // Rapier's packages carry only a `module` entry, which Node's own
  // resolution (what Vite's SSR uses for a dependency it leaves external)
  // does not read: the tests and the scripts load them through
  // Vite instead, so scripts/rapier-wasm.mjs meets their wasm import there
  // too (lane X3)
  ssr: { noExternal: ['@dimforge/rapier3d', '@dimforge/rapier3d-simd'] },
  // workers as ES modules, so one that loads a module dynamically shares its
  // chunk with the page (the physics worker's Rapier: as an iife, both
  // builds were inlined into one 9 MB worker); every worker is made with
  // { type: 'module' }
  worker: { format: 'es' },
  // the skills and the other branches' worktrees under .claude, and the
  // scratch checkouts under lab/, bring their own tests; the AI tiers are
  // `npm run test:ai` (vitest.ai.config.js), slower than this run promises.
  // A test here still runs in well under a second alone; the 15 s timeout is
  // for a machine with every worker busy, which stretched such tests past
  // vitest's 5 s (docs/stack/testing.md, "A busy machine is not a slow test")
  test: { testTimeout: 15000, exclude: [...configDefaults.exclude, '.claude/**', '.agents/**', 'lab/**', 'scripts/health/fixtures/**', 'scripts/ai-e2e/**', '**/*.fuzz.test.js', '**/*.scenario.test.js'] },
  build: {
    // the chunk graph scripts/packs.mjs reads for each world's pack
    manifest: true,
    // a font file is never inlined: a small subset of a face (JetBrains
    // Mono's Cyrillic, its Vietnamese) went into the stylesheet every page
    // waits on as base64, about 15 kB of it gzipped, where by its own URL it
    // is fetched only by a page that draws a letter in its unicode-range
    assetsInlineLimit: (file) => (/\.(woff2?|ttf|otf)$/.test(file) ? false : undefined),
    rolldownOptions: {
      input: ['index.html', 'falcon/index.html'],
      output: {
        codeSplitting: {
          groups: [
            // React and the router change rarely, so they cache apart from the
            // app. react-dom/server (one world renders SVG markup with it)
            // stays out, so it only loads with that world.
            { name: 'vendor', test: VENDOR, priority: 2 },
            // the rest of what the entry imports statically, the shell's
            // own modules, in one file rather than seventy (scripts/shell-chunk.mjs).
            // An install pack (scripts/packs.mjs) follows this chunk's lazy
            // imports but not the entry's, so what fetches the shell's own
            // later code (every page, the jumps' overlays, the fan themes'
            // scenes, a landing's arrival, the tour, the pad, the guide's
            // checklist, the party's dialog) stays with the entry, as it was
            // before this group, and a world's pack doesn't take it.
            { ...shellGroup('src/main.jsx', VENDOR, { keep: SHELL_KEEP }), priority: 1 },
            // Keep Three.js WebGL and WebGPU cores separate and coalesce tiny lazy icon
            // modules per entry set (pure leaf modules -> 0 circular ESM chunk SCCs).
            { name: 'three-core', test: /[\\/]node_modules[\\/]three[\\/]build[\\/]three\.(core|module)\.js$/, entriesAware: true, priority: 1 },
            { name: 'three-webgpu', test: /[\\/]node_modules[\\/]three[\\/]build[\\/]three\.(webgpu|tsl)\.js$/, entriesAware: true, priority: 1 },
            { name: 'icons', test: /^\0react-icon\//, entriesAware: true, entriesAwareMergeThreshold: 25 * 1024, priority: 0 },
          ],
        },
      },
    },
  },
})
