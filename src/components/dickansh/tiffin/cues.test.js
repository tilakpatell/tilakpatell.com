import { describe, expect, it } from 'vitest';
import { STATION_KINDS } from './stations';
import { createStation } from './stations';
import { DISHES } from './menu';
import { gauge, mood, onShelf, pictured, stepWord, tier, waiting, work } from './cues';

describe('the HUD’s cues', () => {
  it('names every step of every station in a word or two', () => {
    for (const kind of STATION_KINDS) {
      for (const [id, d] of Object.entries(DISHES)) {
        if (kind !== 'plating' && d.station !== kind) continue;
        if (kind === 'plating' && d.kind === 'drink') continue;
        const st = createStation(kind, id, kind === 'plating' ? { sides: d.sides ?? [] } : {});
        for (const s of st.steps) {
          const w = stepWord(s);
          expect(w, `${kind} ${id} ${s}`).toMatch(/^\S+( \S+)?$/);
          expect(w.length, s).toBeLessThanOrEqual(12);
        }
      }
    }
  });

  it('names a side by its own name', () => {
    expect(stepWord('side:coconut_chutney')).toBe('Chutney');
    expect(stepWord('side:sambar')).toBe('Sambar');
    expect(stepWord('side:something_new')).toBe('Something');
  });

  it('grades a score in five tiers, the top one only near perfect', () => {
    expect(tier(100).word).toBe('Perfect');
    expect(tier(95).word).toBe('Perfect');
    expect(tier(94).word).toBe('Great');
    expect(tier(70).word).toBe('Good');
    expect(tier(50).word).toBe('Okay');
    expect(tier(10).word).toBe('Poor');
    expect(tier(10).tone).toBe('bad');
    expect(tier(100).stars).toBe(5);
    expect(tier(0).stars).toBe(0);
  });

  it('turns a guest’s wait into a mood that sours', () => {
    expect(mood(0)).toBe('happy');
    expect(mood(0.5)).toBe('fine');
    expect(mood(0.75)).toBe('cross');
    expect(mood(0.95)).toBe('leaving');
  });

  it('draws a meter as a level, a browning, or none', () => {
    expect(gauge({ type: 'hold', value: 0.4, target: [0.6, 0.8] })).toMatchObject({ kind: 'level', inBand: false });
    expect(gauge({ type: 'hold', value: 0.7, target: [0.6, 0.8] }).inBand).toBe(true);
    expect(gauge({ type: 'wait', value: 0.5, target: [0.45, 0.6] }, 'cook')).toMatchObject({ kind: 'brown', inBand: true });
    expect(gauge({ type: 'wait', value: 0.2, target: [0.6, 0.8] }, 'steam')).toMatchObject({ kind: 'time' });
    expect(gauge({ type: 'tap', value: 0, options: [] })).toBe(null);
    expect(gauge({ type: 'cut', value: 0.3, marks: [0.5], cuts: [] }, 'cut')).toBe(null);
    expect(stepWord('cut')).toBe('Cut');
    expect(stepWord('stuff')).toBe('Stuff');
    expect(gauge({ type: 'circle', value: 0.3 })).toMatchObject({ kind: 'level', inBand: false });
  });

  it('says what a ticket item waits on', () => {
    expect(work({ cook: null, plate: null, drink: false, station: 'tawa' })).toEqual({ at: 'tawa', done: false });
    expect(work({ cook: 90, plate: null, drink: false, station: 'tawa' })).toEqual({ at: 'plating', done: false });
    expect(work({ cook: 90, plate: 80, drink: false, station: 'tawa' })).toEqual({ at: null, done: true });
    expect(work({ cook: 70, plate: null, drink: true, station: 'coffee' })).toEqual({ at: null, done: true });
  });

  it('counts what waits at the window and at each station', () => {
    const j = {
      line: ['a', 'b'],
      tickets: [
        { items: [{ station: 'tawa', cook: null, plate: null }, { station: 'coffee', cook: null, plate: null, drink: true }] },
        { items: [{ station: 'tawa', cook: 80, plate: null }, { station: 'steamer', cook: 90, plate: 70 }] },
      ],
    };
    expect(waiting(j)).toEqual({ window: 2, tawa: 1, coffee: 1, plating: 1 });
  });

  it('knows which options have a picture', () => {
    expect(pictured('triangle')).toBe(true);
    expect(pictured('leaf')).toBe(true);
    expect(pictured('onion')).toBe(false);
  });

  it('sets the stove’s ingredients and the tawa’s toppings out on the worktop, and nothing else', () => {
    const stove = createStation('stove', 'pulihora');
    for (let i = 0; i < 20 && stove.step !== 'add'; i++) stove.act('next');
    expect(stove.step).toBe('add');
    expect(onShelf(stove.controls())).toBe(true);
    expect(onShelf({ type: 'tap', options: [{ id: 'ghee' }, { id: 'karam' }, { id: 'masala' }] })).toBe(true);
    expect(onShelf({ type: 'choose', options: [{ id: 'triangle' }, { id: 'roll' }] })).toBe(false);
    expect(onShelf({ type: 'tap', options: [{ id: 'drop' }] })).toBe(false);
    expect(onShelf({ type: 'hold' })).toBe(false);
    expect(onShelf(null)).toBe(false);
  });
});

