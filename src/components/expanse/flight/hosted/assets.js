// Astra's pictures by name, on the site's own files. Astra's renderer asks
// for a picture by name (src/astra/render.js: `window.ASSETS[name]`,
// else ./assets/<name>.webp); the site ships them once, for the standalone
// explorer, listed in public/astra/explorer/manifest.json at a9405ee, the
// baseline src/astra is held to (each entry's path in Astra's checkout and the site's
// file it was stored as, relative to the explorer). The map is that list
// read by name, so the hosted view needs no checkout and fetches nothing but
// the site's own files.
//
//
// The explorer's list is the baseline's. A switch's own pictures are not in it: the `cover` switch's
// six scanned layers (src/astra/cover.js asks for `cover_<layer>` and `cover_<layer>_n` by name) are the
// site's files under public/astra/cover/, named here, or Astra would look for them beside the page and
// draw its flat grey stand-in for every layer.
//
//   assetsOf(manifest, base) → { name: url | [url, …] } (a catalogue in parts stays a list)
//   COVER → the six layers' names, as cover.js has them
//   coverAssets(root) → { cover_<layer>: url, cover_<layer>_n: url } under root (…/astra/cover/)

const nameOf = (path) => path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');
const under = (base, url) => (/^[a-z]+:|^\//.test(url) ? url : base + url);

export function assetsOf(manifest, base) {
  const out = {};
  for (const { path, url } of manifest.assets) out[nameOf(path)] = Array.isArray(url) ? url.map((u) => under(base, u)) : under(base, url);
  return out;
}


export const COVER = Object.freeze(['rock', 'scree', 'soil', 'grass', 'snow', 'sand']);

export function coverAssets(root) {
  const out = {};
  for (const layer of COVER) {
    out[`cover_${layer}`] = `${root}cover_${layer}.webp`;
    out[`cover_${layer}_n`] = `${root}cover_${layer}_n.webp`;
  }
  return out;
}
