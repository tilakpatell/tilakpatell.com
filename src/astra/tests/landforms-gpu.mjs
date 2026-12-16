// Manual check, not in npm test (needs Chromium): node src/astra/tests/landforms-gpu.mjs
// The shader's trForms, trBasins and trStrata against the CPU's formsAt, basinsAt and strataAt at random
// points, on rock, on ice and on a layered dry world.
// Each fails over its tolerance: 5 cm of the detail forms (float32 places a 70 m ridge to about 2 cm), 1e-4 of the deepest floor for the large craters, 30 cm of the strata (a cliff
// is steeper than 60 degrees: float32 places it to a few centimetres).
globalThis.__ASTRA_ELEVATE__='relief,landforms'
const R=new URL('../',import.meta.url).href
const {reliefGLSL,reliefPhase}=await import(R+'relief.js')
const {formsAt,basinsAt,formUniforms}=await import(R+'landforms.js')
const {strataAt}=await import(R+'strata.js')
const {chromium}=await import('playwright-core')
let s=12345;const rnd=()=>((s=Math.imul(s^(s>>>15),0x2c1b3c6d)+0x9e3779b9>>>0)/4294967296)
const worlds=[{craters:.6,ice:0,seed:4242,rills:0},{craters:.15,ice:1,seed:977,rills:0},{craters:.08,ice:0,seed:4321,rills:1,strata:1}]
const cases=[],M=2425840
for(let i=0;i<96;i++){
 const forms=worlds[i%3],y=2*rnd()-1,a=6.283*rnd(),h=Math.sqrt(1-y*y),up=[h*Math.cos(a),y,h*Math.sin(a)]
 const x0=up.map(v=>v*M)
 const t=[rnd()-.5,rnd()-.5,rnd()-.5],d=t[0]*up[0]+t[1]*up[1]+t[2]*up[2]
 const rel=t.map((v,k)=>(v-d*up[k])*6000*rnd())
 const amp=60*rnd(),p=x0.map((v,k)=>v+rel[k]),l=Math.hypot(...p),u=p.map(v=>v/l)
 const uniforms=formUniforms(forms)
 cases.push({phase:Array.from(reliefPhase(...x0)),rel,up:u,amp,land:uniforms.uLandform,poles:uniforms.uIcePoles,strata:uniforms.uStrata,
  beds:strataAt(reliefPhase(...p),u,forms.strata||0,forms.seed),
  cpu:formsAt(reliefPhase(...p),u,forms,amp),basin:basinsAt(...u,forms,M/1000)})
}
const frag=`#version 300 es
precision highp float;precision highp int;
uniform sampler2D uTerrainNoise;
${reliefGLSL}
uniform vec3 R0,U0;uniform float A0,M0;
out vec4 o;
void main(){vec2 beds;o=vec4(trForms(R0,U0,A0,0.,0.),trBasins(U0,M0),trStrata(R0,U0,beds),1.);}`
const b=await chromium.launch({executablePath:process.env.CHROME??'/opt/pw-browsers/chromium',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await b.newPage()
const out=await page.evaluate(({frag,cases,M})=>{
 const c=document.createElement('canvas');c.width=c.height=1
 const gl=c.getContext('webgl2');gl.getExtension('EXT_color_buffer_float')
 const sh=(t,src)=>{const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s}
 const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,`#version 300 es
 void main(){gl_Position=vec4(0.,0.,0.,1.);gl_PointSize=1.;}`));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,frag));gl.linkProgram(pr)
 if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pr))
 gl.useProgram(pr)
 const fb=gl.createFramebuffer(),rt=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,rt);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,1,1,0,gl.RGBA,gl.FLOAT,null)
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,rt,0)
 gl.viewport(0,0,1,1)
 const at=n=>gl.getUniformLocation(pr,n),res=[],buf=new Float32Array(4)
 for(const k of cases){
  gl.uniform3fv(at('uReliefPhase'),new Float32Array(k.phase))
  gl.uniform3fv(at('R0'),k.rel);gl.uniform3fv(at('U0'),k.up);gl.uniform1f(at('A0'),k.amp);gl.uniform1f(at('M0'),M/1000)
  gl.uniform4fv(at('uLandform'),k.land);gl.uniform3fv(at('uIcePoles'),k.poles);gl.uniform1f(at('uStrata'),k.strata)
  gl.drawArrays(gl.POINTS,0,1);gl.readPixels(0,0,1,1,gl.RGBA,gl.FLOAT,buf);res.push([buf[0],buf[1],buf[2]])
 }
 return res
},{frag,cases,M})
await b.close()
let worst=0,basin=0,deep=0,moved=0,beds=0,stepped=0
out.forEach(([g,q,b],i)=>{
 beds=Math.max(beds,Math.abs(b-cases[i].beds));if(Math.abs(cases[i].beds)>1)stepped++
 worst=Math.max(worst,Math.abs(g-cases[i].cpu));basin=Math.max(basin,Math.abs(q-cases[i].basin));deep=Math.max(deep,Math.abs(cases[i].basin))
 if(Math.abs(cases[i].cpu)>.05)moved++
 if(i<6)console.log(cases[i].cpu.toFixed(3),g.toFixed(3),'|',cases[i].basin.toFixed(1),q.toFixed(1))
})
console.log('forms: worst |gpu-cpu|',worst.toExponential(2),'m at',cases.length,'points,',moved,'of them on a form')
console.log('large craters: worst |gpu-cpu|',basin.toExponential(2),'m; the deepest',deep.toFixed(0),'m')
console.log('strata: worst |gpu-cpu|',beds.toExponential(2),'m,',stepped,'points on a mesa or in a canyon')
if(!(worst<=.05)||!(basin<=1e-4*Math.max(deep,1000))||moved<20||!(beds<=.3)||stepped<4){console.error('FAIL');process.exit(1)}
console.log('ok')
