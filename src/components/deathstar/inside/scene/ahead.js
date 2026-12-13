// The rooms round the start, built before the first frame. The stream
// (./stream.js) builds a room a frame, here first, then what can be seen,
// then the nearest, so the first frame shown stood in one room and the rest
// came in over the next frames, each with shaders the frame guard then held
// back. The scene's prepare (./index.js) runs those frames out of sight.
//
//   AHEAD   frames at most: the stream builds here and every room within two doors
//   buildAhead({ step, count, frame, most, alive }) → Promise<steps>   step() is a frame's sync, count()
//     how much it has made so far (the rooms standing and the figures asked for: the people near are
//     given theirs a couple a frame); a step a frame until one makes nothing more, `most` steps, or the world
//     is let go. A step that fails ends it (what stands is warmed as it is). Pure: nothing of three.

export const AHEAD = 24;

export async function buildAhead({ step, count, frame, most = AHEAD, alive = () => true } = {}) {
  let steps = 0;
  while (steps < most && alive()) {
    const had = count();
    steps += 1;
    try {
      step();
    } catch {
      break;
    }
    if (count() === had) break;
    await frame();
  }
  return steps;
}
