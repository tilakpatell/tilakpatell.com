import { describe, expect, it } from 'vitest';
import { LIFTS, ROOMS, SIZES, rideSeconds } from './shipPlan';
import { plan } from '../../lib/rooms/stream';
import { JOINS, arrive, crossing, layoutOf, toHull } from './shipWalk';
import { CAR, DECKS, DOORS, createCar, pick, placeAt } from './liftCar';

const ride = (car, dt = 0.05, ready = () => true) => {
  const seen = [];
  let seconds = 0;
  for (let i = 0; i < 20000 && car.phase !== 'docked'; i++) {
    const what = car.step(dt, ready(seconds));
    seconds += dt;
    if (what) seen.push([what, Math.round(seconds * 10) / 10]);
  }
  return { seen, seconds };
};

describe('the Destroyer’s lift car', () => {
  it('is the plan’s car: its floor, a stop a deck, a door a person passes', () => {
    expect([CAR.half * 2, CAR.half * 2]).toEqual([...SIZES.lift]);
    expect(DECKS.map((d) => d.deck)).toEqual(LIFTS.tower.stops.map((s) => s.deck));
    expect(CAR.door * 2).toBeGreaterThanOrEqual(SIZES.door.width);
    expect(CAR.height).toBeGreaterThan(SIZES.door.clear);
    for (const { room, deck } of DECKS) expect(ROOMS[room].deck).toBe(deck);
  });

  it.each(DOORS)('$id: the car’s door stands at the room’s own door, a lobby’s depth off, on its deck', (door) => {
    const room = toHull(door.a.room, [door.a.x, door.a.y, door.a.z]);
    const car = placeAt(door.deck).map((v, i) => v + [door.b.x, 0, door.b.z][i]);
    expect(car[1]).toBeCloseTo(room[1], 6);
    expect(car[0]).toBeCloseTo(room[0], 6);
    expect(car[2]).toBeGreaterThan(room[2]);
    expect(car[2] - room[2]).toBeLessThan(4);
  });

  it('takes the plan’s seconds for every ride, and starts and ends at its stops', () => {
    for (const a of DECKS) for (const b of DECKS) {
      if (a === b) continue;
      const car = createCar(a.deck);
      expect(car.at()).toEqual(placeAt(a.deck));
      expect(car.ride(b.deck)).toBe(true);
      expect(car.ride(a.deck)).toBe(false);
      const { seen, seconds } = ride(car);
      expect(seconds).toBeCloseTo(rideSeconds('tower', a.deck, b.deck), 0);
      expect(seen.map((s) => s[0])).toEqual(['left', 'arrived']);
      car.at().forEach((v, i) => expect(v).toBeCloseTo(placeAt(b.deck)[i], 6));
      expect(car.open()).toBe(1);
    }
  });

  it('runs square to the hull, never faster than the plan’s speed, and never jumps', () => {
    const car = createCar('command');
    car.ride('flight');
    let last = car.at(), top = 0;
    while (car.phase !== 'docked') {
      car.step(0.02);
      const now = car.at();
      const moved = now.map((v, i) => Math.abs(v - last[i]));
      // one axis at a time (a corner may fall inside a step)
      expect(moved.filter((m) => m > 1e-9).length).toBeLessThanOrEqual(2);
      top = Math.max(top, Math.hypot(...moved) / 0.02);
      expect(car.open()).toBeGreaterThanOrEqual(0);
      if (car.phase === 'riding') expect(car.open()).toBe(0);
      last = now;
    }
    expect(top).toBeLessThanOrEqual(LIFTS.tower.speed * 1.02);
    expect(top).toBeGreaterThan(LIFTS.tower.speed * 0.9);
  });

  it('makes its shortest ride, up to flight control, without a jump and at rest when the door opens', () => {
    const car = createCar('flight');
    car.ride('control');
    let last = car.at(), top = 0;
    while (car.phase !== 'docked') {
      const was = car.phase;
      car.step(0.02);
      const now = car.at();
      const step = Math.hypot(...now.map((v, i) => v - last[i]));
      top = Math.max(top, step / 0.02);
      // (from the first frame the door is opening: the frame that crosses into it still holds the ride's last hundredths)
      if (was === 'opening') expect(step).toBeLessThan(1e-3);
      last = now;
    }
    // (it may reach the car's speed, never pass it)
    expect(top).toBeLessThanOrEqual(LIFTS.tower.speed + 1e-6);
    expect(top).toBeGreaterThan(3);
    expect(car.at()[1] - placeAt('flight')[1]).toBeCloseTo(9.4);
  });

  it('keeps its door shut at a deck whose room is not built yet', () => {
    const car = createCar('command');
    car.ride('battery');
    const whole = rideSeconds('tower', 'command', 'battery');
    const { seconds } = ride(car, 0.05, (s) => s > whole + 6);
    expect(seconds).toBeGreaterThan(whole + 6);
    expect(seconds).toBeLessThan(whole + 8);
  });

  it('is walked into from a room’s aft door and out again, and is built with the deck it is bound for', () => {
    const doors = [...JOINS, DOORS.find((d) => d.deck === 'command')];
    const into = crossing('corridor', 0.3, 17.3, 0.03, doors);
    expect(into.to.room).toBe('lift');
    expect(arrive(into.to, into.from, 0.3)).toEqual({ room: 'lift', x: 0.3, z: -0.8, turn: 0 });
    expect(crossing('lift', 0.3, -CAR.reach, -0.03, doors).to.room).toBe('corridor');
    // (the car is not at the flight deck: the hangar's aft door stays a wall)
    expect(crossing('hangar', 0, 30.8, 0.03, doors)).toBe(null);
    const shut = () => false;
    const riding = plan(layoutOf([...JOINS, DOORS.find((d) => d.deck === 'flight')]), 'lift', shut, ['lift', 'corridor', 'bridge']);
    // (the car bound for the flight deck stands at its passage's aft door: the passage, and the hangar a door on)
    expect([...riding.build].sort()).toEqual(['flightway', 'hangar', 'lift']);
    // flight control's hatch: on its own deck, 9.4 m up in the hangar's frame
    const booth = [...JOINS, DOORS.find((d) => d.deck === 'control')];
    expect(crossing('control', 0, 36.9, 0.03, booth).to.room).toBe('lift');
    expect(crossing('hangar', 0, 30.8, 0.03, booth)).toBe(null);
    expect([...riding.free].sort()).toEqual(['bridge', 'corridor']);
    const docked = plan(layoutOf(doors), 'bridge', shut, ['bridge']);
    // (two doors from the bridge: the car, the training room off the passage's port hatch and the
    // holocomm chamber off its starboard one)
    expect([...docked.build].sort()).toEqual(['bridge', 'corridor', 'holocomm', 'lift', 'training']);
  });

  it('is called to a deck at once', () => {
    const car = createCar('command');
    car.call('flight');
    expect(car.deck).toBe('flight');
    expect(car.at()).toEqual(placeAt('flight'));
  });

  it('offers the row of its panel that is looked at, within an arm', () => {
    const eye = [0, 1.62, 0.25];
    const reach = -CAR.panel.x;
    const row = (i) => Math.atan2(CAR.panel.rows[i] - 1.62, reach);
    expect(pick(eye, Math.PI / 2, row(0))).toBe('command');
    expect(pick(eye, Math.PI / 2, row(2))).toBe('control');
    expect(pick(eye, Math.PI / 2, row(3))).toBe('flight');
    expect(pick(eye, Math.PI / 2, row(1))).toBe('battery');
    // every row is on the panel, and a hand's reach from the deck
    for (const y of CAR.panel.rows) expect(Math.abs(y - CAR.panel.mid)).toBeLessThan(CAR.panel.tall / 2 - CAR.panel.h / 2 + 1e-9);
    expect(pick(eye, -Math.PI / 2, 0)).toBe(null);
    expect(pick(eye, 0, 0)).toBe(null);
    expect(pick([0.9, 1.62, 0.25], Math.PI / 2, 0)).toBe(null);
    expect(pick(eye, Math.PI / 2, 0.5)).toBe(null);
  });
});
