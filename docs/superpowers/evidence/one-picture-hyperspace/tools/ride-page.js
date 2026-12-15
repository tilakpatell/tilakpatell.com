// The one-picture lane's hyperspace pictures: a ship built as the universe
// map builds its stand-ins (universe/shipModels.js's buildShip: the models
// themselves are in the bucket, not the repository) handed to the jump
// (lib/jumpShip.js), and hyperspace3d/scene.js's run() taking it through the
// tunnel with a ride, as the map's hyperspace jump does. The page's clock is
// this page's: performance.now and requestAnimationFrame's time read
// window.__clock (ms), which only ride-shots.mjs moves, and Math.random is
// seeded, so the same reading draws the same frame.
//
//   ride.html?kind=falcon|xwing|cruiser[&turn=1]
//   (`turn`: the ship handed over turned about, its nose to the camera, so the side the
//   tunnel's heart lights is seen: the ride flies it as ever, backwards)
//   window.ready: the jump is running; window.__clock = ms; window.frames: frames drawn

let seed = 20261215;
Math.random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
window.__clock = 0;
window.frames = 0;
performance.now = () => window.__clock;
const rafReal = window.requestAnimationFrame.bind(window);
window.requestAnimationFrame = (fn) =>
  rafReal(() => {
    window.frames += 1;
    fn(window.__clock);
  });

const kind = new URLSearchParams(location.search).get('kind') ?? 'falcon';
const { buildShip } = await import('/src/components/universe/shipModels.js');
const { setJumpShip } = await import('/src/lib/jumpShip.js');
const { run } = await import('/src/components/hyperspace3d/scene.js');
const { holdJump } = await import('/src/components/hyperspace3d/timeline.js');

const model = buildShip(kind, {});
// (turned inside the pivot: the copy takes the pivot's parts, not its own turn)
if (new URLSearchParams(location.search).get('turn')) for (const part of model.pivot.children) part.rotation.y += Math.PI;
model.group.updateMatrixWorld(true);
setJumpShip(() => ({ object: model.pivot, engines: model.engines }));
// (held as a page loading behind the jump holds it: the ride's own hold is on real
// time, which runs out long before this page's clock reaches the tunnel)
window.letGo = holdJump(600000);
window.jump = run({
  ride: { look: 'hyper' },
  onPeak() {},
  onExit() {},
  onDone() {
    window.done = true;
  },
  onFail() {
    window.failed = true;
  },
});
window.ready = true;
