import * as T from 'three'
import {asset} from './asset.js'

// One byte of the JPEG holds fourteen stops: 0 is black, 255 is 64.
export const radiance=i=>(2**(14*i/255)-1)/256

// Fold `rows` rows of RGBA bytes, the capture's rows from `y` down, into
// the probe: each block × block square averaged as light, written to the
// row counted from the other end.
export function foldRows(bytes,sourceWidth,rows,block,y,width,height,rgb16,lookup,toHalf,one){
    for(let j=0;j<rows;j+=block){
      const v=height-1-(j+y)/block
      let out=v*width*4
      for(let x=0;x<sourceWidth;x+=block){
        let r=0,g=0,b=0
        for(let k=j;k<j+block;k++){
          let start=4*(sourceWidth*k+x)
          for(const end=start+block*4;start<end;start+=4){
            r+=lookup[bytes[start]]
            g+=lookup[bytes[start+1]]
            b+=lookup[bytes[start+2]]
          }
        }
        rgb16[out++]=toHalf(r/(block*block))
        rgb16[out++]=toHalf(g/(block*block))
        rgb16[out++]=toHalf(b/(block*block))
        rgb16[out++]=one
      }
    }
}

// The north pole is at the top of the log-encoded JPEG. Three reads a
// DataTexture from the other end, so reverse rows while integrating them.
// Average radiance in linear space to preserve the energy of tiny LEDs.
async function decodeProbe(bitmap, width){
  const sourceWidth=bitmap.width, sourceHeight=bitmap.height
  const height=width/2, block=sourceWidth/width
  if(!Number.isInteger(block)||sourceHeight!==sourceWidth/2||block<1) throw Error('Invalid flight deck light probe')
  const tile=document.createElement('canvas')
  tile.width=sourceWidth
  // Avoid creating an extra full-size canvas and 128 MB pixel array.
  tile.height=128
  const ctx=tile.getContext('2d',{alpha:false,willReadFrequently:true})
  const rgb16=new Uint16Array(width*height*4)
  const lookup=Float32Array.from({length:256},(_,i)=>radiance(i))
  const toHalf=T.DataUtils.toHalfFloat
  const one=toHalf(1)
  for(let y=0;y<sourceHeight;y+=tile.height){
    ctx.drawImage(bitmap,0,y,sourceWidth,tile.height,0,0,sourceWidth,tile.height)
    const bytes=ctx.getImageData(0,0,sourceWidth,tile.height).data
    foldRows(bytes,sourceWidth,tile.height,block,y,width,height,rgb16,lookup,toHalf,one)
    if(y%1024===0)await new Promise(resolve=>setTimeout(resolve,0))
  }
  tile.width=tile.height=1
  const map=new T.DataTexture(rgb16,width,height,T.RGBAFormat,T.HalfFloatType)
  map.name='Flight deck · 8K radiance capture'
  map.mapping=T.EquirectangularReflectionMapping
  map.colorSpace=T.LinearSRGBColorSpace
  map.minFilter=map.magFilter=T.LinearFilter
  map.wrapS=T.RepeatWrapping
  map.needsUpdate=true
  return map
}

// WebGLRenderer derives its roughness-filtered environment from this texture.
// The existing practicals remain the primary lights and the sky stays visible.
export async function cockpitProbe(scene,software=false){
  const res=await fetch(asset('cockpit/probe-8k.jpg'))
  if(!res.ok)throw Error('Could not load the flight deck lighting capture')
  const image=await createImageBitmap(await res.blob(),{colorSpaceConversion:'none'})
  try{
    scene.environment=await decodeProbe(image,software?512:1024)
    scene.environmentIntensity=.12
    return scene.environment
  }finally{
    image.close()
  }
}
