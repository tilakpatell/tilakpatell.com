// Pure transition planner and HUD action model for switching between character
// ships and their interiors (outside flight, cockpit, walkable cabins, Star
// Destroyer command deck, tactical hologram, hangar bay and command bridge), and
// the decks ShipLift.jsx goes between inside the one tour it keeps mounted.
// No React, no three.js: tested directly in Node (shipSwitch.test.js).

import { hasCab, seatFor } from '../cabs';
import { SHIP_INTERIORS, entryOf, insideOf, interiorOf, stationsOf } from '../insideOf';
import { BAY_SHIPS, ESCORT_WINGS, escortOrderState } from './bayLaunch';

export const SHIP_ORDER = Object.freeze(['falcon', 'destroyer', 'xwing', 'cruiser', 'rv']);

// ShipLift.jsx's deck buttons: the tour's rooms (runtime/imperial/rules.js's entryView takes each as a
// start), the battery deck by its gunnery room; liftDeckOf(start) → one of them, the hangar by default
const deck = (id, label) => Object.freeze({ id, label });
export const LIFT_DECKS = Object.freeze([
  deck('bridge', 'Bridge'),
  deck('corridor', 'Corridor'),
  deck('gunnery', 'Battery'),
  deck('control', 'Flight control'),
  deck('hangar', 'Hangar'),
]);
export const liftDeckOf = (start) => (LIFT_DECKS.some((d) => d.id === start) ? start : 'hangar');

export function nextCharacterShip(currentKind, step = 1) {
  const idx = SHIP_ORDER.indexOf(currentKind);
  if (idx < 0) return SHIP_ORDER[0];
  const n = SHIP_ORDER.length;
  return SHIP_ORDER[(((idx + (step || 1)) % n) + n) % n];
}

// Compute the exact cleanup and entry actions for switching character ships or
// transitioning between exterior flight, cockpit, walkable cabins and Star
// Destroyer decks without leaking pointer locks, hidden maps or stale HUD flags.
export function planShipSwitch({
  fromKind = null,
  toKind = fromKind,
  seat = 'chase',
  walkAboard = false,
  deckAboard = false,
  shipLiftOpen = false,
  targetMode = null,
} = {}) {
  const changingShip = Boolean(toKind && toKind !== fromKind);
  const inside = insideOf(toKind);
  const nextSeat = targetMode === 'cockpit' && hasCab(toKind) ? 'cockpit' : targetMode === 'chase' ? 'chase' : seatFor(toKind, seat);

  let nextInterior = 'chase';
  if (targetMode === 'chase') {
    nextInterior = 'chase';
  } else if (targetMode === 'cockpit') {
    nextInterior = hasCab(toKind) ? 'cockpit' : 'chase';
  } else if (targetMode === 'walk') {
    nextInterior = inside === 'walk' ? 'walk' : inside === 'decks' ? 'decks' : hasCab(toKind) ? 'cockpit' : 'chase';
  } else if (targetMode === 'decks') {
    nextInterior = inside === 'decks' ? 'decks' : inside === 'walk' ? 'walk' : 'chase';
  } else if (targetMode === 'lift') {
    nextInterior = inside === 'decks' ? 'lift' : inside === 'walk' ? 'walk' : 'chase';
  } else if (targetMode === 'keep') {
    if (walkAboard || deckAboard || shipLiftOpen) {
      nextInterior = inside ?? 'chase';
    } else {
      nextInterior = nextSeat;
    }
  } else if (changingShip) {
    // Switching ships cleanly puts the pilot back into flight (chase, or cockpit if valid).
    nextInterior = nextSeat;
  } else {
    nextInterior = nextSeat;
  }

  const leaveWalk = Boolean(walkAboard && (changingShip || nextInterior !== 'walk'));
  const abortDock = Boolean(deckAboard && (changingShip || (nextInterior !== 'decks' && nextInterior !== 'lift')));
  const closeShipLift = Boolean(shipLiftOpen && (changingShip || nextInterior !== 'lift'));
  const releasePointerLock = Boolean(changingShip || leaveWalk || abortDock || closeShipLift || nextInterior === 'chase' || nextInterior === 'cockpit');

  const clearHudStates =
    changingShip || nextInterior === 'chase' || nextInterior === 'cockpit'
      ? Object.freeze({ onFoot: false, inStation: false, aboard: false, shipLift: false, holoOpen: false, stall: null })
      : null;

  // where going aboard lands (insideOf.js's entryOf: the Star Destroyer's bridge), when it goes aboard
  const goingAboard = nextInterior === 'walk' || nextInterior === 'decks' || nextInterior === 'lift';
  const alreadyAboard = !changingShip && (walkAboard || deckAboard || shipLiftOpen);
  const entry = goingAboard && !alreadyAboard ? (entryOf(toKind)?.id ?? null) : null;

  return Object.freeze({
    fromKind,
    toKind,
    changingShip,
    leaveWalk,
    abortDock,
    closeShipLift,
    clearWalkWanted: true,
    releasePointerLock,
    nextSeat,
    nextInterior,
    entry,
    clearHudStates,
  });
}

