// A city world's buildings as models: for each of the three code-built city kinds (leafMesh.js's SOLID: tower, slab,
// needle) the model that stands in for it, by ring: `near` on the 256 m leaves, `mid` on the 512 m ones, `far` to
// the haze (components/expanse/flight/ground.js's cityModel draws them; a ring with no model wears the next one out,
// or the code-built shape while none is in). Kept beside the worlds' rows, not in them: a row is the owner's.
//
// Coruscant (the owner, 2026-12-16, of the code-built shapes: "This looks horrible you need to make it phoptorealistic
// wtf are thbese tours", "it needs to be like look at the star destroyer hulkl"): a stepped tower, a megablock and
// a needle, generated with full PBR (public/games/credits.json, under `flight-city/`), each cut to its ring.
// Their files are in public/models/flight/city/, not gen3d's folder: a ring's cut is its own remesh, not one of gen3d's three. The film-made tower
// (planetTables.js's `hero`) stays the nearest towers', so `tower` has no `near`.
//
// CITY_MODELS → { <world id>: { <kind>: { near?, mid?, far? } } }, each a model's { url, hq? }
// cityModelsOf(id) → a world's, or null
// CITY_RINGS → the rings, nearest first
// cityShipsOf(id) → the vehicle its nearest traffic is drawn as, { near, lo } models, or null
// cityLanesOf(id) → its air traffic's lanes, { heights (m over its ground) }, or null (flight/cityTraffic.js draws them)

export const CITY_RINGS = Object.freeze(['near', 'mid', 'far']);

const at = (name) => `/models/flight/city/${name}.glb`;
const kind = (name, near = true) => Object.freeze({ ...(near ? { near: Object.freeze({ url: at(name), hq: at(`${name}-hq`).slice(1) }) } : {}), mid: Object.freeze({ url: at(`${name}-lo`) }), far: Object.freeze({ url: at(`${name}-far`) }) });

export const CITY_MODELS = Object.freeze({
  coruscant: Object.freeze({ tower: kind('coru-tower', false), slab: kind('coru-slab'), needle: kind('coru-needle') }),
});

export const cityModelsOf = (id) => CITY_MODELS[id] ?? null;

// (Coruscant's lanes at five heights among its towers: the city's floor is near 300 m, its roofs 460 to 920 m)
const CITY_LANES = Object.freeze({ coruscant: Object.freeze({ heights: Object.freeze([350, 420, 500, 590, 690]) }) });
export const cityLanesOf = (id) => CITY_LANES[id] ?? null;

// (Coruscant's air taxis: Helsingr's Sky Cab, CC BY, public/games/credits.json: the cut close, its light cut further off)
const CITY_SHIPS = Object.freeze({ coruscant: Object.freeze({ near: Object.freeze({ url: at('city-cab') }), lo: Object.freeze({ url: at('city-cab-lo') }) }) });
export const cityShipsOf = (id) => CITY_SHIPS[id] ?? null;
