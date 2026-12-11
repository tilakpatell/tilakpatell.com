import { describe, expect, it } from 'vitest';
import { createDisposition, DISPOSITION } from './disposition';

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