// Build the structured view model rendered by ShipSwitchBar.jsx from live state.
export function actionsForState({
  kind = null,
  seat = 'chase',
  aboard = false,
  aboardRoom = null,
  shipLift = null,
  flagship = null,
  tactical = null,
  escortActive = 0,
  escortLastAt = -Infinity,
  now = 0,
} = {}) {
  const info = interiorOf(kind);
  if (!info) return null;

  const currentStationId = (() => {
    if (shipLift === true) return 'hangar';
    if (shipLift) return info.stations.find((s) => s.mode === 'lift' && s.liftStart === shipLift)?.id ?? 'hangar';
    if (aboard && info.mode === 'decks') {
      if (aboardRoom === 'briefing') return 'holo';
      return 'deck';
    }
    if (aboard && info.mode === 'walk') {
      const match = info.stations.find((s) => s.mode === 'walk' && s.room === aboardRoom);
      return match?.id ?? info.stations.find((s) => s.mode === 'walk')?.id ?? 'flight';
    }
    if (seat === 'cockpit' && info.hasCockpit) return 'cockpit';
    return 'flight';
  })();

  const stations = stationsOf(kind).map((s) => Object.freeze({ ...s, active: s.id === currentStationId }));
  const ships = SHIP_ORDER.map((id) => {
    const row = SHIP_INTERIORS[id];
    return Object.freeze({
      id,
      name: row.name,
      crew: row.crew,
      mode: row.mode,
      active: id === kind,
    });
  });

  const escort = info.canLaunch ? escortOrderState({ activeCount: escortActive, lastLaunchAt: escortLastAt, now, wingId: 'tie' }) : null;
  const hostiles = tactical?.counts?.hostiles ?? 0;
  const allies = tactical?.counts?.allies ?? escortActive ?? 0;
  const statusLine = info.canLaunch
    ? hostiles > 0
      ? `Outside · ${hostiles} hostile${hostiles === 1 ? '' : 's'}${allies > 0 ? ` · ${allies} escort${allies === 1 ? '' : 's'}` : ''}`
      : allies > 0
        ? `Outside · ${allies} escort${allies === 1 ? '' : 's'} on patrol`
        : 'Outside · space clear'
    : aboardRoom
      ? aboardRoom
      : info.crew;

  return Object.freeze({
    kind,
    shipName: info.name,
    crew: info.crew,
    roomLabel: aboardRoom ?? (shipLift ? (stations.find((s) => s.active)?.label ?? 'Hangar bay') : seat === 'cockpit' ? info.prompts.cockpit : 'Outside flight'),
    statusLine,
    canLaunch: info.canLaunch,
    stations: Object.freeze(stations),
    ships: Object.freeze(ships),
    launchShips: info.canLaunch ? BAY_SHIPS : Object.freeze([]),
    escortWings: info.canLaunch ? ESCORT_WINGS : Object.freeze([]),
    escort,
    flagship: flagship && kind !== 'destroyer' ? Object.freeze({ ...flagship }) : null,
  });
}
