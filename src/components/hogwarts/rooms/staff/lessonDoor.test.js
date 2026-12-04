import { describe, expect, it } from 'vitest';
import { classDoor, when } from './lessonDoor';
import { PERIODS, SUBJECTS } from '../../rules/timetable';

const MON = 3 * 24;

describe('a classroom’s lesson door', () => {
  it('says the lesson is on during its period, and when it next is otherwise', () => {
    const p = PERIODS[SUBJECTS.transfiguration.a[0]];
    expect(when('transfiguration', MON + p.from + 0.5)).toMatchObject({ now: true, words: 'Transfiguration is on now, until 13:06.' });
    expect(when('transfiguration', MON + 7).words).toBe('Transfiguration is next here at 11:06 today.');
    expect(when('transfiguration', MON + 14).words).toBe('Transfiguration is next here at 08:18 tomorrow.');
    expect(when('history', MON + 24 + 20).words).toBe('History of Magic is next here at 14:30 on Monday.');
    expect(when('nothing', MON).words).toBeNull();
  });

  it('takes your place when there is a lesson hook, and says when it is on regardless', () => {
    const said = [];
    const started = [];
    let clock = MON + 7;
    const door = classDoor({ id: 'transfiguration', subject: 'transfiguration', name: 'Transfiguration', at: [0, 0], spot: [1, 0, 2], teacher: 'Professor McGonagall', lesson: (...a) => started.push(a), toast: (t) => said.push(t), props: { clock: () => clock } });
    expect(door.verb).toBe('Practise');
    door.act();
    expect(said.at(-1)).toMatch(/next here at 11:06 today\. The room is yours/);
    expect(started).toEqual([['transfiguration', [1, 0, 2], 0]]);
    clock = MON + 12;
    expect(door.verb).toBe('Take your place for');
    // (no hook: it only says)
    const plain = classDoor({ id: 'x', subject: 'charms', name: 'Charms', at: [0, 0], spot: [0, 0, 0], teacher: 'Professor Flitwick', toast: (t) => said.push(t), props: { clock: () => MON + 18 } });
    plain.act();
    expect(said.at(-1)).toBe('Professor Flitwick isn’t teaching just now. Charms is next here at 08:18 tomorrow.');
  });
});
