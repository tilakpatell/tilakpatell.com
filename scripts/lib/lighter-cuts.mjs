// The pure half of scripts/lighter-cuts.mjs: which models take a lighter
// cut, and the list module it writes (src/lib/three/lighterCuts.js).

// the largest map a lighter cut keeps: lib/detail's modelTex at mid
export const LO_MAX = 1024;
// stamped in each cut's asset.generator, so a later run knows its own cuts
export const GENERATOR = 'tilakpatell.com scripts/lighter-cuts.mjs';

const CUT = /\.(lo|hq|ultra|lod\d)\.glb$|-(hq|ultra|xl|lo)\.glb$/;
// (Battlefront; and the hidden place, whose name stays out of every file
// under src/ but its own, src/components/universe/phone.test.js, so the list
// can't name its folder)
const LEFT_OUT = /(^|\/)(battlefront|bf2017|bf2-web|dickansh)(\/|$)/i;
// (the guests' folder holds the bodies scripts/guest-rig.mjs writes and
// nothing else, scripts/guest-rig.test.mjs)
const KEPT_WHOLE = /^models\/guests\//;

// a plain model, outside Battlefront
export const isCandidate = (rel) => rel.endsWith('.glb') && !CUT.test(rel) && !LEFT_OUT.test(rel) && !KEPT_WHOLE.test(rel);

// whether a model already has a lighter cut of its own: <name>.lo.glb, the
// galaxy surface's <name>.lod1.glb, a station's <name>lo.glb
export const hasOwnCut = (rel, exists) => ['.lo.glb', '.lod1.glb', 'lo.glb'].some((s) => exists(rel.replace(/\.glb$/, s)));

// the module the loader reads: each folder, and the names in it that have a cut
export function listModule(rels) {
  const by = new Map();
  for (const r of [...rels].sort()) {
    const at = r.lastIndexOf('/');
    const dir = r.slice(0, at);
    if (!by.has(dir)) by.set(dir, []);
    by.get(dir).push(r.slice(at + 1).replace(/\.glb$/, ''));
  }
  const rows = [...by].map(([dir, names]) => `  '${dir}': [${names.map((n) => `'${n}'`).join(', ')}],`);
  return `// Written by scripts/lighter-cuts.mjs; do not edit by hand. Each folder under
// public/ and the models in it that have a lighter cut, <name>.lo.glb beside
// <name>.glb: the same mesh, bones and clips, maps at 1,024 texels at most.
// The shared loader (lib/three/gltf.js, through ./lighter.js) fetches it in
// place of the plain file at the mid and low levels.

export const LIGHTER = {
${rows.join('\n')}
};
`;
}
