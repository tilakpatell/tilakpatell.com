// A home station's hull, built a step a frame (universe/homeHull.js): its
// surfaces are painted on a canvas on the main thread, and the Home hull's
// five at once held a frame 260 ms at Low and 410 ms at Ultra (measured in
// Chromium, 16 Dec) as you came within its build distance. Here each surface
// is a frame of its own, then the pieces are built, then their programs are
// compiled off the frame (a renderer's compileAsync), then it is shown: the
// longest step is one surface. Pure (no three.js, no DOM).
//
//   createSteps(names, { paint(name), build(), compile() → Promise | null, show() }) → {
//     step(): the next step, one a call (one a frame); nothing while a compile is out, or once shown
//     shown() → true once show() has run }

export function createSteps(names, { paint, build, compile = null, show }) {
  const queue = [...names];
  let built = false;
  let compiling = false;
  let compiled = false;
  let shown = false;
  return {
    step() {
      if (shown || compiling) return;
      if (queue.length) return void paint(queue.shift());
      if (!built) return void ((built = true), build());
      if (!compiled && compile) {
        compiling = true;
        const end = () => ((compiling = false), (compiled = true));
        return void Promise.resolve()
          .then(compile)
          .then(end, end);
      }
      shown = true;
      show();
    },
    shown: () => shown,
  };
}
