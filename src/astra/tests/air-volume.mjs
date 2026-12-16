// The aerial-perspective volume (airvolume.js): its grid, the distance of
// each slice and where a distance falls, the atlas a host reads, and the
// shader's twin of each.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setElevations} from '../elevate.js'
import {AIR_VOLUME,volumeSize,sliceDistance,sliceOf,atlasAt,airVolumeGLSL,airReadGLSL} from '../airvolume.js'

const G=AIR_VOLUME

test('The slices run from the first distance to the last, evenly by their logarithm',()=>{
  assert.deepEqual(volumeSize(),[G.cols*G.across,G.rows*Math.ceil(G.slices/G.across)])
  assert.ok(Math.abs(sliceDistance(0)-G.near)<1e-9&&Math.abs(sliceDistance(G.slices-1)-G.far)<1e-6)
  for(let k=0;k<G.slices;k++){
    assert.ok(Math.abs(sliceOf(sliceDistance(k))-k)<1e-9,`slice ${k}`)
    if(k>0)assert.ok(Math.abs(sliceDistance(k)/sliceDistance(k-1)-sliceDistance(1)/sliceDistance(0))<1e-9,'each a step of the same ratio')
  }
  // nearer than the first slice: from the eye, -1 there and 0 at the first
  assert.equal(sliceOf(0),-1);assert.ok(Math.abs(sliceOf(G.near/2)+.5)<1e-12)
  assert.equal(sliceOf(10*G.far),G.slices-1,'past the last: held at the last')
  for(let d=.5;d<5e4;d*=1.07)assert.ok(sliceOf(d*1.07)>=sliceOf(d))
})

test('A host reads within the slice\'s own tile: its linear filter never reaches the next',()=>{
  const [w,h]=volumeSize()
  for(let k=0;k<G.slices;k++)for(const u of [0,.001,.5,.999,1])for(const v of [0,.37,1]){
    const [x,y]=atlasAt(u,v,k)
    const tx=k%G.across,ty=Math.floor(k/G.across)
    // a texel either side of the read lies in the tile
    assert.ok(x*w-.5>=tx*G.cols-1e-9&&x*w+.5<=(tx+1)*G.cols+1e-9,`slice ${k} u ${u}`)
    assert.ok(y*h-.5>=ty*G.rows-1e-9&&y*h+.5<=(ty+1)*G.rows+1e-9,`slice ${k} v ${v}`)
  }
  // a cell's centre is read where the pass wrote it
  const [x,y]=atlasAt((3+.5)/G.cols,(5+.5)/G.rows,9)
  assert.equal(x*w,(9%G.across)*G.cols+3.5);assert.equal(y*h,Math.floor(9/G.across)*G.rows+5.5)
})

test('The shader holds the same grid and the same spacing',async()=>{
  const ln=String(Math.log(G.far/G.near))
  assert.ok(airVolumeGLSL.includes(`const vec4 airGrid=vec4(${G.cols}.,${G.rows}.,${G.slices}.,${G.across}.);`))
  assert.ok(airVolumeGLSL.includes(`const vec2 airRange=vec2(${G.near}.,${ln});`))
  assert.ok(airReadGLSL.includes(`/${ln});`)&&airReadGLSL.includes(`vec2(${volumeSize()[0]}.,${volumeSize()[1]}.)`))
  try{
    setElevations(['air','clouds'])
    const {cloudFrags}=await import('../cloudpass.js?volume')
    const {airGLSL}=await import('../air.js?volume')
    // the volume's march is the ground's own, held steady
    assert.ok(cloudFrags.volume.includes('airSteady=true;')&&cloudFrags.volume.includes('marchAir(uv,log2(metres/(uRadius*1000.)),glow,through);'))
    assert.ok(airGLSL.includes('(airClear||airSteady?0.:.96*jitter)'))
  }finally{setElevations([])}
})

test('The house look reads the atlas as Astra lays it out',async()=>{
  // lib/three/house.js's lookAirTexel, which takes the layout as uniforms (it may not import Astra)
  const {readFileSync}=await import('node:fs')
  const house=readFileSync(new URL('../../lib/three/house.js',import.meta.url),'utf8')
  assert.ok(house.includes('vec2 cell = clamp(uv * uLookAirGrid.xy, vec2(0.5), uLookAirGrid.xy - 0.5);'))
  assert.ok(house.includes('vec2 tile = vec2(mod(k, uLookAirGrid.w), floor(k / uLookAirGrid.w));'))
  assert.ok(house.includes('return (tile * uLookAirGrid.xy + cell) / (uLookAirGrid.xy * vec2(uLookAirGrid.w, ceil(uLookAirGrid.z / uLookAirGrid.w)));'))
  assert.ok(house.includes('float s = d < uLookAirRange.x ? d / uLookAirRange.x - 1.0 : min(last, last * log(d / uLookAirRange.x) / uLookAirRange.y);'))
  // the same numbers as atlasAt, from the formula above
  const [w,h]=volumeSize()
  for(const [u,v,k] of [[0,0,0],[.31,.77,13],[1,1,31],[.5,.02,8]]){
    const cx=Math.min(G.cols-.5,Math.max(.5,u*G.cols)),cy=Math.min(G.rows-.5,Math.max(.5,v*G.rows))
    const x=((k%G.across)*G.cols+cx)/(G.cols*G.across),y=(Math.floor(k/G.across)*G.rows+cy)/(G.rows*Math.ceil(G.slices/G.across))
    const [ax,ay]=atlasAt(u,v,k)
    assert.ok(Math.abs(x-ax)<1e-12&&Math.abs(y-ay)<1e-12&&w===G.cols*G.across&&h===G.rows*Math.ceil(G.slices/G.across))
  }
})
