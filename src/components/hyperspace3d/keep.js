// The one stage the site’s jump keeps between jumps: who has it, and when
// it goes for good. Pure, so it’s tested in Node; scene.js’s stage (its
// canvas, renderer and the four linked passes) is what it holds.
//
// Every jump made a canvas, a WebGL context and four programs, and at its
// end freed them and gave the context back, a loss that landed in the next
// page’s first seconds. The crew jumps keep theirs (jumps/jumpGL.js); this
// is the same rule for the site’s own: one stage, lent to one jump at a
// time, parked between (off the page, its picture let go), and dropped for
// good after a jump that failed or once the browser has taken its context.
// A jump that finds it lent out makes one of its own, dropped at its end.
//
//   createKeep({ lost, park, drop }) → { take(), give(stage, ok = true), has() }
//
// `lost(stage)`: the browser took its context. `park(stage)`: put it away,
// kept. `drop(stage)`: free it, once.

export function createKeep({ lost, park, drop }) {
  let kept = null;
  let busy = false;
  const dropped = new WeakSet();
  const letGo = (stage) => {
    if (stage === kept) {
      kept = null;
      busy = false;
    }
    if (dropped.has(stage)) return;
    dropped.add(stage);
    drop(stage);
  };
  return {
    // the kept one for a jump, if it’s there, free and still has its context
    take() {
      if (!kept || busy) return null;
      if (lost(kept)) {
        letGo(kept);
        return null;
      }
      busy = true;
      return kept;
    },
    // back from a jump (or made ahead of the first): kept where there’s
    // room for it, `ok` false (the jump failed) or lost, dropped
    give(stage, ok = true) {
      if (!stage || dropped.has(stage)) return;
      if (!ok || lost(stage) || (kept && kept !== stage)) return letGo(stage);
      kept = stage;
      busy = false;
      park(stage);
    },
    has: () => Boolean(kept),
  };
}
