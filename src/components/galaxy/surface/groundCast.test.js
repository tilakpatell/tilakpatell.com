import { describe, expect, it } from 'vitest';
import { createLedger } from '../../../lib/npc/ledger';
import { AUTHORED, FOLK, againLine, castLines, castOf, counterPatch, downLine, howOf, labelOf, leaderOf, matters, partingOf, scarsOf, slotOf, soldierCounter, warSlot, GROUND_RULES } from './groundCast';

const disk = (initial = null) => {
  let value = initial;
  return { getItem: () => value, setItem: (k, v) => { value = v; } };
};
const clock = (start = 1000) => { let t = start; const f = () => t; f.tick = (d = 1) => (t += d); return f; };
const trooper = { kind: 'stormtrooper', hostile: { range: 20, every: 1.5, damage: 8 } };
const slot = slotOf({ site: 'tatooine', quest: 'q1', step: 0, spawn: 0, i: 1 });

describe('who on the ground is somebody', () => {
  it('a hostile person matters; a beast, a machine, a target and a friend do not', () => {
    expect(matters(trooper)).toBe(true);
    expect(matters({ kind: 'tusken', hostile: { range: 30 } })).toBe(true);
    expect(matters({ kind: 'vader', hostile: { blade: {} } })).toBe(true);
    expect(matters({ kind: 'rancor', hostile: { chase: 3, melee: true } })).toBe(false);
    expect(matters({ kind: 'droideka', hostile: { shield: 3 } })).toBe(false);
    expect(matters({ kind: 'stormtrooper' })).toBe(false);
    expect(matters({ kind: 'clone', side: 'yours', hostile: { range: 20 } })).toBe(false);
    expect(matters({ kind: 'nobody-knows', hostile: { range: 20 } })).toBe(false);
  });

  it('every kind in the table names a people of the cast and a role', () => {
    for (const [kind, f] of Object.entries(FOLK)) {
      expect(['warden', 'rime', 'lumen', 'ashkin', 'chorus'], kind).toContain(f.people);
      expect(typeof f.role, kind).toBe('string');
    }
    expect(AUTHORED.has('vader')).toBe(true);
  });

  it('a slot is the same spawn on every visit, and differs by place, quest, step and place in the spawn', () => {
    expect(slotOf({ site: 'tatooine', quest: 'q1', step: 0, spawn: 0, i: 1 })).toBe(slot);
    const others = [
      { site: 'hoth', quest: 'q1', step: 0, spawn: 0, i: 1 },
      { site: 'tatooine', quest: 'q2', step: 0, spawn: 0, i: 1 },
      { site: 'tatooine', quest: 'q1', step: 1, spawn: 0, i: 1 },
      { site: 'tatooine', quest: 'q1', step: 0, spawn: 1, i: 1 },
      { site: 'tatooine', quest: 'q1', step: 0, spawn: 0, i: 2 },
    ].map(slotOf);
    expect(new Set([slot, ...others]).size).toBe(6);
  });
});

