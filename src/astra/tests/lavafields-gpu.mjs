// Manual check, not in npm test (needs Chromium): node src/astra/tests/lavafields-gpu.mjs
// The shader's trLavaCharacter against the CPU's lavaCharacter at random heights, mountains, regions and
// heats, away from any volcano (trVentHold 1) and on one (the hold given), to 1e-4 of the amplitude.
globalThis.__ASTRA_ELEVATE__='relief,lavafields'
const R=new URL('../',import.meta.url).href
const {lavaCharacter,lavafieldsGLSL,LAVA_APRON}=await import(R+'lavafields.js')
const {chromium}=await import('playwright-core')
let s=777;const rnd=()=>((s=Math.imul(s^(s>>>15),0x2c1b3c6d)+0x9e3779b9>>>0)/4294967296)
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
const cases=[]
for(let i=0;i<200;i++){
 const z=.6*rnd()-.2,mountain=rnd(),region=2*rnd()-1,climate=1100+1400*rnd(),reach=i%3?Infinity:1.2*rnd()
 cases.push({z,mountain,region,climate,hold:smooth(LAVA_APRON,1,reach),cpu:lavaCharacter(z,mountain,region,climate,reach)})
}
const frag=`#version 300 es
precision highp float;
uniform float uClimate;
${lavafieldsGLSL}
uniform vec3 Q;uniform float V;
out vec4 o;
void main(){trVentHold=V;o=vec4(trLavaCharacter(Q.x,Q.y,Q.z),1.);}`
const b=await chromium.launch({executablePath:process.env.CHROME??'/opt/pw-browsers/chromium',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const page=await b.newPage()
const out=await page.evaluate(({frag,cases})=>{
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
  gl.uniform1f(at('uClimate'),k.climate);gl.uniform3f(at('Q'),k.z,k.mountain,k.region);gl.uniform1f(at('V'),k.hold)
  gl.drawArrays(gl.POINTS,0,1);gl.readPixels(0,0,1,1,gl.RGBA,gl.FLOAT,buf);res.push([buf[0],buf[1],buf[2]])
 }
 return res
},{frag,cases})
await b.close()
let worst=0,held=0
out.forEach(([a,c,f],i)=>{const k=cases[i].cpu;worst=Math.max(worst,Math.abs(a-k.amp)/Math.max(1,k.amp),Math.abs(c-k.crease),Math.abs(f-k.fine));if(k.amp===0)held++})
console.log('worst |gpu-cpu| (amp relative, crease, fine):',worst.toExponential(2),'at',cases.length,'points,',held,'of them held to nothing')
if(!(worst<=1e-4)||held<10||held>190){console.error('FAIL');process.exit(1)}
console.log('ok')
