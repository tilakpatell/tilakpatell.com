import { describe, expect, it } from 'vitest';
import { LIFT_DECKS, SHIP_ORDER, actionsForState, liftDeckOf, nextCharacterShip, planShipSwitch } from './shipSwitch';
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
    expect(launched.flagship).toEqual({ near: true, distance: 18 });
    expect(launched.ships.find((s) => s.id === 'falcon').active).toBe(true);
  });
});