describe('the same person next visit', () => {
  it('a slot gives the same person on every run, for every pilot (no ledger needed)', () => {
    const a = castOf(trooper, slot, { ledger: createLedger({ storage: disk(), universe: 'tilakverse' }) });
    const b = castOf(trooper, slot, { ledger: createLedger({ storage: disk(), universe: 'tilakverse' }) });
    expect(a.id).toBe(b.id);
    expect(a.persona.name).toBe(b.persona.name);
    expect(a.persona.people).toBe('warden');
    expect(a.record).toBe(null);
  });

  it('an armoured kind goes by a designation, a person by its people’s name, an authored one by its own', () => {
    const l = createLedger({ storage: disk(), universe: 'tilakverse' });
    expect(labelOf(castOf(trooper, slot, { ledger: l }))).toMatch(/^TK-\d{4}$/);
    expect(labelOf(castOf({ kind: 'battledroid', hostile: { range: 20 } }, slot, { ledger: l }))).toMatch(/^B1-\d{3}$/);
    const tusken = castOf({ kind: 'tusken', hostile: { range: 30 } }, slot, { ledger: l });
    expect(labelOf(tusken)).toBe(tusken.persona.name);
    const vader = castOf({ kind: 'vader', hostile: { blade: {} } }, slot, { ledger: l });
    expect(vader.id).toBe('ground:vader');
    expect(vader.persona.authored).toBe(true);
  });

  it('a survivor is remembered across a reload: the same id, its record, its epithet on its label', () => {
    const d = disk();
    const now = clock();
    const one = createLedger({ storage: d, universe: 'tilakverse', now });
    const c = castOf(trooper, slot, { ledger: one });
    one.notice(c.id, c.who, { type: 'met' });
    one.notice(c.id, c.who, { type: 'shot', data: { by: 'bolt' } });
    one.notice(c.id, c.who, { type: 'maimed', data: { by: 'bolt', how: 'range' } });
    one.flush();
    now.tick(60000);
    const two = createLedger({ storage: d, universe: 'tilakverse', now });
    const again = castOf(trooper, slot, { ledger: two });
    expect(again.id).toBe(c.id);
    expect(again.record.tally).toMatchObject({ met: 1, shot: 1, grudge: 1 });
    expect(labelOf(again)).toMatch(/^TK-\d{4} the [A-Z]/);
    expect(two.get(c.id).epithet).toBe(labelOf(again).split(' ').slice(1).join(' '));
  });

  it('one shot down is gone: the slot has someone new, unless it comes back once, marked', () => {
    const d = disk();
    const l = createLedger({ storage: d, universe: 'tilakverse' });
    const c = castOf(trooper, slot, { ledger: l });
    l.notice(c.id, c.who, { type: 'downed', data: { by: 'bolt' } });
    const never = castOf(trooper, slot, { ledger: l, rand: () => 0.99 });
    expect(never.id).not.toBe(c.id);
    expect(never.record).toBe(null);
    const back = castOf(trooper, slot, { ledger: l, rand: () => 0 });
    expect(back.id).toBe(c.id);
    expect(back.back).toBe(true);
    expect(l.get(c.id)).toMatchObject({ status: 'alive' });
    expect(l.get(c.id).marks).toContain('returned');
  });
});

describe('what a meeting writes, and only to who was in it', () => {
  it('how it lost: from range, close in, or from behind', () => {
    expect(howOf({ d: 20 })).toBe('range');
    expect(howOf({ d: 3 })).toBe('close');
    expect(howOf({ d: 9, behind: true })).toBe('tail');
    expect(howOf({ d: 9 })).toBe(null);
  });

  it('leaving: badly hurt and alive is maimed; untouched in a fight is your flight; a downing says nothing more', () => {
    expect(partingOf({ hp: 1, hpMax: 4, fought: true })).toBe('maimed');
    expect(partingOf({ hp: 4, hpMax: 4, fought: true })).toBe('youFled');
    expect(partingOf({ hp: 3, hpMax: 4, fought: true, downedYou: true })).toBe(null);
    expect(partingOf({ hp: 4, hpMax: 4, fought: false })).toBe(null);
  });

  it('a counter from how it lost, on the brain’s own traits, never one it has', () => {
    const rec = { events: [{ type: 'maimed', t: 1, weight: 6, data: { how: 'range' } }] };
    const p = counterPatch(rec, { strengths: [] }, trooper.hostile);
    expect(p).not.toBe(trooper.hostile);
    expect(p.strafe).toBeTruthy();
    expect(trooper.hostile.strafe).toBeUndefined();
    const close = counterPatch({ events: [{ type: 'downed', t: 1, weight: 6, data: { how: 'close' } }] }, { strengths: [] }, trooper.hostile);
    expect(close.range).toBeGreaterThan(trooper.hostile.range);
    expect(counterPatch({ events: [] }, { strengths: [] }, trooper.hostile)).toBe(trooper.hostile);
    expect(counterPatch(rec, { strengths: ['flicker'] }, trooper.hostile)).toBe(trooper.hostile);
  });

  it('its marks become scars on its body, at most four', () => {
    expect(scarsOf({ marks: [] })).toEqual([]);
    const s = scarsOf({ marks: ['scar', 'burn', 'returned', 'plate', 'patch', 'scorch'] });
    expect(s.length).toBe(4);
    expect(s[0]).toMatchObject({ kind: 'scar' });
    expect(s[1]).toMatchObject({ kind: 'burn' });
  });
});

