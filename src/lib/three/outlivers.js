// What a WebGLRenderer leaves holding it after renderer.dispose(). three
// adds a 'dispose' listener to every texture, geometry and material it draws,
// and renderer.dispose() takes none of them off: whatever outlives the
// renderer keeps it, its context, its canvas and, through the canvas, the
// whole page the canvas was in. A scene's own things are freed with it
// (disposeTree); this is for the one thing no scene holds: three's own DFG
// lookup table, made once a page and put in every physical material's
// uniforms by every renderer that draws one. Each visit to Scranton or the
// music room left its renderer and its page behind through it.
//
// outlivers(renderer) → { note(scene), release() }: `note` after a frame is
// drawn (until the table is known, every fifteenth frame looks for it in
// the scene's materials; it is one a page, so once any renderer has found
// it every renderer knows it), `release` after renderer.dispose(). Letting
// go of the table frees its 16 × 16 texels on every renderer: one still
// drawing sends them again.

const EVERY = 15; // frames between looks while the table isn't known
let table = null; // three's DFG lookup table, once found (one a page)

const find = (renderer, scene) => {
  const stack = [scene];
  while (stack.length) {
    const o = stack.pop();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      const t = renderer.properties?.get?.(m)?.uniforms?.dfgLUT?.value;
      if (t?.isTexture) return t;
    }
    if (o.children) for (const c of o.children) stack.push(c);
  }
  return null;
};

export function outlivers(renderer) {
  let frame = 0;
  return {
    note(scene) {
      if (table || !scene || frame++ % EVERY) return;
      table = find(renderer, scene);
    },
    release() {
      table?.dispose();
    },
  };
}
