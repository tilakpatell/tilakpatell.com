import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { FULL_BRIDGE_ROUTE, SHIP_ORDER, actionsForState, nextCharacterShip, planShipSwitch } from './shipSwitch';
import ShipSwitchBar from './ShipSwitchBar.jsx';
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
    expect(sd.launchShips.map((s) => s.id)).toEqual(['falcon', 'xwing', 'cruiser', 'rv']);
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
  });

  it('renders the Imperial doubled-edge command strip with Full Bridge & Decks action and zero blur CSS', () => {
    const out = html(createElement(ShipSwitchBar, { kind: 'destroyer', aboard: true, aboardRoom: 'briefing' }));
    expect(out).toContain('data-edge="doubled"');
    expect(out).toContain('data-ship="destroyer"');
    expect(out).toContain('Full Bridge &amp; Decks');

    const falconOut = html(createElement(ShipSwitchBar, { kind: 'falcon', aboard: true, aboardRoom: 'hold' }));
    expect(falconOut).toContain('data-edge="stencilled"');
    expect(falconOut).not.toContain('Full Bridge &amp; Decks');

    const css = readFileSync(new URL('./shipSwitch.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/backdrop-filter/i);
    expect(css).toMatch(/min-block-size:\s*44px/);

    const jsx = readFileSync(new URL('./ShipSwitchBar.jsx', import.meta.url), 'utf8');
    expect(jsx).toContain('pageAhead');
    expect(jsx).toContain('onMouseEnter={() => onPrefetchBridge?.(model.fullBridgeRoute)}');
    expect(jsx).toContain('onFocus={() => onPrefetchBridge?.(model.fullBridgeRoute)}');
  });
});
