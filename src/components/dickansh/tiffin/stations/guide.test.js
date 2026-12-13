import { describe, expect, it } from 'vitest';
import { guideOf } from './guide';
import { create as tawa } from './tawa';
import { create as steamer } from './steamer';
import { create as coffee } from './coffee';
import { create as stove } from './stove';
import { DISHES } from '../menu';
import { STATION_KINDS, createStation } from './index';

const ALL = Object.keys(DISHES);
const DT = 1 / 30;
const tick = (st, secs) => {
  for (let t = 0; t < secs; t += DT) st.tick(DT);
};
const now = (kind, st, dish) => {
  const g = guideOf(kind, st.view(), dish);
  return g.steps[g.at];
};

describe('the step to do now, in broad words', () => {
  it('walks a masala dosa from the bare tawa to taking it off, saying what to look for and never naming the batter or the fold', () => {
    const st = tawa({ open: ALL });
    const g = guideOf('tawa', st.view(), 'masala_dosa');
    expect(g.steps).toEqual(['Pour the batter', 'Spread it', 'Add the toppings', 'Oil the edge', 'Fold it', 'Take it off']);
    expect(g.at).toBe(0);
    // (no step is a wait: each says what to look for instead)
    expect(g.cues[g.steps.indexOf('Oil the edge')]).toMatch(/colour/);
    expect(g.cues[g.steps.indexOf('Fold it')]).toMatch(/golden/);
    expect(g.steps.join(' ')).not.toMatch(/cook it|wait|simmer|let it/i);
    st.act('batter:rice', 'pour-start');
    tick(st, 2.2);
    st.act('batter:rice', 'pour-end');
    expect(now('tawa', st, 'masala_dosa')).toBe('Spread it');
    for (let t = 0; t < 3; t += DT) st.act('spread', 'circle', Math.PI * 2 * DT);
    expect(now('tawa', st, 'masala_dosa')).toBe('Add the toppings');
    st.act('top:masala', 'drop');
    expect(now('tawa', st, 'masala_dosa')).toBe('Oil the edge');
    tick(st, 20);
    st.act('oil', 'drop');
    expect(now('tawa', st, 'masala_dosa')).toBe('Fold it');
    st.act('fold:half', 'drop');
    const done = guideOf('tawa', st.view(), 'masala_dosa');
    expect(done.steps[done.at]).toBe('Take it off');
    expect(done.done.slice(0, -1).every(Boolean)).toBe(true);
    // (no word names a batter, a topping or a fold)
    expect(done.steps.join(' ')).not.toMatch(/rice|pesara|rava|masala|roll|half|triangle/i);
  });

  it('turns an uttapam rather than folding it, and asks for no toppings on a plain dosa', () => {
    const st = tawa({ open: ALL });
    const u = guideOf('tawa', st.view(), 'onion_uttapam');
    expect(u.steps).toEqual(['Pour the batter', 'Round it off', 'Add the toppings', 'Turn it over', 'Take it off']);
    expect(u.cues[3]).toMatch(/bubbles/);
    expect(guideOf('tawa', st.view(), 'plain_dosa').steps).not.toContain('Add the toppings');
  });

  it('counts a step done out of order, and steps the idlis, the coffee and a curry the same way', () => {
    const t = tawa({ open: ALL });
    t.act('batter:rice', 'pour-start');
    tick(t, 2);
    t.act('batter:rice', 'pour-end');
    t.act('oil', 'drop');
    const g = guideOf('tawa', t.view(), 'plain_dosa');
    expect(g.done[g.steps.indexOf('Oil the edge')]).toBe(true);
    expect(g.steps[g.at]).toBe('Spread it');

    const s = steamer({ open: ALL });
    expect(now('steamer', s)).toBe('Fill the moulds');
    const c = coffee({ open: ALL });
    expect(guideOf('coffee', c.view()).steps).toEqual(['Pour the brew', 'Add the milk', 'Add sugar', 'Pull it', 'Take it off']);
    // (under a lid the food can't be seen: its meter says when)
    expect(guideOf('steamer', s.view()).cues.at(-1)).toMatch(/meter/);
    const k = stove({ open: ALL });
    expect(guideOf('stove', k.view(), 'kodi_kura').steps[0]).toBe('Start on the board');
    expect(guideOf('stove', k.view(), 'biryani').steps).toContain('Seal the lid');
    expect(guideOf('stove', k.view(), 'biryani').steps).not.toContain('Stir it');
    expect(guideOf('stove', k.view(), 'chepala_pulusu').steps).not.toContain('Stir it');
    expect(guideOf('plating', { plates: [] }, null, { slot: null }).steps[0]).toBe('Drag a ticket in');
    expect(guideOf('nowhere', {})).toBe(null);
  });
});

describe('what each step wants the hand on', () => {
  // (a tool that is out only once there is something to work: taken off, the board's thing)
  const LATER = ['take', 'board', 'food:'];
  const resolves = (want, ids) => want === 'work' || want === 'slot' || ids.some((id) => id === want || (want.endsWith(':') && id.startsWith(want))) || LATER.includes(want);
  const DISH = { tawa: 'masala_dosa', steamer: 'idli', fryer: 'medu_vada', stove: 'kodi_kura', plating: 'masala_dosa', coffee: 'filter_coffee' };

  it('names, for every step at every station, a thing that is out on it: a tool, a kind of them, the work or the slot', () => {
    for (const kind of STATION_KINDS) {
      const st = createStation(kind, { open: ALL });
      const g = guideOf(kind, st.view(), DISH[kind], { slot: null });
      expect(g.wants).toHaveLength(g.steps.length);
      const ids = st.tools().map((t) => t.id);
      for (const w of g.wants) expect(resolves(w, ids), `${kind}: ${w}`).toBe(true);
    }
  });

  it('never says which batter, topping or pan: only where that kind of thing is', () => {
    const g = guideOf('tawa', tawa({ open: ALL }).view(), 'pesarattu');
    expect(g.wants[0]).toBe('batter:');
    const m = guideOf('tawa', tawa({ open: ALL }).view(), 'masala_dosa');
    expect(m.wants[m.steps.indexOf('Add the toppings')]).toBe('top:');
    expect(guideOf('stove', stove({ open: ALL }).view(), 'tomato_pappu').wants[0]).toBe('add:');
  });

  it('follows the step: the batter first, then the spreader, at the plating table the slot first', () => {
    const st = tawa({ open: ALL });
    st.act('batter:rice', 'pour-start');
    tick(st, 2.2);
    st.act('batter:rice', 'pour-end');
    const g = guideOf('tawa', st.view(), 'plain_dosa');
    expect(g.wants[g.at]).toBe('spread');
    expect(guideOf('plating', { plates: [] }, null, { slot: null }).wants[0]).toBe('slot');
    expect(guideOf('plating', { plates: [] }, null, { slot: 3 }).wants[1]).toBe('base:');
  });
});
