/* global document */
// The same place drawn by each profile (docs/decisions/2026-12-16-one-world-per-seed.md): Astra's
// base ground over a W × W patch (40 km by default) round the highest of 4,000 points of a world,
// as its shader trHeight draws it and as the CPU's terrainHeight (collision) has it, hillshaded side
// by side with the differences, into one picture.
//
//   node scripts/astra-same-place.mjs [--world u1:mw:0:2] [--out same-place.png] [--gpu]
// (the picture goes to --out, else to $OUT/same-place.png: a desktop proof collects $OUT)
//
// The profiles: the shader as built today (exact-taps off), with its filtered reads made as a GPU
// that cuts its bilinear weights to 8 bits makes them; the same in software GL, which filters
// exactly; with exact-taps on (any GPU); and the CPU. --gpu draws on the machine's own GPU
// instead of software GL, and adds that GPU's own picture (its real filter, nothing simulated).
// Each profile runs in a process of its own, since Astra reads its switches as it loads.
// ── one profile, in its own process: --profile <taps:on|off> <filter:built|eight|cpu> <out.bin>
const argv=process.argv.slice(2),flag=(k,d)=>{const i=argv.indexOf(k);return i<0?d:argv[i+1]}
const ID=flag('--world','u1:mw:0:2'),GPU=argv.includes('--gpu')
if(argv[0]==='--profile'){
const [,taps,filter,out]=argv
const id=ID
const V=['plants','sea-optics','air','clouds','relief','dunes','cover','weather']
globalThis.__ASTRA_ELEVATE__=taps==='on'?[...V,'exact-taps']:V
const R=new URL('../src/astra/',import.meta.url).href
const {mainFrag}=await import(R+'shader.js')
const {terrainHeight,createTerrainTexture,drainage}=await import(R+'terrain.js')
const {generatedById}=await import(R+'generate.js')
const {setElevations}=await import(R+'elevate.js')
const {chromium}=await import('playwright-core')
const fs=await import('node:fs')
const o=generatedById(id),c=o.eq||o.temp||0
const W=+(process.env.W||320),SPAN=+(process.env.SPAN||40000)
// centre: the highest of 4000 directions on the CPU
let st=31;const rnd=()=>((st=(Math.imul(st,1664525)+1013904223)>>>0)/4294967296)
let best=null
setElevations(V.filter(e=>e!=='relief'&&e!=='dunes'))
for(let i=0;i<4000;i++){const z=2*rnd()-1,a=6.283185307179586*rnd(),q=Math.sqrt(1-z*z),d=[q*Math.cos(a),z,q*Math.sin(a)];const h=terrainHeight({x:d[0],y:d[1],z:d[2]},o.k,o.seed,o.r,false,c)*o.r*1000;if(!best||h>best.h)best={h,d}}
const C=best.d,e0=[C[1],-C[0],0],el=Math.hypot(...e0),E=e0.map(v=>v/el),F=[C[1]*E[2]-C[2]*E[1],C[2]*E[0]-C[0]*E[2],C[0]*E[1]-C[1]*E[0]]
const step=SPAN/W/(o.r*1000)
const dirOf=(i,j)=>{const a=(i-W/2+.5)*step,b=(j-W/2+.5)*step,p=[C[0]+E[0]*a+F[0]*b,C[1]+E[1]*a+F[1]*b,C[2]+E[2]*a+F[2]*b],l=Math.hypot(...p);return p.map(v=>v/l)}
if(filter==='cpu'){const h=new Float32Array(W*W);for(let j=0;j<W;j++)for(let i=0;i<W;i++){const d=dirOf(i,j);h[j*W+i]=terrainHeight({x:d[0],y:d[1],z:d[2]},o.k,o.seed,o.r,false,c)*o.r*1000};fs.writeFileSync(out,Buffer.from(h.buffer));console.log('cpu',best.h.toFixed(0));process.exit(0)}

const tex=createTerrainTexture({DataTexture:function(d){this.image={data:d}},RepeatWrapping:0,LinearMipmapLinearFilter:0,LinearFilter:0,RGBAFormat:0})
let body=mainFrag.slice(0,mainFrag.indexOf('void main(){'))
const DECL='uniform highp sampler2D uTerrainNoise, uDEM, uRelief;'
if(filter==='eight')body=body.replace(DECL,DECL+`
vec4 trTap8(highp sampler2D s,vec2 uv,float lod){vec2 p=uv*512.-.5,i=floor(p),f=floor((p-i)*256.)/256.;ivec2 a=ivec2(i);
 vec4 A=texelFetch(s,a&511,0),B=texelFetch(s,(a+ivec2(1,0))&511,0),C=texelFetch(s,(a+ivec2(0,1))&511,0),D=texelFetch(s,(a+1)&511,0);return mix(mix(A,B,f.x),mix(C,D,f.x),f.y);}`).replaceAll('textureLod(uTerrainNoise,','trTap8(uTerrainNoise,')
const frag=body+`
uniform vec3 uC,uE,uF;uniform float uStep;uniform int uW;
void main(){vec2 q=(gl_FragCoord.xy-float(uW)*.5)*uStep;frag=vec4(trHeight(normalize(uC+uE*q.x+uF*q.y),trRelief()),0.,0.,1.);}`
const b=await chromium.launch({executablePath:process.env.CHROME??'/opt/pw-browsers/chromium',args:GPU?['--use-angle=default','--ignore-gpu-blocklist']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await b.newPage()
const h=await page.evaluate(({frag,px,w,W,C,E,F,step})=>{
 const c=document.createElement('canvas');c.width=c.height=W
 const gl=c.getContext('webgl2');gl.getExtension('EXT_color_buffer_float')
 const sh=(t,src)=>{const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s).slice(0,500));return s}
 const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,'#version 300 es\nin vec2 p;out vec2 st;void main(){st=p*.5+.5;gl_Position=vec4(p,0.,1.);}'));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,'#version 300 es\n'+frag));gl.bindAttribLocation(pr,0,'p');gl.linkProgram(pr);gl.useProgram(pr)
 const vb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0)
 const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,512,512,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(px));gl.generateMipmap(gl.TEXTURE_2D)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT)
 const fb=gl.createFramebuffer(),rt=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,rt);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,W,W,0,gl.RGBA,gl.FLOAT,null)
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,rt,0)
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t)
 const U=n=>gl.getUniformLocation(pr,n)
 gl.uniform1i(U('uTerrainNoise'),0);gl.uniform2fv(U('uContours'),new Float32Array([3.1,1,7.4,.46,16.2,.23,41.9,.121,116,.065,234,.031,562,.014]));gl.uniform1i(U('uOctaves'),7)
 gl.uniform1f(U('uSeed'),w.seed);gl.uniform1f(U('uRadius'),w.r);gl.uniform1f(U('uKind'),w.k);gl.uniform1f(U('uMapped'),0);gl.uniform1f(U('uClimate'),w.c);gl.uniform1f(U('uTide'),0);gl.uniform1i(U('uBasinCount'),w.k===1?6:0)
 if(w.uBasins){gl.uniform4fv(U('uBasins'),new Float32Array(w.uBasins));gl.uniform4fv(U('uDownstream'),new Float32Array(w.uDownstream))}
 gl.uniform3fv(U('uC'),C);gl.uniform3fv(U('uE'),E);gl.uniform3fv(U('uF'),F);gl.uniform1f(U('uStep'),step);gl.uniform1i(U('uW'),W)
 gl.viewport(0,0,W,W);gl.drawArrays(gl.TRIANGLES,0,3)
 const buf=new Float32Array(W*W*4);gl.readPixels(0,0,W,W,gl.RGBA,gl.FLOAT,buf)
 const out=new Array(W*W);for(let i=0;i<W*W;i++)out[i]=buf[4*i]*w.r*1000;return out
},{frag,px:Array.from(tex.image.data),w:{seed:o.seed,r:o.r,k:o.k,c,...(o.k===1?{uBasins:Array.from(drainage({k:1,seed:o.seed,r:o.r}).uBasins),uDownstream:Array.from(drainage({k:1,seed:o.seed,r:o.r}).uDownstream)}:{})},W,C,E,F,step})
await b.close()
fs.writeFileSync(out,Buffer.from(Float32Array.from(h).buffer))
process.exit(0)
}

