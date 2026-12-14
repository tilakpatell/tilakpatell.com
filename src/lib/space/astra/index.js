// Astra's places by address: a catalogue star, an archive host, a field
// star, a numbered system, and the worlds and moons of each
// (docs/superpowers/specs/2026-12-14-generated-systems-are-astras-addresses-
// design.md). Ported from astra-universe src/expedition.js:1-66 at a9405ee:
// the pool of twelve systems, a numbered system, a catalogue star given its
// archive planets or a generated disc, and the lookup. Astra's own text but
// for what is left out: its `lens:` branch (:47, a dark site's, which reads
// the black hole's shader module) and its `cloud:` nebulae are the deep-space
// lane's, and its panels (:76 on) are Astra's own interface.
//
// The one way in for anything that wants a generated place: lookup(address)
// gives Astra's own object, with Astra's field names and units (r in km, m in
// Earth masses, axis in AU, period in days, temp in K, pos in km as a three
// Vector3). Nothing else constructs one.
//
// system(galaxy, index) → the numbered system u1:<galaxy id>:<index>
// ensureSystem(star) → a catalogue star with its planets: the archive's, or a generated disc
// lookup(id) → the star, planet or moon an address names, or undefined
// catalogs({ hyg, exoplanets, galaxies, quasars }) → the catalogue registered from the bundled files at those addresses (Astra's own loader)

import {all,milky,archiveLink,catalogs} from './catalog.js'
import {generatedById,systemFor,catalogDisk} from './generate.js'
import {fieldSystem} from './fieldstars.js'

const MAX_SYSTEMS=12
let pool=new Map()
function remember(host){
 if(pool.has(host.id))pool.delete(host.id)
 pool.set(host.id,host)
 while(pool.size>MAX_SYSTEMS)pool.delete(pool.keys().next().value)
 return host
}
export function system(galaxy,index){
 const address='u1:'+galaxy.id+':'+index
 return remember(pool.get(address)||systemFor(galaxy,index))
}
// Hydrate a selected catalogue star only. The base star used by the
// picker and search remains immutable and retains all of its aliases.
export function ensureSystem(o){
 if(!o||o.k!==7||o.planets||!/^h\d+$/.test(o.id))return o
 const cached=pool.get(o.id)
 if(cached){
  if(o.slot!=null)cached.slot=o.slot
  return remember(cached)
 }
 const link=archiveLink(o)
 if(link){
   const host=link.host
   return remember({...o,archiveHost:host,matchByPosition:link.score>=0,planets:host.planets,
    pos:host.pos,dist:host.dist,stellarMass:host.stellarMass})
 }
 return remember(catalogDisk(o))
}
export function lookup(id){
 if(all.has(id))return ensureSystem(all.get(id))
 if(typeof id!=='string')return
 const bits=id.split(':')
 if(bits[0]==='s1'){
   if(bits.length<6||bits.length>8)return
   const key=bits.slice(0,6).join(':')
   const star=pool.get(key)||fieldSystem(key)
   if(!star)return
   return remember(star).bodies.find(o=>o.id===id)
 }
 if(bits[0]==='c1'){
   if(!/^c1:h\d+:\d(?::\d)?$/.test(id))return
   const host=ensureSystem(all.get(bits[1]))
   if(!host?.catalogModel)return
   const planet=host.planets[+bits[2]]
   return bits.length===3?planet:planet?.moons[+bits[3]]
 }
 const host=pool.get(bits.slice(0,3).join(':'))
 if(host)return host.bodies.find(o=>o.id===id)
 let obj=generatedById(id)
 if(obj)remember(obj.star||obj)
 return obj
}
export {all,milky,catalogs}
