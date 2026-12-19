import { afterEach, describe, expect, it } from 'vitest';
import { release } from '../../../lib/capital/flown';
import { createFight, KEEP } from './fight';
import { createWatch } from './watch';

afterEach(() => release('destroyer'));

const side = { ships: [{ kind: 'moncal', metres: 1200, name: 'Home One' }, { kind: 'corvette', metres: 150 }], fighters: [{ kind: 'xwing', metres: 13.4 }] };

describe('the fight the tour holds', () => {
  it('lays the enemy’s line once', () => {
    const fight = createFight(createWatch());
    fight.arm(side, { squadron: 2 });
    fight.arm(side);
    expect(fight.battle.foes.map((f) => f.kind)).toEqual(['moncal', 'corvette', 'xwing', 'xwing']);
    expect(fight.battle.foes[0].name).toBe('Home One');
  });

  it('chooses the target from the command station, and from nowhere else', () => {
    const w = createWatch();
    const fight = createFight(w);
    fight.arm(side, { squadron: 0 });
    w.spawn('gunnery');
    expect(fight.nextTarget()).toMatchObject({ ok: false, why: 'station' });
    w.spawn('command');
    expect(fight.nextTarget()).toMatchObject({ ok: true, foe: { kind: 'moncal' } });
    expect(w.ship().target).toBe('moncal-1');
    expect(fight.nextTarget().foe.kind).toBe('corvette');
    expect(fight.nextTarget().foe.kind).toBe('moncal');
  });

  it('fights the ship’s own batteries on that target as it is stepped, and hurts it', () => {
    const w = createWatch();
    const fight = createFight(w);
    fight.arm(side, { squadron: 0, range: 3000 });
    w.spawn('command');
    fight.nextTarget();
    const flag = fight.battle.foes[0];
    const whole = flag.shields + flag.hull;
    let hits = 0, bolts = 0;
    for (let t = 0; t < 30; t += 0.05) {
      w.step(0.05);
      fight.step(0.05);
      bolts = Math.max(bolts, fight.battle.bolts.length);
      hits += fight.drain().filter((e) => e.type === 'hit').length;
    }
    expect(bolts).toBeGreaterThan(2);
    expect(hits).toBeGreaterThan(3);
    expect(flag.shields + flag.hull).toBeLessThan(whole);
    expect(w.ship().last).toEqual({ type: 'fire', by: 'officer' });
  });

  it('keeps only the latest events when no view takes them', () => {
    const w = createWatch();
    const fight = createFight(w);
    fight.arm({ ships: [], fighters: [{ kind: 'xwing', metres: 13 }] }, { squadron: 6 });
    for (let t = 0; t < 120; t += 0.05) {
      w.step(0.05);
      fight.step(0.05);
    }
    expect(fight.drain().length).toBeLessThanOrEqual(KEEP);
  });

  it('keeps each battery’s bearing and heat where a sight can read them, the same objects every frame', () => {
    const w = createWatch();
    const fight = createFight(w);
    fight.arm(side, { squadron: 0, range: 3000 });
    w.spawn('command');
    fight.nextTarget();
    const row = fight.bearing['starboard-1'];
    for (let t = 0; t < 6; t += 0.05) {
      w.step(0.05);
      fight.step(0.05);
    }
    expect(fight.bearing['starboard-1']).toBe(row);
    expect(row.bears).toBe(true);
    expect(row.heat).toBeGreaterThan(0);
    expect(fight.bearing['port-1'].bears).toBe(false);
  });
});

