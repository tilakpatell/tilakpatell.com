// Picture against collision (docs/decisions/2026-12-16-one-world-per-seed.md): the shader's trHeight,
// compiled from the real mainFrag under software GL, against the CPU's terrainHeight at the same
// directions, on four worlds of each kind (0 airless, 1 wet, 2 dry, 6 ice). Needs Chromium:
//
//   node src/astra/tests/height-gpu.mjs          (CHROME=<path> for another browser binary)
//
// Twice: as built, and with every filtered read of the noise (textureLod on uTerrainNoise) made as a
// real GPU makes it, its bilinear weights cut to 8 fractional bits (NVIDIA's, Apple's and most
// desktop parts'; software GL filters exactly, so it alone would hide the difference). It fails
//   - when the two differ anywhere by more than 5 cm: a height read through the hardware's filter,
//     so two machines draw two grounds;
//   - when the picture stands off the CPU's ground by more than 1 m at the 99th percentile or 3 m
//     anywhere, for any kind (float32 against float64; with `exact-taps`, 16 Dec: 0.94 m and 1.51 m at
//     worst, on the ice worlds).
// Measured on main 7b1a1ae0d without `exact-taps`: up to 114 m between the two GPUs, and against the
// CPU's ground up to 122 m with 8-bit weights, 8.4 m even with exact ones.
globalThis.__ASTRA_ELEVATE__=process.env.ELEVATE??['plants','sea-optics','air','clouds','relief','dunes','cover','weather','exact-taps']
const R=new URL('../',import.meta.url).href
const {mainFrag}=await import(R+'shader.js')
const {terrainHeight,createTerrainTexture,drainage}=await import(R+'terrain.js')
const {generatedById}=await import(R+'generate.js')
const {setElevations,elevations,elevated}=await import(R+'elevate.js')
const {chromium}=await import('playwright-core')

const tex=createTerrainTexture({DataTexture:function(d){this.image={data:d}},RepeatWrapping:0,LinearMipmapLinearFilter:0,LinearFilter:0,RGBAFormat:0})
const body=mainFrag.slice(0,mainFrag.indexOf('void main(){'))
const DECL='uniform highp sampler2D uTerrainNoise, uDEM, uRelief;'
if(!body.includes(DECL))throw new Error('the noise sampler is declared differently: update this check')
// A GPU's bilinear filter, its weights cut to 8 bits, at level 0 (every read trHeight makes is at 0).
const TAP8=`
vec4 trTap8(highp sampler2D s,vec2 uv,float lod){
 vec2 p=uv*512.-.5,i=floor(p),f=floor((p-i)*256.)/256.;ivec2 a=ivec2(i);
 vec4 A=texelFetch(s,a&511,0),B=texelFetch(s,(a+ivec2(1,0))&511,0),C=texelFetch(s,(a+ivec2(0,1))&511,0),D=texelFetch(s,(a+1)&511,0);
 return mix(mix(A,B,f.x),mix(C,D,f.x),f.y);
}`
const eightBit=body.replace(DECL,DECL+TAP8).replaceAll('textureLod(uTerrainNoise,','trTap8(uTerrainNoise,')
const program=b=>b+`
uniform vec3 uDir;
void main(){frag=vec4(trHeight(normalize(uDir),trRelief()),0.,0.,1.);}`

const worlds=[]
for(let s=0;s<30&&worlds.length<16;s++)for(let p=0;p<8;p++)for(const id of [`u1:mw:${s}:${p}`,`u1:mw:${s}:${p}:0`]){
 const o=generatedById(id),c=o?(o.eq||o.temp||0):0
 if(o&&[0,1,2,6].includes(o.k)&&!(o.k===2&&c>1100)&&worlds.filter(w=>w.k===o.k).length<4)
  worlds.push({id,k:o.k,seed:o.seed,r:o.r,c,...(o.k===1?drainage({k:1,seed:o.seed,r:o.r}):{})})
}
let st=4242;const rnd=()=>((st=(Math.imul(st,1664525)+1013904223)>>>0)/4294967296)
const dirs=[]
for(let i=0;i<200;i++){const z=2*rnd()-1,a=6.283185307179586*rnd(),r=Math.sqrt(1-z*z);dirs.push([r*Math.cos(a),z,r*Math.sin(a)].map(Math.fround))}
// The CPU's base ground, which trHeight is the twin of: the relief and dunes are laid on it in the
// march (their own checks: relief-gpu.mjs, dunes-gpu.mjs). trHeight reads neither unless
// `landforms` is on, so this check runs without it.
if(elevated('landforms'))throw new Error('run without landforms: trHeight then reads the relief, which this check leaves out')
const asked=elevations()
setElevations(asked.filter(e=>e!=='relief'&&e!=='dunes'))
for(const w of worlds)w.cpu=dirs.map(d=>terrainHeight({x:d[0],y:d[1],z:d[2]},w.k,w.seed,w.r,false,w.c)*w.r*1000)
setElevations(asked)

