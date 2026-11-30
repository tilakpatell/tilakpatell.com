import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { audioContext } from '../../../lib/audio';
import HomeOffer from './HomeOffer';
import { NAV } from '../words';

// The part run by hand, as React would run it, for what a press does (there’s
// no DOM here: online/PartyDialog.test.jsx's way): its hooks kept between
// runs, its effects run after each and again till its state settles. Only
// while `H.on`: the markup tests render through React’s own hooks.
const H = vi.hoisted(() => ({ on: false, hooks: [], at: 0, effects: [], dirty: false }));
vi.mock('react', async (load) => {
  const React = await load();
  const same = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  const slot = (make) => {
    const i = H.at++;
    H.hooks[i] ??= make();
    return H.hooks[i];
  };
  const own = {
    useState(init) {
      const s = slot(() => ({ v: typeof init === 'function' ? init() : init }));
      s.set ??= (next) => {
        const v = typeof next === 'function' ? next(s.v) : next;
        if (Object.is(v, s.v)) return;
        s.v = v;
        H.dirty = true;
      };
      return [s.v, s.set];
    },
    useRef: (current) => slot(() => ({ current })),
    useEffect(fn, deps) {
      const s = slot(() => ({}));
      if (same(s.deps, deps)) return;
      H.effects.push(() => {
        s.deps = deps;
        fn();
      });
    },
  };
  const either = (name) => (...args) => (H.on ? own[name](...args) : React[name](...args));
  return { ...React, ...Object.fromEntries(Object.keys(own).map((name) => [name, either(name)])) };
});
// (the sound's unlock, watched: asked for inside the press or not)
vi.mock('../../../lib/audio', async (load) => ({ ...(await load()), audioContext: vi.fn(() => null) }));

// runs it with these props till it settles: → what it drew
function run(props) {
  H.on = true;
  try {
    for (let n = 0; n < 20; n++) {
      H.at = 0;
      H.effects = [];
      H.dirty = false;
      const out = HomeOffer(props);
      if (H.dirty) continue;
      for (const fx of H.effects) fx();
      if (!H.dirty) return out;
    }
  } finally {
    H.on = false;
  }
  throw new Error('it never settles');
}

const READY = { ready: true, wait: 0, why: null };
const CHARGING = { ready: false, wait: 3.2, why: 'charging' };
const JAMMED = { ready: false, wait: 0, why: 'interdicted' };
const FAR = { x: 9.6e6, y: 0, z: 0, heading: 0, speed: 0 };
const f = () => {};

describe('the nav map’s Home', () => {
  it('is one house button, in the glossary’s words, for a ship far out that can fly', () => {
    const html = renderToStaticMarkup(<HomeOffer ship={FAR} canFly hyper={READY} onHome={f} />);
    const buttons = html.match(/<button[^>]*>[^<]*<\/button>/g) ?? [];
    expect(buttons).toHaveLength(1);
    const [b] = buttons;
    expect(b).toMatch(/class="[^"]*\bbtn\b[^"]*\bnavmap-home\b[^"]*"/);
    expect(b).toContain(`title="${NAV.homeTitle}"`);
    expect(b).toContain(`>${NAV.home}</button>`);
    expect(b).not.toMatch(/\s(aria-)?disabled(=|>|\s)/); // (an attribute, not the class list's aria-disabled: variant)
  });
  it('isn’t there for a ship that can’t fly, or one near home', () => {
    expect(renderToStaticMarkup(<HomeOffer ship={FAR} canFly={false} hyper={READY} onHome={f} />)).toBe('');
    expect(renderToStaticMarkup(<HomeOffer ship={{ x: 0, y: 0, z: 300, heading: 0, speed: 0 }} canFly hyper={READY} onHome={f} />)).toBe('');
  });
  it('unlocks the sound inside the press, so a jump that waits out its charge or its jam still sounds', () => {
    for (const hyper of [READY, CHARGING, JAMMED]) {
      const why = hyper.why ?? 'ready';
      H.hooks = [];
      vi.mocked(audioContext).mockClear();
      const onHome = vi.fn(() => expect(audioContext, `${why}: the sound unlocked before the jump`).toHaveBeenCalled());
      const props = { ship: FAR, canFly: true, hyper, onHome };
      const b = run(props);
      expect(audioContext, why).not.toHaveBeenCalled(); // (not by drawing it: only by a press)
      b.props.onClick();
      expect(audioContext, why).toHaveBeenCalledTimes(1);
      expect(onHome, why).toHaveBeenCalledTimes(hyper.ready ? 1 : 0);
      if (hyper.ready) continue;
      // (it waits, saying so, and goes the moment the jump's ready, from its effect: outside the press)
      expect(run(props).props['aria-disabled'], why).toBe(true);
      expect(onHome, why).not.toHaveBeenCalled();
      run({ ...props, hyper: READY });
      expect(onHome, why).toHaveBeenCalledTimes(1);
      expect(audioContext, why).toHaveBeenCalledTimes(1);
    }
  });
});
