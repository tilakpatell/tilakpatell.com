import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ on: false }));
vi.mock('../../lib/handheld', async (actual) => ({ ...(await actual()), handheld: () => phone.on }));

const { BIG_SCREEN_EVENT } = await import('../../lib/handheld');
const { goOrAsk } = await import('./go');

describe('a way to a page asked for in code', () => {
  const asked = [];
  beforeEach(() => vi.stubGlobal('window', { dispatchEvent: (e) => e.type === BIG_SCREEN_EVENT && asked.push(e.detail) }));
  afterEach(() => {
    vi.unstubAllGlobals();
    phone.on = false;
    asked.length = 0;
  });

  it('goes anywhere on anything bigger than a phone', () => {
    const navigate = vi.fn();
    for (const to of ['/universe', '/middle-earth', '/', '/terminal']) expect(goOrAsk(navigate, to)).toBe(true);
    expect(navigate.mock.calls.map((c) => c[0])).toEqual(['/universe', '/middle-earth', '/', '/terminal']);
    expect(asked).toEqual([]);
  });

  it('asks through the card on a phone for a place only a bigger screen has, and goes nowhere', () => {
    phone.on = true;
    const navigate = vi.fn();
    expect(goOrAsk(navigate, '/middle-earth')).toBe(false);
    expect(goOrAsk(navigate, '/universe')).toBe(false);
    expect(goOrAsk(navigate, '/deathstar#trench')).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
    expect(asked.map((d) => d.path)).toEqual(['/middle-earth', '/universe', '/deathstar']);
    expect(asked[0].name).toBeTruthy(); // (the world by its name)
  });

  it('stays put on a phone asked for the front door, saying nothing, as the gate does', () => {
    phone.on = true;
    const navigate = vi.fn();
    expect(goOrAsk(navigate, '/')).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
    expect(asked).toEqual([]);
  });

  it('goes on a phone to a classic page, its search and options kept', () => {
    phone.on = true;
    const navigate = vi.fn();
    expect(goOrAsk(navigate, '/travel?place=agra', { replace: true })).toBe(true);
    expect(goOrAsk(navigate, { pathname: '/resume' })).toBe(true);
    expect(navigate.mock.calls).toEqual([['/travel?place=agra', { replace: true }], [{ pathname: '/resume' }, undefined]]);
    expect(asked).toEqual([]);
  });
});
