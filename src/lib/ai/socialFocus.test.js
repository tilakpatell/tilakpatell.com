import { describe, expect, it } from 'vitest';
import { createSocialFocus } from './socialFocus';

describe('held character focus', () => {
  it('locks one actor, consumes a single choice and drains held buttons on exit', () => {
    const focus = createSocialFocus();
    focus.step({}, 7);
    expect(focus.step({ lt: true }, 7).target).toBe(7);
    expect(focus.step({ lt: true, x: true }, 7).action).toBe('greet');
    expect(focus.step({ lt: true, x: true }, 7).action).toBeNull();
    expect(focus.step({ lt: true, x: true }, 8)).toEqual({ owns: true, target: null, action: null });
    expect(focus.step({ x: true }, 8).owns).toBe(true);
    expect(focus.step({}, 8).owns).toBe(false);
    expect(focus.step({ lt: true, a: true }, 8).action).toBe('talk');
  });

  it('does not steal an ordinary trigger hold outside an encounter', () => {
    const focus = createSocialFocus();
    focus.step({}, null);
    expect(focus.step({ lt: true }, null).owns).toBe(false);
    expect(focus.step({ lt: true, y: true }, 'new').owns).toBe(false);
  });

  it('disarms after disconnect, device switch, focus loss and menu ownership', () => {
    const focus = createSocialFocus();
    const held = { index: 0, lt: true, y: true };
    focus.step({ index: 0 }, 'guard');
    expect(focus.step(held, 'guard').action).toBe('challenge');
    expect(focus.step({ ...held, index: 1 }, 'guard').action).toBeNull();
    focus.step(null, null);
    expect(focus.step(held, 'guard').target).toBeNull();
    focus.step({}, 'guard', false);
    expect(focus.step(held, 'guard').target).toBeNull();
    focus.step({}, 'guard');
    expect(focus.step({ lt: true }, 'guard').target).toBe('guard');
    focus.reset();
    expect(focus.step(held, 'guard')).toEqual({ target: null, action: null, owns: true });
  });
});
