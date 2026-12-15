import {biomeNames} from './climate.js'

// Scenic observations at 2026-05-17 15:21 UTC. Longitude and latitude in
// degrees, clearance in km, camera pitch offset and heading in radians.
// These locations are sampled from the terrain, never used to classify it.
export const biomeSites=[
  ['rainforest',-56.045,6.18,.002,.22,1.5],
  ['temperate',-160.2,-28.2,.002,.085,0],
  ['grassland',-151.2,-27.91,.002,.042,.09],
  ['savanna',-135.36,22.01,.003,.08,1.07],
  ['tundra',-152.64,-49.75,.002,.025,-.084],
  ['taiga',-140.64,-47.8,.002,.14,-.43],
  ['alpine',-34.56,-11.14,.84,-.042,2.06],
  ['coast',-54.099336,-15.125088,.57,-.105,-.287],
  ['wetland',-146.47621,23.98206,.003,.012,.78],
  ['desert',-146.4,-27.18,.004,.02,1.73],
  ['volcanic',150,-.168,16,-.47,0],
  ['glacier',-147.84,-61.84,.33,-.084,-2.09],
  ['salt',-102.335,27.572,.003,.015,-1.09],
  ['fungal',-58.08,30.59,.003,.105,-.62],
  ['luminous',-22.56,-15.43,.002,.16,.68],
  ['mineral',-56.52,27.786,.004,.115,.55],
  ['alien',-44.64,33.32,.003,.08,-.72],
  ['freshwater',-44,-13.5,.128,-.064,1.97],
  ['ocean',-178,-14,.002,.105,1.76]
].map(([biomeId,a,b,h,look,heading])=>({
  biomeId,biome:biomeNames[biomeId],id:biomeId==='volcanic'?'u1:mw:0:0':'u1:mw:0:2',
  a,b,h,look,heading
}))
