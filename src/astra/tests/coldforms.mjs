// The cold forms (coldforms.js: sastrugi and crevasses on ice) and maria (maria.js) of the 'landforms'
// elevation: their profiles and proportions, which worlds carry them, the same frame as the relief's,
// no step along a line and nothing over the bound.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setElevations} from '../elevate.js'
import {coldAt,coldBound,glacierOf,ridgeProfile,runProfile,slotProfile,windAt,COLD_ROT,SASTRUGI,CREVASSE,COLD_TOP,FLOW_SLOPE,ICEFALL_SLOPE,MORAINE} from '../coldforms.js'
import {mareAt,mareField,mareLevel,wrinkleAt,wrinkleProfile,WRINKLE,WRINKLE_BOUND,MARE_DEPTH} from '../maria.js'
import {formsOf,formsAt,formBound,basinsAt,iceWind} from '../landforms.js'
import {reliefPhase,RELIEF_ROT,RELIEF_TOP,FALL_BACK,FALL_LAST} from '../relief.js'

setElevations('relief,landforms')
const ice={craters:0,ice:1,seed:977,rills:0,wind:1,stretch:[.6,.48,.64]}
const rock={craters:.6,ice:0,seed:4242,rills:0,maria:.24,ridgePole:[.36,.48,.8]}

