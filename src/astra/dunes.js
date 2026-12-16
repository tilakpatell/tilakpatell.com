// Which worlds have sand seas, and how much of their flat ground is one.
//
// The dunes themselves are in relief.js (duneAt and its shader twin): they
// ride the relief's lattices. This says where: a share, 0..1, of a world's
// flat provinces that is sand sea, the same for everyone who asks. It is
// read from the arguments the ground's height is asked with (terrain.js's
// terrainHeight: kind, seed, radius, temperature), so the map, the landing
// planner, collision and the renderer stand on the same dunes without any
// of them having met the world first.
//
// Wind lays dunes, so a world needs air. The height function is not told of
// a world's air, and reads it from what it is told: Astra's dry rocky worlds
// with air are its kind 2 (kind 0 is the airless ones), of 2,000 km or more,
// neither frozen nor near molten. A world with a water cycle (kind 1) keeps
// its deserts' dunes for a later change, with its climate's own winds.
//
// A named world says its own share (setWorldSand, by its seed, when its row
// is registered: module data, the same on every machine).
import {elevated} from './elevate.js'

const named=new Map()
export function setWorldSand(seed,share){
 if(!(share>=0&&share<=1))throw new Error('dunes: a world\'s sand share is 0 to 1')
 named.set(seed,share)
}
const hash=seed=>{const x=Math.sin(seed*12.9898+78.233)*43758.5453;return x-Math.floor(x)}
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
export function worldSand(kind,seed,radiusKm,climate){
 if(!elevated('dunes'))return 0
 const own=named.get(seed)
 if(own!==undefined)return own
 if(kind!==2||radiusKm<2000||!(climate>=180&&climate<=750))return 0
 // A quarter of them have no sand sea; the rest from a few ergs to mostly sand.
 return smooth(.25,.9,hash(seed))
}
