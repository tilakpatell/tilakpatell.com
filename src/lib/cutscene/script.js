// An entry cutscene’s script, and the checks that say it will play: the clips a world films for its
// dive, the choice offered over the first of them, and the outros that end on the world’s own first
// frames. The scene’s clock (./clock.js) and the film and the live ship (./shot.js) read it; this
// file only says whether it is sound, so a bad script is caught when it is written and not when a
// visitor is already in the cloud. Pure, no React and no three.js.
//
// A script is { world, to, colour, card: { as, world }, ways, clips, outroEnds }:
//   ways    = { [way]: { first, choice, hold, outros: { first, later } } }, the clips named by id
//   choice  = { at, window, options: [{ id, clip, key, pad, words }], fallback }; `at` and `window`
//             are seconds into the first clip, key an array of KeyboardEvent.key values, pad
//             'left' | 'right'
//   clips   = { [id]: clip } in ./shot.js’s shape
//   outroEnds = { first, later }: the camera { at, look, fov } the world opens on, for a first visit
//             and for a later one; each outro’s last camera key is it
//
// Exports:
//   CHOICE_LEAST             the shortest a choice’s window may be, in seconds (1.5)
//   SAME                     how near two numbers must be to be taken as equal (1e-6)
//   validateScript(script) → string[]  the problems, empty when the script is sound:
//     every clip it names is in `clips`; a choice’s window is at least CHOICE_LEAST and ends by
//     the first clip’s end; its fallback is one of its options; both outros are named; every
//     branch begins on the pose the first clip ends on and ends on the pose the hold begins on
//     (camera and ship keys equal, a heading whole turns from another counted the same: the ship
//     points the same way, so a branch may loop round once); the hold’s last keys are its first (a seamless loop); each outro begins on the hold’s keys and ends on
//     the world’s opening pose for its visit; the ship is faded out at every camera cut (`cut: true`
//     keys, ./shot.js) and every cut is at least SCENE.dissolve before its clip’s end; and the first clip with the longest branch is over
//     within SCENE.most, before the hold is ever needed

import { SCENE } from './clock';
import { shipFade } from './shot';

export const CHOICE_LEAST = 1.5;
export const SAME = 1e-6;

const near = (a, b) => Math.abs(a - b) <= SAME;
const nearAll = (a, b) => a.length === b.length && a.every((v, i) => near(v, b[i]));
// headings a whole number of turns apart point the same way
const nearTurn = (a, b) => near(a - b - 2 * Math.PI * Math.round((a - b) / (2 * Math.PI)), 0);

const CAMERA = ['at', 'look', 'fov'];
const SHIP = ['at', 'heading', 'bank', 'pitch', 'throttle'];

// whether two keys agree on every number of the pose: `t` and `ease` are left out, they say when and how
function sameKey(a, b, fields) {
  return fields.every((f) => (Array.isArray(a[f]) ? nearAll(a[f], b[f]) : f === 'heading' ? nearTurn(a[f], b[f]) : near(a[f], b[f])));
}

const ends = (clip) => ({ camera: clip.camera.at(0), ship: clip.ship.at(0) });
const finish = (clip) => ({ camera: clip.camera.at(-1), ship: clip.ship.at(-1) });

function sameEnds(a, b) {
  return sameKey(a.camera, b.camera, CAMERA) && sameKey(a.ship, b.ship, SHIP);
}

function checkWay(name, way, clips, outroEnds) {
  const problems = [];
  const at = (what) => `way “${name}”: ${what}`;
  const choice = way.choice;
  const options = choice && Array.isArray(choice.options) ? choice.options : [];
  const outros = way.outros || {};

  const named = [
    ['its first clip', way.first],
    ['its hold', way.hold],
    ['its first-visit outro', outros.first],
    ['its later-visit outro', outros.later],
    ...options.map((o) => [`the choice’s option “${o.id}”`, o.clip]),
  ];
  for (const [what, id] of named) {
    if (id == null) problems.push(at(`${what} is not named`));
    else if (!clips[id]) problems.push(at(`${what} names “${id}”, which is not in the script’s clips`));
  }
  if (!choice) {
    problems.push(at('it has no choice'));
    return problems;
  }

  if (!options.some((o) => o.id === choice.fallback)) problems.push(at(`the choice’s fallback “${choice.fallback}” is not one of its options`));

  const first = clips[way.first];
  if (!(choice.window >= CHOICE_LEAST)) problems.push(at(`the choice’s window is ${choice.window} s, under the ${CHOICE_LEAST} s a press needs to land in it`));
  if (first && Math.round((choice.at + choice.window) * 1000) > Math.round(first.seconds * 1000)) {
    problems.push(at(`the choice’s window ends at ${choice.at + choice.window} s, after the first clip’s end at ${first.seconds} s`));
  }

  if (first) {
    for (const o of options) {
      const branch = clips[o.clip];
      if (branch && !sameEnds(finish(first), ends(branch))) problems.push(at(`branch “${o.clip}” does not begin where “${way.first}” ends`));
      if (branch && clips[way.hold] && !sameEnds(finish(branch), ends(clips[way.hold]))) problems.push(at(`branch “${o.clip}” does not end where the hold “${way.hold}” begins`));
    }
    const longest = Math.max(0, ...options.map((o) => (clips[o.clip] ? Math.round(clips[o.clip].seconds * 1000) : 0)));
    if (Math.round(first.seconds * 1000) + longest > SCENE.most) problems.push(at(`its first clip and its longest branch last past ${SCENE.most / 1000} s`));
  }

  const hold = clips[way.hold];
  if (hold) {
    if (!sameEnds(ends(hold), finish(hold))) problems.push(at(`its hold “${way.hold}” does not end where it begins, so it does not loop`));
    for (const [visit, id] of [['first', outros.first], ['later', outros.later]]) {
      const outro = clips[id];
      if (outro && !sameEnds(finish(hold), ends(outro))) problems.push(at(`the ${visit}-visit outro “${id}” does not begin where the hold ends`));
    }
  }

  for (const [visit, id] of [['first', outros.first], ['later', outros.later]]) {
    const outro = clips[id];
    const want = outroEnds && outroEnds[visit];
    if (!outro) continue;
    if (!want) problems.push(at(`the world’s opening pose for a ${visit} visit is not given (outroEnds.${visit})`));
    else if (!sameKey(outro.camera.at(-1), want, CAMERA)) problems.push(at(`the ${visit}-visit outro “${id}” does not end on the world’s opening pose`));
  }
  return problems;
}

export function validateScript(script) {
  if (!script || typeof script !== 'object') return ['the script is not an object'];
  const clips = script.clips || {};
  const ways = Object.entries(script.ways || {});
  if (!ways.length) return ['the script has no ways'];
  const cuts = Object.entries(clips).flatMap(([id, clip]) =>
    (clip.camera || []).filter((k) => k.cut).flatMap((key) => [
      ...(shipFade(clip, key.t) !== 0 ? [`“${id}” cuts at ${key.t} s with its ship still showing`] : []),
      ...(Math.round((clip.seconds - key.t) * 1000) < SCENE.dissolve ? [`“${id}” cuts at ${key.t} s, less than ${SCENE.dissolve} ms before its end`] : []),
    ]),
  );
  return [...ways.flatMap(([name, way]) => checkWay(name, way, clips, script.outroEnds)), ...cuts];
}