test('The cold forms turn between octaves as the relief does',()=>{
 assert.deepEqual(COLD_ROT,RELIEF_ROT)
 assert.equal(COLD_TOP,RELIEF_TOP)
})
test('Sastrugi: a sharp crest, a steep prow upwind and a long tail, a few metres apart and under a metre and a half high',()=>{
 assert.equal(ridgeProfile(.5),1)
 assert.ok(ridgeProfile(0)===0&&Math.abs(ridgeProfile(1))<1e-12)
 assert.ok(runProfile(0)===0&&Math.abs(runProfile(.2)-1)<1e-12&&Math.abs(runProfile(1))<1e-12)
 // the prow rises over a fifth of the run, the tail falls over the rest
 assert.ok(runProfile(.15)>runProfile(.7))
 for(const [k,crests,length,height] of SASTRUGI){
  const spacing=RELIEF_TOP/2**k/crests
  assert.ok(spacing>=1&&spacing<=20,`spacing ${spacing}`)
  assert.ok(height>=.1&&height<=1.5,`height ${height}`)
  assert.ok(length>=2,'longer than they are apart')
 }
 // the wind blows along the parallels, and has no direction at a pole
 assert.deepEqual(windAt([0,1,0]),null)
 const w=windAt([1,0,0])
 assert.ok(Math.abs(w[0])<1e-12&&Math.abs(Math.hypot(...w)-1)<1e-12)
})
test('A crevasse is a slot: nothing outside it, its floor at the middle, walls under 72 degrees',()=>{
 const [k,slots,halfWidth,depth]=CREVASSE,spacing=RELIEF_TOP/2**k/slots
 assert.equal(slotProfile(.5,halfWidth),-1)
 assert.equal(slotProfile(.5+halfWidth*1.01,halfWidth),0)
 let steep=0
 for(let i=0;i<1000;i++){const t=.5+halfWidth*i/1000;steep=Math.max(steep,Math.abs(slotProfile(t+halfWidth/1000,halfWidth)-slotProfile(t,halfWidth))*depth/(spacing*halfWidth/1000))}
 assert.ok(Math.atan(steep)*180/Math.PI<72,`wall ${Math.atan(steep)*180/Math.PI}`)
})
test('Which worlds carry them: wind on large ice worlds only, maria on most rock worlds',()=>{
 assert.equal(iceWind(5,1000),0,'a small ice moon holds no air')
 assert.ok(iceWind(5,3000)>=.4)
 assert.equal(formsOf(0,1,1700,250).wind,undefined)
 let rocky=0,none=0
 for(let s=0;s<400;s++){const f=formsOf(0,s+.37,1700,250);if(f.maria>0){rocky++;assert.ok(f.maria<=.25)}else none++}
 assert.ok(none>50&&rocky>200,`${none} without maria, ${rocky} with`)
 const f=formsOf(6,12.5,3377,-200)
 assert.ok(f.wind>0&&Math.abs(Math.hypot(...f.stretch)-1)<1e-9)
})
test('The ground is continuous along a line and under its bound, on ice with wind and on rock with maria',()=>{
 const m=2.4e6
 for(const forms of [ice,rock]){
  const bound=formBound(forms)
  let prev=null,worst=0,high=-1e9
  for(let d=0;d<12000;d+=.125){
   const up=[1,d*.7071/m,d*.7071/m],l=Math.hypot(...up),u=up.map(v=>v/l)
   const h=formsAt(reliefPhase(m,d*.7071,d*.7071),u,forms,forms===ice?28:12)
   if(prev!==null)worst=Math.max(worst,Math.abs(h-prev)/.125)
   prev=h;high=Math.max(high,h)
  }
  assert.ok(worst<3.2,`no step: steepest ${worst} over 12.5 cm`)
  assert.ok(high<=bound+1e-9,`${high} over the bound ${bound}`)
 }
 assert.equal(coldAt(reliefPhase(m,0,0),[1,0,0],null),0)
 assert.equal(coldBound(rock),0)
})
test('Sastrugi lie on flat ice where the wind blows, and not on a world without air',()=>{
 const m=2.4e6
 let any=0,still=0
 for(let d=0;d<4000;d+=.5){
  const p=reliefPhase(m,d,d*.3)
  any=Math.max(any,Math.abs(coldAt(p,[1,0,0],ice,8)))
  still=Math.max(still,Math.abs(coldAt(p,[1,0,0],{...ice,wind:0},8)))
 }
 assert.ok(any>.2,`sastrugi stand ${any} m`)
 assert.equal(still,0,'no wind, no sastrugi; flat ice, no crevasses')
})
test('Maria: a share of a rock world, sunk below its highlands, its small craters shallower, with wrinkle ridges',()=>{
 assert.equal(mareAt(1,0,0,{seed:1}),0)
 // the level puts about the share's field over it, across worlds
 let over=0,n=0,s=7
 const r=()=>((s=Math.imul(s^(s>>>15),0x2c1b3c6d)+0x9e3779b9>>>0)/4294967296)
 for(const seed of [11,222,3333,44444,555555,66,777,8888])for(let i=0;i<4000;i++){
  const y=2*r()-1,a=6.283*r(),q=Math.sqrt(1-y*y)
  over+=mareField(q*Math.cos(a),y,q*Math.sin(a),seed)>mareLevel(.15);n++
 }
 assert.ok(Math.abs(over/n-.15)<.06,`share ${over/n}`)
 // find a mare and a highland, and compare
 let sea=null,land=null
 for(let i=0;i<20000&&!(sea&&land);i++){
  const y=2*r()-1,a=6.283*r(),q=Math.sqrt(1-y*y),u=[q*Math.cos(a),y,q*Math.sin(a)],v=mareAt(...u,rock)
  if(v>.999&&!sea)sea=u
  if(v===0&&!land)land=u
 }
 assert.ok(sea&&land)
 const deep=basinsAt(...sea,rock,1700)
 assert.ok(deep<-.8*MARE_DEPTH,`a mare lies low: ${deep}`)
 // the same craters stand shallower on the mare (a crater is there or not by the world's share alone, so none is cut at a mare's edge)
 const rms=(u,forms)=>{let t=0;const m=1.7e6;for(let i=0;i<400;i++){const h=formsAt(reliefPhase(u[0]*m+i*7.3,u[1]*m+i*3.1,u[2]*m-i*5.9),u,forms,20);t+=h*h}return Math.sqrt(t/400)}
 const flooded=rms(sea,{...rock,ridgePole:null}),dry=rms(sea,{...rock,maria:0,ridgePole:null})
 assert.ok(flooded<.5*dry&&flooded>.1*dry,`${flooded} on the mare against ${dry} without it`)
 // the ridge: a broad arch with a narrow crest, low and wide
 const [, , arch,archWidth,crest]=WRINKLE
 assert.ok(Math.abs(wrinkleProfile(.5)-arch-crest)<1e-9&&wrinkleProfile(.5+archWidth*1.01)===0)
 assert.equal(WRINKLE_BOUND,arch+crest)
 assert.equal(wrinkleAt(reliefPhase(1.7e6,0,0),[1,0,0],rock,0),0,'none off the mare')
})
test('Glaciers: ice flows down the fall line, cracks across it, breaks into an icefall where steep, and leaves a moraine at its edge',()=>{
 const flat=glacierOf([0,0,0],ice,0)
 assert.equal(flat.flow,0);assert.equal(flat.crack,0);assert.equal(flat.edge,0)
 const steep=[.3,0,0],g=glacierOf(steep,ice,0)
 assert.equal(g.flow,1);assert.ok(g.crack===1&&g.fall>0&&g.fall<1)
 assert.ok(Math.abs(g.dir[0]-1)<1e-12,'crevasses open across the flow: their wave runs down the fall line')
 const half=glacierOf([(FLOW_SLOPE[0]+FLOW_SLOPE[1])/2,0,0],ice,0)
 assert.ok(half.edge>.5,'a moraine where flowing ice meets still ice')
 assert.ok(glacierOf([Math.tan(25*Math.PI/180),0,0],ice,0).fall===1,'an icefall past 20 degrees')
 assert.ok(ICEFALL_SLOPE[0]>FLOW_SLOPE[1])
 // without the fall line, the old crevasse fields on rough provinces
 assert.equal(glacierOf(null,ice,40).crack,1)
 assert.equal(glacierOf(null,ice,0).crack,0)
 // slots run across the flow: along the fall line the height changes slot by slot, across it far less
 const m=2.4e6,up=[1,0,0]
 // (the fall line is +y here; walking down it crosses slot after slot)
 const down=d=>coldAt(reliefPhase(m,d,0),up,{...ice,wind:0},0,0,[0,.2,0]),side=d=>coldAt(reliefPhase(m,0,d),up,{...ice,wind:0},0,0,[0,.2,0])
 let vd=0,vs=0
 for(let d=0;d<600;d+=.5){vd+=Math.abs(down(d+.5)-down(d));vs+=Math.abs(side(d+.5)-side(d))}
 assert.ok(vd>2*vs,`down the fall line ${vd.toFixed(1)} m of change, across it ${vs.toFixed(1)}`)
 assert.ok(coldBound(ice)>=MORAINE[1])
})
test('The fall line is turned back to the world: each octave frame undone by its own rotation',()=>{
 for(let k=0;k<=FALL_LAST;k++){
  const B=FALL_BACK[k]
  // B is (R^T)^k: orthonormal, and B times R^k is the identity
  let M=[1,0,0,0,1,0,0,0,1]
  for(let i=0;i<k;i++){const n=new Array(9);for(let r=0;r<3;r++)for(let c=0;c<3;c++)n[3*r+c]=RELIEF_ROT[3*r]*M[c]+RELIEF_ROT[3*r+1]*M[3+c]+RELIEF_ROT[3*r+2]*M[6+c];M=n}
  for(let r=0;r<3;r++)for(let c=0;c<3;c++){
   const v=B[3*r]*M[c]+B[3*r+1]*M[3+c]+B[3*r+2]*M[6+c]
   assert.ok(Math.abs(v-(r===c?1:0))<1e-5,`octave ${k}`)
  }
 }
})
