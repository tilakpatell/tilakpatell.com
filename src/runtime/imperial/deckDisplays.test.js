import { afterEach, describe, expect, it } from 'vitest';

afterEach(() => setShip(null));
import { createShip, damage } from '../../lib/capital/orders';
import { BOARDS, boardOf } from './deckDisplays';
import { readout, setShip, shipNow } from './shipState';
import { read } from '../../lib/capital/reading';
import { KINDS } from '../../lib/capital/batteries';
import { createSectionHealth, sectionsOf } from '../../lib/capital/sections';
import { partsOf } from '../../lib/combat/shipParts';
import { BRIDGE_CREW, BRIDGE_FIXTURES, REPEATER } from './bridge';
import { TOUR_DECK } from './deckStations';

describe('the consoles’ boards', () => {
  const whole = readout(createShip({ length: 1600 }));
  it('prints the ship’s systems, batteries, bay and helm, one board each', () => {
    expect(BOARDS).toEqual(['helm', 'systems', 'batteries', 'bay']);
    expect(boardOf('systems', whole).bars.map((b) => b.label)).toEqual(['SHIELDS', 'BRIDGE', 'ENGINES', 'HANGAR', 'SENSORS', 'TRACTOR']);
    expect(boardOf('systems', whole).bars.every((b) => b.share === 1 && b.state === 'ok')).toBe(true);
    expect(boardOf('batteries', whole).lines[0]).toBe('12 OF 12 READY');
    expect(boardOf('bay', whole).lines).toEqual(['BAY DOCKED', '1 OF 1 ABOARD']);
    expect(boardOf('helm', whole).dial).toEqual({ yaw: 0, pitch: 0, throttle: 0 });
    expect(boardOf('helm', whole).lines[1]).toBe('HOLDING STATION');
  });
  it('shows a hit: the system’s bar falls, a knocked-out one reads out, and the board turns red', () => {
    const hurt = readout(damage(damage(createShip({ length: 1600 }), 'engines', 70), 'sensors', 100));
    const board = boardOf('systems', hurt);
    expect(board.bars.find((b) => b.label === 'ENGINES')).toMatchObject({ state: 'low' });
    expect(board.bars.find((b) => b.label === 'SENSORS')).toMatchObject({ share: 0, state: 'out' });
    expect(board.lines[0]).toBe('BATTLE STATIONS');
    expect(board.tone).not.toBe(boardOf('systems', whole).tone);
  });
  it('never prints more battery rows than the board holds', () => {
    expect(boardOf('batteries', whole).bars.length).toBeLessThanOrEqual(12);
  });
});

// One reading (#3001, ruling 7800605465): every board prints src/lib/capital/reading.js's numbers and
// works none out of its own.
describe('the boards print the one reading', () => {
  const ship = () => createShip({ length: 1600 });
  it('is the reading itself: what the fight’s screen reads of the same ship', () => {
    const s = ship();
    const r = readout(s);
    const theirs = read({ ship: s, hull: createSectionHealth(sectionsOf(partsOf('destroyer'))), sections: sectionsOf(partsOf('destroyer')).hull.map((h) => h.id) });
    expect(r).toEqual(theirs);
  });
  it('draws a battery’s heat against its own kind’s most, and takes its state as the reading gives it', () => {
    const s = ship();
    const b = Object.values(s.batteries)[0];
    b.heat = 0.8 * KINDS[b.kind].heatMax;
    const r = readout(s);
    const bar = boardOf('batteries', r).bars[0];
    expect(bar.share).toBeCloseTo(0.8, 6);
    expect(r.batteries[0].state).toBe('hot');
    expect(bar.state).toBe('hot');
    b.heat = 0.72 * KINDS[b.kind].heatMax;
    expect(boardOf('batteries', readout(s)).bars[0].state).toBe('ok');
  });
  it('prints the hull as her sections together, not the systems', () => {
    const s = damage(ship(), 'engines', 60);
    const hull = createSectionHealth(sectionsOf(partsOf('destroyer')));
    const ids = sectionsOf(partsOf('destroyer')).hull.map((h) => h.id);
    hull.hurt(ids[0], 0.5);
    setShip(s, { hull, sections: ids });
    const r = readout(shipNow());
    expect(r.ship.hull.max).toBe(ids.length);
    expect(boardOf('systems', r).lines[1]).toBe(`HULL ${String(Math.round(((ids.length - 0.5) / ids.length) * 100)).padStart(3, ' ')}`);
    // the decks' own whole ship: every section whole
    setShip(null);
    expect(boardOf('systems', readout(shipNow())).lines[1]).toBe('HULL 100');
  });
  it('counts the guns bearing on a target held, and the guns ready with none', () => {
    const r = readout(ship());
    const fit = r.batteries.filter((b) => b.state !== 'out' && b.state !== 'locked').length;
    expect(boardOf('batteries', r).lines[0]).toBe(`${fit} OF ${r.batteries.length} READY`);
    const held = { ...r, batteries: r.batteries.map((b, i) => ({ ...b, offArc: i < 5 ? -0.1 : 0.2 })) };
    expect(boardOf('batteries', held).lines[0]).toBe(`5 OF ${r.batteries.length} BEARING`);
  });
  it('steers the helm’s dial and throttle by what was ordered, and names the last order', () => {
    const s = ship();
    s.course = { yaw: 0.5, pitch: -0.25, throttle: 0.6 };
    s.last = { type: 'course', by: 'player' };
    const board = boardOf('helm', readout(s));
    expect(board.dial.yaw).toBeCloseTo(0.5, 6);
    expect(board.dial.pitch).toBeCloseTo(-0.25, 6);
    expect(board.bars[0].share).toBeCloseTo(0.6, 6);
    expect(board.lines[1]).toBe('LAST ORDER COURSE');
  });
  it('reads the bay by its complement', () => {
    const r = readout(ship());
    expect(boardOf('bay', r).bars[0].share).toBe(r.bay.ready / r.bay.complement);
  });
});

describe('the bridge’s repeater', () => {
  it('stands at the head of the command walk, in reach of whoever commands, in no one’s place', () => {
    const { command } = TOUR_DECK.stations;
    const from = Math.hypot(REPEATER.x - command.x, REPEATER.z - command.z);
    expect(from).toBeGreaterThan(1.2);
    expect(from).toBeLessThan(3);
    // forward of the commander, so it is read with the glass beyond it
    expect(REPEATER.z).toBeLessThan(command.z);
    for (const post of BRIDGE_CREW) expect(Math.hypot(REPEATER.x - post.at[0], REPEATER.z - post.at[1]), post.id).toBeGreaterThan(0.9);
    // its boards under a standing eye, its light a fitting like any other
    expect(REPEATER.top).toBeLessThan(1.5);
    expect(BRIDGE_FIXTURES.some((f) => f.id === 'repeater' && f.power > 0)).toBe(true);
  });
});
