// The hold's finishes: three scans (deck plate, padding, oxide), the plain
// metals and paints, and the lit lenses. The lenses are made in this order,
// which the viewer's Instrument lights slider reads them back in.
//
// The plain finishes keep three kinds apart, as a lit set does under one lamp (GRADE): the quilted pads a matte
// fabric that sheds no highlight, the painted steel of ribs, lintels and frames a scuffed satin that is paint and so
// not metal, and the bare alloy of conduits, rails, rams and the ladder a fine, fully metal sheen; a coloured paint is
// a dielectric too, the brass a metal. The dark paints (black, slate) are a lifted charcoal and a scuffed matte, so
// the banquette's angled consoles keep their seams under the tungsten strips and spread the strip over them, not
// mirror it. The steel of the consoles, rams and frames is brushed (GRADE.steel, 0.46): at 0.30 the ceiling strip's
// own light clipped on the banquette consoles' lip (1,582 pixels of the hold's Ultra frame from (1.4, −4.8); 21 at
// 0.46), and as one shared material it keeps the hold's batches, so its baked occlusion (ambient.bin, a byte a vertex
// in batch order) falls where it was made.
//
// The scanned finishes are each paint or metal, never between ("Paint is not metal", docs/health/GRAPHICS.md): the sets
// ship a colour, a normal and a roughness map and no metalness map (public/falcon/hold), so each is one or the other
// whole, as SCAN says. All five are dielectrics: what the scans show is a coat over the metal, not the metal.
//   shell  (the decks' floors, metal_plate_02): grime, oxide and worn grey paint over riveted plate, dark and dull;
//          the floor sends its lamps' light back up as a diffuse bounce (aboard/rooms/bounce.js), which a metal
//          would not, and its few bright scuffs are too small to wear a metal of their own
//   skin   (the ceilings and the wells' walls, the plate tinted blue-grey): painted panels
//   crates (the plate tinted cream): painted crates and lockers
//   rust   (rusty_metal_05): iron oxide, a dielectric; its blue flecks are old paint, not bare steel
//   ivory  (the leather scan, cream): a padded vinyl, as the pads are
// The bare metal stays where it is bare: the steel, the aluminium, the bronze and the brass, at 0.9 and over.
import * as T from 'three'
import {asset} from '../asset.js'
import {PI} from './kit.js'

// roughness by kind: fabric pads, painted steel, bare alloy, brushed steel
export const GRADE=Object.freeze({fabric:.88,paint:.48,alloy:.28,steel:.46})
// the scanned finishes' metalness, each a dielectric (above)
export const SCAN=Object.freeze({shell:0,skin:0,crates:0,rust:0,ivory:0})

const resource=(file)=>asset('/hold/'+file)

export async function loadMaterials(k){
  const {bake,mat,glow,rnd,canvas}=k
  const aoPromise=bake?null:fetch(asset(resource('ambient.bin'))).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null)
  const assets=[]
  function surface(key){
    if(bake)return {map:new T.Texture()}
    const maps={}
    for(const [type,name] of [['map','Diffuse'],['normalMap','nor_gl'],['roughnessMap','Rough']]){
      assets.push(new T.TextureLoader().loadAsync(resource(key+'-'+name+'.webp')).then(t=>{
        t.anisotropy=8
        if(type==='map')t.colorSpace=T.SRGBColorSpace
        t.wrapT=t.wrapS=T.RepeatWrapping
        maps[type]=t
      }))
    }
    return maps
  }
  const iron=surface('metal_plate_02'), leather=surface('leather_white'), oxide=surface('rusty_metal_05')
  const [shade]=await Promise.all([bake?null:new T.TextureLoader().loadAsync(resource('shade.webp')),...assets])
  if(shade)shade.flipY=false
  k.plate=iron.map
  const {fabric,paint,alloy}=GRADE
  const shell=mat(0xffffff,SCAN.shell,.95,iron), skin=mat(0xbac5d3,SCAN.skin,.87,iron), black=mat(0x2c2f35,.1,paint+.2), rubber=mat(0x221f1e,.02,.8)
  const steel=mat(0x8d8984,.94,GRADE.steel), aluminium=mat(0xc9c4b8,.96,alloy), graphite=mat(0x504e54,.14,paint), bronze=mat(0xa16540,.92,alloy+.06)
  const rust=mat(0xaa9a90,SCAN.rust,.88,oxide), putty=mat(0xbebbb3,.02,fabric,leather), tan=mat(0xe2d9cc,.02,fabric+.04,leather)
  const ivory=mat(0xede3cf,SCAN.ivory,1.17,leather), crates=mat(0xf0e0c5,SCAN.crates,1.1,iron), slate=mat(0x353941,.1,paint+.2)
  const enamel=mat(0xbcbcaa,.06,paint-.04), orange=mat(0xc76a2e,.04,paint+.08), blue=mat(0x1b527b,.04,paint+.08), brass=mat(0xb89c65,.9,alloy+.1), red=mat(0x812910,.04,paint+.08)
  const cool=glow(0xcddfff,6), white=glow(0xffe5c8,6), yellow=glow(0xffa332,4.2), cherry=glow(0xff0b03,1.96), ice=glow(0x2467ff,4.6), mint=glow(0x73f5ca,3)
  const indicators=[cool,white,cool,yellow,yellow,cherry,cherry,ice,ice,mint]
  const led=()=>indicators[Math.floor(rnd()*indicators.length)]
  // The readouts on the computer's two screens.
  const monitors=canvas(1024,(c,s)=>{
    c.fillStyle='#070c10'; c.fillRect(0,0,s,s)
    c.strokeStyle='#0d424d'; c.lineWidth=3
    for(let i=0;i<=32;i++){
      c.beginPath();c.moveTo(i*32,0);c.lineTo(i*32,s);c.moveTo(0,i*32);c.lineTo(s,i*32);c.stroke()
    }
    for(let j=0;j<6;j++){
      c.strokeStyle=j%3?'#72e3ff':'#e58b51'
      c.lineWidth=j%2?4:9
      c.beginPath();c.arc(512,512,104+j*64,j*2.54,3.7+j*2.54);c.stroke()
    }
    c.strokeStyle='#51c8df'; c.lineWidth=6
    for(let i=0;i<64;i++){
      c.fillStyle=i%4?'#bcf1ff':'#ff5522'
      c.fillRect(18,31+i*15,22+42*Math.abs(Math.sin(i)),6)
      c.fillRect(902,31+i*15,55+40*Math.cos(i),6)
      c.beginPath();c.moveTo(512+Math.sin(i*PI/32)*338,512+Math.cos(i*PI/32)*338)
      c.lineTo(512+Math.sin(i*PI/32)*362,512+Math.cos(i*PI/32)*362);c.stroke()
    }
    c.fillStyle='#eac983';c.font='42px monospace';c.fillText('120.68',102,91)
    c.fillText('07',829,946)
    c.strokeRect(416,459,192,110)
    for(let i=0;i<60;i++){c.fillStyle='#070c1050';c.fillRect(0,i*18,s,3)}
  })
  const screen=glow(0xbbf4ff,2.2);screen.emissiveMap=monitors
  return {iron,leather,oxide,shade,aoPromise,shell,skin,black,rubber,steel,aluminium,graphite,bronze,rust,putty,tan,ivory,crates,slate,
    enamel,orange,blue,brass,red,cool,white,yellow,cherry,ice,mint,led,screen}
}