describe('a line that refers to last time', () => {
  const lines = castLines();
  const now = clock();
  const remembered = (type, extra = {}) => ({ id: 'x', people: 'warden', status: 'alive', tally: { met: 1, shot: 0, grudge: 0, downed: 0, downedYou: 0, fled: 0, ...extra }, events: [{ type, t: 1, weight: 1, data: type === 'downed' ? {} : null }], marks: [] });
  const asCast = (record, kind = 'stormtrooper') => ({ id: 'x', kind, persona: { name: 'Korek', people: 'warden', role: 'fodder' }, record });

  it('nothing for a stranger', () => {
    expect(againLine(lines, asCast(null))).toBe(null);
  });

  it('a line for each way last time went, and a machine’s own', () => {
    const seen = new Set();
    for (const type of ['maimed', 'downedYou', 'youFled', 'fled', 'met']) {
      const l = againLine(lines, asCast(remembered(type)), { rand: () => 0 });
      expect(l, type).toBeTruthy();
      expect(l[0]).toBe('TK-' + l[0].slice(3));
      seen.add(l[1]);
      const droid = againLine(lines, asCast(remembered(type), 'battledroid'), { rand: () => 0 });
      expect(droid[1], type).not.toBe(l[1]);
    }
    expect(seen.size).toBe(5);
  });

  it('back from the dead says so', () => {
    const r = { ...remembered('downed'), marks: ['returned'] };
    const plain = againLine(lines, asCast(remembered('maimed')), { rand: () => 0 });
    expect(againLine(lines, asCast(r), { rand: () => 0 })[1]).not.toBe(plain[1]);
  });

  it('downing you has its line', () => {
    expect(downLine(lines, asCast(remembered('met')), { rand: () => 0 })).toBeTruthy();
  });

  it('every rule is the site’s own words, curly quotes and no straight ones', () => {
    for (const r of GROUND_RULES) for (const [, text] of r.say) expect(text).not.toMatch(/['"]/);
    expect(now()).toBe(1000);
  });
});

describe('the ground war’s leaders', () => {
  it('a squad’s first is its leader: a post’s and a beat’s first, a fill pair’s first', () => {
    expect(leaderOf({ id: 'mos:p2:0' })).toBe(true);
    expect(leaderOf({ id: 'mos:p2:1' })).toBe(false);
    expect(leaderOf({ id: 'mos:b0:0' })).toBe(true);
    expect(leaderOf({ id: 'mos:b0:2' })).toBe(false);
    expect(leaderOf({ id: 'f:3,4:0' })).toBe(true);
    expect(leaderOf({ id: 'f:3,4:1' })).toBe(false);
    expect(leaderOf({ id: 'f:3,4:2' })).toBe(true);
    expect(leaderOf({ id: 'raid:1' })).toBe(false);
  });

  it('a leader’s slot is its place in the war and its side: a turf that changes hands is someone else', () => {
    expect(warSlot('nevarro', { id: 'mos:p2:0', side: 'empire' })).toBe(warSlot('nevarro', { id: 'mos:p2:0', side: 'empire' }));
    expect(warSlot('nevarro', { id: 'mos:p2:0', side: 'empire' })).not.toBe(warSlot('nevarro', { id: 'mos:p2:0', side: 'rebel' }));
  });

  it('a leader is a caller, and every side’s soldier kind is somebody', () => {
    const l = createLedger({ storage: disk(), universe: 'tilakverse' });
    for (const kind of ['stormtrooper', 'rebel', 'clone', 'battledroid', 'mercenary']) {
      expect(matters({ kind, hostile: true }), kind).toBe(true);
      expect(castOf({ kind }, 's', { ledger: l, role: 'caller' }).persona.role, kind).toBe('caller');
    }
  });

  it('a soldier’s counter is its gun or its armour, never what it already carries', () => {
    const rec = (how) => ({ events: [{ type: 'downed', t: 1, weight: 6, data: { how } }] });
    expect(soldierCounter(rec('close'), { strengths: [] }, { weapon: 'rifle', hpMax: 100 })).toEqual({ weapon: 'ee3' });
    expect(soldierCounter(rec('range'), { strengths: [] }, { weapon: 'rifle', hpMax: 100 })).toEqual({ hpMax: 140 });
    expect(soldierCounter(rec('tail'), { strengths: [] }, { weapon: 'a280', hpMax: 100 })).toEqual(null);
    expect(soldierCounter({ events: [] }, { strengths: [] }, { weapon: 'rifle', hpMax: 100 })).toEqual(null);
  });
});
