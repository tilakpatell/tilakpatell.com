import { describe, expect, it } from 'vitest';
import { SCENE } from './clock';
import { CHOICE_LEAST, validateScript } from './script';

const cam = (at, extra = {}) => ({ t: 0, at, look: [0, 0, -10], fov: 50, ...extra });
const shp = (at, extra = {}) => ({ t: 0, at, heading: 0, bank: 0, pitch: 0, throttle: 1, ...extra });

// a clip that begins on `from` and ends on `to`, each [x, y, z]
const clip = (id, seconds, from, to) => ({
  id,
  seconds,
  camera: [cam(from), cam(to, { t: seconds })],
  ship: [shp([from[0], from[1], from[2] - 10]), shp([to[0], to[1], to[2] - 10], { t: seconds })],
});

const A = [0, 0, 0];
const B = [10, 0, 0];
const C = [20, 0, 0];

function sound() {
  return {
    world: 'test',
    to: '/test',
    colour: '#fff',
    card: { as: 'A visitor', world: 'Test' },
    outroEnds: { first: { at: C, look: [0, 0, -10], fov: 50 }, later: { at: A, look: [0, 0, -10], fov: 50 } },
    ways: {
      dive: {
        first: 'in',
        choice: {
          at: 1,
          window: 2,
          options: [
            { id: 'left', clip: 'left', key: ['ArrowLeft', 'a', 'A'], pad: 'left', words: 'Left' },
            { id: 'right', clip: 'right', key: ['ArrowRight', 'd', 'D'], pad: 'right', words: 'Right' },
          ],
          fallback: 'left',
        },
        hold: 'hold',
        outros: { first: 'station', later: 'lawn' },
      },
    },
    clips: {
      in: clip('in', 3, A, B),
      left: clip('left', 3, B, B),
      right: clip('right', 3, B, B),
      hold: clip('hold', 4, B, B),
      station: clip('station', 3.5, B, C),
      lawn: clip('lawn', 3.5, B, A),
    },
  };
}

// the sound script, changed by `edit`
const bad = (edit) => {
  const s = sound();
  edit(s);
  return validateScript(s);
};

