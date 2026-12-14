// The Contact station’s own models (the comms array: an embassy and a post
// office; src/components/universe/places/home/contact.js), to be made with
// Meshy (meshy.ai, the site owner’s account) where the repository has
// nothing of the kind. The lane’s share is 900 credits (docs/superpowers/
// HANDOFF-home-insides.md, “Meshy”); a piece is a concept image (6) and a
// textured model from it (30), its three cuts from the one model task.
//
// Seven are made (2026-12-13, 258 credits) and stand in the station’s scene
// (home/contactScene.js): the booths, the tube heads, the scopes’ bank, the
// telescope and the three keepsakes. The drone is not: the galaxy’s probe
// droid already flies the post room. Each faces +z, stood on y = 0, `metres`
// along its widest side ('w') or its height ('h'). Run through a proxy that
// signs Meshy’s requests, Node’s fetch needs NODE_USE_ENV_PROXY=1.
//
//   tubehead   the post room’s pneumatic tube terminal, one a channel
//   drone      a mail drone, a parcel clamp under it
//   booth      embassy row’s counter, one a world
//   telescope  the observation deck’s refractor on its tripod
//   scopes     the listening post’s bank of round scopes (its frame: the traces are drawn in code)
//   crest-ring, crest-shield, crest-cape   something small for the booths of the three worlds with
//              no small model of their own: a plain gold ring on a folded map, a round banded shield
//              with a star, a folded cape on a stand
//
// By scripts/meshy-galaxy-buildings.mjs in its format (meshy-home.mjs is the
// pattern), into public/models/universe/home/contact/<piece>hq.glb (2,048
// maps; high and ultra), <piece>.glb (1,024; mid) and <piece>lo.glb (512,
// three-fifths the triangles; low). The prompts never name a film, a show or
// a maker. The task ids are kept in scripts/meshy-home-contact-tasks.json, so
// nothing is paid for twice.
//
//   MESHY_API_KEY="$(grep '^MESHY_API_KEY=' .env.local | cut -d= -f2-)" MESHY_TASKS=scripts/meshy-home-contact-tasks.json \
//     MESHY_REVIEW=lab/meshy/home-contact node scripts/meshy-galaxy-buildings.mjs <step> <name …>
//
// CONTACT_PIECES → { [name]: piece }, the names as the scripts know them (contact-<piece>)

const LIGHT = 0.6; // a light cut’s share of the full one’s triangles

const LOOK =
  'Highly detailed realistic 3D game asset for a premium space station interior: clean hard-surface sci-fi design, warm off-white and graphite panels, brushed brass and steel trim, soft inset rose-pink accent lights, believable physically based materials, crisp detail that holds up close.';
const OBJECT = 'The whole object in frame, three-quarter view from slightly above, isolated on a plain light grey background, evenly lit, no people, no text, no letters, no logos, no floor, nothing else.';

// piece → [the words, `metres`, `along`, triangles]
const PIECES = {
  tubehead: ['A pneumatic mail tube terminal for a space station post office: a waist-high plated cabinet with a round brass-rimmed hatch on its front, a clear glass tube rising from its top with brass collars, a small capsule resting in a cradle beside the hatch, a row of three little indicator lamps, a pull lever.', 2.4, 'h', 6000],
  drone: ['A small friendly hovering mail courier drone for a space station: a rounded off-white body the size of a football with one big glassy camera eye, two short side fins, a ring thruster underneath, a spring clamp holding a little brown paper parcel tied with string, a tiny antenna.', 0.9, 'w', 5000],
  booth: ['An embassy reception booth for a space station concourse: a curved waist-high counter of pale panels and brass trim with a small canopy on two slim posts above it, a blank oval crest plate on the canopy front, a desk lamp, a little bell, a tray of sealed letters, a short flag pole at each end with plain blank flags.', 3.2, 'w', 8000],
  telescope: ['A handsome brass refracting telescope on a sturdy tripod for a space station observation deck: a long tapered brass tube with a dew shield, a finder scope along its side, a geared equatorial mount with small hand wheels, an eyepiece on a diagonal, dark steel legs with brass feet.', 2, 'h', 6000],
  scopes: ['A wall bank of fourteen round oscilloscope screens for a space station listening room, seen from the front: two rows of seven circular dark glass screens set in a wide graphite and brass panel, a small dial and two switches under each screen, a cable trunk along the bottom.', 10, 'w', 8000],
  'crest-ring': ['A plain polished gold ring resting on an old folded parchment map held open by a small brass stand, a tiny lit candle stub beside it, on a little round wooden base.', 0.6, 'w', 3000],
  'crest-shield': ['A round metal shield on a small display stand: concentric bands of red, white and blue enamel with a single white five-pointed star in the middle, light scuffs, on a little brushed steel base.', 0.6, 'h', 3000],
  'crest-cape': ['A folded hero’s cape on a small display stand: a short bright yellow and blue cape draped over a slim chrome bust form with a pair of flight goggles hung round its neck, on a little round base.', 0.6, 'h', 3000],
};

export const BUILDINGS = {};
export const CONTACT_PIECES = {};
for (const [piece, [prompt, metres, along, tris]] of Object.entries(PIECES)) {
  const name = `contact-${piece}`;
  BUILDINGS[name] = { prompt, look: LOOK, shot: OBJECT, metres, along, tris, tex: 1024, split: true, lod: false, out: `models/universe/home/contact/${piece}.glb` };
  CONTACT_PIECES[name] = piece;
  // (its light cut for the low level, from the same tasks: maps half the size, fewer triangles)
  BUILDINGS[`${name}lo`] = { ...BUILDINGS[name], tris: Math.round(tris * LIGHT), tex: 512, out: BUILDINGS[name].out.replace('.glb', 'lo.glb') };
  // (and its high-detail cut for the high and ultra levels, the same tasks: Meshy’s maps as they came, 2,048)
  BUILDINGS[`${name}hq`] = { ...BUILDINGS[name], tex: 2048, out: BUILDINGS[name].out.replace('.glb', 'hq.glb') };
}
