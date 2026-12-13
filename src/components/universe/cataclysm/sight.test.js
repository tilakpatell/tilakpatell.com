import { describe, expect, it } from 'vitest';
import { PLANET_POWERS } from './arms';
import { createSight, farWords, kindWords, markBox, reachOf, sightPress, verdict } from './sight';

const world = (type, radius, more = {}) => ({ kind: 'planet', row: { id: 'S:0', name: 'Kessa II', type, radius }, system: { id: 'S', star: { class: 'G', size: 160 }, planets: [{}, {}, {}] }, ...more });
const star = (cls, size, planets = 4) => ({ kind: 'star', row: { id: 'S', name: 'Kessa', radius: size }, system: { id: 'S', name: 'Kessa', star: { class: cls, size }, planets: Array.from({ length: planets }, () => ({})) } });

describe('the attack sight', () => {
  it('opens on the first press, fires on the next with a target, and refuses with none or no use left', () => {
    expect(sightPress({ open: false, act: false, target: null, uses: 1 })).toBe('open');
    expect(sightPress({ open: false, act: false, target: null, uses: 0 })).toBe('open'); // (it opens to say when the next is back)
    expect(sightPress({ open: true, act: false, target: world('rock', 30), uses: 1 })).toBe('fire');
    expect(sightPress({ open: true, act: false, target: null, uses: 1 })).toBe('none');
    expect(sightPress({ open: true, act: false, target: world('rock', 30), uses: 0 })).toBe('empty');
    // (a power on: the press is the power's own, its throw or its letting go)
    expect(sightPress({ open: false, act: true, target: null, uses: 0 })).toBe('act');
    expect(sightPress({ open: true, act: true, target: null, uses: 0 })).toBe('act');
  });

  it('names what the target is', () => {
    expect(kindWords(world('rock', 30))).toBe('Rock world');
    expect(kindWords(world('gas', 90))).toBe('Gas giant');
    expect(kindWords(world('ringed', 90))).toBe('Ringed giant');
    expect(kindWords({ kind: 'moon', row: { type: 'icy', radius: 8 } })).toBe('Icy moon');
    expect(kindWords(star('G', 160))).toBe('G-class star');
    expect(kindWords(star('O', 380))).toBe('Blue supergiant, O-class');
    expect(kindWords(star('white dwarf', 70))).toBe('White dwarf');
    expect(kindWords(null)).toBe('');
  });

  it('says what each power will do to what it is on', () => {
    expect(verdict('payload', world('rock', 18)).words).toBe('Breaks apart');
    expect(verdict('payload', world('rock', 40)).words).toBe('Cratered and knocked off its orbit');
    expect(verdict('vaporiser', world('rock', 40)).words).toMatch(/^Boils away in \d+ s$/);
    expect(verdict('lift', world('rock', 40)).words).toBe('Held in the Force, then thrown');
    expect(verdict('magnet', world('rock', 40)).words).toBe('Towed behind the RV');
    // (a sun: a nova that throws its worlds, or for a blue giant a supernova that takes them all)
    const nova = verdict('vaporiser', star('G', 160, 4));
    expect(nova).toMatchObject({ tone: 'big' });
    expect(nova.words).toMatch(/^Goes nova in \d+ s: its 4 worlds thrown$/);
    const big = verdict('vaporiser', star('O', 380, 6));
    expect(big.words).toMatch(/^Supernova in \d+ s: the whole system$/);
    expect(verdict('vaporiser', star('G', 160, 1)).words).toMatch(/its world thrown$/);
    expect(verdict('payload', null).words).toBe('Aim at a world in range');
    expect(verdict('vaporiser', null).words).toBe('Aim at a world or a sun in range');
    expect(PLANET_POWERS.payload.breaks).toBe(24);
  });

  it('puts the mark round the target on the screen, never smaller than a finger', () => {
    const m = markBox([0, 0, 0.5], 30, 1000, 800);
    expect(m).toMatchObject({ x: 500, y: 400, shown: true });
    expect(m.size).toBe(72); // (its edge a little outside the world's)
    expect(markBox([0, 0, 0.5], 2, 1000, 800).size).toBe(48);
    expect(markBox([0, 0, 0.5], 4000, 1000, 800).size).toBe(640); // (four fifths of the short side at most)
    expect(markBox([0.5, -0.5, 0.5], 30, 1000, 800)).toMatchObject({ x: 750, y: 600 });
    // (behind the camera, or off the screen: not shown)
    expect(markBox([0, 0, 1.2], 30, 1000, 800).shown).toBe(false);
    expect(markBox([1.4, 0, 0.5], 30, 1000, 800).shown).toBe(false);
  });

  it('measures to where the map’s own tags do, so the two say one number', () => {
    expect(reachOf(world('rock', 20))).toBeCloseTo(38); // (1.9 radii, places/cards.js's placeReach)
    expect(reachOf(world('rock', 20, { kind: 'moon' }))).toBeCloseTo(38);
    expect(reachOf(star('G', 160))).toBe(320); // (a star: twice its radius)
    expect(reachOf(null)).toBe(0);
  });

  it('says how far in ship-lengths, short', () => {
    expect(farWords(0)).toBe('0');
    expect(farWords(84.24)).toBe('324'); // (to the ship-length, as the map's tags)
    expect(farWords(26)).toBe('100');
    expect(farWords(1200)).toBe('4.6k');
    expect(farWords(26000)).toBe('100k');
  });

  // (a stand-in for AttackSight.jsx's DOM: each part a node with its text and style, found by its class)
  const fakeSight = () => {
    const node = () => ({ textContent: '', hidden: false, props: {}, style: { transform: '', setProperty(k, v) { this.props = { ...this.props, [k]: v }; } } });
    const nodes = {};
    const root = { hidden: true, dataset: {}, clientWidth: 1280, clientHeight: 800, querySelector: (sel) => (nodes[sel] ??= node()) };
    return { root, nodes };
  };
  const at = (o) => ({ power: 'vaporiser', name: 'Planet vaporiser', uses: 1, max: 1, clock: '0:00', phase: 'ready', act: 0, target: null, mark: null, ...o });
  const locked = { name: 'Biamiale', kind: 'Ice world', far: '514', words: 'Boils away in 7 s', tone: 'big' };

  it('writes what it is locked on to, and its mark where the world is', () => {
    const sight = createSight();
    const { root, nodes } = fakeSight();
    sight.place(root, at({ target: locked, mark: { x: 640, y: 150, size: 540, shown: true } }));
    expect(root.hidden).toBe(false);
    expect(root.dataset).toMatchObject({ state: 'locked', tone: 'big' });
    expect(nodes['.universe-sight-target'].textContent).toBe('Biamiale');
    expect(nodes['.universe-sight-range'].textContent).toBe('514');
    expect(nodes['.universe-sight-verdict'].textContent).toBe('Boils away in 7 s');
    expect(nodes['.universe-sight-fire-word'].textContent).toBe('Fire');
    expect(nodes['.universe-sight-mark'].hidden).toBe(false);
    expect(nodes['.universe-sight-mark'].style.transform).toBe('translate(640px, 150px)');
    expect(nodes['.universe-sight-mark'].style.props['--size']).toBe('540px');
    sight.place(root, null);
    expect(root.hidden).toBe(true);
  });

  it('says when the next use is back with none left, and while a power is on what Fire does then', () => {
    const sight = createSight();
    const { root, nodes } = fakeSight();
    sight.place(root, at({ uses: 0, phase: 'charging', clock: '8:57' }));
    expect(root.dataset.state).toBe('empty');
    expect(nodes['.universe-sight-verdict'].textContent).toBe('Next use in 8:57');
    expect(nodes['.universe-sight-mark'].hidden).toBe(true);
    sight.place(root, at({ phase: 'active', target: locked, act: 0.25 }));
    expect(root.dataset.state).toBe('active');
    expect(nodes['.universe-sight-fire-word'].textContent).toBe('Stop');
    expect(nodes['.universe-sight-verdict'].textContent).toBe('Boils away in 7 s');
    expect(nodes['.universe-sight-bar'].style.props['--fill']).toBe('0.25');
    sight.place(root, at({ power: 'lift', phase: 'active', target: locked }));
    expect(nodes['.universe-sight-fire-word'].textContent).toBe('Throw');
  });
});
