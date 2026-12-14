// The pure half of the asset census (scripts/asset-census.mjs): how a file
// under public/ is classed, where it is seen, how short of detail it falls,
// what would fix it, and which runtime settings shrink it further. Nothing
// here reads the disk; the runner hands it paths, sizes and source text.
//
//   kindOf(rel) → 'model' | 'texture' | 'env' | null
//   isCut(rel) → true for a lighter or far cut (.lo, .lod1, -sm, -512, far…)
//   familyOf(rel) → { stem, rung }; topOfFamily(rel, siblings) → no sibling on a higher rung
//   mapKind(rel) → a loose map's slot: 'color' | 'normal' | 'roughness' | 'orm' | 'ao' | 'height' | 'mask' | 'env'
//   seenOf(rel) → { cls, weight, target }: how close and large it is seen
//   trisTarget(rel) → the triangles its class needs (a figure seen close 50,000, a hero ship 200,000)
//   deficit(maxMap, target) → doublings short of the target (0 when met)
//   score(row) → the rank: weight × (deficit + missing PBR)
//   fixFor(row) → the fix group it falls in
//   mapsSummary(maps) → `baseColor 1024 ×3, normal 512 ×3`
//   flatIn(text) → what flattens a model's light: the house look, a Lambert or toon
//   styleOf(rel, areas) → the style a remake is asked in, by its world: a key of STYLES
//   capsIn(text) → the runtime cuts a source file applies to what it loads
//   refsIn(text) → the asset paths and path prefixes a source file names
//   loadersOf(rel, index) → the source files that load `rel`
//   areaOf(file) → the world or part a source file belongs to
//   memMiB(w, h, { mips, bpp }) → the texture's memory on the chip
//   ktx2Size(buf), hdrSize(text), exrSize(buf) → [w, h] from the header

export const SKIP = /^(changes|photos|images|logos|battlefront|ui|n64|eagler|eagler-player|films)\/|bf2017|^(portrait[^/]*|og-image\.jpg|apple-touch-icon\.png)$/;

export function kindOf(rel) {
  if (SKIP.test(rel)) return null;
  if (/\.glb$/i.test(rel)) return 'model';
  if (/\.(hdr|exr)$/i.test(rel)) return 'env';
  if (/\.(webp|jpe?g|png|avif|ktx2)$/i.test(rel)) return 'texture';
  return null;
}

// A cut made from a fuller file (its source is the row that matters).
export const isCut = (rel) => /\.(lo|lod\d|far)\.glb$|(-sm|-512|-256|-1k|-lo|_lo|-thumb|-far|-mid|-low)\.(webp|jpe?g|png|avif|ktx2|hdr)$|\/(far|lod|impostors?)\/|lo\.glb$|\.\d{2,4}\.ktx2$/i.test(rel);

// A file's family and its rung: `earth-hq.webp` and `earth-sm.webp` are both
// `earth`, a rung above and below the plain `earth.webp`. A file with a
// sibling on a higher rung is a cut of it, whatever its extension.
const RUNGS = [
  [/[-_.](sm|512|256|lo|low|thumb)$/i, 0],
  [/[-_.]mid$/i, 1],
  [/[-_.]high$/i, 3],
  [/[-_.]hq$|hq$/i, 4],
  [/[-_.](xl|ultra|4k|8k)$/i, 5],
];
export function familyOf(rel) {
  const base = rel.replace(/\.(glb|webp|jpe?g|png|avif|ktx2|hdr|exr)$/i, '');
  for (const [re, rung] of RUNGS) if (re.test(base)) return { stem: base.replace(re, ''), rung };
  return { stem: base, rung: 2 };
}

export function topOfFamily(rel, siblings) {
  const { stem, rung } = familyOf(rel);
  return !siblings.some((s) => s !== rel && kindOf(s) && familyOf(s).stem === stem && familyOf(s).rung > rung);
}

export function mapKind(rel) {
  const n = rel.toLowerCase().split('/').pop();
  if (/\.(hdr|exr)$/.test(n)) return 'env';
  if (/(^|[-_.])(nor(mal)?(_gl|_dx)?|nrm|n)([-_.]|$)/.test(n)) return 'normal';
  if (/(^|[-_.])(arm|orm|mr|metalrough)([-_.]|$)/.test(n)) return 'orm';
  if (/(^|[-_.])(rough(ness)?|rgh|r)([-_.]|$)/.test(n)) return 'roughness';
  if (/(^|[-_.])(ao|occlusion)([-_.]|$)/.test(n)) return 'ao';
  if (/(^|[-_.])(disp|height|bump)([-_.]|$)/.test(n)) return 'height';
  if (/(^|[-_.])(mask|alpha|opacity)([-_.]|$)/.test(n)) return 'mask';
  return 'color';
}

