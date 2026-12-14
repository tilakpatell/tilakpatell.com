// What a world's scene graph holds, for lane FL6's census of the living
// figures (docs/superpowers/plans/2026-12-14-engine-floor-laneFL6-figures.md,
// Task 1). Read-only: nothing here moves or changes a figure.
//
// countGraph(root) → { objects, visible, meshes, skinned, bones, lights }
//   objects: everything under and including root; visible: those drawn
//   (visible themselves and every parent); skinned: SkinnedMeshes; bones:
//   Bones, wherever they hang
// census(models) → { animators, scenes: [{ type, name, figures, figureBones, ...countGraph }] }
//   models: the roots of the figures an animator poses (lib/three/animator's
//   live set, in development); each scene is the topmost ancestor of one or
//   more of them, counted once, with how many figures it holds and their
//   bones (a figure not in a scene yet counts as a scene of its own)

export function countGraph(root) {
  const n = { objects: 0, visible: 0, meshes: 0, skinned: 0, bones: 0, lights: 0 };
  const walk = (o, shown) => {
    const on = shown && o.visible !== false;
    n.objects++;
    if (on) n.visible++;
    if (o.isMesh) n.meshes++;
    if (o.isSkinnedMesh) n.skinned++;
    if (o.isBone) n.bones++;
    if (o.isLight) n.lights++;
    for (const c of o.children ?? []) walk(c, on);
  };
  if (root) walk(root, true);
  return n;
}

const topOf = (o) => {
  let at = o;
  while (at.parent) at = at.parent;
  return at;
};

export function census(models) {
  const roots = new Map();
  for (const m of models) {
    const top = topOf(m);
    const r = roots.get(top) ?? { figures: 0, figureBones: 0 };
    r.figures++;
    r.figureBones += countGraph(m).bones;
    roots.set(top, r);
  }
  const scenes = [...roots].map(([top, r]) => ({ type: top.type ?? null, name: top.name ?? '', ...r, ...countGraph(top) }));
  scenes.sort((a, b) => b.objects - a.objects);
  return { animators: models.size ?? models.length ?? 0, scenes };
}