describe('the Star Destroyer lost section by section', () => {
  it('wears down the hull section its unshielded hits land in, and breaks it once', async () => {
    const { MOUNTS } = await import('./damageRules');
    const { fromShip } = await import('./space');
    const { SECTION_HIT } = await import('./fight');
    const w = createWatch();
    const fight = createFight(w);
    w.holder.hurt('shields', 1000);
    const events = [];
    const hits = Math.ceil(1 / SECTION_HIT) + 5;
    for (let i = 0; i < hits; i++) {
      fight.battle.bolts.push({ kind: 'heavy', at: fromShip(w.pose, MOUNTS.engines.at), velocity: [0, 0, 1], by: 'foe', aim: 'engines', flown: 0 });
      fight.step(0.01);
      events.push(...fight.drain());
    }
    const breaks = events.filter((e) => e.type === 'section-break');
    expect(breaks).toHaveLength(1);
    expect(fight.hull.broken()).toEqual([breaks[0].id]);
    expect(breaks[0].at.length).toBeGreaterThan(0);
    // the engines stand aft: the break is the aft section's
    expect(breaks[0].id).toBe('section-aft');
  });

  it('takes nothing off the hull while the shields stand', async () => {
    const { MOUNTS } = await import('./damageRules');
    const { fromShip } = await import('./space');
    const w = createWatch();
    const fight = createFight(w);
    for (let i = 0; i < 10; i++) {
      fight.battle.bolts.push({ kind: 'heavy', at: fromShip(w.pose, MOUNTS.engines.at), velocity: [0, 0, 1], by: 'foe', aim: 'engines', flown: 0 });
      fight.step(0.01);
    }
    for (const s of fight.sections.hull) expect(fight.hull.health(s.id)).toBe(1);
  });
});

describe('the fight’s end', () => {
  const steps = (w, fight, n, dt = 0.05) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      w.step(dt);
      fight.step(dt);
      out.push(...fight.drain());
    }
    return out;
  };

  it('is quiet before a line is laid, and in its exchange once one is laid within range', () => {
    const w = createWatch();
    const fight = createFight(w);
    expect(fight.phase).toBe('quiet');
    expect(fight.end).toBe(null);
    fight.arm(side, { squadron: 0, range: 3000 });
    const events = steps(w, fight, 1);
    expect(fight.phase).toBe('exchange');
    expect(events).toContainEqual(expect.objectContaining({ type: 'phase', from: 'quiet', to: 'exchange' }));
  });

  it('is won once the enemy’s capitals are gone, and then nothing more is fired from the ship', () => {
    const w = createWatch();
    const fight = createFight(w);
    fight.arm(side, { squadron: 0, range: 3000 });
    w.spawn('command');
    fight.nextTarget();
    steps(w, fight, 4);
    fight.battle.foes = fight.battle.foes.filter((f) => f.small);
    const events = steps(w, fight, 1);
    expect(fight.end).toMatchObject({ how: 'won', why: 'broken' });
    expect(w.ship().end).toEqual(fight.end);
    expect(events.filter((e) => e.type === 'fight-end')).toHaveLength(1);
    fight.battle.bolts.length = 0;
    steps(w, fight, 40);
    expect(fight.battle.bolts.filter((b) => b.by === 'ship')).toHaveLength(0);
  });

  it('is lost with every system out, saying what went out and how the ship was lost', async () => {
    const { CORE } = await import('../../../lib/capital/systems');
    const w = createWatch();
    const fight = createFight(w);
    fight.arm(side, { squadron: 0, range: 3000 });
    steps(w, fight, 1);
    for (const id of Object.keys(CORE)) w.holder.hurt(id, 1000);
    const events = steps(w, fight, 1);
    expect(events.filter((e) => e.type === 'system-out').map((e) => e.system).sort()).toEqual(Object.keys(CORE).sort());
    const lost = events.find((e) => e.type === 'ship-lost');
    expect(lost).toMatchObject({ ship: 'flown', side: 'ours', kind: 'destroyer', metres: 1600, sections: [] });
    expect(lost.mass).toBeGreaterThan(10000);
    expect(lost.at).toHaveLength(3);
    expect(lost.velocity).toHaveLength(3);
    expect(fight.end).toMatchObject({ how: 'lost', why: 'systems' });
    expect(events.at(-1)).toMatchObject({ type: 'fight-end', how: 'lost' });
    expect(w.holder.give({ type: 'course', by: 'officer', yaw: 1 }, 1)).toEqual({ ok: false, why: 'lost' });
  });

  it('is lost once two hull sections have broken', () => {
    const w = createWatch();
    const fight = createFight(w);
    fight.arm(side, { squadron: 0, range: 3000 });
    fight.hull.hurt('section-fore', 1);
    fight.hull.hurt('section-aft', 1);
    const events = steps(w, fight, 1);
    expect(fight.end).toMatchObject({ how: 'lost', why: 'sections' });
    expect(events.find((e) => e.type === 'ship-lost').sections).toEqual(['section-fore', 'section-aft']);
  });

  it('says a system that comes back', () => {
    const w = createWatch();
    const fight = createFight(w);
    steps(w, fight, 1);
    w.holder.hurt('tractor', 1000);
    expect(steps(w, fight, 1)).toContainEqual(expect.objectContaining({ type: 'system-out', system: 'tractor' }));
    // (the crews bring it past BACK_AT in time)
    const back = steps(w, fight, 400, 0.1).filter((e) => e.type === 'system-back');
    expect(back.map((e) => e.system)).toContain('tractor');
  });
});