const browser=await chromium.launch({executablePath:process.env.CHROME??'/opt/pw-browsers/chromium',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await browser.newPage()
const heights=frag=>page.evaluate(({frag,px,worlds,dirs})=>{
 const c=document.createElement('canvas');c.width=c.height=1
 const gl=c.getContext('webgl2');gl.getExtension('EXT_color_buffer_float')
 const sh=(t,src)=>{const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s).slice(0,800));return s}
 const pr=gl.createProgram()
 gl.attachShader(pr,sh(gl.VERTEX_SHADER,'#version 300 es\nin vec3 position;out vec2 st;void main(){st=vec2(.5);gl_Position=vec4(0.,0.,0.,1.);gl_PointSize=1.;}'))
 gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,'#version 300 es\n'+frag));gl.linkProgram(pr)
 if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pr))
 gl.useProgram(pr)
 // the noise as the site uploads it: mipmapped, filtered, repeating (render.js, terrain.js's createTerrainTexture)
 const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,512,512,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(px))
 gl.generateMipmap(gl.TEXTURE_2D)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT)
 const fb=gl.createFramebuffer(),rt=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,rt);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,1,1,0,gl.RGBA,gl.FLOAT,null)
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,rt,0)
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t)
 const U=n=>gl.getUniformLocation(pr,n)
 gl.uniform1i(U('uTerrainNoise'),0)
 // render.js's
 gl.uniform2fv(U('uContours'),new Float32Array([3.1,1,7.4,.46,16.2,.23,41.9,.121,116,.065,234,.031,562,.014]));gl.uniform1i(U('uOctaves'),7)
 gl.viewport(0,0,1,1)
 const out=[],buf=new Float32Array(4)
 for(const w of worlds){
  gl.uniform1f(U('uSeed'),w.seed);gl.uniform1f(U('uRadius'),w.r);gl.uniform1f(U('uKind'),w.k);gl.uniform1f(U('uMapped'),0);gl.uniform1f(U('uClimate'),w.c);gl.uniform1f(U('uTide'),0)
  gl.uniform1i(U('uBasinCount'),w.k===1?6:0)
  if(w.uBasins){gl.uniform4fv(U('uBasins'),new Float32Array(Object.values(w.uBasins)));gl.uniform4fv(U('uDownstream'),new Float32Array(Object.values(w.uDownstream)))}
  const row=[]
  for(const d of dirs){gl.uniform3fv(U('uDir'),d);gl.drawArrays(gl.POINTS,0,1);gl.readPixels(0,0,1,1,gl.RGBA,gl.FLOAT,buf);row.push(buf[0]*w.r*1000)}
  out.push(row)
 }
 return out
},{frag,px:Array.from(tex.image.data),worlds:worlds.map(({cpu,...w})=>w),dirs})
const built=await heights(program(body)),cut=await heights(program(eightBit))
await browser.close()

const q=(a,f)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(f*s.length))]}
let failed=false
const between=[];worlds.forEach((w,i)=>built[i].forEach((g,j)=>between.push(Math.abs(g-cut[i][j]))))
const worst=Math.max(...between)
console.log(`as built against 8-bit filter weights: worst ${worst.toFixed(3)} m, p99 ${q(between,.99).toFixed(3)} m`)
if(!(worst<=.05)){failed=true;console.error('FAIL: a height is read through the hardware filter (more than 5 cm between a GPU that filters exactly and one that cuts its weights to 8 bits)')}
const byKind={}
worlds.forEach((w,i)=>{(byKind[w.k]??=[]).push(...built[i].map((g,j)=>Math.abs(g-w.cpu[j])))})
for(const [k,d] of Object.entries(byKind)){
 const p99=q(d,.99),max=Math.max(...d)
 console.log(`kind ${k}: picture against collision, median ${q(d,.5).toFixed(3)} m, p99 ${p99.toFixed(2)} m, worst ${max.toFixed(2)} m (${d.length} points)`)
 if(!(p99<=1&&max<=3)){failed=true;console.error(`FAIL: kind ${k} over 1 m at the 99th percentile or 3 m anywhere`)}
}
if(failed)process.exit(1)
console.log('ok: one ground in the picture and in collision, on a GPU that filters exactly and on one that does not')
