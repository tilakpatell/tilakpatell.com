// What a touch screen has under the right thumb on a world's ground
// (SurfaceView.jsx draws it, thumbs.css places it). It had eleven round
// buttons up at once, in a grid; now two are always there (the attack and
// the jump), the fight's five come out for a fight and go eight seconds
// after it, as the flight's guns and powers do (runtime/hud/presence.js),
// and what E does is one button with the prompt's own words, there only
// while there is something to do. Running is the stick pushed all the way
// (scene.js), and the emotes are the menu's (the World tab), so neither has
// a button. Pure, tested.
//
//   CORE, FIGHT: the two sets' ids, in the order they're drawn
//   thumbsOut({ now, foughtAt, held, lockOn, fight }) → whether the fight's set is out:
//     a fight the page knows of (`fight`: a gun up, a lock, a battle), the
//     lock-on on, a fight button held, or one pressed in the last FIGHT_MS
//   labelsFor({ saber, power, second }) → { id: word } for the buttons
//     (`power`, `second`: the hero's two abilities' words)
//   setsOf(buttons, words) → { core, fight, words }: a page's own `buttons`
//     ({ core, fight, labels }, SurfaceView's) over these, or these as they are

export const FIGHT_MS = 8000;
export const CORE = ['fire', 'jump'];
export const FIGHT = ['guard', 'dodge', 'power', 'second', 'throw'];

export const thumbsOut = ({ now = 0, foughtAt = -Infinity, held = 0, lockOn = false, fight = false } = {}) => Boolean(fight || lockOn || held > 0 || now - foughtAt <= FIGHT_MS);

export const labelsFor = ({ saber = false, power = 'Power', second = 'Second' } = {}) => ({
  fire: saber ? 'Swing' : 'Fire',
  jump: 'Jump',
  guard: saber ? 'Block' : 'Aim',
  dodge: 'Dodge',
  power,
  second,
  throw: saber ? 'Throw' : 'Vent',
});

export const setsOf = (buttons = null, words = {}) => ({ core: buttons?.core ?? CORE, fight: buttons?.fight ?? FIGHT, words: { ...words, ...buttons?.labels } });
