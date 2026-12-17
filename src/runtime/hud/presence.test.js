import { describe, expect, it } from 'vitest';
import { ALERT_MS, AWAY, ENTER_MS, FIGHT_MS, LEAVE_MS, LOCK_MS, LOW, OUT, PARTS, SHOWS, STATES, createPresence, shows } from './presence.js';
import { LAMP } from './flight/frame.js';

// a frame's input, quiet unless told otherwise
const quiet = (o = {}) => ({ threats: 0, hit: false, kill: false, lock: false, shields: 1, ...o });

describe('presence', () => {
  it('starts with nothing out', () => {
    const p = createPresence();
    expect(p.step(0, quiet())).toEqual({ fight: false, target: false, low: false, state: 'calm' });
  });

  it('brings the guns out while a hostile has an arrow, and keeps them out six seconds after', () => {
    const p = createPresence();
    expect(p.step(0, quiet({ threats: 2 })).fight).toBe(true);
    expect(p.step(1000, quiet({ threats: 1 })).fight).toBe(true); // (the last frame with an arrow: the six seconds run from here)
    expect(p.step(1000 + FIGHT_MS - 1, quiet()).fight).toBe(true);
    expect(p.step(1000 + FIGHT_MS + 1, quiet()).fight).toBe(false);
  });

  it('counts a hit or a kill of yours as fighting', () => {
    const p = createPresence();
    expect(p.step(0, quiet({ hit: true })).fight).toBe(true);
    expect(p.step(FIGHT_MS + 1, quiet()).fight).toBe(false);
    expect(p.step(10000, quiet({ kill: true })).fight).toBe(true);
  });

  it('counts the shields falling as fighting, and their coming back as not', () => {
    const p = createPresence();
    p.step(0, quiet({ shields: 0.8 }));
    expect(p.step(100, quiet({ shields: 0.6 })).fight).toBe(true);
    const q = createPresence();
    q.step(0, quiet({ shields: 0.6 }));
    expect(q.step(100, quiet({ shields: 0.7 })).fight).toBe(false);
  });

  it('is poked out by a fight key, and the poke ages as any other', () => {
    const p = createPresence();
    p.poke(500);
    expect(p.step(600, quiet()).fight).toBe(true);
    expect(p.step(500 + FIGHT_MS + 1, quiet()).fight).toBe(false);
  });

  it('shows the target while there is a lock, and two seconds after it drops', () => {
    const p = createPresence();
    expect(p.step(0, quiet({ lock: true })).target).toBe(true);
    expect(p.step(100, quiet({ lock: true })).target).toBe(true); // (the lock's last frame)
    expect(p.step(100 + LOCK_MS - 1, quiet()).target).toBe(true);
    expect(p.step(100 + LOCK_MS + 1, quiet()).target).toBe(false);
  });

  it('warns under 35 % of the shields, and says nothing with no shields to read (on foot)', () => {
    const p = createPresence();
    expect(p.step(0, quiet({ shields: LOW - 0.01 })).low).toBe(true);
    expect(p.step(1, quiet({ shields: LOW + 0.01 })).low).toBe(false);
    expect(p.step(2, quiet({ shields: null })).low).toBe(false);
    // (and a reading after none isn't a fall)
    expect(p.step(3, quiet({ shields: 0.2 })).fight).toBe(false);
  });

  it('fills one record in place every frame', () => {
    const p = createPresence();
    const a = p.step(0, quiet());
    const b = p.step(16, quiet({ threats: 1 }));
    expect(a).toBe(b);
  });

  it('takes its holds as asked, and forgets everything on reset', () => {
    const p = createPresence({ fightMs: 100, lockMs: 50 });
    p.step(0, quiet({ hit: true, lock: true }));
    expect(p.step(101, quiet())).toMatchObject({ fight: false, target: false });
    p.step(200, quiet({ threats: 1, lock: true }));
    p.reset();
    expect(p.step(201, quiet())).toMatchObject({ fight: false, target: false });
  });
});

