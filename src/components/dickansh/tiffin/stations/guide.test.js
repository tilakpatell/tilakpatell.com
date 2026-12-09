import { describe, expect, it } from 'vitest';
import { guideOf } from './guide';
import { create as tawa } from './tawa';
import { create as steamer } from './steamer';
import { create as coffee } from './coffee';
import { create as stove } from './stove';
import { DISHES } from '../menu';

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
  it('walks a masala dosa from the bare tawa to taking it off, never naming the batter or the fold', () => {
    const st = tawa({ open: ALL });
    const g = guideOf('tawa', st.view(), 'masala_dosa');
    expect(g.steps).toEqual(['Pour the batter', 'Spread it thin', 'Add the toppings', 'Oil it when the edge lifts', 'Cook it golden', 'Fold it', 'Take it off']);
    expect(g.at).toBe(0);
    st.act('batter:rice', 'pour-start');
    tick(st, 2.2);
    st.act('batter:rice', 'pour-end');
    expect(now('tawa', st, 'masala_dosa')).toBe('Spread it thin');
    for (let t = 0; t < 3; t += DT) st.act('spread', 'circle', Math.PI * 2 * DT);
    expect(now('tawa', st, 'masala_dosa')).toBe('Add the toppings');
    st.act('top:masala', 'drop');
    expect(now('tawa', st, 'masala_dosa')).toBe('Oil it when the edge lifts');
    tick(st, 20);
    expect(now('tawa', st, 'masala_dosa')).toBe('Oil the edge');
    st.act('oil', 'drop');
    expect(now('tawa', st, 'masala_dosa')).toBe('Cook it golden');
    tick(st, 10);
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
    expect(guideOf('tawa', st.view(), 'onion_uttapam').steps).toEqual(['Pour the batter', 'Round it off', 'Add the toppings', 'Turn it when the bubbles set', 'Cook it golden', 'Take it off']);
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
    expect(g.steps[g.at]).toBe('Spread it thin');

    const s = steamer({ open: ALL });
    expect(now('steamer', s)).toBe('Fill the moulds');
    const c = coffee({ open: ALL });
    expect(guideOf('coffee', c.view()).steps).toEqual(['Pour the brew', 'Add the milk', 'Add sugar', 'Pull it frothy', 'Take it off']);
    const k = stove({ open: ALL });
    expect(guideOf('stove', k.view(), 'kodi_kura').steps[0]).toBe('Start on the board');
    expect(guideOf('stove', k.view(), 'biryani').steps).toContain('Seal the lid');
    expect(guideOf('stove', k.view(), 'biryani').steps).not.toContain('Stir it');
    expect(guideOf('stove', k.view(), 'chepala_pulusu').steps).not.toContain('Stir it');
    expect(guideOf('plating', { plates: [] }, null, { slot: null }).steps[0]).toBe('Drag a ticket in');
    expect(guideOf('nowhere', {})).toBe(null);
  });
});
