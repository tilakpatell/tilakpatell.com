import { describe, expect, it } from 'vitest';
import { createDisposition, DISPOSITION, readDisposition } from './disposition';

const traits = { nerve: 0.5, sociability: 0.5, forgiving: 0.5 };
const shot = { kind: 'shot', by: 'player', witnessed: true };

describe('a person remembers encounters separately from immediate danger', () => {
  it('has a repeatable individual temperament without consuming another brain’s random stream', () => {
    expect(createDisposition({ seed: 17 }).traits).toEqual(createDisposition({ seed: 17 }).traits);
    expect(createDisposition({ seed: 17 }).traits).not.toEqual(createDisposition({ seed: 18 }).traits);
  });

  it('hears danger without knowing who caused it, and remembers only a witnessed culprit', () => {
    const a = createDisposition({ traits });
    a.notice({ kind: 'shot', by: 'player', witnessed: false });
    expect(a.view().stress).toBeGreaterThan(0);
    expect(a.view().grievance).toBe(0);
    a.notice({ kind: 'shot', by: null, witnessed: true });
    expect(a.view().grievance).toBe(0);
    a.notice(shot);
    expect(a.view().grievance).toBeGreaterThan(0.25);
    expect(a.view().mood).toBe('wary');
    expect(a.view().greets).toBe(false);
  });

  it('counts a continuous burst as one episode, even across the usual cooldown', () => {
    const a = createDisposition({ traits });
    a.notice(shot);
    const first = a.view().grievance;
    for (let i = 0; i < 100; i++) {
      a.step(0.2);
      a.notice(shot);
    }
    expect(a.view().grievance).toBeLessThanOrEqual(first);
    expect(a.view().memories).toHaveLength(1);
    a.step(DISPOSITION.quiet + 1);
    a.notice(shot);
    expect(a.view().grievance).toBeGreaterThan(first);
    expect(a.view().memories).toHaveLength(2);
  });

  it('lets escalation add only the stronger incident’s difference, without alternating-event farming', () => {
    const a = createDisposition({ traits });
    a.notice(shot);
    a.notice({ ...shot, kind: 'blast' });
    const serious = a.view().grievance;
    for (let i = 0; i < 30; i++) {
      a.notice(shot);
      a.notice({ ...shot, kind: 'blast' });
    }
    expect(a.view().grievance).toBe(serious);
    expect(a.view().memories).toHaveLength(1);
    expect(a.view().memories[0].kind).toBe('blast');
  });

  it('builds familiarity through spaced conversations, without erasing a grudge by pressing talk', () => {
    const a = createDisposition({ traits });
    expect(a.notice({ kind: 'greet' })).toBe(true);
    const familiar = a.view().familiarity;
    for (let i = 0; i < 100; i++) a.notice({ kind: 'greet' });
    expect(a.view().familiarity).toBe(familiar);
    a.step(DISPOSITION.friendlyEvery);
    a.notice({ kind: 'greet' });
    expect(a.view().mood).toBe('familiar');
    a.notice(shot);
    const grievance = a.view().grievance;
    a.notice({ kind: 'greet' });
    expect(a.view().grievance).toBe(grievance);
  });

  it('does not blame an unseen source for a stronger event in the same episode', () => {
    for (const before of [true, false]) {
      const a = createDisposition({ traits });
      if (before) a.notice({ kind: 'blast' });
      a.notice(shot);
      if (!before) a.notice({ kind: 'blast' });
      expect(a.view().memories).toEqual([{ kind: 'shot', by: 'player' }]);
      a.notice({ ...shot, kind: 'blast' });
      expect(a.view().memories).toEqual([{ kind: 'blast', by: 'player' }]);
    }
  });

  it('offers scalar feelings without copying the diary on each animation frame', () => {
    const a = createDisposition({ traits });
    a.notice(shot);
    const { memories, ...feeling } = a.view();
    expect(memories).toHaveLength(1);
    expect(a.view({ history: false })).toEqual(feeling);
  });

  it('recovers without overshooting and lets forgiving people recover sooner', () => {
    const forgiving = createDisposition({ traits: { ...traits, forgiving: 1 } });
    const stubborn = createDisposition({ traits: { ...traits, forgiving: 0 } });
    for (const a of [forgiving, stubborn]) a.notice(shot);
    forgiving.step(200);
    stubborn.step(200);
    expect(forgiving.view().grievance).toBeLessThan(stubborn.view().grievance);
    forgiving.step(100000);
    expect(forgiving.view()).toMatchObject({ stress: 0, grievance: 0, mood: 'calm', greets: true });
  });

  it('varies visible reaction timing within its bounds', () => {
    const calm = createDisposition({ traits: { nerve: 1, sociability: 1, forgiving: 1 } });
    const timid = createDisposition({ traits: { nerve: 0, sociability: 0, forgiving: 0 } });
    calm.notice(shot);
    timid.notice(shot);
    expect(timid.view().startle).toBeGreaterThan(calm.view().startle);
    expect(timid.view().recover).toBeGreaterThan(calm.view().recover);
    expect(calm.view().startle).toBeGreaterThanOrEqual(0.8);
    expect(timid.view().recover).toBeLessThanOrEqual(1.5);
  });

  it('keeps personal history on a return visit but leaves panic and task state behind', () => {
    const a = createDisposition({ seed: 7 });
    a.notice(shot);
    const b = createDisposition({ seed: 7, saved: a.save() });
    expect(b.view().grievance).toBe(a.view().grievance);
    expect(b.view().memories).toEqual(a.view().memories);
    expect(b.view().stress).toBe(0);
    expect(b.traits).toEqual(a.traits);
  });

  it('bounds memory and rejects malformed numbers, time and incidents', () => {
    const a = createDisposition({ saved: { grievance: Infinity, familiarity: -4 }, traits: { nerve: NaN } });
    for (let i = 0; i < 200; i++) {
      a.step(DISPOSITION.quiet + 1);
      a.notice(shot);
    }
    const before = a.view();
    for (const dt of [NaN, Infinity, -1]) a.step(dt);
    expect(a.notice({ kind: 'invented', by: 'player', witnessed: true })).toBe(false);
    expect(a.notice({ kind: '__proto__', by: 'player', witnessed: true })).toBe(false);
    expect(a.view()).toEqual(before);
    expect(a.view().memories).toHaveLength(DISPOSITION.memories);
    for (const value of [a.view().grievance, a.view().stress, a.view().familiarity, ...Object.values(a.traits)]) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
    const copy = a.view();
    copy.memories.length = 0;
    expect(a.view().memories).toHaveLength(DISPOSITION.memories);
  });
});

