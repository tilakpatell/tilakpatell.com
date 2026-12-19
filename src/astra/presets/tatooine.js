// Tatooine's preset: what its bake makes of the plates and the rivers, hand
// set (the owner's "Tatooine first", #3001 7783848902; proposed to the
// Tatooine lead in 7783948128, whose design it follows). The bake reads it
// (src/astra/bake/world.js); its version is part of every bake's key, so a
// change here is a new Tatooine for everyone, never a quiet one.
//
// No ocean: the plates' ocean crust is old sea basins, dry, below the
// uplands. No river reaches a sea: every wash ends in a closed basin, whose
// floor is its base level: a chott (salt flat) where washes end, a sand
// basin (a Dune Sea) where it is broad and far from them. An old, slow
// world: few boundaries still active, a few worn ranges. Tablelands of
// layered rock whose rims retreat as escarpments and canyon country (the
// Jundland Wastes and their kin). Arid: rare floods carve few deep canyons.
export default Object.freeze({
  id: 'tatooine',
  version: 1,
  sea: Object.freeze({ none: true, basins: 0.45, floor: Object.freeze([-1500, -300]) }),
  erosion: Object.freeze({ K: 4e-7 }),
  // (measured at 256 a face: uplands' median 518 m, 90 % under 1.1 km, top 5.0 km, tablelands near 1 km)
  plates: Object.freeze({ young: 0.1, lift: 0.3 }),
  plateaus: Object.freeze({ share: 0.12, height: Object.freeze([900, 1600]) }),
  // The hero regions' places, the Tatooine lead's to fill: [{ name, lat, lon, km }].
  heroes: Object.freeze([]),
});
