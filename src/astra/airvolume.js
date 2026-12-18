// Elevation 'clouds': the air between the eye and any point in the frame, for
// what a host draws after Astra's film (its ship, props, landmarks, figures).
//
// Astra veils its own ground in the march (cloudpass.js) before the film. A
// host's things are drawn later, by their own materials, and were fogged by a
// closed form of their own (the flight's aerial.js): another air, which a far
// landmark could not fade into as the hill under it does. This is the one
// air for both: Hillaire's aerial-perspective volume ("A Scalable and
// Production Ready Sky and Atmosphere Rendering Technique", EGSR 2020), a
// grid of rays across the screen and of distances along each, every cell the
// same march as a pixel of the ground (air, cloud, fog, what falls) from the
// eye to that distance. A host's material reads it at its own pixel and
// distance: what comes through and the glow put in its place, so a ship in a
// cloud is veiled by the cloud, and a rock at 2 km fades as the hill beside it.
//
// The grid: AIR_VOLUME.cols x rows rays (the screen's uv, the cell's centre),
// slices distances from `near` to `far` metres, spaced by their logarithm
// (the air changes as much from 10 to 100 m as from 4 to 40 km). Laid out as
// a 2D atlas, slice k the tile (k % across, floor(k / across)): two half-float
// targets, the glow (rgb, Astra's light before its film) and what comes
// through (rgb). Nearer than `near` a host blends from nothing (through 1, no
// glow) at the eye to the first slice.
//
//   volumeSize(grid) → [width, height] of the atlas
//   sliceDistance(k, grid) → metres of slice k
//   sliceOf(d, grid) → where d metres falls: −1..0 before the first slice, 0..slices−1 after
//   atlasAt(u, v, k, grid) → [x, y], the texel coordinates (0..1) of screen place u, v in slice k
//   airVolumeGLSL → Astra's side (the pass that fills it); airReadGLSL → a host's side (the read)
export const AIR_VOLUME=Object.freeze({cols:32,rows:32,slices:32,across:8,near:8,far:40000})

export function volumeSize(g=AIR_VOLUME){
  return [g.cols*g.across,g.rows*Math.ceil(g.slices/g.across)]
}
export function sliceDistance(k,g=AIR_VOLUME){
  return g.near*Math.exp(Math.log(g.far/g.near)*k/(g.slices-1))
}
export function sliceOf(d,g=AIR_VOLUME){
  if(!(d>0))return -1
  if(d<g.near)return d/g.near-1
  return Math.min(g.slices-1,(g.slices-1)*Math.log(d/g.near)/Math.log(g.far/g.near))
}
// (within its tile, held half a texel from the edge so linear filtering never reads the next tile)
export function atlasAt(u,v,k,g=AIR_VOLUME){
  const [w,h]=volumeSize(g),tx=k%g.across,ty=Math.floor(k/g.across)
  const x=Math.min(g.cols-.5,Math.max(.5,u*g.cols)),y=Math.min(g.rows-.5,Math.max(.5,v*g.rows))
  return [(tx*g.cols+x)/w,(ty*g.rows+y)/h]
}
const f=x=>Number.isInteger(x)?x+'.':String(x)
const G=AIR_VOLUME
// Astra's side, after airGLSL and cloudpass.js's marchAir: the cell this texel
// holds, and its distance in the planet's radii.
export const airVolumeGLSL=/* glsl */`
// The aerial-perspective volume (airvolume.js): this texel's screen place and slice.
const vec4 airGrid=vec4(${f(G.cols)},${f(G.rows)},${f(G.slices)},${f(G.across)});
const vec2 airRange=vec2(${f(G.near)},${Math.log(G.far/G.near)});
void airCell(ivec2 px,out vec2 uv,out float metres,out float share){
  ivec2 size=ivec2(airGrid.xy);
  int k=(px.y/size.y)*int(airGrid.w)+px.x/size.x;
  uv=(vec2(px-size*(px/size))+.5)/airGrid.xy;
  share=float(k)/(airGrid.z-1.);
  metres=airRange.x*exp(airRange.y*share);
}
`
// A host's side: the two textures, and what the air between the eye and a
// point d metres off at screen place uv (0..1) does to its light. `scale`
// takes Astra's glow to the host's light: Astra's exposure over the host's,
// so the glow reaches the screen as bright through either film.
export const airReadGLSL=/* glsl */`
uniform sampler2D uAstraAirGlow,uAstraAirThrough;
uniform float uAstraAirScale; // 0: no volume (the host's own air stands)
vec2 astraAirTexel(vec2 uv,float k){
  vec2 cell=clamp(uv*vec2(${f(G.cols)},${f(G.rows)}),vec2(.5),vec2(${f(G.cols-.5)},${f(G.rows-.5)}));
  vec2 tile=vec2(mod(k,${f(G.across)}),floor(k/${f(G.across)}));
  return (tile*vec2(${f(G.cols)},${f(G.rows)})+cell)/vec2(${f(volumeSize()[0])},${f(volumeSize()[1])});
}
void astraAirAt(vec2 uv,float d,out vec3 through,out vec3 glow){
  float s=d<${f(G.near)}?d/${f(G.near)}-1.:min(${f(G.slices-1)},${f(G.slices-1)}*log(d/${f(G.near)})/${Math.log(G.far/G.near)});
  float k=max(0.,floor(s)),w=s-k;
  vec2 a=astraAirTexel(uv,k),b=astraAirTexel(uv,min(k+1.,${f(G.slices-1)}));
  through=mix(texture(uAstraAirThrough,a).rgb,texture(uAstraAirThrough,b).rgb,clamp(w,0.,1.));
  glow=mix(texture(uAstraAirGlow,a).rgb,texture(uAstraAirGlow,b).rgb,clamp(w,0.,1.))*uAstraAirScale;
  // nearer than the first slice: from nothing at the eye
  if(s<0.){float n=s+1.;through=mix(vec3(1.),texture(uAstraAirThrough,a).rgb,n);glow=texture(uAstraAirGlow,a).rgb*uAstraAirScale*n;}
}
`
