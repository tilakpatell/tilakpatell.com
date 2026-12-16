import { isValidElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import FlightHud from './FlightHud';
import { MenuItem, Objective, Prompt, Stick, TouchButton, far } from '../../../runtime/hud';
import { FOOT_WORDS } from '../../universe/shared/foot';

// the HUD's elements, read without a DOM: every element it hands the kit,
// through its slots and a prompt's alt
function walk(node, out = []) {
  if (Array.isArray(node)) {
    for (const n of node) walk(n, out);
    return out;
  }
  if (!isValidElement(node)) return out;
  out.push(node);
  for (const v of Object.values(node.props)) if (Array.isArray(v) || isValidElement(v)) walk(v, out);
  return out;
}
const hud = (props) => walk(FlightHud({ name: 'Quxiai', planets: [], numbers: { current: {} }, onLanding: vi.fn(), onShared: vi.fn(), ...props }));
// the foot's one prompt, as it says itself (its key and verb), and its alt's
const prompts = (els) => els.filter((e) => e.type === Prompt).map((e) => [e.props.k, e.props.verb].join(' '));
const land = (phase, can = {}, more = {}) => ({ phase, can: { land: false, out: false, in: false, takeoff: false, leave: false, ...can }, back: null, ship: null, ...more });

describe('the flight’s HUD, landing', () => {
  it('offers nothing while flying with nothing to land on: the shared world’s turret is B and X, and the Menu’s', () => {
    expect(prompts(hud({ shared: { build: true, unbuild: true } }))).toEqual([]);
    expect(prompts(hud({ shared: { build: true, unbuild: false }, landing: land('fly') }))).toEqual([]);
    const onShared = vi.fn();
    const items = hud({ onShared, shared: { build: true, unbuild: true }, landing: land('fly') }).filter((e) => e.type === MenuItem);
    items.find((e) => e.props['aria-keyshortcuts'] === 'B').props.onClick();
    items.find((e) => e.props['aria-keyshortcuts'] === 'X').props.onClick();
    expect(onShared.mock.calls).toEqual([['build'], ['unbuild']]);
    // (on foot the turret is no one's)
    expect(hud({ shared: { build: true, unbuild: true }, landing: land('walk') }).some((e) => e.type === MenuItem && ['B', 'X'].includes(e.props['aria-keyshortcuts']))).toBe(false);
  });

  it('offers L to land, and nothing beside it', () => {
    expect(prompts(hud({ landing: land('fly', { land: true }) }))).toEqual(['L Land']);
    expect(prompts(hud({ shared: { build: true, unbuild: true }, landing: land('fly', { land: true }) }))).toEqual(['L Land']);
  });

  it('keeps the picture clean: the speed and the height alone, no name card, no minimap, the map in the Menu', () => {
    const numbers = { current: {} };
    const map = { spec: {}, source: () => null, open: false, onOpenChange: vi.fn() };
    const els = walk(FlightHud({ name: 'Quxiai', planets: [], numbers, map, onLanding: vi.fn(), landing: land('fly') }));
    const gauge = els.find((e) => e.props.className?.includes?.('fly-gauge'));
    expect(gauge.props.children.filter((c) => c?.type === 'small').map((c) => c.props.children)).toEqual(['m/s', 'm']);
    expect(els.find((e) => e.type === 'h1').props.className).toBe('sr-only');
    els.find((e) => e.type === MenuItem && e.props['aria-keyshortcuts'] === 'M').props.onClick();
    expect(map.onOpenChange).toHaveBeenCalledWith(true);
    // (on foot the gauge is put away)
    expect(walk(FlightHud({ name: 'Quxiai', planets: [], numbers, onLanding: vi.fn(), landing: land('walk') })).some((e) => e.props.className?.includes?.('fly-gauge'))).toBe(false);
  });

  it('gets out or takes off once down, and gets back in only by the ship', () => {
    expect(prompts(hud({ shared: { build: true }, landing: land('down', { out: true, takeoff: true }) }))).toEqual(['G Get out', 'T Take off']);
    expect(prompts(hud({ shared: { build: true }, landing: land('walk', { in: true }, { ship: 'The Falcon', back: { dist: 9.2 } }) }))).toEqual(['G Get back in the Falcon']);
    expect(prompts(hud({ landing: land('walk', { in: false }, { ship: 'The Falcon', back: { dist: 40 } }) }))).toEqual([]);
    for (const phase of ['land', 'lift', 'leave']) expect(prompts(hud({ shared: { build: true, unbuild: true }, landing: land(phase) })), phase).toEqual([]);
  });

  it('offers H to harvest a generated planet while walking it, beside getting back in', () => {
    const harvest = { onClick: vi.fn() };
    expect(prompts(hud({ harvest, landing: land('walk', { in: false }, { ship: 'The Falcon', back: { dist: 40 } }) }))).toEqual(['H Harvest']);
    expect(prompts(hud({ harvest, landing: land('walk', { in: true }, { ship: 'The Falcon', back: { dist: 3 } }) }))).toEqual(['G Get back in the Falcon', 'H Harvest']);
    expect(prompts(hud({ harvest, landing: land('down', { out: true, takeoff: true }) }))).toEqual(['G Get out', 'T Take off']); // (only on foot)
    hud({ harvest, landing: land('walk') }).find((e) => e.type === Prompt && e.props.k === 'H').props.onClick();
    expect(harvest.onClick).toHaveBeenCalledTimes(1);
  });

  it('offers the other one of the crew on X and the portal gun on F, on foot', () => {
    const harvest = { onClick: vi.fn() };
    const crew = { who: 'Rick', mate: 'Morty', armed: true };
    expect(prompts(hud({ landing: land('walk', { in: false }, { crew }) }))).toEqual(['X Play Morty', 'F Fire the portal gun']);
    expect(prompts(hud({ harvest, landing: land('walk', { in: true }, { ship: 'The Space Cruiser', crew }) }))).toEqual(['G Get back in the Space Cruiser', 'H Harvest', 'X Play Morty', 'F Fire the portal gun']);
    // (a crew with no gun out here swaps and no more; one alone has neither)
    expect(prompts(hud({ landing: land('walk', {}, { crew: { who: 'Chewie', mate: 'Han', armed: false } }) }))).toEqual(['X Play Han']);
    expect(prompts(hud({ landing: land('walk', {}, { crew: { who: 'Walt', mate: null, armed: false } }) }))).toEqual([]);
    expect(prompts(hud({ landing: land('down', { out: true, takeoff: true }, { crew: null }) }))).toEqual(['G Get out', 'T Take off']);
    const onLanding = vi.fn();
    const els = hud({ onLanding, landing: land('walk', {}, { crew }) });
    els.find((e) => e.type === Prompt && e.props.k === 'X').props.onClick();
    els.find((e) => e.type === Prompt && e.props.k === 'F').props.onClick();
    expect(onLanding.mock.calls).toEqual([['swap'], ['fire']]);
  });

  it('shows the way back to the ship while walking', () => {
    const els = hud({ landing: land('walk', {}, { ship: 'The Falcon', back: { dist: 1234 } }) });
    const line = els.filter((e) => e.type === Objective);
    expect(line.map((e) => e.props.text)).toEqual([FOOT_WORDS.back('The Falcon', far(1234))]);
    expect(line[0].props.text).toBe('The Falcon · 1.2 km');
    expect(hud({ landing: land('down', { out: true }) }).filter((e) => e.type === Objective)).toEqual([]);
    // (with no ship's name yet, the ship)
    expect(hud({ landing: land('walk', {}, { back: { dist: 30 } }) }).find((e) => e.type === Objective).props.text).toBe('The ship · 30 m');
  });

  it('presses what it shows, as the keys do', () => {
    const onLanding = vi.fn();
    const click = (landing, k) => hud({ onLanding, landing }).find((e) => e.type === Prompt && e.props.k === k).props.onClick();
    click(land('fly', { land: true }), 'L');
    click(land('down', { out: true, takeoff: true }), 'G');
    click(land('down', { out: true, takeoff: true }), 'T');
    click(land('walk', { in: true }, { back: { dist: 3 } }), 'G');
    expect(onLanding.mock.calls.map((c) => c[0])).toEqual(['land', 'out', 'takeoff', 'board']);
    // (the touch buttons are the prompts themselves)
    const touch = hud({ onLanding, touch: true, landing: land('down', { out: true, takeoff: true }) }).filter((e) => e.type === Prompt);
    expect(touch.every((e) => e.props.touch === true)).toBe(true);
  });

  it('walks with the stick on foot, and puts the throttle away', () => {
    const thumbs = (landing) => {
      const els = hud({ touch: true, onStick: vi.fn(), onThrottle: vi.fn(), landing });
      return { stick: els.filter((e) => e.type === Stick).map((e) => e.props.label), throttle: els.filter((e) => e.type === TouchButton).map((e) => e.props['aria-label']) };
    };
    expect(FOOT_WORDS.walk).toBe('Walk');
    expect(thumbs(land('walk', {}, { back: { dist: 30 } }))).toEqual({ stick: [FOOT_WORDS.walk], throttle: [] });
    // (flying, and parked, where + lifts off, as ever)
    for (const landing of [null, land('fly'), land('down', { out: true, takeoff: true })]) expect(thumbs(landing)).toEqual({ stick: ['Fly'], throttle: ['Faster', 'Slower'] });
  });

  it('takes off from the Menu, where it can', () => {
    const onLanding = vi.fn();
    const items = (landing) => hud({ onLanding, landing }).filter((e) => e.type === MenuItem && e.props.children === FOOT_WORDS.takeoff);
    expect(items(land('fly'))).toEqual([]);
    expect(items(null)).toEqual([]);
    const [item] = items(land('fly', { leave: true }));
    item.props.onClick();
    expect(onLanding).toHaveBeenCalledWith('takeoff');
  });

  it('offers nothing while the way in flies itself, its thumbs coming only as the stick may be had', () => {
    const arriving = hud({ touch: true, onStick: vi.fn(), onThrottle: vi.fn(), landing: land('arrive') });
    expect(prompts(arriving)).toEqual([]);
    expect(arriving.some((e) => e.type === Stick)).toBe(false);
    expect(arriving.some((e) => e.type === TouchButton)).toBe(false);
    const still = hud({ touch: true, onStick: vi.fn(), onThrottle: vi.fn(), landing: land('arrive', { take: true }) });
    expect(prompts(still)).toEqual([]);
    expect(still.some((e) => e.type === Stick)).toBe(true);
    expect(still.filter((e) => e.type === TouchButton).every((e) => e.props.size >= 44)).toBe(true);
  });

  it('puts the gauge away while the way in flies itself, and back at the hand-over', () => {
    const root = (landing) => FlightHud({ name: 'Quxiai', planets: [], numbers: { current: {} }, onLanding: vi.fn(), touch: true, landing });
    expect(root(land('arrive')).props['data-arriving']).toBe(true);
    // (a skim's stick to be had, a crash at rest, a smooth arrival flown on, no landing at all)
    expect(root(land('arrive', { take: true })).props['data-arriving']).toBeUndefined();
    expect(root(land('down')).props['data-arriving']).toBeUndefined();
    expect(root(land('fly')).props['data-arriving']).toBeUndefined();
    expect(root(null).props['data-arriving']).toBeUndefined();
  });
});