// ── the parent: every profile, then the picture
const {execFileSync}=await import('node:child_process')
const {mkdtempSync}=await import('node:fs')
const {tmpdir}=await import('node:os')
const {join}=await import('node:path')
const dir=mkdtempSync(join(tmpdir(),'same-place-'))
const {fileURLToPath}=await import('node:url')
const self=fileURLToPath(import.meta.url)
const run=(taps,filter,key)=>execFileSync(process.execPath,[self,'--profile',taps,filter,join(dir,`pic-${key}.bin`),'--world',ID,...(GPU?['--gpu']:[])],{stdio:'inherit'})
run('off','eight','A');run('off','built','B');run('on','eight','C');run('off','cpu','D')
const {default:sharp}=await import('sharp')
const fs=await import('node:fs')
const S=dir,W=+(process.env.W||320),PX=+(process.env.SPAN||40000)/W
const load=k=>new Float32Array(fs.readFileSync(`${S}/pic-${k}.bin`).buffer.slice(0))
const H={A:load('A'),B:load('B'),C:load('C'),D:load('D')}
const shade=h=>{const out=Buffer.alloc(W*W*3);let lo=Infinity,hi=-Infinity;for(const v of h){lo=Math.min(lo,v);hi=Math.max(hi,v)}
 for(let j=0;j<W;j++)for(let i=0;i<W;i++){const at=(x,y)=>h[Math.min(W-1,Math.max(0,y))*W+Math.min(W-1,Math.max(0,x))]
  const dx=(at(i+1,j)-at(i-1,j))/(2*PX)*3,dy=(at(i,j+1)-at(i,j-1))/(2*PX)*3,l=Math.hypot(dx,dy,1),n=[-dx/l,-dy/l,1/l]
  const L=[-.5,.5,.707],s=Math.max(0,n[0]*L[0]+n[1]*L[1]+n[2]*L[2]),t=(at(i,j)-lo)/(hi-lo||1)
  const base=[90+110*t,110+80*t,80+90*t],k=(W-1-j)*W+i
  for(let c=0;c<3;c++)out[3*k+c]=Math.min(255,base[c]*(.25+.95*s))}
 return out}
