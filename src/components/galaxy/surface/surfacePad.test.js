import { describe, expect, it } from 'vitest';
import { createNpcFocus, createSurfacePadGate, surfacePad } from './surfacePad';

describe('surface controller', () => {
  it('maps the sticks and contextual action to movement and talk/use', () => {
    expect(surfacePad({ lx: 0.6, ly: -0.5, rx: 0.4, ry: -0.3, x: true }, null)).toMatchObject({ x: 0.6, y: 0.5, lookX: 0.4, lookY: -0.3, act: true });
    expect(surfacePad({ x: true }, { x: true }).act).toBe(false);
  });
  it('sends holds and releases separately and clears on disconnect', () => {
    expect(surfacePad({ rt: true, lt: true, rb: true, l3: true }, null)).toMatchObject({ fire: true, block: true, powerHeld: true, run: true, fireDown: true });
    expect(surfacePad(null, { rt: true, down: true })).toMatchObject({ fire: false, fireUp: true, emoteUp: true, x: 0, y: 0 });
  });
  it('requires sticks and buttons used in a panel to return to rest', () => {
    const gate = createSurfacePadGate();
    const held = { lx: 0.7, ry: -0.5, rt: true, x: true };
    expect(gate(held, true)).toBeNull();
    expect(gate(held, false)).toMatchObject({ lx: 0, ry: 0, rt: false, x: false });
    gate({ lx: 0, ry: 0, rt: false, x: false }, false);
    expect(gate(held, false)).toMatchObject(held);
    gate(held, true);
    expect(gate(null, false)).toBeNull();
    expect(gate(held, false)).toMatchObject(held);
  });
});

describe('NPC focus', () => {
  const npc = { actor: {}, greet: true, quest: true };
  it('only enters on a fresh trigger press with an available person', () => {
    const sample = createNpcFocus();
    expect(sample({ lt: true }, null).focus).toBeNull();
    expect(sample({ lt: true }, npc).focus).toBeNull();
    sample({ lt: false }, npc);
    expect(sample({ lt: true }, npc).focus).toBe(npc);
  });
  it('routes only available choices and does not replay held actions into gameplay', () => {
    const sample = createNpcFocus();
    sample({ lt: false }, npc);
    const focus = sample({ lt: true }, npc);
    expect(focus.gameplay.lt).toBe(false);
    const choice = sample({ lt: true, y: true, rt: true }, npc);
    expect(choice.action).toBe('greet');
    expect(choice.actor).toBe(npc.actor);
    expect(choice.gameplay).toMatchObject({ lt: false, y: false, rt: false });
    expect(sample({ lt: true, y: true, rt: true }, npc).gameplay).toMatchObject({ lt: false, y: false, rt: false });
    sample({ lt: false, y: false, rt: false }, npc);
    expect(sample({ lt: true, rt: true }, null).gameplay).toMatchObject({ lt: true, rt: true });
  });
  it('closes on an overlay, disconnect, missing target or cancel', () => {
    const sample = createNpcFocus();
    sample({ lt: false }, npc);
    sample({ lt: true }, npc);
    expect(sample({ lt: true, b: true }, npc).focus).toBeNull();
    expect(sample({ lt: true }, npc).focus).toBeNull();
    sample({ lt: false }, npc);
    sample({ lt: true }, npc);
    expect(sample({ lt: true }, null).focus).toBeNull();
    sample(null, null);
    expect(sample({ lt: true }, npc).focus).toBeNull();
  });
  it('does not leak a face button pressed as focus is released or a target disappears', () => {
    const sample = createNpcFocus();
    sample({ lt: false }, npc);
    sample({ lt: true }, npc);
    expect(sample({ lt: false, x: true }, npc).gameplay.x).toBe(false);
    expect(sample({ lt: false, x: true }, npc).gameplay.x).toBe(false);
    sample({ lt: false, x: false }, npc);
    expect(sample({ lt: false, x: true }, npc).gameplay.x).toBe(true);
  });
  it('requires movement sticks used during focus to return to centre before walking resumes', () => {
    const sample = createNpcFocus();
    sample({ lt: false, lx: 0, ly: 0 }, npc);
    expect(sample({ lt: true, lx: 0.7, ly: -0.4 }, npc).gameplay).toMatchObject({ lx: 0, ly: 0 });
    expect(sample({ lt: false, lx: 0.7, ly: -0.4 }, npc).gameplay).toMatchObject({ lx: 0, ly: 0 });
    sample({ lt: false, lx: 0, ly: 0 }, npc);
    expect(sample({ lt: false, lx: 0.7, ly: -0.4 }, npc).gameplay).toMatchObject({ lx: 0.7, ly: -0.4 });
  });
});
