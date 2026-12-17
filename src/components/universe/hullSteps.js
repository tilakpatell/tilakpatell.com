// A home station's hull, built a step a frame (universe/homeHull.js): its
// surfaces are painted on a canvas on the main thread, and the Home hull's
// five at once held a frame 260 ms at Low and 410 ms at Ultra (measured in
// Chromium, 16 Dec) as you came within its build distance. Here each surface
// is a frame of its own, then, with `upload`, its textures are sent to the chip
// on the next (else all sixteen went on the frame the hull was first drawn),
// then the pieces are built, then their programs are compiled off the frame
// (a renderer's compileAsync), then it is shown: the longest step is one
// surface. Pure (no three.js, no DOM).
//
//   createSteps(names, { paint(name), upload(name)?, build(), compile() → Promise | null, show() }) → {
//     step(): the next step, one a call (one a frame); nothing while a compile is out, or once shown
//     shown() → true once show() has run }

export function createSteps(names, { paint, upload = null, build, compile = null, show }) {
  const queue = [...names];
  let sending = null; // (the surface painted last, sent to the chip on the next step)
  let built = false;
  let compiling = false;
  let compiled = false;
  let shown = false;
  return {
    step() {
      if (shown || compiling) return;
      if (sending !== null) {
        const name = sending;
        sending = null;
        return void upload(name);
      }
      if (queue.length) {
        const name = queue.shift();
        if (upload) sending = name;
        return void paint(name);
      }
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