describe('a fight made again for the same ship', () => {
  it('begins a new engagement: the last one’s end is not this one’s', () => {
    const w = createWatch();
    createFight(w);
    w.holder.end({ how: 'won', why: 'struck', t: 1 });
    const fight = createFight(w);
    expect(fight.end).toBe(null);
    expect(w.ship().end).toBe(null);
  });
});

describe('the fight’s events, as the table has them', () => {
  it('gives every event whole: the common fields and its own, a weight from 0 to 1', async () => {
    const { missing } = await import('../../../lib/capital/events');
    const w = createWatch();
    const fight = createFight(w);
    fight.arm(side, { squadron: 3, range: 3000 });
    w.spawn('command');
    fight.nextTarget();
    const seen = new Set();
    for (let t = 0; t < 30; t += 0.05) {
      w.step(0.05);
      fight.step(0.05);
      for (const e of fight.drain()) {
        seen.add(e.type);
        expect(missing(e), `${e.type} ${JSON.stringify(Object.keys(e))}`).toEqual([]);
        expect(e.weight).toBeGreaterThanOrEqual(0);
        expect(e.weight).toBeLessThanOrEqual(1);
      }
    }
    expect(seen.has('hit') || seen.has('spent')).toBe(true);
  });

  it('says when a heavy attack begins and ends, which, and on what, and the launch it makes', async () => {
    const w = createWatch();
    const fight = createFight(w);
    fight.arm(side, { squadron: 0, range: 3000 });
    w.spawn('command');
    fight.nextTarget();
    const { readyAttack } = await import('./attackRules');
    expect(readyAttack(w, fight, 'squadrons', 'officer').ok).toBe(true);
    const events = [];
    for (let t = 0; t < 40; t += 0.1) {
      w.step(0.1);
      fight.step(0.1);
      events.push(...fight.drain());
    }
    const begin = events.find((e) => e.type === 'attack-begin');
    expect(begin).toMatchObject({ attack: 'squadrons', target: 'moncal-1' });
    // (a squadrons' launch lasts no time: it ends in the step it began)
    expect(begin.ends).toBe(begin.t);
    expect(events.find((e) => e.type === 'attack-end')).toMatchObject({ attack: 'squadrons', t: begin.t });
    expect(events.filter((e) => e.type === 'attack-begin')).toHaveLength(1);
    // the launch it made: which bay, how many, at whom
    const launch = events.find((e) => e.type === 'launch');
    expect(launch).toMatchObject({ ship: 'flown', side: 'ours', kind: 'tie', count: 6, to: 'moncal-1' });
    expect(launch.mouth.at).toHaveLength(3);
    expect(launch.mouth.axis).toHaveLength(3);
    expect(launch.fighters).toHaveLength(6);
  });

  it('gives every bolt the time it was fired and the muzzle it left, so a shot needs no event', () => {
    const w = createWatch();
    const fight = createFight(w);
    fight.arm(side, { squadron: 0, range: 3000 });
    w.spawn('command');
    fight.nextTarget();
    for (let t = 0; t < 6; t += 0.05) {
      w.step(0.05);
      fight.step(0.05);
    }
    expect(fight.battle.bolts.length).toBeGreaterThan(0);
    for (const b of fight.battle.bolts) {
      expect(typeof b.born).toBe('number');
      expect(b.muzzle).toHaveLength(3);
    }
  });
});

describe('the fight as a view of the place’s engagement', () => {
  it('steps the battle once a frame however many views tick it, on the frame’s own stamp', () => {
    const w = createWatch();
    const fight = createFight(w);
    fight.arm(side, { squadron: 0, range: 3000 });
    fight.tick(1000);
    const t0 = fight.battle.time;
    // (the bridge's glass and a battery's seat both open: two views, one frame)
    fight.tick(1050);
    fight.tick(1050);
    expect(fight.battle.time - t0).toBeCloseTo(0.05, 6);
    expect(fight.engagement.battle).toBe(fight.battle);
  });

  it('is a new engagement of its place when made again', () => {
    const w = createWatch();
    const a = createFight(w);
    const b = createFight(w);
    expect(b.engagement).not.toBe(a.engagement);
  });
});

