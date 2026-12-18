// The fan themes' styles out of the stylesheet every page waits on. A fan
// theme (src/theme/themes.js, `fan: true`: Jedi, the Shire, Tortuga…) is
// worn by a visitor who has unlocked and picked it, or on its own world's
// pages; every other visit carried its rules (about 48 kB of the entry's
// CSS). At build, after the bundle is written out, this takes each rule
// whose every selector names a fan theme (`[data-theme=jedi] …`, never
// inside a `:not()`) out of the entry's stylesheet into a sheet of that
// theme's own (`assets/theme-<id>-<hash>.css`, its @media and @supports
// kept round it), and writes into index.html:
//
// - the sheets' names (`window.__themeSheets`), for src/theme/themeSheets.js,
//   which fetches a theme's sheet as it is unlocked, hovered in the picker
//   or about to be worn, and holds the theme back till its sheet is in;
// - a line of script that, before the first paint, writes a blocking
//   <link> for the theme the page opens in: the one pinned this visit
//   (`tp-theme-pin`, as index.html's own script reads it) or its address's
//   (routeTheme), so a pinned or a world's theme never flashes the house's;
// - `.vite/theme-sheets.json`, the same names, for the install packs
//   (scripts/packs.mjs adds every sheet to every pack, so an installed
//   world wears any theme offline).
//
// The sources keep every rule where it is (src/styles/*.css): the
// development server and the tests read them whole.
//
//   splitThemes(css, ids) → { rest, sheets: { [id]: css } }, pure (tested)
//   themeSheets() → the Vite plugin (build only)
//
// docs/superpowers/specs/2026-12-13-classic-performance-and-bloat-design.md, lane B task 7.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import postcss from 'postcss';
import { THEMES, ROUTE_PREFIX_THEMES, ROUTE_THEMES } from '../src/theme/themes.js';

export const FAN = Object.values(THEMES)
  .filter((t) => t.fan)
  .map((t) => t.id);

// the fan themes a selector names, unless one is named inside a :not() (then null: it stays)
const NOT = /:not\(([^()]|\([^()]*\))*\)/g;
export function themesOf(selector, ids = FAN) {
  const named = (s) => ids.filter((id) => new RegExp(`\\[data-theme=["']?${id}["']?\\]`).test(s));
  for (const m of selector.match(NOT) ?? []) if (named(m).length) return null;
  return named(selector.replace(NOT, ''));
}

// A rule whose every selector names a fan theme goes to those themes' sheets
// (each its own selectors), wrapped in the at-rules it sat in; anything else stays.
export function splitThemes(css, ids = FAN) {
  const root = postcss.parse(css);
  const sheets = Object.fromEntries(ids.map((id) => [id, postcss.root()]));
  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && /keyframes$/i.test(rule.parent.name)) return;
    const per = rule.selectors.map((s) => [s, themesOf(s, ids)]);
    if (!per.every(([, t]) => t?.length)) return;
    for (const id of ids) {
      const mine = per.filter(([, t]) => t.includes(id)).map(([s]) => s);
      if (!mine.length) continue;
      let node = rule.clone({ selectors: mine });
      for (let p = rule.parent; p && p.type === 'atrule'; p = p.parent) node = p.clone({ nodes: [] }).append(node);
      sheets[id].append(node);
    }
    rule.remove();
  });
  // (an at-rule left with nothing in it goes)
  let emptied = true;
  while (emptied) {
    emptied = false;
    root.walkAtRules((at) => {
      if (at.nodes && at.nodes.length === 0) {
        at.remove();
        emptied = true;
      }
    });
  }
  const out = {};
  for (const [id, sheet] of Object.entries(sheets)) if (sheet.nodes.length) out[id] = sheet.toString();
  return { rest: root.toString(), sheets: out };
}

// the script before the first paint: the theme the page opens in, and its sheet as a blocking link
// (plain ES5; index.html's own script has set html[data-theme] from the pin already)
export const firstSheetScript = (files) =>
  `window.__themeSheets=${JSON.stringify(files)};(function(m,r,p){try{var h=document.documentElement,t=h.getAttribute('data-theme'),a=location.hash.replace(/^#/,'').split('?')[0].replace(/\\/+$/,'')||'/';if(!m[t]){t=r[a];if(!t)for(var k in p)if(a.indexOf(k+'/')===0)t=p[k]}if(m[t])document.write('<link rel="stylesheet" data-theme-sheet="'+t+'" href="/'+m[t]+'" onerror="this.remove()">')}catch(e){}})(window.__themeSheets,${JSON.stringify(ROUTE_THEMES)},${JSON.stringify(ROUTE_PREFIX_THEMES)});`;

const hash8 = (s) => createHash('sha256').update(s).digest('base64url').replace(/[-_]/g, '').slice(0, 8);

export default function themeSheets() {
  let out = {}; // { fileName: css }, written once the bundle is
  return {
    name: 'theme-sheets',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        if (!bundle) return [];
        // the stylesheets index.html links (the entry's, waited on by every page)
        const linked = [...html.matchAll(/<link rel="stylesheet"[^>]*href="\/([^"]+\.css)"/g)].map((m) => m[1]);
        const parts = {};
        for (const file of linked) {
          const asset = bundle[file];
          if (asset?.type !== 'asset') continue;
          const { rest, sheets } = splitThemes(String(asset.source));
          asset.source = rest;
          for (const [id, css] of Object.entries(sheets)) parts[id] = (parts[id] ?? '') + css;
        }
        const files = {};
        out = {};
        for (const [id, css] of Object.entries(parts)) {
          files[id] = `assets/theme-${id}-${hash8(css)}.css`;
          out[files[id]] = css;
        }
        if (!Object.keys(files).length) return [];
        out['.vite/theme-sheets.json'] = JSON.stringify(files);
        return [{ tag: 'script', children: firstSheetScript(files), injectTo: 'head' }];
      },
    },
    // (written beside the bundle's own files, before the packs are made in closeBundle)
    writeBundle(options) {
      const dir = options.dir ?? 'dist';
      for (const [fileName, text] of Object.entries(out)) {
        mkdirSync(dirname(join(dir, fileName)), { recursive: true });
        writeFileSync(join(dir, fileName), text);
      }
    },
  };
}
