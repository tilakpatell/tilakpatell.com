// The hold's finishes: three scans (deck plate, padding, oxide), the plain
// metals and paints, and the lit lenses. The lenses are made in this order,
// which the viewer's Instrument lights slider reads them back in.
import * as T from 'three'
import {asset} from '../asset.js'
import {PI} from './kit.js'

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
  const shell=mat(0xffffff,.32,.95,iron), skin=mat(0xbac5d3,.27,.87,iron), black=mat(0x1c1c21,.22,.41), rubber=mat(0x221f1e,.09,.76)
  const steel=mat(0x8d8984,.72,.4), aluminium=mat(0xc9c4b8,.66,.36), graphite=mat(0x504e54,.46,.4), bronze=mat(0xa16540,.57,.49)
  const rust=mat(0xaa9a90,.43,.88,oxide), putty=mat(0xbebbb3,.03,.84,leather), tan=mat(0xe2d9cc,.04,.95,leather)
  const ivory=mat(0xede3cf,.17,1.17,leather), crates=mat(0xf0e0c5,.31,1.1,iron), slate=mat(0x24262a,.27,.45)
  const enamel=mat(0xbcbcaa,.22,.4), orange=mat(0xc76a2e), blue=mat(0x1b527b), brass=mat(0xb89c65), red=mat(0x812910)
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
