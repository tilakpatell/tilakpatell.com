// Assisted fire, the owner's ask on #3001 (2026-12-17: "the UX ui on how to shoot or automate shooting"):
// with the toggle on, the guns fire on their own cadence only while a shot now would bend all the way
// onto a locked foe (the sight's `hot`); the pilot still flies and aims. Pure, no three.js.
//
//   autoFireWants({ on, locked, friend, inReach, hot }) → whether the guns should fire this frame:
//     on (the toggle), locked (a target is held), friend (that target is not a foe), inReach (in
//     the gun's reach), hot (the sight's: a shot now would land on it)

export function autoFireWants({ on, locked, friend, inReach, hot } = {}) {
  return Boolean(on && locked && !friend && inReach && hot);
}
