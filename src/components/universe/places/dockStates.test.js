import { describe, expect, it } from 'vitest';
import { DOCK_PHASES, LIFT, SEAL, VENT, bayAt, boarding, docking, dockStep, launching, liftGoes, liftLamps, liftTime, onMap, takesBack, venting, walkable } from './dockStates';

const station = { id: 'E:1,0:w10003', name: 'Dykry Dock', size: 'middle' };
// a run of events from the start, each { type, now }
const run = (events, s = docking(station, 0)) => events.reduce((x, [type, now]) => dockStep(x, { type, now }), s);

describe('the dock’s states', () => {
  it('starts running in, the stick still free, nothing ready', () => {
    const s = docking(station, 10);
    expect(s).toEqual({ phase: 'runIn', station, since: 10, field: false, ready: false, failed: false });
    expect(DOCK_PHASES).toEqual(['runIn', 'seal', 'lift', 'inside', 'rise', 'vent', 'launch', 'page']);
    expect(takesBack(s)).toBe(true);
    expect(onMap(s)).toBe(true);
    expect(walkable(s)).toBe(false);
  });

  it('goes the whole way: in, down, inside, up, out', () => {
    let s = docking(station, 0);
    s = dockStep(s, { type: 'field', now: 1 });
    expect(takesBack(s)).toBe(false);
    s = dockStep(s, { type: 'arrived', now: 2 });
    expect(s.phase).toBe('lift');
    expect(onMap(s)).toBe(false);
    s = dockStep(s, { type: 'ready', now: 3 });
    s = dockStep(s, { type: 'tick', now: 4.9 });
    expect(s.phase).toBe('lift'); // a middle station's lift takes 3 s
    s = dockStep(s, { type: 'tick', now: 5 });
    expect(s.phase).toBe('inside');
    expect(walkable(s)).toBe(true);
    s = dockStep(s, { type: 'board', now: 60 });
    expect(s.phase).toBe('rise');
    expect(s.failed).toBe(false);
    s = dockStep(s, { type: 'tick', now: 62.9 });
    expect(s.phase).toBe('rise');
    s = dockStep(s, { type: 'tick', now: 63 });
    expect(s.phase).toBe('launch');
    expect(onMap(s)).toBe(true);
    expect(dockStep(s, { type: 'tick', now: 64 })).toBe(s);
    expect(dockStep(s, { type: 'clear', now: 65 })).toBe(null);
  });

  it('lets the stick take the ship back until the field, not after', () => {
    expect(run([['stick', 0.5]])).toBe(null);
    const past = run([['field', 0.5]]);
    expect(dockStep(past, { type: 'stick', now: 0.6 })).toBe(past);
    expect(dockStep(past, { type: 'field', now: 0.7 })).toBe(past);
  });

  it('takes as long as the station is big, middle’s for anything else', () => {
    expect([liftTime('small'), liftTime('middle'), liftTime('big')]).toEqual([2, 3, 4]);
    for (const size of [undefined, null, 'huge', 7]) expect(liftTime(size)).toBe(3);
    for (const size of ['small', 'middle', 'big']) {
      const down = run([['arrived', 1], ['ready', 1]], docking({ ...station, size }, 0));
      expect(dockStep(down, { type: 'tick', now: 1 + LIFT[size] - 0.01 }).phase).toBe('lift');
      expect(dockStep(down, { type: 'tick', now: 1 + LIFT[size] }).phase).toBe('inside');
    }
  });

  it('holds the lift until the inside is ready, and keeps a ready that came early', () => {
    const held = run([['arrived', 0], ['tick', 10]]);
    expect(held.phase).toBe('lift');
    expect(dockStep(held, { type: 'ready', now: 11 }).phase).toBe('lift');
    expect(run([['ready', 11], ['tick', 11]], held).phase).toBe('inside');
    // built while the ship was still running in
    expect(run([['ready', 0.2], ['arrived', 1], ['tick', 4]]).phase).toBe('inside');
  });

  it('gives up a lift held too long, or a build that failed, and goes back up', () => {
    const held = run([['arrived', 0]]);
    expect(dockStep(held, { type: 'tick', now: 3 + LIFT.hold - 0.01 }).phase).toBe('lift');
    const gave = dockStep(held, { type: 'tick', now: 3 + LIFT.hold });
    expect(gave).toMatchObject({ phase: 'rise', failed: true, since: 3 + LIFT.hold });
    expect(dockStep(held, { type: 'fail', now: 1 })).toMatchObject({ phase: 'rise', failed: true });
    // a build that failed before the bay: nothing to take down
    expect(run([['fail', 0.5]])).toBe(null);
  });

  it('leaves by the menu as by boarding', () => {
    const inside = run([['ready', 0], ['arrived', 1], ['tick', 4]]);
    expect(dockStep(inside, { type: 'leave', now: 9 })).toMatchObject({ phase: 'rise', since: 9, failed: false });
  });

  it('ends at once on abort, whatever the phase', () => {
    const states = [run([]), run([['arrived', 1]]), run([['ready', 0], ['arrived', 1], ['tick', 4]]), run([['ready', 0], ['arrived', 1], ['tick', 4], ['board', 5]])];
    states.push(dockStep(states[3], { type: 'tick', now: 9 }), dockStep(states[2], { type: 'page', now: 6 }));
    // (and a home station's bay shut on the ship, and being let out)
    const home = { ...station, type: 'home' };
    states.splice(1, 0, run([['arrived', 1]], docking(home, 0)));
    states.splice(5, 0, venting(home, 7));
    expect(states.map((s) => s.phase)).toEqual(DOCK_PHASES);
    for (const s of states) expect(dockStep(s, { type: 'abort', now: 20 })).toBe(null);
  });

  it('gives back the same state for what a phase has no way out by', () => {
    const inside = run([['ready', 0], ['arrived', 1], ['tick', 4]]);
    for (const type of ['stick', 'field', 'arrived', 'ready', 'tick', 'clear', 'fail', 'what']) expect(dockStep(inside, { type, now: 9 })).toBe(inside);
    expect(dockStep(null, { type: 'tick', now: 1 })).toBe(null);
    expect(dockStep(inside, null)).toBe(inside);
  });

  it('counts its lamps down, then sends one round while held', () => {
    const down = run([['arrived', 0]]);
    expect(liftLamps(down, 0)).toEqual({ of: 8, lit: 8, round: null });
    expect(liftLamps(down, 1.5)).toEqual({ of: 8, lit: 4, round: null });
    expect(liftLamps(down, 2.999).lit).toBe(1);
    expect(liftLamps(down, 3)).toEqual({ of: 8, lit: 0, round: 0 });
    expect(liftLamps(down, 3 + 1 / 6 + 1e-9).round).toBe(1);
    expect(liftLamps(down, 3 + 8 / 6 + 1e-9).round).toBe(0); // all the way round
    const lit = [];
    for (let t = 0; t < 3; t += 0.05) lit.push(liftLamps(down, t).lit);
    expect(lit.every((n, i) => i === 0 || n <= lit[i - 1])).toBe(true);
    // the rise counts down too; nothing else has lamps
    const up = run([['ready', 0], ['arrived', 1], ['tick', 4], ['board', 5]]);
    expect(liftLamps(up, 5)).toEqual({ of: 8, lit: 8, round: null });
    expect(liftLamps(run([]), 1)).toBe(null);
    expect(liftLamps(null, 1)).toBe(null);
  });

  it('goes into a home station’s page from the run in past the field, or from inside, and holds there', () => {
    expect(run([['page', 0.5]]).phase).toBe('runIn'); // (before the field: the stick still has it)
    const straight = run([['field', 1], ['page', 1.2]]);
    expect(straight).toMatchObject({ phase: 'page', since: 1.2 });
    const walked = run([['field', 1], ['ready', 1.5], ['arrived', 2], ['tick', 5.5], ['page', 9]]);
    expect(walked).toMatchObject({ phase: 'page', since: 9 });
    for (const type of ['tick', 'board', 'leave', 'clear', 'arrived']) expect(dockStep(walked, { type, now: 10 })).toBe(walked);
    expect(dockStep(walked, { type: 'abort', now: 10 })).toBeNull();
  });

  it('starts a launch out of the bay for a ship come back from its page, flying once clear', () => {
    const s = launching(station, 4);
    expect(s).toEqual({ phase: 'launch', station, since: 4, field: true, ready: true, failed: false });
    expect(onMap(s)).toBe(true);
    expect(takesBack(s)).toBe(false);
    expect(dockStep(s, { type: 'clear', now: 6 })).toBeNull();
  });

  it('shuts a home station’s bay on the ship and fills it before the lift, and lets it out and opens it before the launch', () => {
    const home = { ...station, type: 'home' };
    let s = docking(home, 0);
    s = dockStep(s, { type: 'arrived', now: 2 });
    expect(s.phase).toBe('seal');
    expect(onMap(s)).toBe(true); // (filmed outside, in the map)
    expect(bayAt(s, 2)).toEqual({ shut: 0, air: 0, hoist: 0, stage: 'shutting', alarm: true });
    s = dockStep(s, { type: 'ready', now: 3 });
    expect(s.ready).toBe(true);
    expect(dockStep(s, { type: 'tick', now: 2 + SEAL.time - 0.01 }).phase).toBe('seal');
    const mid = bayAt(s, 2 + (SEAL.shut[0] + SEAL.shut[1]) / 2);
    expect(mid.shut).toBeCloseTo(0.5, 6);
    expect(bayAt(s, 2 + SEAL.shut[1] + 0.01).stage).toBe('pressurising');
    // (its air in, and only then the deck under the ship takes it up, gathering way to the cut to the lift's shaft)
    expect(bayAt(s, 2 + SEAL.air[1] + 0.01)).toEqual({ shut: 1, air: 1, hoist: 0, stage: 'pressurised', alarm: false });
    expect(SEAL.hoist[0]).toBeGreaterThanOrEqual(SEAL.air[1]);
    expect(SEAL.hoist[1]).toBe(SEAL.time); // (still going up as it cuts)
    const half = bayAt(s, 2 + (SEAL.hoist[0] + SEAL.hoist[1]) / 2).hoist;
    expect(half).toBeCloseTo(0.25, 6);
    expect(bayAt(s, 2 + SEAL.time).hoist).toBeCloseTo(1, 9);
    for (let t = SEAL.hoist[0], was = 0; t <= SEAL.time; t += 0.05) {
      const h = bayAt(s, 2 + t).hoist;
      expect(h).toBeGreaterThanOrEqual(was); // (never back down on the way up)
      was = h;
    }
    s = dockStep(s, { type: 'tick', now: 2 + SEAL.time + 1e-3 });
    expect(s.phase).toBe('lift');
    expect(liftGoes(s)).toBe('up'); // (a home bay hangs under its station)
    s = dockStep(dockStep(s, { type: 'tick', now: 10 }), { type: 'board', now: 20 }); // (the lift's three seconds, from the seal's end)
    expect(liftGoes(s)).toBe('down');
    s = dockStep(s, { type: 'tick', now: 23 });
    expect(s.phase).toBe('vent');
    expect(onMap(s)).toBe(true);
    // (back down onto the bay's floor first, the doors still shut; down before the boost could take it out
    // between them)
    expect(bayAt(s, 23)).toEqual({ shut: 1, air: 1, hoist: 1, stage: 'venting', alarm: true });
    expect(bayAt(s, 23 + VENT.lower[1] + 1e-6)).toMatchObject({ shut: 1, hoist: 0 });
    expect(VENT.lower[1]).toBeLessThan(VENT.burst);
    expect(bayAt(s, 23 + VENT.air[1]).stage).toBe('opening');
    expect(bayAt(s, 23 + VENT.time - 0.05)).toEqual({ shut: 0, air: 0, hoist: 0, stage: 'open', alarm: false });
    expect(dockStep(s, { type: 'tick', now: 23 + VENT.time - 0.01 }).phase).toBe('vent');
    s = dockStep(s, { type: 'tick', now: 23 + VENT.time + 1e-3 });
    expect(s.phase).toBe('launch');
    expect(bayAt(s, 30)).toBeNull();
    // (a build that fails while it's shut: the doors opened again, and out)
    const failed = run([['arrived', 1], ['fail', 2]], docking(home, 0));
    expect(failed).toMatchObject({ phase: 'vent', failed: true, from: 0 });
    expect(bayAt(failed, 2).hoist).toBe(0); // (it never left the floor: nothing to come down)
    // (one that fails with the ship already on its way up: let down from where it had got to, not dropped
    // to the floor in a frame and not taken to the top first)
    const at = 1 + (SEAL.hoist[0] + SEAL.hoist[1]) / 2;
    const high = run([['arrived', 1], ['fail', at]], docking(home, 0));
    const was = bayAt(run([['arrived', 1]], docking(home, 0)), at).hoist;
    expect(was).toBeGreaterThan(0.2);
    expect(high.from).toBeCloseTo(was, 9);
    expect(bayAt(high, at).hoist).toBeCloseTo(was, 9);
    expect(bayAt(high, at + 1 / 60).hoist).toBeGreaterThan(was * 0.99); // (no drop in its first frame)
    for (let t = 0, last = was; t <= VENT.lower[1]; t += 0.05) {
      const h = bayAt(high, at + t).hoist;
      expect(h).toBeLessThanOrEqual(last + 1e-12);
      last = h;
    }
    expect(bayAt(high, at + VENT.lower[1] + 1e-6).hoist).toBe(0);
    // (back from its page: the air let out, then the launch)
    const back = venting(home, 4);
    expect(back).toEqual({ phase: 'vent', station: home, since: 4, field: true, ready: true, failed: false, from: 0 });
    expect(bayAt(back, 4).hoist).toBe(0);
    expect(dockStep(back, { type: 'tick', now: 4 + VENT.time + 1e-3 }).phase).toBe('launch');
    // (a trader's bay has no doors: none of it)
    expect(run([['arrived', 1]]).phase).toBe('lift');
    expect(liftGoes(run([['arrived', 1]]))).toBe('down'); // (and its lift goes down from its bay, back up to it)
    expect(liftGoes(run([['arrived', 1], ['ready', 2], ['tick', 9], ['leave', 12]]))).toBe('up');
    expect(liftGoes(docking(home, 0))).toBeNull();
  });
});

