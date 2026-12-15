// Relief is a 12.288 km periodic, linear RGB atlas. Sample with RepeatWrapping
// on both axes. Inject after trWeights and declare sampler2D uRelief externally.
export const erosionGLSL=/* glsl */`
vec4 erosionField(vec3 n,float pixel) {
  // One rotation preserves metric scale while de-aligning the axes from
  // the terrain chart. Triplanar weighting is smooth at chart boundaries.
  vec3 q=n;
  q.xz=mat2(.8,.6,-.6,.8)*q.xz;
  q.yz=mat2(.96,.28,-.28,.96)*q.yz;
  vec3 w=trWeights(q);
  vec3 p=q*(uRadius/12.288)+fract(uSeed*vec3(.113,.547,.731));
  // Geologically continuous bends in valley networks break the atlas
  // periodicity. The derivative stays small enough to preserve watersheds.
  vec3 bend=sin(1.73*p.zxy+.48*sin(p.yzx*2.11));
  p+=.13*bend+.041*sin(3.41*p.yzx+.7*bend.zxy);
  float lod=clamp(log2(max(1.,pixel*uRadius/.006)),0.,11.);
  vec3 c=textureLod(uRelief,p.yz,lod).rgb*w.x
        +textureLod(uRelief,p.zx,lod).rgb*w.y
        +textureLod(uRelief,p.xy,lod).rgb*w.z;
  float drainage=smoothstep(.51,.91,c.b);
  float sediment=smoothstep(.025,.43,.5-c.b);
  return vec4((c.r-.5)*min(.0018,.287/max(1.,uRadius)),c.g,drainage,sediment);
}
float erosionWeight(float hOverH,float distanceInRadii) {
  float km=distanceInRadii*uRadius;
  float high=smoothstep(.035,.38,hOverH);
  float exposed=uKind==1.?smoothstep(.012,.078,hOverH)*mix(.19,1.,high):
                uKind==6.?.28:uKind==0.?.42:mix(.49,.86,high);
  if(uKind==2. && uClimate>1100.)exposed*=.18;
  return exposed*smoothstep(.22,.87,km)*(1.-smoothstep(240.,1100.,km));
}
// Apply to linear material values before evaluating the BRDF. Preserve
// existing biome colors and darken debris-filled channel bottoms.
void erosionMaterial(vec4 e,float weight,inout vec3 albedo,inout float rock) {
  float wet=e.z*weight;
  float bare=smoothstep(.32,.96,e.y)*weight*(1.-e.w);
  float silt=e.w*weight*(1.-e.y);
  vec3 stone=vec3(.196,.166,.135);
  if(uKind==2.)stone*=vec3(1.16,.82,.68);
  albedo=mix(albedo,stone,.46*bare);
  albedo=mix(albedo,vec3(.273,.201,.121),.34*silt);
  albedo*=1.-vec3(.4,.28,.22)*wet;
  rock=max(rock,bare);
}
`
