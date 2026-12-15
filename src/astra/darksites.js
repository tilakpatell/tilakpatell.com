import {LY,hash} from './catalog.js'
import {generatedCenter} from './generate.js'
import {schwarzschildScale} from './quasar.js'

// The real Galactic and M87 centres retain their catalog entries. The
// three optional sites in each region are fictional observing targets.
export function darkSite(g,kind,expected=null){
 if(!g?.gal||![3,4,5].includes(kind))return
 const id='lens:'+g.id+':'+kind
 if(expected&&expected!==id)return
 const seed=hash(id),phase=seed/65521
 const mass=kind===3?+(5.6+29*phase).toFixed(2):Math.round(10**(5.8+3.4*phase))
 const rs=mass*2.95325
 const pos=kind===3?generatedCenter(g,17+seed):g.pos.clone()
 const name=['Silent lens','Accretion disk','Polar jets'][kind-3]+' '+(seed%899+100)
 return {id,name,seed,kind:['Stellar black hole','Active galactic nucleus','Jet source'][kind-3],
  category:'Black holes',qso:true,k:8,hole:kind,modelHole:true,mass,rs,r:rs/schwarzschildScale,
  pos,dist:pos.length()/LY,hostGalaxy:g}
}
export function optics(o,h){
 const R=Math.max(1.501,h/o.rs)
 const lapse=Math.sqrt(1-1/R)
 return {R,lapse,diameter:360/Math.PI*Math.asin(Math.min(1,1.5*Math.sqrt(3)*lapse/R)),lightTime:o.rs/299792.458}
}
