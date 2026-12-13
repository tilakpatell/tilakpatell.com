// The shader stages of programs freed before they ever drew, deleted with
// them. Tested with a stand-in renderer; scene.js frees a jump’s own things
// through it.
//
// three deletes a program’s two stages (its vertex and fragment shaders) on
// the program’s first draw only. One linked ahead and freed undrawn (a
// crossing links what it may not get to show) kept both on the context,
// which went unnoticed while every jump threw its context away, and is
// four a crossing on a renderer kept between jumps (scene.js’s stage).
// Deleting a stage three has deleted already does nothing.
//
//   freeWith(renderer, free): `free` run, then the stages of every program
//   that left three’s list (renderer.info.programs) while it ran

export function freeWith(renderer, free) {
  let before = [];
  try {
    before = [...(renderer.info.programs ?? [])];
  } catch {
    before = [];
  }
  free();
  try {
    const live = new Set(renderer.info.programs ?? []);
    const ctx = renderer.getContext();
    if (!ctx || ctx.isContextLost()) return;
    for (const p of before) {
      if (live.has(p)) continue;
      if (p.vertexShader) ctx.deleteShader(p.vertexShader);
      if (p.fragmentShader) ctx.deleteShader(p.fragmentShader);
    }
  } catch {
    // (the renderer went with its stage: nothing of it left to free)
  }
}
