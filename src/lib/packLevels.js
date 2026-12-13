// Which of a world's pack files a device fetches when it installs the world
// (src/runtime/install.js), by the level it draws at (lib/detail) and
// whether its browser runs WebAssembly SIMD: what only a higher level asks
// for is left, what a lower one asks for is kept (the runtime may lower the
// level as the world starts). scripts/packs.mjs tags each
// file as it writes the pack: `from` the lowest level that asks for it,
// `upTo` the highest, `simd` the browser a Rapier build is for. An untagged
// file is every level's. A level raised after an install fetches what it
// lacks from the network, as an uninstalled world does.
//
//   LEVELS: low, mid, high, ultra
//   levelsOf(url, { lighter, simd }) → { from?, upTo?, simd? }
//     lighter: lib/three/lighterCuts.js's LIGHTER (a plain file with a
//     lighter cut is fetched from high, its .lo.glb up to mid); simd: url →
//     whether that Rapier build is the SIMD one
//   wanted(file, { level, simd }) → whether an install at that level fetches it
//     (no level: every file)
//   bytesAt(files) → { low, mid, high, ultra, scalar }: an install's bytes at
//     each level in a browser with SIMD, and what one without it adds
//   packBytes(entry, { level, simd }) → an index entry's bytes on this device
//     (its whole `bytes` where the build wrote no `at`, or no level is known)

export const LEVELS = ['low', 'mid', 'high', 'ultra'];
const rank = (l) => LEVELS.indexOf(l);

const lighterOf = (url, lighter) => {
  const m = /^\/?(.*)\/([^/]+?)(\.lo)?\.glb$/.exec(url);
  return m && lighter?.[m[1]]?.includes(m[2]) ? (m[3] ? 'lo' : 'plain') : null;
};

export function levelsOf(url, { lighter = null, simd = null } = {}) {
  if (simd?.has(url)) return { simd: simd.get(url) };
  if (/\.ultra\.|-ultra\.|-xl\./.test(url)) return { from: 'ultra' };
  if (/\.hq\.|-hq\./.test(url)) return { from: 'high' };
  const cut = lighterOf(url, lighter);
  if (cut === 'plain') return { from: 'high' };
  if (cut === 'lo') return { upTo: 'mid' };
  return {};
}

export function wanted(file, { level, simd = true } = {}) {
  if (rank(level) < 0) return true; // (no level known: the whole pack, as before)
  if (file.simd !== undefined && file.simd !== simd) return false;
  // (only what is above the level is left: the runtime's calibration may
  // take a world below the level read at the install, never above it, so a
  // lower level's cut, `upTo`, is kept; a level raised by hand fetches what
  // it lacks from the network)
  return !(file.from && rank(level) < rank(file.from));
}

export function bytesAt(files) {
  const sum = (level, simd) => files.reduce((s, f) => s + (wanted(f, { level, simd }) ? f.bytes : 0), 0);
  const out = Object.fromEntries(LEVELS.map((l) => [l, sum(l, true)]));
  out.scalar = sum('mid', false) - out.mid;
  return out;
}

export function packBytes(entry, { level, simd = true } = {}) {
  const at = entry?.at;
  if (!at || !(level in at)) return entry?.bytes ?? 0;
  return at[level] + (simd ? 0 : (at.scalar ?? 0));
}
