// Astra's pictures by name, on the site's own files. Astra's renderer asks
// for a picture by name (src/astra/render.js: `window.ASSETS[name]`,
// else ./assets/<name>.webp); the site ships them once, for the standalone
// explorer, listed in public/astra/explorer/manifest.json at a9405ee, the
// baseline src/astra is held to (each entry's path in Astra's checkout and the site's
// file it was stored as, relative to the explorer). The map is that list
// read by name, so the hosted view needs no checkout and fetches nothing but
// the site's own files.
//
// The cover switch's scanned layers (src/astra/cover.js's createCover asks for
// cover_<layer> and cover_<layer>_n) came after that list, and live beside the
// explorer in public/astra/cover/: they are named here too. Without them Astra
// fell back to ./assets/<name>.webp under the page, which on the site is its
// HTML, and a hosted flight with cover on stopped ("The source image could not
// be decoded"); Astra's own proof pages named them for themselves.
//
//   assetsOf(manifest, base) → { name: url | [url, …] } (a catalogue in parts stays a list)
//   COVER_SCANS → the cover layers' names, as cover.js's COVER_LAYERS (the test holds them equal)

const nameOf = (path) => path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');
const under = (base, url) => (/^[a-z]+:|^\//.test(url) ? url : base + url);

export const COVER_SCANS = Object.freeze(['rock', 'scree', 'soil', 'grass', 'snow', 'sand']);

export function assetsOf(manifest, base) {
  const out = {};
  for (const layer of COVER_SCANS)
    for (const name of [`cover_${layer}`, `cover_${layer}_n`]) out[name] = under(base, `../cover/${name}.webp`);
  for (const { path, url } of manifest.assets) out[nameOf(path)] = Array.isArray(url) ? url.map((u) => under(base, u)) : under(base, url);
  return out;
}