describe('validateScript', () => {
  it('passes a sound script', () => {
    expect(validateScript(sound())).toEqual([]);
  });

  it('says the script is not one when it is not', () => {
    expect(validateScript(null)).toHaveLength(1);
    expect(validateScript({})).toHaveLength(1);
  });

  it('flags a clip that is named but not in the script', () => {
    const problems = bad((s) => delete s.clips.right);
    expect(problems.join('\n')).toMatch(/“right”.*not in the script/);
  });

  it('flags a choice window under 1.5 s', () => {
    expect(CHOICE_LEAST).toBe(1.5);
    expect(bad((s) => (s.ways.dive.choice.window = 1.4)).join('\n')).toMatch(/window is 1.4 s/);
    expect(bad((s) => (s.ways.dive.choice.window = 1.5))).toEqual([]);
  });

  it('flags a fallback that is not one of the options', () => {
    expect(bad((s) => (s.ways.dive.choice.fallback = 'up')).join('\n')).toMatch(/fallback “up”/);
  });

  it('flags an outro that is not named', () => {
    expect(bad((s) => delete s.ways.dive.outros.later).join('\n')).toMatch(/later-visit outro is not named/);
    expect(bad((s) => delete s.ways.dive.outros.first).join('\n')).toMatch(/first-visit outro is not named/);
  });

  it('flags a choice window that ends after the first clip', () => {
    expect(bad((s) => (s.ways.dive.choice.at = 1.5)).join('\n')).toMatch(/after the first clip’s end/);
    // (ending on its last frame is allowed)
    expect(bad((s) => (s.ways.dive.choice.at = 1))).toEqual([]);
  });

  it('flags a first clip and branch that outlast SCENE.most', () => {
    const problems = bad((s) => {
      s.clips.right.seconds = SCENE.most / 1000 - 3 + 0.5;
    });
    expect(problems.join('\n')).toMatch(/past 30 s/);
    expect(bad((s) => (s.clips.right.seconds = SCENE.most / 1000 - 3)).join('\n')).not.toMatch(/past 30 s/);
  });

  it('flags a branch that does not begin where the first clip ends', () => {
    const problems = bad((s) => (s.clips.left.camera[0].at = [11, 0, 0]));
    expect(problems.join('\n')).toMatch(/branch “left” does not begin/);
    expect(bad((s) => (s.clips.right.ship[0].bank = 0.2)).join('\n')).toMatch(/branch “right” does not begin/);
  });

  it('holds keys equal to within 1e-6, and not by their time or ease', () => {
    expect(bad((s) => (s.clips.left.camera[0].at = [10 + 5e-7, 0, 0]))).toEqual([]);
    expect(bad((s) => Object.assign(s.clips.left.ship[0], { t: 0, ease: 'in' }))).toEqual([]);
    expect(bad((s) => (s.clips.left.camera[0].fov = 50.01)).join('\n')).toMatch(/branch “left”/);
  });

  it('flags a branch that does not end where the hold begins', () => {
    const problems = bad((s) => (s.clips.left.camera.at(-1).at = [11, 0, 0]));
    expect(problems.join('\n')).toMatch(/branch “left” does not end where the hold “hold” begins/);
    expect(bad((s) => (s.clips.right.ship.at(-1).throttle = 0.5)).join('\n')).toMatch(/branch “right” does not end/);
  });

  it('counts a heading whole turns from another as the same, so a branch may loop round', () => {
    expect(bad((s) => (s.clips.right.ship.at(-1).heading -= 2 * Math.PI))).toEqual([]);
    expect(bad((s) => (s.clips.left.ship.at(-1).heading += 4 * Math.PI))).toEqual([]);
    expect(bad((s) => (s.clips.right.ship.at(-1).heading -= Math.PI)).join('\n')).toMatch(/branch “right” does not end/);
  });

  it('flags a cut with the ship still showing', () => {
    const cutIn = (s, fade) => {
      Object.assign(s.clips.station, { fade });
      s.clips.station.camera.splice(1, 0, { ...s.clips.station.camera[0], t: 2, cut: true });
    };
    expect(bad((s) => cutIn(s, undefined)).join('\n')).toMatch(/“station” cuts at 2 s with its ship still showing/);
    expect(bad((s) => cutIn(s, [[1, 1], [2, 0]]))).toEqual([]);
  });

  it('flags a cut under 400 ms before its clip’s end', () => {
    const cutAt = (s, t) => {
      s.clips.station.fade = [[0, 0]];
      s.clips.station.camera.splice(1, 0, { ...s.clips.station.camera[0], t, cut: true });
    };
    expect(bad((s) => cutAt(s, 3.2)).join('\n')).toMatch(/cuts at 3.2 s, less than 400 ms before its end/);
    expect(bad((s) => cutAt(s, 3.1))).toEqual([]);
  });

  it('flags a hold that does not loop', () => {
    const problems = bad((s) => (s.clips.hold.ship.at(-1).heading = 0.3));
    expect(problems.join('\n')).toMatch(/hold “hold” does not end where it begins/);
  });

  it('flags an outro that does not begin where the hold ends', () => {
    const problems = bad((s) => (s.clips.lawn.camera[0].look = [0, 1, -10]));
    expect(problems.join('\n')).toMatch(/later-visit outro “lawn” does not begin/);
  });

  it('flags an outro that does not end on the world’s opening pose', () => {
    const problems = bad((s) => (s.clips.station.camera.at(-1).at = [21, 0, 0]));
    expect(problems.join('\n')).toMatch(/first-visit outro “station” does not end on the world’s opening pose/);
    expect(bad((s) => delete s.outroEnds.later).join('\n')).toMatch(/outroEnds.later/);
  });
});
