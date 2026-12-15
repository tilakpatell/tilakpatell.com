// The universe's face for flying: how a hunter turns, which ships are
// code-built, for a world with ships of its own; and, for a world that
// flies the universe's ships (the galaxy), their arms: the armoury and
// what each crew calls its guns, the fan of a burst, each shot drawn as
// what its crew's guns fire (the bolts' pool and the looks), the heavy rounds, and
// the crews' powers with what charges the big one and the pair each carries,
// and the skill tree's four ship weapons, and how hard the fight is (the
// flight setting's numbers, one setting for both maps);
// and for a world that plays the powers' rules itself (the C-137 street),
// the rules (shipPowers.js's, renamed so they read as the powers') and the
// HUD tiles' writer (the tiles themselves are powerBar.js's face).

export { turnToward } from '../hunterRules';
export { BUILT_KINDS } from '../trafficModels';
export { armsView, arsenalOf, createArmory, fan, muzzleOf, nextBarrel, steer } from '../weapons';
export { createRounds } from '../rounds';
export { createShots } from '../shotForms';
export { BOLT_COLOURS, shotLook } from '../shotLooks';
export { createGalaxyPowers } from '../powers';
export { createUniqueArms } from '../uniqueArms';
export { createStruck } from '../struck'; // (what a hunter's shot does to you: lane 2, slice 6)
export { difficultyOf } from '../difficulty';
export { createSliver } from '../director'; // (one saved sliver a fight: the living cast's lane B)
export { POWERS, blastPunch, chargeFor, createPowers, gain as gainPower, isOn as powerOn, picksFor, press as pressPower, retune as retunePowers, step as stepPowers, view as powersView } from '../shipPowers';
export { createPowerTiles } from '../powerTiles';
export { createEngines } from '../engines';
export { createShipExhaust } from '../shipExhaust';