// the one state (the combat UI's design, §3.2)
describe('presence: the one state', () => {
  it('is calm with nothing after you and nothing picked', () => {
    expect(createPresence().step(0, quiet()).state).toBe('calm');
  });

  it('is alert with a hostile in range or a pick held, and not a fight', () => {
    const p = createPresence();
    expect(p.step(0, quiet({ threats: 1 })).state).toBe('alert');
    expect(p.step(1, quiet({ threats: 1 })).fight).toBe(true); // (the flag stays as it was: quiet.css reads it)
    const q = createPresence();
    expect(q.step(0, quiet({ lock: true })).state).toBe('alert');
  });

  it('is a fight after a shot by you or at you, or a fight key', () => {
    expect(createPresence().step(0, quiet({ hit: true })).state).toBe('fight');
    expect(createPresence().step(0, quiet({ kill: true })).state).toBe('fight');
    const p = createPresence();
    p.step(0, quiet({ shields: 0.9 }));
    expect(p.step(10, quiet({ shields: 0.8 })).state).toBe('fight');
    const q = createPresence();
    q.poke(0);
    expect(q.step(1, quiet()).state).toBe('fight');
  });

  it('falls from fight to alert after six seconds, and from alert to calm two after that', () => {
    const p = createPresence();
    p.step(0, quiet({ hit: true }));
    expect(p.step(FIGHT_MS, quiet()).state).toBe('fight');
    expect(p.step(FIGHT_MS + 1, quiet()).state).toBe('alert');
    expect(p.step(FIGHT_MS + ALERT_MS, quiet()).state).toBe('alert');
    expect(p.step(FIGHT_MS + ALERT_MS + 1, quiet()).state).toBe('calm');
  });

  it('falls from alert to calm two seconds after its cause goes', () => {
    const p = createPresence();
    p.step(0, quiet({ threats: 1 }));
    expect(p.step(ALERT_MS, quiet()).state).toBe('alert');
    expect(p.step(ALERT_MS + 1, quiet()).state).toBe('calm');
  });

  it('is critical in a fight or alert with the shields low, a system out or a missile on you', () => {
    expect(createPresence().step(0, quiet({ hit: true, shields: LOW - 0.01 })).state).toBe('critical');
    expect(createPresence().step(0, quiet({ threats: 1, systems: OUT - 0.01 })).state).toBe('critical');
    expect(createPresence().step(0, quiet({ threats: 1, systems: OUT })).state).toBe('alert');
    expect(createPresence().step(0, quiet({ missile: true })).state).toBe('critical'); // (a missile is a hostile in range)
  });

  it('is never critical in calm: low shields alone, after the fight, are calm', () => {
    const p = createPresence();
    expect(p.step(0, quiet({ shields: 0.1 })).state).toBe('calm');
    expect(p.state.low).toBe(true);
    expect(p.step(1, quiet({ shields: 0.1, systems: 0 })).state).toBe('calm');
  });

  it('is down when your ship is lost, over everything', () => {
    const p = createPresence();
    expect(p.step(0, quiet({ hit: true, missile: true, lost: true })).state).toBe('down');
    expect(p.step(1, quiet()).state).toBe('fight'); // (a new ship, and the fight it was in is still on)
  });

  it('reads a system out on the lamps’ red line', () => {
    expect(OUT).toBe(LAMP.red);
  });

  it('forgets the state on reset', () => {
    const p = createPresence();
    p.step(0, quiet({ hit: true }));
    p.reset();
    expect(p.state.state).toBe('calm');
    expect(p.step(1, quiet()).state).toBe('calm');
  });
});

describe('presence: what each part shows in', () => {
  it('has a row for every part, and a part for every row', () => {
    expect(Object.keys(SHOWS).sort()).toEqual([...PARTS].sort());
    for (const part of PARTS) expect(STATES).toContain(SHOWS[part].from);
  });

  it('shows nothing when you are down', () => {
    for (const part of PARTS) expect(shows(part, 'down')).toBe(false);
  });

  it('puts navigation, the help, the hold, the view switch and the faces away in a fight', () => {
    for (const part of ['nav', 'help', 'hold', 'view', 'faces']) {
      expect(shows(part, 'calm')).toBe(true);
      expect(shows(part, 'fight')).toBe(false);
      expect(shows(part, 'critical')).toBe(false);
    }
    expect(shows('help', 'alert')).toBe(false); // (help never shows above calm)
  });
  // (the combat UI's flight screen, piece 2: the writer marks the map's root with what is away, so a sheet hides by part
  // and never by state: SHOWS decides alone)
  it('names, a state, the parts that give way and are away in it, from SHOWS alone', () => {
    for (const s of STATES) {
      const want = PARTS.filter((p) => SHOWS[p].until !== null && !shows(p, s));
      expect([s, AWAY[s]]).toEqual([s, want.join(' ')]);
    }
    expect(AWAY.calm).toBe('');
    expect(AWAY.fight.split(' ')).toEqual(expect.arrayContaining(['nav', 'help', 'hold', 'view', 'faces', 'jump', 'law', 'height']));
    expect(AWAY.fight.split(' ')).not.toContain('reticle');
  });
  it('puts the height’s strip away in a fight, as the navigation (the combat UI’s design, §4.10)', () => {
    expect(['calm', 'alert', 'fight', 'critical', 'down'].map((s) => shows('height', s))).toEqual([true, true, false, false, false]);
  });

  it('keeps the reticle in every state but down, and brings the pick and the powers out at alert', () => {
    for (const s of ['calm', 'alert', 'fight', 'critical']) expect(shows('reticle', s)).toBe(true);
    expect(shows('pick', 'calm')).toBe(false);
    expect(shows('pick', 'alert')).toBe(true);
    expect(shows('powers', 'calm')).toBe(false);
    expect(shows('powers', 'fight')).toBe(true);
  });

  it('brings the tail’s mark and a battle’s caption out at alert, and the throttle and the guns’ line from calm', () => {
    for (const part of ['tail', 'objective']) {
      expect(shows(part, 'calm')).toBe(false);
      expect(shows(part, 'alert')).toBe(true);
      expect(shows(part, 'critical')).toBe(true);
    }
    for (const part of ['throttle', 'guns']) for (const s of ['calm', 'alert', 'fight', 'critical']) expect(shows(part, s)).toBe(true);
  });

  it('answers no for a part or a state it does not know', () => {
    expect(shows('nothing', 'calm')).toBe(false);
    expect(shows('reticle', 'nowhere')).toBe(false);
  });

  it('gives a part 150 ms to come in and 400 to leave', () => {
    expect(ENTER_MS).toBe(150);
    expect(LEAVE_MS).toBe(400);
  });
});
