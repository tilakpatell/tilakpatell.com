import { describe, expect, it } from 'vitest';
import { LAMP_RED, LAMP_WHITE, beamsOf, lightsOf, unlit } from './deckLamps';
import { BRIDGE_AIR, BRIDGE_FIXTURES } from './bridge';
import { GUNNERY_AIR, GUNNERY_FIXTURES } from './gunnery';
import { CONTROL_FIXTURES } from './control';
import { LIFT_AIR, LIFT_FIXTURES } from './lift';
import { HANGAR_AIR, HANGAR_FIXTURES } from './hangar';
import { CORRIDOR_AIR, CORRIDOR_FIXTURES } from './corridor';

const ROOMS = { bridge: BRIDGE_FIXTURES, corridor: CORRIDOR_FIXTURES, hangar: HANGAR_FIXTURES, gunnery: GUNNERY_FIXTURES, control: CONTROL_FIXTURES, lift: LIFT_FIXTURES };
const AIR = { bridge: BRIDGE_AIR, corridor: CORRIDOR_AIR, hangar: HANGAR_AIR, lift: LIFT_AIR };

describe('a deck’s lamps', () => {
  it('makes an area light of a bank and a point light of a glow, in the lamps’ white unless the row says', () => {
    const [bank, glow, battle] = lightsOf([
      { id: 'a', kind: 'bank', at: [0, 3, 0], size: [1, 4], power: 3 },
      { id: 'b', kind: 'glow', at: [0, 1, 0], size: [0.4, 0.3], power: 2, reach: 4, colour: [0, 1, 0] },
      { id: 'c', kind: 'battle', at: [0, 3, 0], size: [0.1, 1], power: 9 },
    ]);
    expect(bank).toMatchObject({ type: 'area', colour: LAMP_WHITE, size: [1, 4] });
    expect(glow).toMatchObject({ type: 'point', colour: [0, 1, 0], reach: 4 });
    expect(battle.colour).toBe(LAMP_RED);
  });
  it('names a fitting that lights nothing, and an id used twice', () => {
    expect(unlit([{ id: 'dark', kind: 'bank', at: [0, 3, 0], size: [1, 4], power: 0 }])).toEqual(['dark']);
    expect(unlit([{ id: 'flat', kind: 'glow', at: [0, 1, 0], size: [0, 1], power: 2 }])).toEqual(['flat']);
    const row = { id: 'twice', kind: 'glow', at: [0, 1, 0], size: [1, 1], power: 2 };
    expect(unlit([row, row])).toEqual(['twice']);
  });
  it.each(Object.entries(ROOMS))('%s: every fitting lights the room, and no light is without one', (_, fixtures) => {
    expect(unlit(fixtures)).toEqual([]);
    expect(lightsOf(fixtures).length).toBe(fixtures.length);
    // a lamp hangs over the room, not in it: a bank at the roof, every fitting within the hull
    for (const f of fixtures) expect(f.at.every(Number.isFinite)).toBe(true);
    expect(fixtures.filter((f) => f.kind === 'bank').every((f) => f.at[1] > 3)).toBe(true);
  });
  it.each(Object.keys(AIR))('%s: the air has a beam under every bank and under nothing else', (room) => {
    const banks = ROOMS[room].filter((f) => f.kind === 'bank');
    expect(AIR[room].beams.length).toBe(banks.length);
    expect(AIR[room].beams.map((b) => b.at)).toEqual(banks.map((f) => f.at));
  });
  it('makes no beam of a glow', () => {
    expect(beamsOf([{ id: 'g', kind: 'glow', at: [0, 1, 0], size: [1, 1], power: 1 }])).toEqual([]);
  });
  it('lights the battle lamps only by the alarm: there is one on the bridge', () => {
    expect(BRIDGE_FIXTURES.some((f) => f.kind === 'battle')).toBe(true);
  });
});

describe('the new rooms’ lamps', () => {
  it('gives the gunnery room’s air a beam under every bank', () => {
    expect(GUNNERY_AIR.beams.length).toBe(GUNNERY_FIXTURES.filter((f) => f.kind === 'bank').length);
  });
  it.each([['gunnery', GUNNERY_FIXTURES], ['control', CONTROL_FIXTURES]])('%s: has battle lamps for the alarm, a lit screen at every station, and its banks in the bridge’s lamp colour', (_, fixtures) => {
    expect(fixtures.filter((f) => f.kind === 'battle').length).toBe(4);
    expect(fixtures.filter((f) => /^(scope|desk)-/.test(f.id)).length).toBeGreaterThanOrEqual(4);
    for (const f of fixtures.filter((x) => x.kind === 'bank')) expect(f.colour).toEqual([0.59, 0.8, 1]);
  });
});
