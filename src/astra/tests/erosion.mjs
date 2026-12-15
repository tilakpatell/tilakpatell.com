import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {fileURLToPath} from 'node:url'
import {erosionGLSL} from '../erosion.js'
const file=fileURLToPath(new URL('../../../public/astra/explorer/assets/relief.webp',import.meta.url))
const {data,info}=await sharp(file).raw().toBuffer({resolveWithObject:true})
const W=2048,N=W*W
test('Lossless atlas uses one linear RGB texel per six metres',()=>{
 assert.equal(info.width,W);assert.equal(info.height,W)
 assert.equal(info.channels,3)
 assert.equal(data.length,N*3)
 assert.match(erosionGLSL,/uRadius\/12\.288/)
})
test('Crossing either wrap is statistically like an ordinary pixel step',()=>{
 for(let c=0;c<3;c++){
  let x=0,y=0,edges=0
  for(let i=0;i<W;i++){
   const a=i*W*3+c,b=i*3+c
   x+=Math.abs(data[a]-data[a+(W-1)*3])
   y+=Math.abs(data[b]-data[b+(W-1)*W*3])
  }
  for(let i=0;i<N-1;i+=7)edges+=Math.abs(data[3*i+c]-data[3*i+3+c])
  const typical=edges*7/N
  for(const err of [x/W,y/W])assert.ok(err<typical*2&&err>typical*.25)
 }
})
test('Centered height, varied exposed rock, gullies and deposits',()=>{
 let mean=0,square=0,clipped=0,wet=0,silt=0,bare=0,channelRock=0
 for(let i=0;i<data.length;i+=3){
  const z=data[i],g=data[i+1],b=data[i+2]
  mean+=z;square+=z*z
  if(z===0||z===255)clipped++
  if(g>187)bare++
  if(b>155){wet++;channelRock+=g}
  if(b<60)silt++
 }
 console.log({heightMean:mean/N,heightSigma:Math.sqrt(square/N-(mean/N)**2),wet:wet/N,silt:silt/N,bare:bare/N})
 assert.ok(Math.abs(mean/N-127.5)<2)
 assert.ok(square/N-(mean/N)**2>30**2)
 assert.ok(clipped/N<.01)
 assert.ok(bare/N>.09&&bare/N<.7)
 assert.ok(wet/N>.01&&wet/N<.3)
 assert.ok(silt/N>.05&&silt/N<.75)
 assert.ok(channelRock/wet<180)
})
test('Local patch and nearby trees stay outside the displacement window',()=>{
 const fade=erosionGLSL.match(/smoothstep\(([.\d]+),([.\d]+),km\)/)
 assert.ok(fade&&+fade[1]>=.2&&+fade[2]<1)
 const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
 for(const metres of [0,.01,1,15,60,145,200]){
  assert.equal(smooth((metres/1000-fade[1])/(fade[2]-fade[1])),0)
 }
})
