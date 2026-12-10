// The scene’s clock: at any moment of an entry cutscene, which clip plays and where. A worker
// thread and the page’s overlay both ask it, so it is pure and says the same to each: no React,
// no three.js, no clock of its own (the caller passes the milliseconds).
//
// The path is the first clip, the branch a choice picks, a hold loop only while the world isn’t
// ready, then the outro, which ends on the world’s first frame; the last SCENE.dissolve ms of the
// outro are the dissolve into the world. The hold is entered at the branch’s end only if the
// world isn’t ready by then, and left at a seam (the end of a whole pass), never mid-loop: the
// first seam at or after the world is ready, or at or after SCENE.most, whichever comes first.
// A skip, honoured only once the world is ready, jumps to the outro’s last half second. A world
// that fails ends the scene at once, onto its own message.
//
// All the arithmetic is in whole milliseconds (the proof in proofs/Proofs/Cutscene.lean is over
// naturals); only `t` is in seconds.
//
// Exports:
//   SCENE = { most, dissolve, skipTail }  ms: the longest the hold is kept up from the first
//     frame, the dissolve’s length, and the outro left to play after a skip
//   pathOf(script, way, { firstVisit }) → { first, choice, hold, outro } | null (an unknown way)
//     the script’s way is { first, choice: { at, window, options: [{ id, clip, … }], fallback },
//     hold, outros: { first, later } }; `at` and `window` are seconds into the first clip
//   sceneAt({ path, clips, ms, chosen, chosenAt, readyAt, failedAt, skipAt })
//     → { clip, t, act, beat, holding, dissolve, done }
//     clips: { [id]: { seconds } }; ms: since the first clip’s first frame; chosen: an option id
//     or null, made at chosenAt ms (counted only inside the choice’s window and before the first
//     clip ends: a late or early choice leaves the fallback’s clip); readyAt, failedAt, skipAt:
//     ms on the same clock, or null
//     t: seconds into clip; act: 2, or 3 from the dissolve on; beat: 'first' | 'choice' |
//     'branch' | 'hold' | 'outro'; dissolve: 0 … 1; done: the outro is over (or the world failed)

export const SCENE = Object.freeze({
  most: 30000,
  dissolve: 400,
  skipTail: 500,
});

export function pathOf(script, way, { firstVisit }) {
  const w = script && script.ways && script.ways[way];
  if (!w) return null;
  return {
    first: w.first,
    choice: w.choice,
    hold: w.hold,
    outro: firstVisit ? w.outros.first : w.outros.later,
  };
}

const msOf = (clips, id) => Math.round(clips[id].seconds * 1000);

// the clip the choice’s branch plays: the option chosen, else the fallback’s
function branchOf(choice, chosen) {
  const pick = choice.options.find((o) => o.id === chosen) || choice.options.find((o) => o.id === choice.fallback);
  return pick.clip;
}

// when the outro begins: the branch’s end, plus whole passes of the hold while the world isn’t
// ready (and not past SCENE.most), so it always starts on a seam
function outroStart(branchEnd, holdMs, readyAt) {
  const until = Math.min(readyAt == null ? Infinity : readyAt, SCENE.most);
  if (until <= branchEnd || holdMs <= 0) return branchEnd;
  return branchEnd + Math.ceil((until - branchEnd) / holdMs) * holdMs;
}

const finished = (path, clips) => ({
  clip: path.outro,
  t: clips[path.outro].seconds,
  act: 3,
  beat: 'outro',
  holding: false,
  dissolve: 1,
  done: true,
});

export function sceneAt({ path, clips, ms, chosen, chosenAt = null, readyAt, failedAt, skipAt }) {
  if (failedAt != null && ms >= failedAt) return finished(path, clips);

  const firstMs = msOf(clips, path.first);
  const choice = path.choice;
  const choiceAt = Math.round(choice.at * 1000);
  const choiceEnd = Math.round((choice.at + choice.window) * 1000);

  // the clock holds the choice to its window itself, so whoever has not chosen in time takes the fallback
  const inTime = chosenAt != null && chosenAt >= choiceAt && chosenAt < Math.min(choiceEnd, firstMs);
  const branch = branchOf(choice, inTime ? chosen : null);
  const branchEnd = firstMs + msOf(clips, branch);
  const holdMs = msOf(clips, path.hold);
  const outroMs = msOf(clips, path.outro);
  const start = outroStart(branchEnd, holdMs, readyAt);

  let elapsed = ms - start;
  if (skipAt != null && readyAt != null && skipAt >= readyAt && ms >= skipAt) {
    elapsed = Math.max(elapsed, ms - skipAt + Math.max(0, outroMs - SCENE.skipTail));
  }

  if (elapsed >= outroMs) return finished(path, clips);

  // the outro is checked before the beats, so a skip pressed in any of them lands in it
  if (elapsed >= 0) {
    const into = Math.max(0, elapsed - (outroMs - SCENE.dissolve));
    const dissolve = into / SCENE.dissolve;
    return { clip: path.outro, t: elapsed / 1000, act: dissolve > 0 ? 3 : 2, beat: 'outro', holding: false, dissolve, done: false };
  }
  if (ms < firstMs) {
    const open = ms >= choiceAt && ms < choiceEnd;
    return { clip: path.first, t: ms / 1000, act: 2, beat: open ? 'choice' : 'first', holding: false, dissolve: 0, done: false };
  }
  if (ms < branchEnd) {
    return { clip: branch, t: (ms - firstMs) / 1000, act: 2, beat: 'branch', holding: false, dissolve: 0, done: false };
  }
  return { clip: path.hold, t: ((ms - branchEnd) % holdMs) / 1000, act: 2, beat: 'hold', holding: true, dissolve: 0, done: false };
}
