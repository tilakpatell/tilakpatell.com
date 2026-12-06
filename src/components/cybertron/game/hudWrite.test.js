import { describe, expect, it } from 'vitest';
import { writeHud } from './hudWrite';

// an element that counts what is written to it
const el = () => {
  const e = { writes: 0, vars: {}, attrs: new Set(), text: '' };
  e.style = { setProperty: (k, v) => ((e.vars[k] = v), (e.writes += 1)) };
  e.toggleAttribute = (k, on) => ((on ? e.attrs.add(k) : e.attrs.delete(k)), (e.writes += 1));
  Object.defineProperty(e, 'textContent', {
    get: () => e.text,
    set: (v) => {
      e.text = v;
      e.writes += 1;
    },
  });
  return e;
};
const all = () => Object.fromEntries(['hp', 'hpN', 'hpLow', 'boost', 'energon', 'count', 'timer', 'timerLow', 'boss', 'arrow', 'where'].map((k) => [k, el()]));
const gauge = (over = {}) => ({ hp: 0.62, boost: 0.5, energon: 7, count: 3, of: 8, timer: 41.2, boss: -1, dist: 120.4, target: { on: true, x: 0, z: 100, label: 'Grimlock' }, ...over });

describe('the HUD’s numbers, written into its elements', () => {
  it('says each as the HUD shows it', () => {
    const els = all();
    writeHud(els, gauge(), 0, 0, 0);
    expect(els.hp.vars['--v']).toBe('0.62');
    expect(els.hpN.text).toBe('62%');
    expect(els.boost.vars['--v']).toBe('0.5');
    expect(els.energon.text).toBe('7');
    expect(els.count.text).toBe('3 of 8');
    expect(els.timer.text).toBe('42 s');
    expect(els.where.text).toBe('Grimlock · 120 m');
    expect(els.arrow.vars['--rel']).toBe('0deg');
    expect(els.hpLow.attrs.has('data-low')).toBe(false);
  });

  it('turns the arrow to the screen’s right for what is toward -x, and round behind', () => {
    const els = all();
    writeHud(els, gauge({ target: { on: true, x: -100, z: 0, label: 'x' } }), 0, 0, 0);
    expect(els.arrow.vars['--rel']).toBe('90deg');
    writeHud(els, gauge({ target: { on: true, x: 0, z: -100, label: 'x' } }), 0, 0, 0);
    expect(Math.abs(parseFloat(els.arrow.vars['--rel']))).toBe(180);
    // (looking at it: straight up again)
    writeHud(els, gauge({ target: { on: true, x: -100, z: 0, label: 'x' } }), -Math.PI / 2, 0, 0);
    expect(parseFloat(els.arrow.vars['--rel'])).toBe(0);
  });

  it('writes nothing in a frame where nothing it shows has changed', () => {
    const els = all();
    writeHud(els, gauge(), 0, 0, 0);
    const before = Object.values(els).map((e) => e.writes);
    // (a hair's less health, a little nearer, the clock inside the same second)
    writeHud(els, gauge({ hp: 0.6201, timer: 41.05, dist: 120.2 }), 0.001, 0, 0);
    expect(Object.values(els).map((e) => e.writes)).toEqual(before);
    writeHud(els, gauge({ hp: 0.2, timer: 9.4 }), 0, 0, 0);
    expect(els.hpN.text).toBe('20%');
    expect(els.hpLow.attrs.has('data-low')).toBe(true);
    expect(els.timerLow.attrs.has('data-low')).toBe(true);
    expect(els.timer.text).toBe('10 s');
  });

  it('empties what a step does not have, and bears with elements that are not on show', () => {
    const els = all();
    writeHud(els, gauge({ of: 0, timer: -1, target: { on: false } }), 0, 0, 0);
    expect(els.count.text).toBe('');
    expect(els.timer.text).toBe('');
    expect(els.where.writes).toBe(0);
    expect(() => writeHud({}, gauge(), 0, 0, 0)).not.toThrow();
  });
});
