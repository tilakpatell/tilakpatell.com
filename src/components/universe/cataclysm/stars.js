// The numbers of a star's death (Rick's vaporiser held on a sun: cosmos.js
// plays it, novae.js draws it). A blue giant (O or B) goes supernova; any
// other star a nova. Either way the star is gone, and with it the pull its
// worlds went round by; a blast front runs out from where it was, and what
// it does to a world it passes goes by how far out that world is, in the
// star's own radii (so a giant's blast reaches as far into its system as a
// dwarf's does into its own): inside the vapour line a world boils away,
// inside the shatter line it breaks, and past that it's thrown outward,
// scorched on the side that faced its star, harder the nearer it was.
// A supernova's lines are further out, its front quicker and its blow
// harder, so it takes nearly everything it held. Pure (no three.js); the
// rules are proved in proofs/Proofs/Nova.lean.
//
//   SUPER_CLASSES: the classes that go supernova
//   NOVA, SUPERNOVA: { vapour, shatter (star radii), kick (u/s outward at the shatter line, to a world 40
//     across), speed (u/s the front runs), reach (how far, in the system's reaches), heat (left on a world thrown) }
//   isSuper(star) → whether it goes supernova
//   blastOf(star, systemReach) → { super, star (its radius), vapour, shatter (u), kick, speed, reach (u), heat }
//   frontAt(blast, age) → how far out the front is, age seconds after (0 before, never past its reach)
//   doomOf(blast, d) → 'vapour' | 'shatter' | 'fling', for a world d from the star's middle
//   blastKick(blast, d, r) → u/s outward to a world of radius r at d (the most at the shatter line, falling as 1/d past it)
//   starBoil(star, dur) → seconds of the beam a star takes to blow (dur is a world 40 across's)

export const SUPER_CLASSES = Object.freeze(['O', 'B']);
export const NOVA = Object.freeze({ vapour: 6, shatter: 11, kick: 40, speed: 900, reach: 1.6, heat: 0.7 });
export const SUPERNOVA = Object.freeze({ vapour: 10, shatter: 16, kick: 110, speed: 1800, reach: 2.2, heat: 1 });
// (a star of this radius takes the beam's own time over again a world does; a smaller less, a bigger more, in bounds)
const BOIL_R = 110;
const BOIL_LEAST = 1.2;
const BOIL_MOST = 2.5;
// (how much less a big world is thrown than a small one: bySize's, target.js)
const SIZE_R = 20;
const SIZE_LEAST = 0.3;
const SIZE_MOST = 1.5;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const isSuper = (star) => Boolean(star && SUPER_CLASSES.includes(star.class));

export function blastOf(star, systemReach = 2000) {
  const big = isSuper(star);
  const k = big ? SUPERNOVA : NOVA;
  const S = star?.size ?? 100;
  const shatter = S * k.shatter;
  return {
    super: big,
    star: S,
    vapour: S * k.vapour,
    shatter,
    kick: k.kick,
    speed: k.speed,
    // (out past the system's last world, and never short of where it breaks them)
    reach: Math.max(shatter * 1.2, systemReach * k.reach),
    heat: k.heat,
  };
}

export const frontAt = (blast, age) => Math.min(blast.reach, blast.speed * Math.max(0, age));

export const doomOf = (blast, d) => (d <= blast.vapour ? 'vapour' : d <= blast.shatter ? 'shatter' : 'fling');

export function blastKick(blast, d, r) {
  const size = clamp(Math.sqrt(SIZE_R / Math.max(1, r)), SIZE_LEAST, SIZE_MOST);
  return ((blast.kick * blast.shatter) / Math.max(d, blast.shatter)) * size;
}

export const starBoil = (star, dur = 8) => dur * clamp((star?.size ?? BOIL_R) / BOIL_R, BOIL_LEAST, BOIL_MOST);