// How close and how large a thing is seen, first match wins. `weight` is
// how much a doubling of its detail is worth; `target` is the longest map
// side it should have on High and Ultra, in texels. A sky lights everything
// in its scene, and a ground or a wall fills half the frame, so each weighs
// more than the thing it holds.
const SEEN = [
  ['light probe', 1, 64, /probe/i],
  ['crowd at a distance', 3, 1024, /\/crowd\//i],
  ['kit piece', 2, 1024, /^kit\//],
  ['sky', 6, 4096, /\.(hdr|exr)$|\/sky\/|hdri|skybox|panorama/i],
  ['hero ship', 5, 4096, /models\/galaxy\/hero\/|games\/meshy\/(cruiser|saucer)|models\/cockpit\/|models\/gen3d\/x-wing|models\/universe\/(death-star|rv-wings)|\/falcon\//i],
  ['station or capital ship', 5, 4096, /models\/universe\/stations\/|models\/galaxy\/(interdictor|munificent|isd|venator|stardestroyer|mon-?cal|[a-z]*cruiser)|models\/universe\/war\/|models\/imperial\//i],
  ['planet from orbit', 5, 4096, /textures\/(galaxy\/planets|universe\/home|earth)\/|planet|\/moons?\/|textures\/universe\/[a-z]+\.(webp|jpe?g|png)$/i],
  ['ship or landmark in space', 4, 2048, /models\/universe\/[^/]+\.glb$|models\/galaxy\/[^/]+\.glb$/i],
  ['ground and walls', 5, 4096, /^(hq\/tex|dickansh\/tex|cc0|textures\/office)\/|textures\/.*(ground|floor|wall|terrain|rock|sand|grass|soil|stone|brick|concrete|plaster|wood|metal)|\/tex\//i],
  ['character at talking distance', 4, 4096, /\/(cast|crew|troops|people|peoples|figures|rollout)\/|games\/meshy\/[a-z-]+\.glb$|models\/(albuquerque|cockpit|invincible|marvel|deathstar|meshy|cybertron)\/[a-z-]+\.glb$/i],
  ['building or set', 3, 2048, /\/(world|surface|castle|towns?|hall|c137\/rm|interior|inside|gate|tiffin|wonders|war)\//i],
  ['prop', 2, 1024, /\/(props?|home|kit|quaternius|kenney|music|fx|sketchfab|astra|mc|mario64|office|wardrobe|dickansh)\/|^(astra|mc)\//i],
  ['picture on the page', 1, 1024, /^(art|menu|kit|games\/[^/]+\/art|games)\/|\/disc[A-Z]/],
];

// The triangles a model of each class needs for its silhouette and a close
// look to hold, on High and Ultra (the owner, 2026-12-14: “I dont want it low
// poly slop i want it so it looks high definition”). A model under it is
// short whatever its maps: bigger textures on a coarse mesh are not a fix.
const TRIS = {
  'hero ship': 200000,
  'station or capital ship': 200000,
  'ship or landmark in space': 100000,
  'building or set': 100000,
  'character at talking distance': 50000,
  'crowd at a distance': 20000,
  prop: 20000,
  'kit piece': 5000,
};

export const trisTarget = (rel) => TRIS[seenOf(rel).cls] ?? 0;

// The style a remake is asked in, by the world that loads it (the owner,
// 2026-12-14: "we keep the art style for Star Wars (realistic like movies
// etc) and art style for Rick and Morty (a cartoon show BUT the universe and
// other parts are realistic, cartoon doesn't mean there isn't proper PBR
// textures or lighting)"). A drawn design is never a pass on the model bar:
// every style wants the triangles, the full PBR maps and nothing baked in.
export const STYLES = {
  starwars: 'realistic, as the films',
  rickmorty: "Rick and Morty's drawn design, with full PBR maps and real light",
  owner: "the owner's to decide",
  photoreal: 'photoreal',
};

export function styleOf(rel, areas = '') {
  const a = ` ${areas} `;
  if (/^(models\/(galaxy|imperial|deathstar|cockpit\/chewie)|textures\/galaxy)\/|models\/universe\/(star-destroyer|cr90|tie-|xwing|slave1|venator|death-star|trench)|\/falcon\//.test(rel) || /[ ,](galaxy|deathstar|expanse)[ ,]/.test(a)) return 'starwars';
  if (/^(models\/c137|art\/curve)\/|^games\/meshy\/(?!rollout\/)|models\/universe\/rv-wings|models\/cockpit\/rv-wing/.test(rel) || /[ ,](rickmorty|curve)[ ,]/.test(a)) return 'rickmorty';
  // (the owner's only where every world that loads it is his to decide: a sky Mario 64 shares with the HQ is photoreal)
  const worlds = areas.split(',').map((s) => s.trim()).filter(Boolean);
  if (/^(models\/mario64|mc)\/|^hq\/tex\/m64-/.test(rel) || (worlds.length && worlds.every((w) => /^(mario64|minecraft|dotmatrix)$/.test(w)))) return 'owner';
  return 'photoreal';
}

export function seenOf(rel) {
  for (const [cls, weight, target, re] of SEEN) if (re.test(rel)) return { cls, weight, target };
  return { cls: 'other', weight: 1, target: 1024 };
}

export function deficit(maxMap, target) {
  if (!(target > 0)) return 0;
  if (!(maxMap > 0)) return 6; // no map at all: flat colours, the worst there is
  return Math.max(0, Math.log2(target / maxMap));
}

// The rank. A cut or a file nothing loads ranks 0 (its full file or its
// absence is what matters). A model seen at a person's height or closer
// is charged for each PBR map it lacks, and every model for the doublings
// of triangles it is short of its class's (TRIS).
export function score(row) {
  if (row.cut || row.clip || !row.loaders?.length) return 0;
  const { weight, target } = seenOf(row.file);
  let s = deficit(row.maxMap, target);
  if (row.kind === 'model' && weight >= 3) {
    if (!row.normal) s += 1;
    if (!row.mr) s += 0.5;
  }
  // half a point for each doubling of triangles it is short, up to two
  const want = trisTarget(row.file);
  if (row.kind === 'model' && want > 0 && row.tris > 0 && row.tris < want) s += Math.min(2, 0.5 * Math.log2(want / row.tris));
  return Math.round(weight * s * 100) / 100;
}

// What would fix it, in the groups the research note reads the census by.
export function fixFor(row) {
  const { cls, target } = seenOf(row.file);
  if (row.clip) return 'clips only: no surface';
  if (row.cut) return 'a cut: follows its full file';
  if (!row.loaders?.length) return 'nothing loads it';
  if (row.caps?.length) return 'code: a runtime cut to lift';
  if (row.kind === 'env') return row.maxMap >= target ? 'none needed' : 'sky: a 4K HDRI (Poly Haven, CC0)';
  if (row.kind === 'texture') {
    if (row.maxMap >= target) return 'none needed';
    if (cls === 'ground and walls') return 'surface: a 4K CC0 PBR set';
    if (cls === 'planet from orbit') return 'planet: a larger map from its source or a remake';
    if (cls === 'picture on the page') return 'picture: a larger render';
    return 'texture: a larger source';
  }
  const coarse = row.tris > 0 && row.tris < trisTarget(row.file);
  if (row.maxMap >= target && row.normal && row.mr) return coarse ? 'model: made again in high definition (its mesh too coarse)' : 'none needed';
  // (whether a stylised cast keeps its style is the owner's decision: the
  // census says only what the file lacks)
  if (row.maxMap >= target && !coarse) return 'model: PBR maps added (enable_pbr)';
  if (row.maxMap > 0 && row.maxMap <= 64) return 'model: palette-coloured, made again with real maps';
  return 'model: made again in high definition, with PBR maps at 4K';
}

// The runtime cuts a source file applies: a fixed cap passed to the fit,
// anisotropy pinned at 1 (mipmaps turned off are left out: every hit is a
// ramp or a canvas drawn magnified), a map swapped into a new material
// without its normal and roughness maps.
const CAPS = [
  ['fixed fit cap', /fitTextures?\([^)]*,\s*\d{3,4}\s*\)/],
  ['anisotropy 1', /^(?![\s\S]*NearestFilter)[\s\S]*anisotropy\s*[:=]\s*1\b(?!\.)/],
  ['material swap keeps colour only', /new THREE\.Mesh(Standard|Physical|Lambert|Phong)Material\(\{\s*map:\s*\w+\??\.map(?:\s*\?\?\s*null)?\s*,(?![^}]*normalMap)[^}]*\}/],
];

// (a pixel-art texture drawn with NearestFilter keeps anisotropy 1 on purpose)
export function capsIn(text) {
  return CAPS.filter(([, re]) => re.test(text)).map(([name]) => name);
}

// What flattens a model's light in code: the house look, which patches every
// material of a world's scene (lib/three/house's houseOn and adopt: shade
// replaced by a colour, its normal map and highlights gone where the sun is
// not), and a Lambert made in the loader (no specular, no roughness map).
// `scripts/flatten-glb.mjs` repaints a file's atlas in flat colours and
// leaves no mark in it: such a model shows here as one whose world wears
// the house look.
export function flatIn(text) {
  const out = [];
  if (/houseOn\(|house\.adopt\(|createHouse\(/.test(text)) out.push('house look');
  if (/Mesh(Lambert|Toon)(Node)?Material\(/.test(text)) out.push('Lambert or toon');
  return out;
}

// Every asset path a file names, as public/ has it (no leading slash): the
// whole of a plain string, the part of a template before its first `${`,
// a folder named with its slash. Each is { path, prefix }.
const ROOTS = 'models|games|textures|hq|dickansh|astra|cc0|kit|art|mc|hdri|menu|albuquerque|avengers|hogwarts|middleearth|office';
const REF = new RegExp(`['"\`]/?((?:${ROOTS})/[^'"\`\\s]*)`, 'g');

export function refsIn(text) {
  const out = [];
  for (const m of text.matchAll(REF)) {
    let p = m[1];
    const t = p.indexOf('${');
    const star = p.indexOf('*');
    const cut = [t, star].filter((i) => i >= 0);
    const prefix = cut.length > 0 || p.endsWith('/');
    if (cut.length) p = p.slice(0, Math.min(...cut));
    if (p.length < 4) continue;
    out.push({ path: p, prefix });
  }
  return out;
}

// The source files that load `rel`: an exact name first; else a template or
// folder prefix it falls under (the longest wins); else a file that names
// its folder. `index` is [{ file, refs }] from refsIn.
export function loadersOf(rel, index) {
  const plain = rel.replace(/\.(lo|hq|ultra)\.glb$/, '.glb');
  const exact = index.filter(({ refs }) => refs.some((r) => !r.prefix && (r.path === rel || r.path === plain)));
  if (exact.length) return exact.map((x) => x.file);
  let best = 0;
  let files = [];
  for (const { file, refs } of index) {
    for (const r of refs) {
      if (!r.prefix || !rel.startsWith(r.path) || r.path.length < best) continue;
      if (r.path.length > best) files = [];
      best = r.path.length;
      if (!files.includes(file)) files.push(file);
    }
  }
  if (files.length) return files;
  const dir = rel.slice(0, rel.lastIndexOf('/'));
  return index.filter(({ refs }) => refs.some((r) => r.path.replace(/\/$/, '') === dir)).map((x) => x.file);
}

// A model's maps, one entry a slot: the largest size and how many there are,
// `baseColor 1024 ×3, normal 512 ×3`.
export function mapsSummary(maps) {
  const by = new Map();
  for (const { slot, w, h } of maps) {
    const e = by.get(slot) ?? { n: 0, max: 0 };
    e.n += 1;
    e.max = Math.max(e.max, w, h);
    by.set(slot, e);
  }
  return [...by].map(([slot, { n, max }]) => `${slot} ${max}${n > 1 ? ` ×${n}` : ''}`).join(', ');
}

export function areaOf(file) {
  let m = /^src\/components\/([^/]+)\//.exec(file);
  if (m) return m[1];
  m = /^src\/(lib|runtime|data)\//.exec(file);
  if (m) return m[1] === 'data' ? 'data' : 'shared';
  m = /^public\/(.+?)\/[^/]+$/.exec(file);
  if (m) return `manifest: ${m[1]}`;
  return file;
}

// Bytes on the chip: w × h × bytes a texel, a third more with mipmaps.
// RGBA8 is 4; a BC7 or ASTC 4×4 block format is 1; RGBA16F (a sky) is 8.
export function memMiB(w, h, { mips = true, bpp = 4 } = {}) {
  const base = w * h * bpp;
  return Math.round(((mips ? base * 4 / 3 : base) / 2 ** 20) * 10) / 10;
}

// KTX2: a 12-byte identifier, vkFormat, typeSize, then pixelWidth and pixelHeight.
export function ktx2Size(buf) {
  if (buf.length < 28 || buf[1] !== 0x4b || buf[2] !== 0x54 || buf[3] !== 0x58) return null;
  return [buf.readUInt32LE(20), buf.readUInt32LE(24)];
}

// Radiance HDR: the header's lines, then "-Y <h> +X <w>".
export function hdrSize(text) {
  const m = /([-+])Y (\d+) ([-+])X (\d+)/.exec(text);
  return m ? [Number(m[4]), Number(m[2])] : null;
}

// OpenEXR: the dataWindow attribute, a box2i of xMin, yMin, xMax, yMax.
export function exrSize(buf) {
  const at = buf.indexOf('dataWindow\0box2i\0');
  if (at < 0) return null;
  const v = at + 'dataWindow\0box2i\0'.length + 4;
  const [x0, y0, x1, y1] = [0, 4, 8, 12].map((o) => buf.readInt32LE(v + o));
  return [x1 - x0 + 1, y1 - y0 + 1];
}
