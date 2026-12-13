import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGalaxyAids, galaxyAidsLive, galaxyHold } from './aids';

// (a crew's hold as the market keeps it, by crew id, for what the aids ask of one: count, remove, add)
const createMarket = () => {
  const holds = new Map();
  return {
    hold(crew) {
      if (!holds.has(crew)) {
        const n = {};
        holds.set(crew, { count: (g) => n[g] ?? 0, add: (g, k) => (n[g] = (n[g] ?? 0) + k), remove: (g, k) => {
          const took = Math.min(k, n[g] ?? 0);
          n[g] = (n[g] ?? 0) - took;
          return Array.from({ length: took }, () => ({ good: g }));
        } });
      }
      return holds.get(crew);
    },
  };
};

const setup = ({ goods = { cells: 2, ammo: 1 }, state: over = {}, props: p = {}, hunters = null, war = null, ammo = 4 } = {}) => {
  const market = createMarket();
  const hold = market.hold('xwing', 16);
  for (const [g, n] of Object.entries(goods)) hold.add(g, n);
  const state = { ship: {}, kind: 'xwing', core: { hold: 16 }, shield: 48, clock: 100, hitAt: 95, ...over };
  const rack = { ammo, ammoMax: 4, reload() { this.ammo = this.ammoMax; } };
  const events = [];
  const aids = createGalaxyAids({ state, props: () => ({ market, frozen: false, ...p }), arms: () => rack, flying: () => Boolean(state.ship), hunters, war, emit: (e) => events.push(e), invalidate: () => {} });
  return { aids, hold: market.hold('xwing', 16), state, rack, events };
};

describe('a fight’s aids in the galaxy', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('takes the crew’s hold from the market, the map’s, and none without a crew or a market', () => {
    const market = createMarket();
    market.hold('xwing', 16).add('cells', 1);
    expect(galaxyHold(market, 'xwing', { hold: 16 }).count('cells')).toBe(1);
    expect(galaxyHold(market, null, { hold: 16 })).toBe(null);
    expect(galaxyHold(null, 'xwing', { hold: 16 })).toBe(null);
  });

  it('works only flying, not wrecked, going down, jumping, frozen or shut in a hangar', () => {
    expect(galaxyAidsLive({ ship: {} }, false)).toBe(true);
    expect(galaxyAidsLive({ ship: null }, false)).toBe(false);
    expect(galaxyAidsLive({ ship: {}, crash: {} }, false)).toBe(false);
    expect(galaxyAidsLive({ ship: {}, dive: {} }, false)).toBe(false);
    expect(galaxyAidsLive({ ship: {}, jump: { phase: 'align' } }, false)).toBe(false);
    expect(galaxyAidsLive({ ship: {}, enclosed: true }, false)).toBe(false);
    expect(galaxyAidsLive({ ship: {} }, true)).toBe(false);
  });

  it('spends a cell on 4: the shields back 40, one fewer aboard, said on the page’s line', () => {
    const { aids, hold, state, events } = setup();
    expect(aids.key('4', false)).toBe(true);
    expect(state.shield).toBe(88);
    expect(hold.count('cells')).toBe(1);
    expect(events).toContainEqual({ type: 'aid', good: 'cells' });
    expect(events.find((e) => e.type === 'note')?.text).toMatch(/cell/i);
  });

  it('a stick click from the galaxy’s pad table spends the same way', () => {
    const { aids, hold, rack } = setup({ ammo: 1 });
    aids.press('ammo');
    expect(rack.ammo).toBe(4);
    expect(hold.count('ammo')).toBe(0);
  });

  it('a refusal spends nothing: a full rack keeps its pack, and frozen under a menu nothing is used', () => {
    const full = setup({ ammo: 4 });
    full.aids.key('5', false);
    expect(full.hold.count('ammo')).toBe(1);
    expect(full.events.find((e) => e.type === 'note')?.text).toBe('Already full.');
    const frozen = setup({ props: { frozen: true } });
    expect(frozen.aids.key('4', false)).toBe(true); // (the key is the aid's, so it moves nothing else)
    expect(frozen.hold.count('cells')).toBe(2);
    expect(frozen.state.shield).toBe(48);
  });

  it('says none aboard with no crew’s hold', () => {
    const { aids, events } = setup({ state: { kind: null } });
    aids.key('4', false);
    expect(events.find((e) => e.type === 'note')?.text).toBe('None aboard.');
  });

  it('shows the chips in a fight only: hunters after you or the system’s battle on, or a hit lately', () => {
    // (no DOM in the tests: a button is its data and its listener, the box what it holds)
    vi.stubGlobal('document', { createElement: () => ({ dataset: {}, setAttribute() {}, addEventListener() {} }) });
    const el = { hidden: true, replaceChildren(...k) { this.children = k; } };
    const calm = setup({ state: { hitAt: -1e9 } });
    calm.aids.place(el);
    expect(el.hidden).toBe(true);
    const battle = setup({ state: { hitAt: -1e9 }, war: { on: { id: 'b' } } });
    battle.aids.place(el);
    expect(el.hidden).toBe(false);
    expect(el.children.map((b) => b.dataset.aid)).toEqual(['cells', 'ammo']);
  });
});
