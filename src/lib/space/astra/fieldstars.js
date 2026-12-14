// Astra's field stars as places, ported from astra-universe src/fieldstars.js:1-37 and :38-41 at a9405ee:
// Astra's own text. The sky picker below it there (fieldPick, :42-79) reads the renderer and stays with the
// star field's draw, with the two names only it reads (the picker's buffer and `milky`).
import {Vector3} from 'three'
import {all,LY,PC,sun,hash,clamp} from './catalog.js'
import {customDisk} from './generate.js'

// The arithmetic here mirrors the unsigned integer shader in skyfield.js.
// Only regenerate a picker buffer when the camera enters a different cell.
const im=Math.imul
function random(a){
 a=im(a^(a>>>16),0x7feb352d)
 a=im(a^(a>>>15),0x846ca68b)
 return Math.fround(((a^(a>>>16))>>>0)/4294967295)
}
function seed(code,x,y,z,i){
 return im(x,873856193)^im(y,19349663)^im(z,83492791)^im(code,97471127)^i
}
function absolute(t){
 return t<.063?-2.8+4.4*Math.sqrt(t/.063):1.6+6.7*t**.83
}
const heads='Al An Ar As Ca Cy El En Fa Fe Ia Io Is Kar La Lu Mer Na Ny Or Osa Pa Rei Sel So Tha Tor Vel Va Xi Yer Za'.split(' ')
const tails='a ara en ea iel ion is ith os um ena ava era eri irai ae ida eon ora iri uro una ia eri essa ius ana'.split(' ')
export function resident(id){
 const parts=id.split(':')
 if(parts.length!==6||parts[0]!=='s1')return
 const g=all.get(parts[1])
 const [x,y,z,i]=parts.slice(2).map(Number)
 if(!g?.gal||![x,y,z,i].every(Number.isSafeInteger)||i<0||i>=384||Math.max(Math.abs(x),Math.abs(y),Math.abs(z))>2+g.r/PC*.04)return
 if(id!=='s1:'+g.id+':'+[x,y,z,i].join(':'))return
 const s=seed(hash(g.id),x,y,z,i)
 const pos=new Vector3(x+random(s+71),y+random(s+523),z+random(s+1261)).multiplyScalar(40*PC).add(g.pos)
 const t=random(s+2803),abs=absolute(t)
 const hue=t<.036&&random(s+3329)<.53?.12:clamp(.81-.7*t+.34*(random(s+4112)-.5),0,1)
 const temp=3020+hue*(2750+6700*hue*hue)
 const r=sun.r*Math.sqrt(10**(.4*(4.74-abs)))*(5772/temp)**2
 const name=heads[Math.floor(random(s+73)*heads.length)%heads.length]+tails[Math.floor(random(s+129)*tails.length)%tails.length]+' '+(100+((s>>>0)%900))
 return {id,fieldStar:true,cell:[x,y,z,i],name,abs,pos,seed:hash(id),index:hash(id),galaxy:g,dist:pos.length()/LY,
  r,temp,k:7,kind:'Field star',category:'Generated stars',spec:temp>9700?'B':temp>7400?'A':temp>6000?'F':temp>5200?'G':temp>3700?'K':'M'}
}
export function fieldSystem(key){
 const o=resident(key)
 return o&&customDisk(o)
}