describe('your own ship’s decks', () => {
  const ship = { id: 'aboard:destroyer', type: 'ship', size: 'small' };
  it('start at the turbolift, with no run in to take back', () => {
    const s = boarding(ship, 10);
    expect(s).toMatchObject({ phase: 'lift', station: ship, since: 10, ready: false, failed: false });
    expect(takesBack(s)).toBe(false);
    expect(onMap(s)).toBe(false);
    expect(liftGoes(s)).toBe('down');
  });
  it('hold the lift until the decks are made, then walk', () => {
    let s = boarding(ship, 0);
    s = dockStep(s, { type: 'tick', now: liftTime('small') + 1 });
    expect(s.phase).toBe('lift');
    s = dockStep(s, { type: 'ready', now: liftTime('small') + 1 });
    s = dockStep(s, { type: 'tick', now: liftTime('small') + 1.1 });
    expect(s.phase).toBe('inside');
    expect(walkable(s)).toBe(true);
  });
  it('end flying once the turbolift is back up: no vent, no launch', () => {
    let s = { ...boarding(ship, 0), phase: 'inside', ready: true };
    s = dockStep(s, { type: 'board', now: 20 });
    expect(s.phase).toBe('rise');
    expect(liftGoes(s)).toBe('up');
    expect(dockStep(s, { type: 'tick', now: 20 + liftTime('small') - 0.1 })?.phase).toBe('rise');
    expect(dockStep(s, { type: 'tick', now: 20 + liftTime('small') })).toBeNull();
  });
  it('go back up when the decks cannot be made', () => {
    let s = boarding(ship, 0);
    s = dockStep(s, { type: 'fail', now: 1 });
    expect(s).toMatchObject({ phase: 'rise', failed: true });
    expect(dockStep(s, { type: 'tick', now: 1 + liftTime('small') })).toBeNull();
  });
});
