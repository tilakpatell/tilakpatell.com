// Wet porous solids and the separate water interface follow Jensen et al.,
// Rendering of Wet Materials (1999), and Lagarde, Water Drop 3a (2013).
export const groundlightGLSL=/* glsl */`
uniform vec2 uSoak;
#ifndef ASTRA_ORBIT
// A capillary wave packet. The gradient vanishes before the cell edge.
// Random impact position, time and rate decorrelate the two lattices.
vec2 glRainSlope(vec2 p,float time) {
  vec2 seed=texelFetch(uTerrainNoise,ivec2(floor(p))&511,0).rg;
  vec2 delta=fract(p)-.5-.31*(seed-.5);
  float r=length(delta),age=fract(time*(1.14+.56*seed.y)+seed.x);
  float wave=r-.238*age;
  float pulse=smoothstep(.0,.084,age)*(1.-age)*(1.-smoothstep(.018,.105,abs(wave)));
  return delta*(pulse*cos(96.*wave)/max(r,.026));
}
vec2 glDamp(vec2 p,float lod) {
  return textureLod(uTerrainNoise,(p+.5)/512.,max(0.,lod)).rg-.5;
}
#endif

vec3 groundLight(vec3 color,vec3 n,vec3 normal,vec3 rd,vec3 sunDir,
  float dist,float pixel,vec3 albedo,vec3 direct,vec3 ambient,float occlusion,
  float perceptual,float f0,float rock,float ice,float water,float puddle) {
#ifndef ASTRA_ORBIT
  if(water>.999) return color;
  // Integrate an upper sky hemisphere and lower diffuse ground hemisphere.
  // The latter returns light into tilted faces without inventing night fill.
  float viewSky=clamp(.5+.5*dot(normal,n),.0,1.);
  float visibility=clamp(occlusion,.0,1.);
  vec3 reflectedGround=albedo*(ambient+direct*max(0.,dot(n,sunDir)));
  vec3 hemi=mix(reflectedGround,ambient,viewSky)*visibility;
  float nv=clamp(-dot(normal,rd),0.,1.);
  float F=f0+max(0.,1.-perceptual-f0)*trPow5(1.-nv);
  vec3 env=mix(reflectedGround,ambient,smoothstep(-perceptual,perceptual,dot(reflect(rd,normal),n)));
  color+=albedo*(hemi*(1.-F)-ambient*occlusion)+env*(F*visibility*visibility);

  float wet=max(uSoak.x,max(puddle,uSoak.y))*(1.-smoothstep(.24,.78,uRegion.x))*(1.-ice);
  if(uKind!=1.||uAir<=0.||trActive*wet<.001||trSea>.5) return color;
  // Periodic over the full 8192-cell precision patch. Only frequencies
  // divisible by 1/16 are used so a camera origin wrap leaves no seam.
  vec2 uv=trPatchOrigin+trOffset(rd)*(dist*trCell);
  float px=max(.00001,pixel*trCell);
  float lod=log2(px);
  vec2 warp=glDamp(uv*.375,lod-1.);
  vec2 basin=glDamp(mat2(.875,.5,-.5,.875)*uv+1.48*warp,lod+.5);
  vec2 loam=glDamp(uv*4.+2.6*basin,lod+2.5);
  float height=basin.x+.54*warp.y+.26*loam.y+.13*glDamp(uv*19.+loam,lod+4.5).x;
  float slope=1.-clamp(dot(n,normal),0.,1.);
  float flatness=1.-smoothstep(.008,.135,slope);
  float edge=.045+min(.21,px);
  float depth=.47*wet-.61-height;
  float pool=max(puddle,flatness*(1.-.81*rock)*smoothstep(-edge,edge,depth));
  // Advection of the sediment only, leaving the underlying geology fixed.
  float slide=uSoak.y*(1.-rock)*smoothstep(-.51,.01,-height);
  if(slide>.001) {
    vec2 downhill=trPlane(-trLocalSlope);
    downhill/=max(.07,length(downhill));
    vec2 flow=glDamp(uv*2.+warp-downhill*(uTime*1.6),lod+1.5);
    loam=mix(loam,flow,slide);
    slide*=.79+.41*flow.x;
  }
  float wetArea=clamp(trActive*wet*(.62-.57*height+.47*pool),0.,1.);
  float mud=clamp(.44*(1.-rock)*smoothstep(-.64,.07,-height)+slide,.0,1.);
  vec3 soil=mix(albedo,vec3(.081,.042,.021)*(.94+.5*loam.x),mud);
  soil*=1.-.23*(1.-uRegion.z)-.23*pool;

  vec2 grad=.018*loam;
  float rain=uRegion.z*(1.-smoothstep(.004,.021,px));
  if(rain*pool>.001) {
    vec2 ring=glRainSlope(uv*2.,uTime);
    mat2 rot=mat2(.8,.6,-.6,.8);
    ring+=transpose(rot)*glRainSlope(mat2(2.,1.5,-1.5,2.)*uv+34.,uTime+.7);
    grad+=.046*rain*ring;
  }
  vec3 g=vec3(grad,0.),axis=abs(trUp);
  if(axis.x>axis.y&&axis.x>axis.z)g=g.zyx;else if(axis.y>axis.z)g=g.xzy;
  vec3 film=normalize(mix(normal,n-g,pool*.99));
  vec3 ray=reflect(rd,film);
  float elev=clamp(dot(ray,n),.0,1.);
  float rough=mix(clamp(1.05*perceptual+.067*loam.x,.36,.72),.16+.045*uRegion.z,pool);
  float alpha=rough*rough;
  float waterF0=.02037;
  float fresnel=mix(waterF0,trFresnel(dot(film,-rd),waterF0),mix(.71-.55*rough,1.,pool));
  vec3 sky=ambient*(1.+1.26*(1.-elev));
  if(pool>.04&&uCloud>0.&&elev>.0&&uQuality>.42) {
    float t=airH()/(sqrt(elev*elev+airH())+elev);
    float cloud=airWeather(normalize(n+ray*t),1.+rough*4.).x;
    sky=mix(sky,vec3(dot(ambient,vec3(.21,.72,.07))*2.65),pool*smoothstep(.26,.78,cloud));
  }
  vec3 reflected=mix(reflectedGround,sky,smoothstep(-rough,.23,dot(ray,n)));
  // Replace the dry interface, partitioning light between the water lobe
  // and the absorptive substrate. trSpec integrates the finite stellar disk.
  vec3 substrate=soil*(hemi+direct*max(0.,dot(film,sunDir))*(1.-waterF0)+.00024);
  vec3 result=mix(substrate,reflected*visibility,fresnel)+direct*trSpec(film,-rd,sunDir,alpha,waterF0);
  color=mix(color,result,wetArea);
#endif
  return color;
}
`
