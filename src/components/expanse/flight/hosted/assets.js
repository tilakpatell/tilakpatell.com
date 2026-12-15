// Astra's pictures by name, on the site's own files. Astra's renderer asks
// for a picture by name (src/astra/render.js: `window.ASSETS[name]`,
// else ./assets/<name>.webp); the site ships them once, for the standalone
// explorer, listed in public/astra/explorer/manifest.json at a9405ee, the
// baseline src/astra is held to (each entry's path in Astra's checkout and the site's
// file it was stored as, relative to the explorer). The map is that list
// read by name, so the hosted view needs no checkout and fetches nothing but
// the site's own files.
//
//   assetsOf(manifest, base) → { name: url | [url, …] } (a catalogue in parts stays a list)

const nameOf = (path) => path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');
const under = (base, url) => (/^[a-z]+:|^\//.test(url) ? url : base + url);

export function assetsOf(manifest, base) {
  const out = {};
  for (const { path, url } of manifest.assets) out[nameOf(path)] = Array.isArray(url) ? url.map((u) => under(base, u)) : under(base, url);
  return out;
}

