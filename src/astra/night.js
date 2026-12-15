// Deep survey backdrop. Camera rays live in the same J2000 equatorial frame
// as the HYG point layer. The diffuse light and unresolved stars are an
// interpretation of NASA SVS Deep Star Maps 2020 (Gaia, 8K, Galactic).
// The Hipparcos and Tycho foreground was excluded from that source image.
export const skyGLSL=/* glsl */`
uniform highp sampler2D uTerrainNoise;
float skyCloud(vec3 p) {
  vec3 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  vec2 uv=(i.xy+vec2(37.,17.)*mod(i.z,512.)+f.xy+.5)/512.;
  vec2 n=textureLod(uTerrainNoise,uv,0.).rg;
  return mix(n.r,n.g,f.z)-.5;
}
float skyClouds(vec3 p) {
  float field=skyCloud(p);
  p=p.zxy*2.09+19.;
  field+=.57*skyCloud(p);
  p=p.yzx*2.11+27.;
  field+=.33*skyCloud(p);
  return field+.21*skyCloud(p.zxy*2.03+5.);
}
// Integer hash used only on sky-space cell indices. The stars never depend
// on the current display pixel or time, even when the view is rolled.
vec4 starHash(ivec2 index) {
  uvec2 p=uvec2(index);
  uint n=(p.x*1719413u)^(p.y*73856093u);
  uvec4 z=n^uvec4(104729u,236147u,816841u,1248989u);
  z=(z^(z>>16u))*0x7feb352du;
  z=(z^(z>>15u))*0x846ca68bu;
  return vec4(z^(z>>16u))*(1./4294967295.);
}
vec3 fieldStars(vec2 uv,float px,float radius,float density,float strength){
  vec2 p=uv*radius;
  vec4 h=starHash(ivec2(floor(p)));
  if(h.z>density)return vec3(0.);
  float bright=h.w*h.w;
  bright*=bright;
  vec2 q=fract(p)-.5+(h.xy-.5)*.76;
  float pitch=max(.012,px*radius);
  float width=max(.57*pitch,.028+.017*bright);
  float dist=dot(q,q)/(width*width);
  vec2 edge=abs(fract(p)-.5);
  float wing=1.-smoothstep(.43,.50,max(edge.x,edge.y));
  // Approximate a pixel-integrated stellar core with a faint optical halo.
  float psf=exp(-.62*dist)+.058*exp(-.109*dist);
  float tint=fract(h.x*13.42+h.y*3.7);
  vec3 rgb=mix(vec3(1.,.66,.44),vec3(1.,.95,.93),smoothstep(.04,.47,tint));
  rgb=mix(rgb,vec3(.62,.78,1.),smoothstep(.55,1.,tint));
  return rgb*(strength*wing*psf*(.23+.77*bright));
}
vec3 deepSky(vec3 worldRay,vec3 milkyMap,float power,float fade){
  vec3 g=vec3(dot(worldRay,vec3(-.05487556,-.48383502,.87343709)),
              dot(worldRay,vec3(-.86766615,.45598378,.19807637)),
              dot(worldRay,vec3(.49410943,.74698224,.44482963)));
  float px=max(length(dFdx(g)),length(dFdy(g)));
  vec3 floorColor=vec3(.005,.007,.011);
  if(fade<.0001||power<.0001)return floorColor;
  float center=exp(-7.15*(1.-g.x)-19.*g.y*g.y);
  float inner=.51+.49*smoothstep(-.71,.98,g.x);
  float survey=dot(milkyMap,vec3(.35,.49,.16));
  // Tilt the spiral-arm layers by a few degrees around the Galactic plane.
  // A common warped field ties the extincted regions to the emission around
  // their boundaries. The broad bulge stays centered on Sagittarius.
  float column=0.,arm=0.,opaque=0.;
  // The packed map compresses linear EXR radiance into the display range.
  // Retain the position of the real dust lanes and the Magellanic Clouds.
  vec3 diffuse=1.16*pow(max(vec3(0.),milkyMap-.021),vec3(1.21))*vec3(.94,.97,1.11);
  if(abs(g.y)<.69){
    vec3 sky=g*vec3(5.,11.,5.);
    float rolling=skyClouds(sky+3.);
    float lane=g.y+.038*g.z+.052*rolling;
    float lat=abs(lane);
    float width=.078+.065*inner;
    float disk=exp(-lat/width)*inner;
    vec3 folds=sky*2.87+vec3(rolling,1.34*rolling,.65*rolling);
    float billows=skyClouds(folds);
    float wisps=skyClouds(folds.yzx*6.1+vec3(billows,rolling,billows));
    float hair=skyClouds(folds.zxy*27.1+vec3(.9*wisps,1.2*billows,.7*rolling));
    float material=billows+.52*wisps+.32*hair;
    float ridge=exp(-abs(lane+.035*billows)*34.);
    float skirt=exp(-abs(lane-.075+.092*rolling+.022*wisps)*28.);
    float rift=(2.65*ridge+.86*skirt)*smoothstep(-.86,.49,material+.16);
    opaque=(rift+1.52*exp(-lat*9.)*smoothstep(.13,.83,material))*(.58+.42*inner);
    vec3 dust=exp(-vec3(.86,1.1,1.43)*opaque);
    float surveyLight=smoothstep(.032,.29,survey);
    float skyGlow=.65+.72*surveyLight;
    arm=disk*(1.-smoothstep(.38,.69,abs(g.y)));
    column=arm*exp(.64*rolling+.74*material)*skyGlow;
    vec3 oldPopulation=vec3(.285,.232,.179)*center*(.64+surveyLight+.27*material);
    vec3 youngPopulation=vec3(.128,.153,.194)*column;
    vec3 knots=vec3(.122,.067,.084)*arm*smoothstep(.27,.64,-wisps+.38*hair)*smoothstep(-.3,.49,billows);
    diffuse+=(.23*oldPopulation+.51*youngPopulation+.5*knots)*dust*(.19+surveyLight);
  }
  // Equal-area hemispheres keep faint star counts uniform at the poles.
  // Place the join far from the central bulge and separate the hashes.
  vec2 uv=g.yz*inversesqrt(1.+abs(g.x));
  uv.x+=g.x<0.?3.:0.;
  float size=px*.72;
  float density=clamp((.127+.35*column+.16*center+1.87*survey)*exp(-.32*opaque),.01,.93);
  vec3 stars=fieldStars(uv,size,194.,density,.32);
  stars+=fieldStars(uv.yx+3.2,size,389.,density*.66,.186);
  stars+=fieldStars(uv+6.1,size,739.,density*.48,.116);
  float gain=power*.64516;
  return floorColor+fade*gain*(diffuse+stars);
}
`
