import { describe, expect, it } from 'vitest';
import { createCoverClock, createGameplayPadGate, hotbarAfter, hotbarStep, padPressed, slotPadAction } from './pad';
import { click, makeChest, makeScreen } from './rules/gui';
import { makeInventory } from './rules/inventory';

describe('Minecraft controller actions', () => {
  it('uses button edges for inventory, pause and view', () => {
    const snap = { pad: { y: true, start: true, r3: true }, tapped: { y: true, start: true, r3: true } };
    expect(['inventory', 'pause', 'view'].map((name) => padPressed(snap, name))).toEqual([true, true, true]);
    expect(padPressed({ ...snap, tapped: {} }, 'inventory')).toBe(false);
    expect(padPressed(snap, 'jump')).toBe(false);
  });

  it('steps the hotbar once per bumper press and wraps both ways', () => {
    expect(hotbarAfter(0, hotbarStep({ tapped: { lb: true } }))).toBe(8);
    expect(hotbarAfter(8, hotbarStep({ tapped: { rb: true } }))).toBe(0);
    expect(hotbarStep({ pad: { rb: true }, tapped: {} })).toBe(0);
    expect(hotbarStep({ tapped: { lb: true, rb: true } })).toBe(0);
  });

  it('splits and quick-moves stacks through the actual inventory and chest rules', () => {
    const inventory = makeInventory();
    const screen = makeScreen(2);
    inventory.slots[0] = { item: 'dirt', count: 7, damage: 0 };
    click(screen, inventory, slotPadAction({ x: true }, { area: 'inv', index: 0 }));
    expect(screen.cursor.count).toBe(4);
    click(screen, inventory, slotPadAction({ x: true }, { area: 'grid', index: 0 }));
    expect(screen.grid[0].count).toBe(1);
    const chest = makeChest(Array(27).fill(null));
    inventory.slots[1] = { item: 'dirt', count: 5, damage: 0 };
    click(chest, inventory, slotPadAction({ rb: true }, { area: 'inv', index: 1 }));
    expect(chest.slots[0].count).toBe(5);
    expect(slotPadAction({ x: true }, { area: 'invalid', index: 0 })).toBeNull();
  });

  it('holds gameplay controls until released after an inventory screen', () => {
    const gate = createGameplayPadGate();
    const held = { pad: { a: true, rt: true, lx: 1, ry: 0.5 }, tapped: { a: true, rt: true } };
    gate(held, true);
    const after = gate(held, false);
    expect(after.pad).toMatchObject({ a: false, rt: false, lx: 0, ry: 0 });
    expect(after.tapped).toEqual({});
    gate({ pad: {}, tapped: {} }, false);
    expect(gate(held, false).pad).toMatchObject({ a: true, rt: true, lx: 1, ry: 0.5 });
  });
});

describe('Minecraft, the look for a menu over the world', () => {
  it('looks at once, then every quarter second, and every step for a quarter second after a press', () => {
    const clock = createCoverClock(0.25);
    const at = (steps, pressedAt = -1) => steps.map((dt, i) => clock.look(dt, i === pressedAt));
    expect(at([0.016])).toEqual([true]);
    // 16 quiet steps at 60 a second: one look, as the quarter second is up
    expect(at(Array(16).fill(1 / 60)).filter(Boolean)).toHaveLength(1);
    // a press: that step and the next quarter second's every step
    clock.reset();
    clock.look(0.016, false);
    const after = at(Array(20).fill(1 / 60), 2);
    expect(after.slice(2, 17).every(Boolean)).toBe(true);
    expect(after.slice(0, 2)).toEqual([false, false]);
  });

  it('looks at once after a reset', () => {
    const clock = createCoverClock(0.25);
    clock.look(0.016, false);
    expect(clock.look(0.016, false)).toBe(false);
    clock.reset();
    expect(clock.look(0.016, false)).toBe(true);
  });
});