describe('deliberate repair and completed help survive a return visit', () => {
  it('accepts one apology after quiet and recovery, without erasing a serious incident', () => {
    const a = createDisposition({ traits });
    a.notice({ ...shot, kind: 'blast' });
    expect(a.view().canApologise).toBe(false);
    expect(a.notice({ kind: 'apologise' })).toBe(false);
    a.step(DISPOSITION.quiet);
    expect(a.view().canApologise).toBe(false);
    a.step(12);
    const before = a.view().grievance;
    expect(a.view().canApologise).toBe(true);
    expect(a.notice({ kind: 'apologise' })).toBe(true);
    const after = a.view().grievance;
    expect(before - after).toBeLessThanOrEqual(0.12 + 1e-12);
    expect(after).toBeGreaterThanOrEqual(before * 0.75);
    expect(a.view().mood).toBe('wary');
    for (let i = 0; i < 100; i++) expect(a.notice({ kind: 'apologise' })).toBe(false);
    expect(a.view().grievance).toBe(after);
  });

  it('bounds a small apology by the fraction as well as the absolute limit', () => {
    const a = createDisposition({ traits });
    a.notice(shot);
    a.step(20);
    const before = a.view().grievance;
    a.notice({ kind: 'apologise' });
    expect(a.view().grievance).toBeCloseTo(before * 0.75);
  });

  it('does not let unknown noise or greetings renew a consumed apology', () => {
    const a = createDisposition({ traits });
    a.notice(shot);
    a.step(20);
    a.notice({ kind: 'apologise' });
    for (const event of [{ kind: 'blast' }, { ...shot, witnessed: false }, { kind: 'greet' }]) {
      a.notice(event);
      a.step(30);
      expect(a.view().canApologise).toBe(false);
    }
    a.notice(shot);
    a.step(20);
    expect(a.view().canApologise).toBe(true);
  });

  it('retains repair waiting and consumption on reload while leaving panic behind', () => {
    const a = createDisposition({ traits });
    a.notice({ ...shot, kind: 'blast' });
    const b = createDisposition({ traits, saved: a.save() });
    expect(b.view().stress).toBe(0);
    expect(b.view().canApologise).toBe(false);
    b.step(DISPOSITION.quiet);
    expect(b.view().canApologise).toBe(false);
    b.step(12);
    expect(b.notice({ kind: 'apologise' })).toBe(true);
    const c = createDisposition({ traits, saved: b.save() });
    expect(c.view().canApologise).toBe(false);
    expect(c.notice({ kind: 'apologise' })).toBe(false);
    expect(c.view().grievance).toBe(b.view().grievance);
  });

  it('keeps the greeting cooldown on reload and separate from authored speech', () => {
    const a = createDisposition({ traits });
    expect(a.view().canGreet).toBe(true);
    a.notice({ kind: 'greet' });
    const b = createDisposition({ traits, saved: a.save() });
    expect(b.view().canGreet).toBe(false);
    expect(b.notice({ kind: 'greet' })).toBe(false);
    b.step(DISPOSITION.friendlyEvery);
    expect(b.view().canGreet).toBe(true);
    expect(b.notice({ kind: 'greet' })).toBe(true);
  });

  it('remembers real help once, even after the diary has moved on or the scene reloads', () => {
    const a = createDisposition({ traits });
    a.notice({ ...shot, kind: 'blast' });
    const before = a.view();
    expect(a.notice({ kind: 'help', id: 'repair-vaporator' })).toBe(true);
    expect(a.view().familiarity - before.familiarity).toBeCloseTo(0.18);
    expect(a.view().grievance).toBeGreaterThanOrEqual(before.grievance * 0.8);
    expect(a.view().stress).toBe(before.stress);
    const after = a.save();
    expect(a.notice({ kind: 'help', id: 'repair-vaporator' })).toBe(false);
    expect(a.save()).toEqual(after);
    for (let i = 0; i < 12; i++) { a.step(31); a.notice({ kind: 'greet' }); }
    expect(a.view().memories.some((m) => m.kind === 'help')).toBe(false);
    const b = createDisposition({ traits, saved: a.save() });
    const restored = b.save();
    expect(b.notice({ kind: 'help', id: 'repair-vaporator' })).toBe(false);
    expect(b.save()).toEqual(restored);
    expect(b.view({ history: false })).toMatchObject({ helped: 1, lastHelp: 'repair-vaporator' });
  });

  it('does not evict old completed-help IDs to admit a new reward', () => {
    const a = createDisposition({ traits });
    for (let i = 0; i < 32; i++) expect(a.notice({ kind: 'help', id: `quest-${i}` })).toBe(true);
    const before = a.save();
    expect(a.notice({ kind: 'help', id: 'one-too-many' })).toBe(false);
    expect(a.notice({ kind: 'help', id: 'quest-0' })).toBe(false);
    expect(a.save()).toEqual(before);
    expect(a.view()).toMatchObject({ helped: 32, lastHelp: 'quest-31' });
    const b = createDisposition({ saved: before });
    expect(b.notice({ kind: 'help', id: 'quest-0' })).toBe(false);
    expect(b.notice({ kind: 'help', id: 'one-too-many' })).toBe(false);
  });

  it('keeps help, repair and cooldown records bounded and rejects malformed saved values', () => {
    const a = createDisposition({ traits });
    const empty = a.save();
    for (const id of [null, 7, '', '   ', ' leading', 'trailing ', 'line\nbreak', 'x'.repeat(129)]) {
      expect(a.notice({ kind: 'help', id })).toBe(false);
    }
    expect(a.save()).toEqual(empty);
    const saved = readDisposition({ grievance: 0.4, repair: 'true', repairWait: Infinity,
      friendlyWait: -5, helped: ['quest-a', 'quest-a', null, '', ' quest-b', 'quest-c'], secret: 'ignored' });
    expect(saved).toMatchObject({ repair: false, repairWait: 0, friendlyWait: 0, helped: ['quest-a', 'quest-c'] });
    expect(saved).not.toHaveProperty('secret');
    expect(readDisposition({ repair: true, repairWait: 999, friendlyWait: 999, helped: Array.from({ length: 90 }, (_, i) => `q${i}`) }))
      .toMatchObject({ repairWait: 30, friendlyWait: 30, helped: Array.from({ length: 32 }, (_, i) => `q${i}`) });
    const old = createDisposition({ saved: { grievance: 0.7, memories: [{ kind: 'shot', by: 'player' }] } });
    expect(old.view()).toMatchObject({ canApologise: false, canGreet: true, helped: 0, lastHelp: null });
  });

  it('returns no marker arrays in scalar feelings and copies saved markers', () => {
    const a = createDisposition({ traits });
    a.notice({ kind: 'help', id: 'first-help' });
    const save = a.save();
    save.helped.length = 0;
    expect(a.view({ history: false }).helped).toBe(1);
    expect(a.view({ history: false })).not.toHaveProperty('memories');
    expect(a.save().helped).toEqual(['first-help']);
  });

  it('cannot turn sustained serious harm into repeated repair or clear it by spamming help', () => {
    const a = createDisposition({ traits });
    for (let i = 0; i < 100; i++) {
      a.notice({ ...shot, kind: 'blast' });
      a.step(0.1);
      expect(a.notice({ kind: 'apologise' })).toBe(false);
    }
    expect(a.view().memories).toHaveLength(1);
    a.step(30);
    const before = a.view().grievance;
    expect(a.notice({ kind: 'apologise' })).toBe(true);
    expect(a.view().grievance).toBeGreaterThanOrEqual(before * 0.75);
    a.notice({ kind: 'help', id: 'one-real-completion' });
    const after = a.view().grievance;
    for (let i = 0; i < 100; i++) {
      expect(a.notice({ kind: 'apologise' })).toBe(false);
      expect(a.notice({ kind: 'help', id: 'one-real-completion' })).toBe(false);
    }
    expect(a.view().grievance).toBe(after);
    expect(a.view().grievance).toBeGreaterThan(0.25);
  });
});
