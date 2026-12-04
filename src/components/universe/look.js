// The universe map’s look (components/worlds/looks.js): its own. The ships,
// stations and landmarks are under the house look (lib/three/house, through
// houseOn with its shade the space light’s colour), but the planets draw in
// shaders of their own, the sky is a starfield and nebulae, and every tint
// the map owns is one of ./palette.js’s nine colours. The renderer maps no
// tone: the post (./post.js) does, after the bloom, with the shoulder of
// Khronos’ neutral and none of its toe, so the faint Milky Way and the
// planets’ night sides stay as drawn and only what is brighter rounds off.
//
// The bloom is over white on purpose, at 1.7: lit paint tops out near 2
// under the key light in the post’s HDR, so only the sun, lit windows,
// engines and shots, drawn hotter, glow; strength 0.8 (a flare scales it a
// moment), radius 0.55.

export const LOOK = {
  art: 'own',
  tone: 'none',
  bloom: Object.freeze({ threshold: 1.7, strength: 0.8, radius: 0.55 }),
  why: {
    art: 'planets in shaders of their own, a starfield sky, the ships under the house shade; one palette (palette.js) for every tint the map owns',
    tone: 'the post tone-maps after the bloom (post.js: the neutral shoulder without its toe), so the renderer maps none',
  },
};

// The map's own bloom, the lens's (post.js asks lib/three/bloomChain for it
// when the scene says `chain`; the galaxy and the rest keep three's pass and
// LOOK.bloom): a mip chain down and up, as a film renderer's, with two
// parts. The veil scatters 2 % of the ordinary light to keep a little haze
// around lit limbs without washing out their detail. The tighter glare
// blooms from hot engines and stars, with a soft knee so far bolts do not
// blink as they cross the threshold. flareMax caps brief flashes.
export const CHAIN = Object.freeze({ threshold: 1.8, knee: 0.6, strength: 1.8, veil: 0.02, sharpness: 0.68, flareMax: 2.5 });