describe('the fight gives the engagement’s reading', () => {
  it('reads this fight once, for every screen and the decks’ boards alike', () => {
    const w = createWatch();
    const fight = createFight(w);
    fight.arm(side, { squadron: 0, range: 3000 });
    w.spawn('command');
    fight.nextTarget();
    w.step(0.05);
    fight.step(0.05);
    const r = fight.reading();
    expect(r.engagement.phase).toBe(fight.phase);
    expect(r.engagement.objective).toEqual({ code: 'target', id: 'moncal-1' });
    expect(r.targets.map((t) => t.id)).toContain('moncal-1');
    expect(r.ship.sections.map((s) => s.id).sort()).toEqual(fight.sections.hull.map((s) => s.id).sort());
    expect(r.orders.map((o) => o.type).sort()).toEqual(['attack', 'course', 'target']);
  });
});

describe('the events’ second step, as the fight gives them', () => {
  it('gives a hit its normal and part, a kill its way, attitude, spin and where the blow came from, and the rest a seed', () => {
    const w = createWatch();
    const fight = createFight(w, { seed: 7 });
    fight.arm(side, { squadron: 3, range: 3000 });
    w.spawn('command');
    fight.nextTarget();
    const seen = {};
    for (let t = 0; t < 40; t += 0.05) {
      w.step(0.05);
      fight.step(0.05);
      for (const e of fight.drain()) (seen[e.type] ??= []).push(e);
    }
    const hit = seen.hit?.[0];
    expect(hit.normal).toHaveLength(3);
    expect(Math.hypot(...hit.normal)).toBeCloseTo(1, 6);
    expect('part' in hit).toBe(true);
    expect(hit.from).toHaveLength(3);
    for (const [type, list] of Object.entries(seen)) if (type !== 'hit' && type !== 'struck') for (const e of list) expect(Number.isInteger(e.seed), type).toBe(true);
  });

  it('gives a section’s break its ship, way, attitude, spin, the blow’s source and the guns that stood in it', async () => {
    const { MOUNTS } = await import('./damageRules');
    const { fromShip } = await import('./space');
    const w = createWatch();
    const fight = createFight(w, { seed: 7 });
    w.holder.hurt('shields', 1000);
    const events = [];
    for (let i = 0; i < 40; i++) {
      fight.battle.bolts.push({ kind: 'heavy', at: fromShip(w.pose, MOUNTS.engines.at), velocity: [0, 0, 1], by: 'foe', aim: 'engines', flown: 0, from: [0, 0, 5000] });
      fight.step(0.01);
      events.push(...fight.drain());
    }
    const brk = events.find((e) => e.type === 'section-break');
    expect(brk).toMatchObject({ ship: 'flown', id: 'section-aft', from: [0, 0, 5000] });
    expect(brk.velocity).toHaveLength(3);
    expect(brk.q).toHaveLength(4);
    expect(brk.spin).toHaveLength(3);
    expect(Array.isArray(brk.guns)).toBe(true);
    expect(Number.isInteger(brk.seed)).toBe(true);
    const struck = events.find((e) => e.type === 'struck' && !e.shield);
    expect(struck.part).toBe('engines');
    expect(Math.hypot(...struck.normal)).toBeCloseTo(1, 6);
  });

  it('gives the ship’s loss its attitude, spin, what is gone and how she goes', () => {
    const w = createWatch();
    const fight = createFight(w, { seed: 7 });
    fight.arm(side, { squadron: 0, range: 3000 });
    fight.hull.hurt('section-fore', 1);
    fight.hull.hurt('section-aft', 1);
    w.step(0.05);
    fight.step(0.05);
    const lost = fight.drain().find((e) => e.type === 'ship-lost');
    expect(lost.q).toHaveLength(4);
    expect(lost.spin).toHaveLength(3);
    expect(lost.gone).toEqual(expect.arrayContaining(['section-fore', 'section-aft']));
    expect(['split', 'burn']).toContain(lost.how);
    expect(Number.isInteger(lost.seed)).toBe(true);
  });
});
