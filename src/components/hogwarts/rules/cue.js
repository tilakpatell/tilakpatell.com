// Hogwarts held for an entry cutscene’s cue (docs/architecture/cutscenes.md): while the film plays
// over it, the world prepares at half its usual slice a frame, because its pictures sent and its
// shaders made share the browser’s graphics process with the cutscene’s worker (phase 0: 4096²
// uploads took the worker’s p95 from 67 to 150 ms). Its slices are the grounds’ settle and
// warmUntilQuiet’s draws, each a piece of work and then a wait for the next frame; held, the
// wait is two frames, so the same work takes twice the frames and leaves every other one to the
// film. Released (the dissolve, or the scene gone), the wait is one frame again. Pure.
//
//   paced(frame, held) → a frame wait: frame() once, or twice while held() says so

export const paced = (frame, held) => () => (held() ? Promise.resolve(frame()).then(() => frame()) : frame());
