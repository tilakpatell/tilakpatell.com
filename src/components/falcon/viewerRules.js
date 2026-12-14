// The viewer's sums, apart from its page (./viewer.js): how big the drawing
// buffer is, what each lighting choice does to a lamp, which hotspots show,
// and the tiles a still is rendered in.
import {Color} from 'three'

// The most the buffer may hold: 8K on its long side, and 7680 × 4320 pixels.
export const LONG_SIDE=7680
export const MOST_PIXELS=33177600
export const QUALITIES=[0,3840,7680] // native, 4K, 8K on the long side

// The scale from CSS pixels to buffer pixels: the screen's own ratio at
// native, else the long side asked for, under both limits.
export function bufferScale(quality,w,h,ratio){
  const long=Math.max(w,h)
  const scale=quality?quality/long:ratio
  return Math.min(scale,LONG_SIDE/long,Math.sqrt(MOST_PIXELS/(w*h)))
}
export function bufferSize(quality,w,h,ratio){
  const scale=bufferScale(quality,w,h,ratio)
  return [Math.round(w*scale),Math.round(h*scale)]
}

// The lighting choices. Outside: Cinematic (the lamps as built), Studio,
// Eclipse. Inside: Original, Bright, Alert. `lamp` is the scene's i-th
// light, already set back to how it was built.
export const MODES={outside:['Cinematic','Studio','Eclipse'],inside:['Original','Bright','Alert']}
const STUDIO=[3.2,1.49,1.25,1.45]
const ECLIPSE={colour:[0x728ab6,0x698bce,0xffb16b,0x607da5],intensity:[1.24,.48,6.65,1]}
const BRIGHT=new Color(0xd9eeff)
export function relight(lamp,i,mode,inside){
  if(inside){
    if(mode===1){lamp.intensity*=1.45;lamp.color.lerp(BRIGHT,.65)}
    if(mode===2){lamp.color.setHex(i<=1?0x544458:0xff3116);lamp.intensity*=i<=1?.52:1.3}
  }else{
    if(mode===1){
      lamp.color.setHex(i===1?0xd3dfff:0xfff8ef)
      lamp.intensity=STUDIO[i]
    }
    if(mode===2){
      lamp.color.setHex(ECLIPSE.colour[i])
      lamp.intensity=ECLIPSE.intensity[i]
    }
  }
  return lamp
}

// Whether a hotspot at (x, y) on a w × h screen is hidden: off the picture,
// under the header or the camera rail, or within 42 px of one already shown.
export function crowded(x,y,z,w,h,shown){
  return z>1||z<0||x<20||x>w-35||y<74||y>h-95||shown.some(([a,b])=>Math.hypot(a-x,b-y)<42)
}

// A still is 16:9 on its long side, drawn in tiles the chip can hold.
export const TILE=[3840,2160]
export function stillTiles(w){
  const h=w*9/16, tiles=[]
  for(let y=0;y<h;y+=TILE[1])for(let x=0;x<w;x+=TILE[0])tiles.push([x,y])
  return {w,h,tiles}
}
