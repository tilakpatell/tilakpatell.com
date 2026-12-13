// The perks Rick's bench sells for Schmeckles (P13, lane R5), and what each
// does in a game. Every name and line is the site's own. A perk is a wallet
// item keyed 'rm:perk:<id>' (./purse.js buys only those); a tier of hearts
// needs the tier under it (the wallet's own `needs.owns`).
//
// perksOf(owns) reads what's owned (the purse's owns) into what the games
// take as `perks` (world/games/*.js's option):
//   { hearts: 0…3 (a heart more a tier: a hit or a catch more before a loss),
//     clock: 1 | PERK_BOUNDS.clock (a game's clock that much longer),
//     stun: 0 | 1 (one shot a visit that holds a hunter still),
//     laser: 1 | PERK_BOUNDS.laser (the sewer's laser that much longer),
//     window: 1 | PERK_BOUNDS.window (a beat's timing that much wider) }
// withClock(s, perks), withHits(n, perks), withWindow(w, perks),
// withLaser(s, perks): a game's own
// number with the perks on, each held to PERK_BOUNDS whatever it's handed, so
// a perk never makes a game harder and never more than its bound easier
// (proofs/Proofs/Perks.lean: `scaled_bounds` for the clock, the window and the
// laser, `hits_bounds` for the hearts).
// Pure: no React, no wallet.

export const PERK_BOUNDS = Object.freeze({ hearts: 3, clock: 1.2, laser: 1.5, window: 1.25 });

export const PERKS = Object.freeze([
  { id: 'heart1', kind: 'hearts', tier: 1, name: 'Spare Ticker', price: 250, says: 'A second heart in a jar, wired to the first. One more knock before it’s over.' },
  { id: 'heart2', kind: 'hearts', tier: 2, needs: 'heart1', name: 'Spare Ticker, Twin', price: 400, says: 'Its twin, in the next jar along. Two more knocks.' },
  { id: 'heart3', kind: 'hearts', tier: 3, needs: 'heart2', name: 'Spare Ticker, Triplet', price: 600, says: 'The third jar. Past three, the jars start humming to each other.' },
  { id: 'syrup', kind: 'clock', name: 'Clock Syrup', price: 300, says: 'A drop on any timer and it runs a fifth slower. Sticky.' },
  { id: 'pellet', kind: 'stun', name: 'Pause Pellet', price: 250, says: 'One a visit. Flick it at whoever’s chasing you and they forget how legs work for four seconds.' },
  { id: 'coil', kind: 'laser', name: 'Long Coil', price: 200, says: 'A longer coil for the sewer suit’s laser: half as long again before it fizzles.' },
  { id: 'fork', kind: 'window', name: 'Steady Fork', price: 250, says: 'Strike it before a song and every beat is a little easier to land.' },
]);

// what's said as the Pause Pellet lands (F outside a duel, world/RmWorld.jsx; world/npc.js's pause)
export const PELLET_WORDS = Object.freeze({
  hit: (name, s = 4) => `Pause Pellet. ${name ? `${name} forgets` : 'They forget'} how legs work for ${s} seconds. Go.`,
});

export const perkKey = (id) => `rm:perk:${id}`;
export const perkItem = (p) => ({ key: perkKey(p.id), id: `rm-perk-${p.id}`, price: p.price, ...(p.needs && { needs: { owns: perkKey(p.needs) } }) });

export const NO_PERKS = Object.freeze({ hearts: 0, clock: 1, stun: 0, laser: 1, window: 1 });

export function perksOf(owns) {
  if (typeof owns !== 'function') return NO_PERKS;
  const has = (id) => Boolean(owns(perkKey(id)));
  let hearts = 0;
  for (const p of PERKS.filter((q) => q.kind === 'hearts').sort((a, b) => a.tier - b.tier)) {
    if (!has(p.id)) break;
    hearts = p.tier;
  }
  return {
    hearts,
    clock: has('syrup') ? PERK_BOUNDS.clock : 1,
    stun: has('pellet') ? 1 : 0,
    laser: has('coil') ? PERK_BOUNDS.laser : 1,
    window: has('fork') ? PERK_BOUNDS.window : 1,
  };
}

const held = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
export const withClock = (s, perks) => s * held(perks?.clock, 1, PERK_BOUNDS.clock);
export const withHits = (n, perks) => n + Math.floor(held(perks?.hearts, 0, PERK_BOUNDS.hearts));
export const withWindow = (w, perks) => w * held(perks?.window, 1, PERK_BOUNDS.window);
export const withLaser = (s, perks) => s * held(perks?.laser, 1, PERK_BOUNDS.laser);
