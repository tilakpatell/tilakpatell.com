import { describe, expect, it } from 'vitest';
import { onWorktop, toolsFor } from './tools';
import { create as tawa } from './stations/tawa';
import { create as plating, BASES } from './stations/plating';
import { create as coffee } from './stations/coffee';
import { create as fryer } from './stations/fryer';
import { DISHES } from './menu';

describe('what each step is worked with on the worktop', () => {
  it('pours the batter onto the tawa from a ladle, held over it', () => {
    const st = tawa(DISHES.plain_dosa);
    expect(st.step).toBe('pour');
    expect(toolsFor(st.controls(), { kind: 'tawa', step: st.step })).toEqual({ pour: true, items: [{ id: 'pour', look: 'batter', value: null }] });
  });

  it('lays a plate, a leaf or a tumbler, each dragged on itself, then ladles each side from its own ladle', () => {
    const st = plating(DISHES.plain_dosa, { sides: ['sambar'] });
    const t = toolsFor(st.controls(), { kind: 'plating', step: st.step });
    expect(t.pour).toBe(false);
    expect(t.items.map((i) => i.look)).toEqual(BASES.map((b) => `base:${b.id}`));
    expect(t.items[0].value).toBe('plate');
    st.act('tap', 'plate');
    // (the dosa off the pass, dragged onto it)
    expect(toolsFor(st.controls(), { kind: 'plating', step: st.step, dish: 'plain_dosa' })).toEqual({ pour: false, items: [{ id: 'food', look: 'food:plain_dosa', value: 'food' }] });
    st.act('tap', 'food');
    expect(st.view().food).toBe('plain_dosa');
    expect(toolsFor(st.controls(), { kind: 'plating', step: st.step }).items[0].look).toBe('ladle:sambar');
  });

  it('pours the decoction, then the milk, then spoons the sugar one at a time; the pull stays on the pad', () => {
    const st = coffee(DISHES.filter_coffee);
    const at = () => toolsFor(st.controls(), { kind: 'coffee', step: st.step });
    expect(at().items[0].look).toBe('decoction');
    st.act('next');
    expect(at().items[0].look).toBe('milk');
    st.act('next');
    expect(at()).toEqual({ pour: false, items: [{ id: 'spoon', look: 'sugar', value: 'spoon' }] });
    st.act('next');
    expect(st.step).toBe('pour');
    expect(at()).toBeNull();
  });

  it('drops the pieces into the oil one at a time, and leaves turning them to the HUD', () => {
    const st = fryer(DISHES.medu_vada);
    expect(toolsFor(st.controls(), { kind: 'fryer', step: st.step, dish: 'medu_vada' }).items[0]).toEqual({ id: 'drop', look: 'raw:medu_vada', value: 'drop' });
    st.act('next');
    expect(toolsFor(st.controls(), { kind: 'fryer', step: st.step })).toBeNull();
  });

  it('folds the dosa by dragging on the fold you want', () => {
    const st = tawa(DISHES.plain_dosa);
    for (let i = 0; i < 2000 && st.step !== 'fold'; i++) {
      st.act('next');
      st.tick(1 / 30);
    }
    expect(toolsFor(st.controls(), { kind: 'tawa', step: 'fold' }).items.map((i) => i.look)).toEqual(['fold:roll', 'fold:triangle', 'fold:half']);
  });

  it('takes a dish done off the work and onto the ready tray beside it, whenever it’s taken', () => {
    const st = tawa(DISHES.plain_dosa);
    for (let i = 0; i < 4000 && st.step !== 'cook'; i++) {
      if (st.step === 'fold') st.act('tap', 'roll');
      else st.act('next');
      st.tick(1 / 30);
    }
    expect(st.controls().finish).toBe(true);
    expect(onWorktop(st.controls())).toBe(true);
    expect(toolsFor(st.controls(), { kind: 'tawa', step: 'cook', dish: 'plain_dosa' })).toEqual({ pour: false, off: true, items: [{ id: 'tray', look: 'tray:plain_dosa', value: 'next' }] });
  });

  it('leaves what the bins hold, and every circle, wait and cut, to them and the HUD', () => {
    expect(onWorktop({ type: 'circle' })).toBe(false);
    expect(onWorktop({ type: 'wait' })).toBe(false);
    expect(onWorktop({ type: 'cut' })).toBe(false);
    expect(onWorktop({ type: 'tap', options: [{ id: 'onion' }, { id: 'chilli' }] })).toBe(false);
    expect(onWorktop({ type: 'hold' })).toBe(true);
    expect(onWorktop(null)).toBe(false);
  });
});
