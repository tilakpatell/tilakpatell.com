import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SPEED_LOOK, boostingAt, dustToward, fadeFlare, fadeKick, flareShown, readSpeed, shakeAtLeast } from './speedLook';
import { SHIP, boostOf } from './ship';

const fakeFeel = () => {
  let trauma = 0;
  return { state: () => ({ trauma }), trauma: (k) => (trauma += k) };
};

describe('speedLook: how fast looks, one set of numbers', () => {
  it('lets the flare go smoothly, and to none', () => {
    let f = 1.6; // a hit
    const seen = [f];
    for (let i = 0; i < 240; i++) seen.push((f = fadeFlare(f, 1 / 60)));
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeLessThanOrEqual(seen[i - 1]);
    expect(seen[1]).toBeCloseTo(1 + (seen[0] - 1) * Math.exp(-SPEED_LOOK.flare.fade / 60), 6); // (no snap: an ease, not a cut)
    expect(f).toBe(1);
    expect(fadeFlare(1, 0.016)).toBe(1);
    expect(fadeFlare(1.005, 0.016)).toBe(1);
    expect(flareShown(2.2, true)).toBe(SPEED_LOOK.flare.fight);
    expect(flareShown(2.2, false)).toBe(2.2);
  });

  it('lets the kick go and the dust come with the speed', () => {
    expect(fadeKick(1, 0.5)).toBeCloseTo(1 - 0.5 * SPEED_LOOK.kick);
    expect(fadeKick(0.1, 1)).toBe(0);
    let d = 0;
    for (let i = 0; i < 300; i++) d = dustToward(d, SHIP.cruise, true, 1 / 60);
    expect(d).toBeCloseTo(1, 3);
    let rest = 0;
    for (let i = 0; i < 300; i++) rest = dustToward(rest, 0, true, 1 / 60);
    expect(rest).toBeCloseTo(SPEED_LOOK.dust.least, 3);
    expect(dustToward(1, SHIP.cruise, false, 1)).toBeCloseTo(1 - Math.min(1, SPEED_LOOK.dust.rate), 6);
  });

  it('holds the shake at least where it was asked, never piled up', () => {
    const feel = fakeFeel();
    shakeAtLeast(feel, 0.4);
    shakeAtLeast(feel, 0.2);
    expect(feel.state().trauma).toBeCloseTo(0.4);
    shakeAtLeast(feel, 0.9);
    expect(feel.state().trauma).toBeCloseTo(0.9);
  });

  it('reads the HUD speed against the ship’s own boost', () => {
    const part = {};
    readSpeed(part, { speed: SHIP.cruise + 1 }, { held: true, tune: { boost: 1.3 } });
    expect(part).toMatchObject({ v: SHIP.cruise + 1, top: boostOf({ boost: 1.3 }), boosting: true });
    expect(readSpeed({}, { speed: NaN }, {}).v).toBe(0);
    expect(readSpeed({}, { speed: SHIP.cruise + 1 }, { held: false }).boosting).toBe(false);
    expect(readSpeed({}, { speed: 1 }, { tune: null, mods: 2 }).top).toBe(SHIP.boost * 2);
    expect(boostingAt(SPEED_LOOK.boosting + 0.01)).toBe(true);
    expect(boostingAt(SPEED_LOOK.boosting)).toBe(false);
  });
});

// Every map the ship flies on draws its speed through speedLook.js and
// lib/flight/speedFeel.js, never through numbers of its own: the owner,
// 2026-12-14, “acceleration and deceleration effects should be the same
// regardless of pocket universe”. The universe map's scene is its pocket
// universes' too (the Rick and Morty pocket among them).
const SCENES = {
  universe: '../universe/scene.js',
  galaxy: '../galaxy/scene.js',
  curve: '../curve/scene.js',
};
const read = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
// each map calls these, the one way it draws each part of the speed
const CALLS = ['readSpeed(', 'createSpeedFeel()', 'feltBy(', 'feelSpeed(', 'rushOf(', 'rushFrom(', 'hazeFrom(', 'aberrationFor(', 'speedFx.update(', 'driveShip(', 'dustToward(', 'chaseViewOf('];
// Only the universe and galaxy scenes have independent hit and crash effects.
const IMPACT = ['flareShown(', 'lensOf(', 'fadeFlare(', 'shakeAtLeast('];
// and none writes its own of these again
const OWN = [
  [/speedFeel\.look\.fov|state\.surge|lensOf\(\{ look:/, 'speed-driven zoom or surge'],
  [/createSpeedFeel\([^)]/, 'a speed feel of its own numbers (lib/flight/speedFeel.js takes none)'],
  [/\bFEEL\s*\./, 'speedFeel.js’s numbers, changed or read in a scene'],
  [/state\.streak\s*>\s*0\.[1-9]/, 'its own boost threshold for the engine’s sound (driveShip’s streak)'],
  [/boosting:\s*state\.streak/, 'its own boost threshold for the engine’s sound (driveShip’s streak)'],
  [/flare\s*-\s*1\)\s*\*\s*Math\.exp/, 'its own flare fade (fadeFlare)'],
  [/kick\s*-\s*dt\s*\*/, 'its own kick fade (fadeKick)'],
  [/dustWant|0\.35\s*\+\s*0\.65/, 'its own dust (dustToward)'],
  [/trauma\(\s*state\.shake\s*-/, 'its own shake floor (shakeAtLeast)'],
  [/speedPart\.(top|boosting|v)\s*=/, 'its own HUD speed (readSpeed)'],
  [/feel\.set\(\{\s*decay:\s*[\d.]/, 'its own shake decay (FLIGHT_FEEL)'],
  [/createFeel\(\{[^}]*offset:\s*[\d.]/, 'its own shake reach (FLIGHT_FEEL)'],
  [/HITSTOP\s*=\s*\{/, 'its own hitstop (HITSTOP)'],
  [/Math\.min\(\s*state\.flare\s*,\s*[\d.]/, 'its own hold on the flare in a fight (flareShown)'],
  [/lensOf\(\{[^}]*\bfov\s*:/, 'its own lens on the speed'],
];

describe('every map draws the speed the one way', () => {
  for (const [name, rel] of Object.entries(SCENES)) {
    const src = read(rel);
    it(`${name} calls the shared look`, () => {
      for (const call of IMPACT) expect(src.includes(call), `${name} impact effect ${call}`).toBe(name !== 'curve');
      for (const call of CALLS) expect(src.includes(call), `${name} calls ${call}`).toBe(true);
    });
    it(`${name} wires no numbers of its own`, () => {
      for (const [re, what] of OWN) expect(re.test(src), `${name}: ${what}`).toBe(false);
    });
  }
});
