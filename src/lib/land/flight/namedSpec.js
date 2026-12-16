// A named world as Astra's: the world Astra draws and the flight's spec for it, from the world's authored row
// (./namedAstra.js) and its hand-made row (planetTables.js's WORLDS). The one way a named world reaches Astra;
// planetSpec.js's planetSpecOf asks namedAstraSpecOf first and keeps the hand-made spec where it answers null.
//
// The world rides on a real Astra world (the row's `base`): it is that world's own object underneath, so its
// star, its orbit, its moons and its place in the sky move as Astra moves them, with the planet's own radius,
// colour, air and spin over it. It is put in Astra's catalogue under `n1:<id>`, as the archive's exoplanets are
// rows there, so Astra's own lookup finds it and the hosted flight draws it (components/expanse/flight/hosted/).
//
// The authored half is carried whole: the name, the places (each as far off and the same way from the spot as
// it was, moved to gentle dry land: hosted.js's placedRound), the pits, the landmarks and hero with the owner's
// models, the kit's scattered clutter, the suns: every model that stands on the world is the owner's and none
// is rebuilt, restyled or dropped. The hand-made ground alone (the biomes' height field and its paint) goes.
//
//   NAMED → 'n1:'
//   namedAddress(id) → 'n1:<id>'
//   namedWorldOf(row) → Astra's world for a row, registered once, or null when its base is no world
//   namedAstraSpecOf(w, { row, force }) → the hosted spec for planetTables' row `w`, or null: no row, its
//     switch off (unless `force`, for the checks and the shots), its base missing, or a base with no ground

// (first: Astra's switches are set before any of its modules is evaluated)
import '../../space/astraSwitches.js';
import { all } from '../../../astra/catalog.js';
import { lookup } from '../../../astra/expedition.js';
import { landsOn } from '../../space/world.js';
import { coloursOf, familyOf, profileOf } from './astraSpec.js';
import { DRY, dryLandNear, hostedOf, placedRound } from './hosted.js';
import { namedRow } from './namedAstra.js';
import { chartOf } from './sphere.js';
import { styleOf } from './worldStyles.js';

export const NAMED = 'n1:';
export const namedAddress = (id) => `${NAMED}${id}`;

const DEG = Math.PI / 180;
const dirOf = ({ lat, lon }) => [Math.cos(lat * DEG) * Math.cos(lon * DEG), Math.sin(lat * DEG), -Math.cos(lat * DEG) * Math.sin(lon * DEG)];

export function namedWorldOf(row) {
  const address = namedAddress(row.id);
  if (all.has(address)) return all.get(address);
  const base = lookup(row.base);
  if (!base || base.k === 7) return null;
  // (the base's own object underneath: what Astra moves on it, its place and its star's, is read through)
  // (a world with an art style: the style's colours, air and ground rules first, ./worldStyles.js, then what the row
  // itself says, which is the last word)
  const styled = styleOf(row, base);
  const world = Object.assign(Object.create(base), styled?.astra, row.astra, { id: address, named: row.id, base: row.base });
  if (styled?.astra.world || row.astra.world) world.world = { ...base.world, ...styled?.astra.world, ...row.astra.world };
  if (styled?.materials) world.materials = styled.materials;
  all.set(address, world);
  return world;
}

export function namedAstraSpecOf(w, { row = namedRow(w.id), force = false } = {}) {
  if (!row || !(row.on || force)) return null;
  const o = namedWorldOf(row);
  if (!o) return null;
  const colours = coloursOf(o);
  // (the style's own colours for the site's things on the ground: its rock and the colour of its cloud)
  const styled = styleOf(row, o)?.site;
  const palette = styled?.rock ? { ...colours.palette, rock: styled.rock } : colours.palette;
  const sky = styled?.cloudColour ? { ...colours.sky, cloudColour: styled.cloudColour } : colours.sky;
  const wet = o.k === 1 || (o.ocean ?? 0) > 0;
  const astra = profileOf(o);
  const common = {
    id: w.id,
    address: o.id,
    name: w.name,
    seed: o.seed,
    type: w.type,
    family: familyOf(o),
    astra,
    groundVersion: row.ground,
    style: row.style,
    climate: null,
    biomes: [],
    pits: w.pits ?? [],
    palette,
    // (the kit's scattered models are the owner's and are carried whole: only the ground changes)
    clutter: w.clutter ?? [],
    // (and dressed as they were: the hand-made world's own palette, for its own things alone)
    dress: { palette: w.palette },
    step: 0,
    landmarks: w.landmarks ?? [],
    hero: w.hero ?? null,
    // (on Astra's ground the hour is Astra's own sky's: an authored night is the hand-made world's)
    night: null,
    suns: w.suns ?? null,
    // (a moon where its base is one, Endor's or Yavin 4's: it goes round its base's giant, which hangs in its sky)
    kind: o.primary ? 'moon' : 'planet',
    parent: o.primary?.id ?? null,
    buildable: true,
    character: { kind: 'astra', geology: o.geology ?? null, sea: o.ocean ?? 0 },
    sky,
    weather: null,
    flora: null,
    fauna: null,
    exotic: null,
    fog: { near: Math.round(1500 - 900 * sky.haze), far: Math.round(21000 - 9000 * sky.haze) },
    ground: { palette },
  };
  // (a giant has no ground, and its deck with everything that stands on it is the site's: until a deck can wear
  // Astra's giant round it, a world with no ground keeps its hand-made spec whole)
  if (!landsOn(o)) return null;
  const hosted = hostedOf(astra);
  const spot = dirOf(row.spot);
  const water = wet ? { kind: 'sea', level: 0, colour: palette.deep } : null;
  // (each place keeps its offset from the world's origin, which stands at the spot now)
  const pois = (w.pois ?? []).map(({ at: off, ...p }) => ({ ...p, off }));
  const round = { radius: o.r * 1000 };
  // (a world whose places stand over open water, Kamino's cities on their stilts: its origin is the spot itself
  // and every place is exactly where it was, none moved to land)
  if (row.afloat) {
    const chart = chartOf(spot, round.radius);
    return { ...common, hosted, water, soft: false, round: { ...round, at: spot }, pois: pois.map((p) => ({ ...p, dir: chart.toDir(p.off[0], p.off[1]), at: [...p.off] })) };
  }
  const at = dryLandNear(hosted, spot, DRY) ?? spot;
  return placedRound({ ...common, hosted, water, soft: false, pois, round: { ...round, at } }, at);
}
