// A fight's aids in the galaxy's flight (scene.js), as the universe map has
// them: universe/aidPlay.js, given the galaxy's own state. The hold is the
// crew's, the market's (market.hold by crew id, the same `tp-universe-ship`
// crew the map flies, its room the crew's hold tier's, ships/profiles.js's
// coreStats), so a cell made on the map is the galaxy's too; with no market
// or no crew there is no hold, so the chips stay hidden and a key says "None
// aboard." A fight is hunters after you or the system's battle on (war.on),
// or a hit in the last 10 s. Aids work only flying, not frozen under a menu,
// wrecked, going down, in a jump or shut in a hangar. The galaxy has no dock
// that refuses a cell (the universe map's Core) and no walking in its flight:
// on a planet's surface the ground menu's Cargo tab keeps its own refusal.
// The shields an aid gives back are state.shield, as the recharge's are, so
// the pose sent to the other pilots carries them (net.pose's shield).
//
// createGalaxyAids({ state, props, arms, flying, hunters, war, emit, invalidate }) → aidPlay.js's
//   { spend, key, pads, press, place }
//   props() → the scene's props now (market, frozen); arms() → the armory; flying() → whether a ship's up;
//   hunters, war: the scene's (either null with reduced motion); emit: the scene's (a note is the page's line)

import { createAidPlay } from '../universe/shared/market';

export const galaxyHold = (market, kind, core) => (market && kind && core ? market.hold(kind, core.hold) : null);

export const galaxyAidsLive = (state, frozen) => Boolean(state.ship) && !state.crash && !state.dive && !state.jump && !frozen && !state.enclosed;

export function createGalaxyAids({ state, props, arms, flying, hunters, war, emit, invalidate }) {
  return createAidPlay({
    state,
    hold: () => galaxyHold(props().market, state.kind, state.core),
    arms,
    live: () => flying() && galaxyAidsLive(state, props().frozen),
    onFoot: () => false,
    hunting: () => Boolean(hunters?.active || war?.on),
    docked: () => false,
    emit,
    note: (text) => emit({ type: 'note', text }),
    invalidate,
  });
}
