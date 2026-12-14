import { describe, expect, it } from 'vitest';
import { HELM, SHIP_AS, SHIP_AT, SHIP_PX, berthFor, berthsOf, helmCan, helmFrom, helmMoving, helmStep, helmTo, shipLength, steerHeading } from './helm';

const run = (helm, input, seconds, dt = 1 / 60) => {
  let h = helm;
  for (let t = 0; t < seconds; t += dt) h = helmStep(h, { dt, range: 1000, ...input });
  return h;
};
const ship = { x: 10, y: 5, z: -20, heading: 0, speed: 3 };

describe('the ship’s size on the chart', () => {
  it('is a piece on the board where the map opens at a place: bigger than a station, not three of them, on a stage of any size', () => {
    // (a station is about 25 across, scale.js)
    expect(SHIP_AS).toBeGreaterThan(25);
    expect(SHIP_AS).toBeLessThan(75);
    expect(shipLength(SHIP_AT, 400)).toBeCloseTo((SHIP_AS / SHIP_AT) * 400);
    expect(shipLength(SHIP_AT, 300)).toBeCloseTo((SHIP_AS / SHIP_AT) * 300);
    expect(shipLength(SHIP_AT, 200)).toBeCloseTo((SHIP_AS / SHIP_AT) * 200);
  });
  it('goes by the map’s scale, gently: sixteen times as far out, half as long', () => {
    expect(shipLength(SHIP_AT * 16, 400)).toBeCloseTo(shipLength(SHIP_AT, 400) / 2);
    expect(shipLength(SHIP_AT / 4, 300)).toBeCloseTo(shipLength(SHIP_AT, 300) * Math.SQRT2);
    // (so it's still a ship to see when the chart shows a whole system, where the map's own scale had it a speck)
    expect(shipLength(1000, 400)).toBeGreaterThan(50);
    // (and beside a station close in it's the smaller: the station grows as the map does)
    expect(shipLength(40, 400)).toBeLessThan((25 / 40) * 400 * 0.6);
  });
  it('is never bigger than the stage has room for, nor a speck: a marker far out', () => {
    expect(shipLength(1, 400)).toBe(SHIP_PX.max);
    expect(shipLength(20000, 400)).toBe(SHIP_PX.min);
    expect(shipLength(4.8e7, 400)).toBe(SHIP_PX.min);
    expect(shipLength(0, 400)).toBe(SHIP_PX.max);
  });
  it('never grows as the chart pulls out', () => {
    const sizes = [20, 40, 90, 150, 300, 1000, 8000, 250000, 2e6].map((r) => shipLength(r, 400));
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeLessThanOrEqual(sizes[i - 1]);
  });
});

describe('steering by the keys', () => {
  it('up is away from the eye, right is across the page', () => {
    expect(steerHeading({ up: true })).toBeCloseTo(0); // −z
    expect(Math.abs(steerHeading({ down: true }))).toBeCloseTo(Math.PI); // +z
    expect(steerHeading({ right: true })).toBeCloseTo(-Math.PI / 2); // +x
    expect(steerHeading({ left: true })).toBeCloseTo(Math.PI / 2); // −x
    expect(steerHeading({})).toBeNull();
    expect(steerHeading({ left: true, right: true })).toBeNull();
  });
  it('follows the chart as it is turned', () => {
    // (turned a quarter: what was across the page is now up it)
    const h = steerHeading({ up: true }, Math.PI / 2);
    expect(-Math.sin(h)).toBeCloseTo(-1);
    expect(-Math.cos(h)).toBeCloseTo(0);
  });
});

