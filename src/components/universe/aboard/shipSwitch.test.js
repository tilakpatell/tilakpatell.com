import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { FULL_BRIDGE_ROUTE, LIFT_CAR_DECKS, LIFT_DECKS, SHIP_ORDER, VEIL_CAP_MS, actionsForState, liftDeckOf, liftKeyFor, nextCharacterShip, planShipSwitch, veilLifts } from './shipSwitch';
import ShipSwitchBar from './ShipSwitchBar.jsx';
import DestroyerFlightBar from './DestroyerFlightBar.jsx';
import { SHIP_SIZE } from '../scale';

describe('shipSwitch', () => {
  it('orders every playable character ship cleanly and cycles without bounds errors', () => {
    expect([...SHIP_ORDER].sort()).toEqual(Object.keys(SHIP_SIZE).sort());
    expect(nextCharacterShip('falcon', 1)).toBe('destroyer');
    expect(nextCharacterShip('rv', 1)).toBe('falcon');
    expect(nextCharacterShip('falcon', -1)).toBe('rv');
    expect(nextCharacterShip('unknown', 1)).toBe('falcon');
  });

  it('cleanly leaves a Falcon walk and releases pointer lock when switching ships', () => {
    const plan = planShipSwitch({
      fromKind: 'falcon',
      toKind: 'destroyer',
      seat: 'cockpit',
      walkAboard: true,
      deckAboard: false,
      shipLiftOpen: false,
    });
    expect(plan.changingShip).toBe(true);
    expect(plan.leaveWalk).toBe(true);
    expect(plan.abortDock).toBe(false);
    expect(plan.releasePointerLock).toBe(true);
    expect(plan.clearWalkWanted).toBe(true);
    // Star Destroyer has no cockpit, so seat degrades cleanly to chase.
    expect(plan.nextSeat).toBe('chase');
    expect(plan.nextInterior).toBe('chase');
    expect(plan.clearHudStates).toEqual({ onFoot: false, inStation: false, aboard: false, shipLift: false, holoOpen: false, stall: null });
  });

  it('aborts Star Destroyer decks and closes ShipLift when switching to another character ship', () => {
    const plan = planShipSwitch({
      fromKind: 'destroyer',
      toKind: 'xwing',
      seat: 'chase',
      walkAboard: false,
      deckAboard: true,
      shipLiftOpen: true,
    });
    expect(plan.abortDock).toBe(true);
    expect(plan.closeShipLift).toBe(true);
    expect(plan.releasePointerLock).toBe(true);
    expect(plan.nextSeat).toBe('chase');
    expect(plan.nextInterior).toBe('chase');
    expect(plan.clearHudStates.shipLift).toBe(false);
  });

  it('keeps Star Destroyer decks alive when moving from command deck to tactical hologram or ShipLift', () => {
    const toHolo = planShipSwitch({ fromKind: 'destroyer', toKind: 'destroyer', deckAboard: true, targetMode: 'decks' });
    expect(toHolo.abortDock).toBe(false);
    expect(toHolo.nextInterior).toBe('decks');

    const toLift = planShipSwitch({ fromKind: 'destroyer', toKind: 'destroyer', deckAboard: true, targetMode: 'lift' });
    expect(toLift.abortDock).toBe(false);
    expect(toLift.nextInterior).toBe('lift');
  });

  it('boards the Star Destroyer at her bridge from outside, and not again once aboard', () => {
    const fromOutside = planShipSwitch({ fromKind: 'destroyer', toKind: 'destroyer', targetMode: 'decks' });
    expect(fromOutside.nextInterior).toBe('decks');
    expect(fromOutside.entry).toBe('bridge');

    const fromFalcon = planShipSwitch({ fromKind: 'falcon', toKind: 'destroyer', walkAboard: true, targetMode: 'keep' });
    expect(fromFalcon.entry).toBe('bridge');

    expect(planShipSwitch({ fromKind: 'destroyer', toKind: 'destroyer', deckAboard: true, targetMode: 'lift' }).entry).toBeNull();
    expect(planShipSwitch({ fromKind: 'destroyer', toKind: 'destroyer', targetMode: 'chase' }).entry).toBeNull();
    // (a ship with no entry of its own walks in where it always did)
    expect(planShipSwitch({ fromKind: 'falcon', toKind: 'falcon', targetMode: 'walk' }).entry).toBeNull();
  });

  it('offers ShipLift a button for every connected deck, each a start the tour takes', () => {
    expect(LIFT_DECKS.map((d) => d.label)).toEqual(['Bridge', 'Corridor', 'Battery', 'Flight control', 'Hangar']);
    expect(LIFT_DECKS.map((d) => d.id)).toEqual(['bridge', 'corridor', 'gunnery', 'control', 'hangar']);
    expect(liftDeckOf('bridge')).toBe('bridge');
    expect(liftDeckOf('gunnery')).toBe('gunnery');
    expect(liftDeckOf('nowhere')).toBe('hangar');
    expect(liftDeckOf(undefined)).toBe('hangar');
  });

  it('rides the lift car on 1 to 4 in its panel’s order, and only standing in it', () => {
    // (liftCar.js's DECKS read from its source: importing it brings the hull's three.js along)
    const source = readFileSync(new URL('../../../runtime/imperial/liftCar.js', import.meta.url), 'utf8');
    const block = /export const DECKS = Object\.freeze\(\[([\s\S]*?)\]\);/.exec(source)[1];
    expect(LIFT_CAR_DECKS).toEqual([...block.matchAll(/deck: '([a-z]+)'/g)].map((m) => m[1]));
    expect(['Digit1', 'Digit2', 'Digit3', 'Digit4'].map((code) => liftKeyFor(code, 'lift'))).toEqual(['command', 'battery', 'control', 'flight']);
    expect(liftKeyFor('Numpad3', 'lift')).toBe('control');
    for (const code of ['Digit0', 'Digit5', 'Digit6', 'Digit7', 'KeyE', 'Space', '', undefined]) expect(liftKeyFor(code, 'lift')).toBeNull();
    // (the digits are another's everywhere else: the helm's attacks 1 to 5, the duel's forms 1 to 7, the Emperor's choices 1 to 4)
    const digits = Array.from({ length: 9 }, (_, i) => `Digit${i + 1}`);
    for (const mode of ['walk', 'helm', 'commanding', 'holo-rts', 'duel', 'palpatine', 'sortie', 'npc-focus', null, undefined]) {
      expect(digits.map((code) => liftKeyFor(code, mode)).filter(Boolean)).toEqual([]);
    }
  });

  it('lifts the veil when the tour is ready in the new room, or at its cap', () => {
    expect(veilLifts({ ready: 'true', room: 'corridor', from: 'bridge' })).toBe(true);
    expect(veilLifts({ ready: true, room: 'corridor', from: 'bridge' })).toBe(true);
    expect(veilLifts({ ready: 'true', room: 'bridge', from: 'bridge', to: 'corridor' })).toBe(false);
    // (asked for the room the walker already stands in)
    expect(veilLifts({ ready: 'true', room: 'corridor', from: 'corridor', to: 'corridor' })).toBe(true);
    expect(veilLifts({ ready: 'false', room: 'corridor', from: 'bridge' })).toBe(false);
    expect(veilLifts({ ready: 'true', room: '', from: 'bridge' })).toBe(false);
    expect(veilLifts()).toBe(false);
    expect(VEIL_CAP_MS).toBeGreaterThan(0);
    expect(VEIL_CAP_MS).toBeLessThanOrEqual(2000);
  });

  it('marks the lift station open in the action bar, by the deck it started at', () => {
    expect(actionsForState({ kind: 'destroyer', shipLift: 'bridge' }).stations.find((s) => s.active).id).toBe('bridge');
    expect(actionsForState({ kind: 'destroyer', shipLift: 'hangar' }).roomLabel).toBe('Hangar bay');
    expect(actionsForState({ kind: 'destroyer', shipLift: true }).roomLabel).toBe('Hangar bay');
    expect(actionsForState({ kind: 'destroyer', shipLift: 'bridge' }).roomLabel).toBe('Command bridge');
  });

  it('preserves cockpit mode when switching between two cockpitted ships', () => {
    const plan = planShipSwitch({ fromKind: 'xwing', toKind: 'cruiser', seat: 'cockpit' });
    expect(plan.nextSeat).toBe('cockpit');
    expect(plan.nextInterior).toBe('cockpit');
    expect(plan.leaveWalk).toBe(false);
  });

  it('supports keep mode when switching ships while aboard', () => {
    const falconToRv = planShipSwitch({ fromKind: 'falcon', toKind: 'rv', walkAboard: true, targetMode: 'keep' });
    expect(falconToRv.leaveWalk).toBe(true);
    expect(falconToRv.nextInterior).toBe('walk');

    const falconToDestroyer = planShipSwitch({ fromKind: 'falcon', toKind: 'destroyer', walkAboard: true, targetMode: 'keep' });
    expect(falconToDestroyer.nextInterior).toBe('decks');
  });

  it('builds complete action bar state for the Star Destroyer and for a launched ship with flagship', () => {
    const sd = actionsForState({
      kind: 'destroyer',
      aboard: true,
      aboardRoom: 'briefing',
      tactical: { counts: { hostiles: 3, allies: 2 } },
      escortActive: 2,
      escortLastAt: 0,
      now: 20,
    });
    expect(sd.canLaunch).toBe(true);
    expect(sd.edge).toBe('doubled');
    expect(sd.fullBridgeRoute).toBe(FULL_BRIDGE_ROUTE);
    expect(FULL_BRIDGE_ROUTE).toBe('/deathstar/inside?ship=destroyer&station=holo');
    expect(sd.stations.find((s) => s.id === 'holo').active).toBe(true);
    expect(sd.launchShips.map((s) => s.id)).toEqual(['tieadvanced', 'tie', 'interceptor', 'falcon', 'xwing', 'cruiser', 'rv']);
    expect(sd.escort.ready).toBe(true);
    expect(sd.statusLine).toBe('Outside · 3 hostiles · 2 escorts');

    const launched = actionsForState({
      kind: 'falcon',
      seat: 'chase',
      aboard: false,
      flagship: { near: true, distance: 18 },
    });
    expect(launched.canLaunch).toBe(false);
    expect(launched.edge).toBe('stencilled');
    expect(launched.fullBridgeRoute).toBeNull();
    expect(launched.flagship).toEqual({ near: true, distance: 18 });
    expect(launched.ships.find((s) => s.id === 'falcon').active).toBe(true);

    const launchedTie = actionsForState({
      kind: 'tieadvanced',
      seat: 'chase',
      aboard: false,
      flagship: { near: false, distance: 42 },
      escortActive: 2,
      escortLastAt: 0,
      now: 20,
    });
    expect(launchedTie.edge).toBe('doubled');
    expect(launchedTie.shipName).toBe('TIE Advanced x1');
    expect(launchedTie.flagship).toEqual({ near: false, distance: 42 });
    expect(launchedTie.escort.ready).toBe(true);
  });

  it('renders the Imperial doubled-edge command strip with Full Bridge & Decks action and zero blur CSS', () => {
    const out = html(createElement(ShipSwitchBar, { kind: 'destroyer', aboard: true, aboardRoom: 'briefing' }));
    expect(out).toContain('data-edge="doubled"');
    expect(out).toContain('data-ship="destroyer"');
    expect(out).toContain('Full Bridge &amp; Decks');

    const falconOut = html(createElement(ShipSwitchBar, { kind: 'falcon', aboard: true, aboardRoom: 'hold' }));
    expect(falconOut).toContain('data-edge="stencilled"');
    expect(falconOut).not.toContain('Full Bridge &amp; Decks');

    const tieFlagOut = html(createElement(ShipSwitchBar, { kind: 'tieadvanced', flagship: { near: false, distance: 42 }, onLaunchEscort: () => {} }));
    expect(tieFlagOut).toContain('data-edge="doubled"');
    expect(tieFlagOut).toContain('Board Bridge');
    expect(tieFlagOut).toContain('Scramble TIE wing');

    const flightBarOut = html(createElement(DestroyerFlightBar, { escortActive: 3, escortLastAt: 0, now: 20, wingOrder: 'focus', hasSubtargets: true, lockSub: true, lockName: 'MC80 · port-dome' }));
    expect(flightBarOut).toContain('data-edge="doubled"');
    expect(flightBarOut).toContain('Bridge');
    expect(flightBarOut).toContain('Launch TIE');
    expect(flightBarOut).toContain('TIE 3/6');
    expect(flightBarOut).toContain('port-dome');

    const css = readFileSync(new URL('./shipSwitch.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/backdrop-filter/i);
    expect(css).toMatch(/min-block-size:\s*44px/);

    const flightCss = readFileSync(new URL('./destroyerFlightBar.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(flightCss).not.toMatch(/backdrop-filter/i);
    expect(flightCss).toMatch(/min-block-size:\s*44px/);

    const jsx = readFileSync(new URL('./ShipSwitchBar.jsx', import.meta.url), 'utf8');
    expect(jsx).toContain('pageAhead');
    expect(jsx).toContain('onMouseEnter={() => onPrefetchBridge?.(model.fullBridgeRoute)}');
    expect(jsx).toContain('onFocus={() => onPrefetchBridge?.(model.fullBridgeRoute)}');
  });
});
