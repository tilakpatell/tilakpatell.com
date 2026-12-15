import {test} from 'node:test'
import assert from 'node:assert/strict'
import {elevation,highlandWeight} from '../earthrelief.js'

test('Decoded Earth heights interpolate full metres across byte boundaries, the date line and the poles',()=>{
 const grid={w:2,h:2,data:Uint8Array.of(47,255,0,255,48,1,255,255,49,255,255,255,50,1,0,255)}
 assert.equal(elevation(grid,0,0),-1)
 assert.equal(elevation(grid,1,0),1)
 assert.equal(elevation(grid,.5,.5),256)
 assert.equal(elevation(grid,-.5,-1),0)
 assert.equal(elevation(grid,1.5,2),512)
 assert.equal(elevation(grid,1.5,2,true),.5)
})
test('The Everest inset has a flat interior, a monotone margin, and no step onto the global grid',()=>{
 for(let r=0;r<2100;r++){
  const a=highlandWeight(2048-r,2048)
  assert.ok(a>=0&&a<=1&&a>=highlandWeight(2048+r+1,2048))
  assert.equal(a,highlandWeight(2048,2048+r))
  if(r<=1790)assert.equal(a,1)
  if(r>=2046)assert.equal(a,0)
 }
})
const sharp=await import('sharp').then(m=>m.default).catch(()=>null)
test('Earth masks exclude warm forest and North Slope sites and contain the Khumbu trunk',{skip:!sharp},async()=>{
 const read=async name=>sharp('public/astra/explorer/assets/'+name+'.png').greyscale().raw().toBuffer({resolveWithObject:true})
 const {info,data}=await read('glaciers')
 assert.equal(info.width,16384)
 assert.equal(info.height,8192)
 const ice=(lon,lat)=>data[Math.floor((lon+180)*16384/360)+16384*Math.floor((90-lat)*8192/180)]
 for(const [x,y] of [[-63,-4],[-123.933,47.86],[-153.25,70.32],[-84.04,35.7],[0,0]])assert.equal(ice(x,y),0)
 const regional=await read('khumbu')
 const mapped=(x,y)=>regional.data[Math.round(2048+(x-86.925)*3600)+4096*Math.round(2048+(27.988055555556-y)*3600)]
 assert.equal(mapped(86.829,27.962),255)
 assert.equal(mapped(86.839,27.96),0)
})
test('The lossless summit grid retains the original Copernicus centre sample',{skip:!sharp},async()=>{
 const image=sharp('public/astra/explorer/assets/everest.webp')
 const values=await image.extract({left:2048,top:2048,width:1,height:1}).raw().toBuffer()
 assert.equal(values[0]*256+values[1],8719)
})
