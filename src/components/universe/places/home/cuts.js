// The file a keepsake or an emblem from another world is fetched from at
// this quality level: the model itself on high and ultra, its lighter cut
// (`<name>.lo.glb`, beside it in that world's folder) on mid and low, as the
// shared loader does for the models it has a list of (lib/three/lighter.js).
// The archive's keepsakes and the contact booths' emblems used to name the
// lighter cut at every level, so a strong card drew the sorting hat at 6,000
// triangles and 512 texels where its file has 20,000 and 1,024.
//
//   cutAt(url, tier) → url on high and ultra; its .lo.glb on mid and low

const LIGHT = new Set(['low', 'mid']);

export function cutAt(url, tier = 'high') {
  if (!LIGHT.has(tier) || !/\.glb$/.test(url) || /\.(lo|hq|ultra|lod\d)\.glb$/.test(url)) return url;
  return url.replace(/\.glb$/, '.lo.glb');
}
