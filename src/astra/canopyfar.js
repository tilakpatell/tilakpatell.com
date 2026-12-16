// The far forest as crowns (elevation 'plants'). From the air a forest is its crowns: each a dome of its own tone,
// lit on the side toward the sun, with dark gaps between them deepest where a crown shades them, so a stand reads
// from 2 km as a canopy and not a green wash. terrain.js's woodland block calls canopyFar where the ground is
// forest past the near trees, over the colour the ground under it already has.
//
// The crowns are a cellular field on the planet's surface: one crown a cell, its centre jittered in the cell, its
// radius half to three quarters of the cell. A cell is about 6 m on a world of Earth's size (a power of two of the
// radius, so the camera's split position, trCamera plus uTerrainLo, gives the cell exactly: glacier.js's way), and
// the field repeats every 4,096 cells (25 km there). Where a crown is under a pixel and a half the field fades to
// its own mean colour, so it never shimmers; Low draws the mean alone.
export const canopyFarGLSL=`
// pcg3d (Jarzynski and Olano, "Hash Functions for GPU Rendering", 2020)
uvec3 cfHash(uvec3 v){
  v=v*1664525u+1013904223u;
  v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;
  v^=v>>16u;
  v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;
  return v;
}
// The crown nearest P (in cells), by distance over its radius: x that ratio, y its radius, z its tone; off is P
// less its centre.
vec3 cfNearest(vec3 P,out vec3 off){
  vec3 base=floor(P),f=P-base;
  vec3 best=vec3(9.,.6,.5);
  off=vec3(0.);
  for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec3 o=vec3(float(x),float(y),float(z));
    uvec3 h=cfHash(uvec3(mod(base+o,4096.)));
    vec3 r=vec3(h)/4294967295.;
    vec3 d=f-(o+.12+.76*r);
    float radius=.5+.22*fract(r.x*7.31+r.z);
    float m=length(d)/radius;
    if(m<best.x){best=vec3(m,radius,fract(r.y*5.17+r.x));off=d;}
  }
  return best;
}
// One scale of crowns: the colour over the stand's own green and the dome's lean (into macro), faded to its mean
// where a crown is under two pixels.
vec3 cfScale(vec3 P,float footprint,vec3 n,vec3 sunAcross,float low,vec3 green,float trees,inout vec3 macro,float lean){
  float detail=1.-smoothstep(.22,.7,footprint);
  vec3 mean=green*.74;
  if(detail<.001)return mean;
  vec3 off;
  vec3 c=cfNearest(P,off);
  vec3 across=off-n*dot(off,n);
  float inside=1.-smoothstep(.8,1.04,c.x);
  float r=min(1.,c.x);
  float dome=sqrt(max(0.,1.-r*r));
  vec3 crown=green*(.66+.68*c.z)*(.82+.3*dome);
  // a gap is in its crowns' shade, the more where the crown beside it stands toward a low sun
  float shaded=smoothstep(-.3,.5,dot(normalize(-across+1.e-6),sunAcross))*low;
  vec3 gap=green*.3*(1.-.55*shaded);
  macro-=trees*detail*inside*lean*across/c.y;
  return mix(mean,mix(gap,crown,inside),detail);
}
// The stand at two scales: its crowns (about 6 m on a world of Earth's size) and the clumps they grow in (four
// times that), each a cellular field; a clump's gaps are the deeper. The cells are powers of two of the radius, so
// the camera's split position (trCamera, uTerrainLo) gives them exactly (glacier.js's way).
void canopyFar(vec3 rd,float dist,vec3 n,vec3 sunDir,float pixel,float trees,vec3 green,inout vec3 albedo,inout vec3 macro){
  float f=exp2(floor(log2(max(1.,uRadius*1000./5.))));
  vec3 sunAcross=sunDir-n*dot(sunDir,n);
  float low=length(sunAcross);
  sunAcross/=max(1.e-4,low);
  vec3 col;
  if(uQuality>.36){
    vec3 at=uTerrainLo+rd*dist;
    // clumps first: the crowns' own tone rides on them
    vec3 clump=cfScale(mod(trCamera*(f*.25),4096.)+at*(f*.25),pixel*f*.25,n,sunAcross,low,green,trees,macro,.35);
    col=cfScale(mod(trCamera*f,4096.)+at*f,pixel*f,n,sunAcross,low,clump/.74,trees,macro,.5);
  }else col=green*.74;
  albedo=mix(albedo,col,trees);
}
`