describe('the helm', () => {
  it('starts at rest where the ship is', () => {
    expect(helmFrom(ship)).toEqual({ x: 10, y: 5, z: -20, heading: 0, speed: 0, bank: 0, goal: null, idle: 0 });
    expect(helmMoving(helmFrom(ship))).toBe(false);
  });
  it('goes the way it is steered, at the chart’s pace, and no faster', () => {
    const h = run(helmFrom(ship), { want: 0 }, 2);
    expect(h.x).toBeCloseTo(10);
    expect(h.z).toBeLessThan(-20 - 1000);
    expect(h.speed).toBeCloseTo(HELM.speed * 1000);
    expect(h.y).toBe(5);
    expect(h.idle).toBe(0);
  });
  it('moves as far across the page whatever the zoom', () => {
    const near = helmStep(run(helmFrom(ship), { want: 0, range: 300 }, 1), { want: 0, dt: 0.1, range: 300 });
    const far = helmStep(run(helmFrom(ship), { want: 0, range: 3e6 }, 1), { want: 0, dt: 0.1, range: 3e6 });
    expect(near.speed / 300).toBeCloseTo(far.speed / 3e6);
  });
  it('comes round onto a new heading, leaning into the turn, then levels', () => {
    const going = run(helmFrom(ship), { want: 0 }, 1);
    const turning = run(going, { want: Math.PI / 2 }, 0.08);
    expect(turning.heading).toBeGreaterThan(0);
    expect(turning.heading).toBeLessThan(Math.PI / 2);
    expect(turning.bank).toBeLessThan(0); // (to port: port side down)
    const settled = run(turning, { want: Math.PI / 2 }, 2);
    expect(settled.heading).toBeCloseTo(Math.PI / 2);
    expect(settled.bank).toBeCloseTo(0);
  });
  it('comes to rest when let go, and counts how long it has been still', () => {
    const going = run(helmFrom(ship), { want: 0 }, 1);
    const stopped = run(going, {}, 1);
    expect(stopped.speed).toBe(0);
    expect(helmMoving(stopped)).toBe(false);
    expect(stopped.idle).toBeGreaterThan(HELM.settle);
  });
  it('flies itself to a point it is sent to, and stops on it', () => {
    const sent = helmTo(helmFrom(ship), [600, 400]);
    expect(helmMoving(sent)).toBe(true);
    const there = run(sent, {}, 6);
    expect(there.x).toBeCloseTo(600);
    expect(there.z).toBeCloseTo(400);
    expect(there.speed).toBe(0);
    expect(there.goal).toBeNull();
  });
  it('never passes the point it was sent to', () => {
    let h = helmTo(helmFrom({ x: 0, z: 0, heading: 0 }), [0, -50]);
    for (let i = 0; i < 600; i++) {
      h = helmStep(h, { dt: 1 / 30, range: 1000 });
      expect(h.z).toBeGreaterThanOrEqual(-50 - 1e-9);
    }
  });
  it('the keys call off a point it was sent to', () => {
    const sent = helmTo(helmFrom(ship), [600, 400]);
    expect(helmStep(sent, { want: 0, dt: 0.016, range: 1000 }).goal).toBeNull();
  });
  it('stops at a fence', () => {
    const h = run(helmFrom({ x: 0, z: 0, heading: 0 }), { want: 0, fence: (x, z) => z > -100 }, 3);
    expect(h.z).toBeGreaterThan(-100);
    expect(h.speed).toBe(0);
  });
  it('leaves a helm as it is for no time or no range', () => {
    const h = helmFrom(ship);
    expect(helmStep(h, { want: 0, dt: 0, range: 1000 })).toBe(h);
    expect(helmStep(h, { want: 0, dt: 0.1, range: 0 })).toBe(h);
    expect(helmTo(h, [NaN, 0])).toBe(h);
  });
});

describe('who may drive', () => {
  it('a ship flying free can', () => {
    expect(helmCan({ ship })).toBeNull();
    expect(helmCan({ ship, going: { id: 'home', drive: 'super' } })).toBeNull();
  });
  it('none without a ship, on foot, down, mid-jump or jammed', () => {
    expect(helmCan(null)).toBe('none');
    expect(helmCan({ ship: null })).toBe('none');
    expect(helmCan({ ship, foot: true })).toBe('foot');
    expect(helmCan({ ship, crashed: true })).toBe('down');
    expect(helmCan({ ship, going: { id: 'home', drive: 'hyper' } })).toBe('jumping');
    expect(helmCan({ ship, interdicted: true })).toBe('jammed');
  });
});

describe('stopping beside a place', () => {
  const places = [
    { id: 'far', at: [5000, 0, 0], reach: 50 },
    { id: 'near', at: [100, 900, 0], reach: 60 },
    { id: 'nearer', at: [0, 0, 80], reach: 50 },
  ];
  it('is the nearest place whose edge is within reach on the plane, whatever its height', () => {
    expect(berthFor({ x: 0, z: 0 }, places, 45)).toBe('nearer');
    expect(berthFor({ x: 90, z: 0 }, places, 45)).toBe('near');
  });
  it('is none out in the open', () => {
    expect(berthFor({ x: 0, z: -2000 }, places, 45)).toBeNull();
    expect(berthFor({ x: 0, z: 0 }, [], 45)).toBeNull();
  });
  it('takes the chart’s generated places in the ship’s sector, but never a system, whose reach would take a stop beside its worlds', () => {
    const rows = [
      { id: 'E:1,0:3', place: 'system', at: [0, 0, 0], reach: 3000 },
      { id: 'E:1,0:3:2', place: 'planet', at: [400, 0, 0], reach: 40 },
      { id: 'E:1,0:3:2:0', place: 'moon', at: [430, 0, 0] },
      { id: 'E:1,0:w9', place: 'thing', at: [-900, 0, 0], reach: 120 },
      { id: 'E:9,0:1:0', place: 'planet', at: [1e7, 0, 0], reach: 40 },
      { at: [1, 0, 0], place: 'planet' },
    ];
    const sectorOf = (x) => (x > 1e6 ? 'far' : 'main');
    const berths = berthsOf(rows, 'main', sectorOf);
    expect(berths).toEqual([
      { id: 'E:1,0:3:2', at: [400, 0, 0], reach: 40 },
      { id: 'E:1,0:3:2:0', at: [430, 0, 0], reach: 0 },
      { id: 'E:1,0:w9', at: [-900, 0, 0], reach: 120 },
    ]);
    // (stopped by the planet, inside its star's reach: the planet)
    expect(berthFor({ x: 380, z: 0 }, berths, 45)).toBe('E:1,0:3:2');
    expect(berthsOf(null, 'main', sectorOf)).toEqual([]);
  });
});