const diff=(a,b,M=20)=>{const out=Buffer.alloc(W*W*3);for(let j=0;j<W;j++)for(let i=0;i<W;i++){const d=Math.max(-1,Math.min(1,(a[j*W+i]-b[j*W+i])/M)),k=(W-1-j)*W+i
 const c=d>0?[255,255*(1-d),255*(1-d)]:[255*(1+d),255*(1+d),255];out.set(c.map(Math.round),3*k)}return out}
const stats=(a,b)=>{const d=a.map((v,i)=>Math.abs(v-b[i])).sort();return `median ${d[d.length>>1].toFixed(1)} m, worst ${d[d.length-1].toFixed(0)} m`}
const panels=[
 [shade(H.A),'Today, a real GPU (8-bit filter weights)',stats(H.A,H.D)+' off collision'],
 [shade(H.B),GPU?'Today, this machine’s GPU (its own filter)':'Today, software GL (exact filter)',stats(H.B,H.D)+' off collision'],
 [shade(H.D),'Collision: the CPU ground (terrainHeight)','what every player stands on'],
 [diff(H.A,H.D),'Real GPU today minus collision','red: drawn above · blue: below · ±20 m'],
 [shade(H.C),'exact-taps, any GPU',stats(H.C,H.D)+' off collision'],
 [diff(H.C,H.D),'exact-taps minus collision','±20 m, same scale'],
]
const G=12,TW=W,TH=W+52,cols=3,rows=2,CW=cols*TW+(cols+1)*G,CH=rows*TH+(rows+1)*G+40
const comps=[];const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;')
let svg=`<svg width="${CW}" height="${CH}" xmlns="http://www.w3.org/2000/svg"><style>text{font-family:DejaVu Sans,sans-serif;fill:#eee}</style><text x="${G}" y="26" font-size="17" font-weight="bold">The same 40 km of ${ID} round its highest ground, as each profile draws it</text>`
panels.forEach(([buf,t1,t2],n)=>{const x=G+(n%cols)*(TW+G),y=40+G+Math.floor(n/cols)*(TH+G)
 comps.push({input:buf,raw:{width:W,height:W,channels:3},left:x,top:y})
 svg+=`<text x="${x}" y="${y+W+20}" font-size="13" font-weight="bold">${esc(t1)}</text><text x="${x}" y="${y+W+40}" font-size="12">${esc(t2)}</text>`})
svg+='</svg>'
await sharp({create:{width:CW,height:CH,channels:3,background:'#1b1d22'}}).composite([...comps,{input:Buffer.from(svg),left:0,top:0}]).png().toFile(flag('--out',join(process.env.OUT??'.','same-place.png')))
console.log('A',stats(H.A,H.D),'| B',stats(H.B,H.D),'| C',stats(H.C,H.D),'| A vs B',stats(H.A,H.B))
