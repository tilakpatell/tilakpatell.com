// The galaxy map’s look (components/worlds/looks.js): its own, and the
// universe map’s picture. The planets, the stars, most of the ships and the
// war’s fleets are drawn in code, with a few models (the big ships, the
// Falcon, Slave I); all of them are lit by the system’s suns alone, through
// the physical look (lib/three/house’s PHYSICAL, ./scene.js), and where no
// sun reaches by the system’s own sky. There is no fill.
//
// It shares the universe map’s lens (universe/post.js): that pass exposes
// the picture, at Astra’s exposure on the suns’ key, and maps it through
// the map’s film (lib/three/filmTone.js: a toe that keeps the faint Milky
// Way, a shoulder that goes to white). So the renderer maps no tone.
//
// The bloom is its own, a halo and not a veil. With the map’s (a threshold
// of 1.7, strength 0.8, radius 0.55) a battle’s dogfight had the darkest
// half of the frame lifted to a mean luma of 0.09–0.15 from black: three’s
// pass glows a texel’s whole light once it’s over the line, and a radius
// of 0.55 weighs the widest, 1/32-scale mip as much as the sharpest, so a
// few hundred bolts fogged the whole frame green. Here only the light over
// the line glows (a soft knee of 0.5 round 1.4), the wide mips fall away
// (falloff), a flare scales it by 1.6 at the most, and its first level is
// up to 960 across on a large screen, so a thin bolt’s glow holds still.
// Measured at a forced Endor battle (scripts/galaxy-bloom-check.mjs): the
// darkest half of a dogfight 0.022, of a panorama 0.0004 (from 0.033–0.044).
// It was the house’s bright pass before there was one (lib/three/bloom), and
// keeps its numbers as measured: its own knee and falloff, and no peak, so
// the sun and a battle’s bolts glow as they did on the check.

export const LOOK = {
  art: 'own',
  tone: 'none',
  bloom: Object.freeze({ threshold: 1.4, knee: 0.5, strength: 0.5, radius: 0, falloff: Object.freeze([1, 0.6, 0.3, 0.12, 0.04]), peak: Infinity, flareMax: 1.6, cap: 960 }),
  why: {
    art: 'drawn in code: the planets, the stars, the lanes, most ships and the fleets; everything lit by the system’s suns alone and shaded by its own sky',
    tone: 'the universe map’s lens (universe/post.js) exposes the picture and maps it through the map’s film in its last pass, so the renderer maps none',
    bloom: 'a halo, not a veil: only the light over 1.4 glows (a soft knee), the wide mips fall away, so a battle’s hundreds of bolts don’t fog the frame; the sun, engines and shots glow',
  },
};
