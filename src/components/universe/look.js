// The universe map’s look (components/worlds/looks.js): its own. The ships,
// stations and landmarks are lit by three’s own light (lib/three/house’s
// PHYSICAL, through houseOn), the planets draw in shaders of their own, the
// sky is a starfield and nebulae, and every tint the map owns is one of
// ./palette.js’s nine colours. The renderer maps no tone: the post
// (./post.js) does, after the bloom, through the map’s film
// (lib/three/filmTone.js: a toe that keeps the faint sky, a straight middle
// and a shoulder that goes to white), at an exposure metered off the key.
//
// LOOK.bloom is the house pass’s, for a scene that draws through the post
// without the chain; the map’s own bloom is CHAIN, below.

export const LOOK = {
  art: 'own',
  tone: 'none',
  bloom: Object.freeze({ threshold: 1.7, strength: 0.8, radius: 0.55 }),
  why: {
    art: 'planets in shaders of their own, a starfield sky, the ships under the house shade; one palette (palette.js) for every tint the map owns',
    tone: 'the post tone-maps after the bloom (post.js: the map’s film, lib/three/filmTone.js), so the renderer maps none',
  },
};

// The map's own bloom, the lens's (post.js asks lib/three/bloomChain for it
// when the scene says `chain`; the galaxy and the rest keep three's pass and
// LOOK.bloom): a mip chain down and up, as a film renderer's, with two
// parts. The veil scatters 2 % of the ordinary light to keep a little haze
// around lit limbs without washing out their detail. The tighter glare
// blooms from hot engines and stars, with a soft knee so far bolts do not
// blink as they cross the threshold. flareMax caps brief flashes. The
// threshold here is where it starts; the scene moves it each frame to where
// the film runs out of white at the exposure held (filmTone.js's glareLine).
// Retuned 2026-12-15 for a photographed look (the owner: “the bloom looks cheap”): the glare at 0.85 of what is
// over the line, so the chain, whose weights sum to one, spreads less light than it was given and adds none (1.8
// threw nearly twice the light past white back over the frame: halos like a UI's glow); a wider, softer tail
// (sharpness 0.5, the lens's long skirt, not a tight ring); a softer knee (0.8); the veil a lens's 1.2 %; and a
// moment's flare held to 1.35, where 2.5 blew a boost's ignition to white. Till then 1.8, 0.68, 0.6, 2 %, 2.5.
export const CHAIN = Object.freeze({ threshold: 1.8, knee: 0.8, strength: 0.85, veil: 0.012, sharpness: 0.5, flareMax: 1.35 });
