// A fairness rule for a pack’s fire on you: of the hits that land inside one
// short window, only the largest counts in full, and a later one adds only
// what it is bigger by. Three fighters whose bolts arrive in the same breath
// cost you one bolt, not three, so a swarm wears you down and never deletes
// you in a frame; a missile on top of a laser still costs a missile. The
// window opens at the first hit after a quiet one and shuts `window` seconds
// on; the next hit opens another. (The 2017 game’s soldiers take bots’ fire
// this way, its “damage bucket”; here it is the hunters’ lasers on your ship.)
//
// createBucket({ window }) → { take(damage, now) → the damage that counts,
//   reset() }. `now` in seconds, never going back. Pure.

export const BUCKET = { window: 0.3 };

export function createBucket({ window = BUCKET.window } = {}) {
  let opened = -Infinity;
  let most = 0;
  return {
    take(damage, now) {
      if (!(damage > 0)) return 0;
      if (now - opened >= window || now < opened) {
        opened = now;
        most = damage;
        return damage;
      }
      const more = Math.max(0, damage - most);
      most = Math.max(most, damage);
      return more;
    },
    reset() {
      opened = -Infinity;
      most = 0;
    },
  };
}
