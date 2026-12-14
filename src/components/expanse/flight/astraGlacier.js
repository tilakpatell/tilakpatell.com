// Adapted from Astra glacier.js. In this metre chart a shift of 32768 m
// must land on whole periods of every band, down to individual fractures.
// Snap the seeded bearing to eighths. This gives 4096 m across the flow
// and a multiple of 1024 m along it, even after the 3/4 foreshortening.
export function iceFrame(p) {
  if (p.k !== 1 && p.k !== 6) return null;
  const angle = Math.PI * .25 * p.seed;
  const snap = x => Math.round(x * 8) / 8;
  const day = p.seed * .1741;
  const rate = p.k === 6 ? 0 : 3.8 + 3.4 * (day - Math.floor(day));
  return [snap(Math.cos(angle)), snap(-Math.sin(angle)), rate, p.air && p.k === 1 ? p.temp : 0];
}

export const glacierFunctions = /* glsl */ `
#ifdef AS_GLACIER
uniform vec4 asIce; // direction, metres/day, atmospheric temperature (K)
void asGlacier(vec2 place, float elev, float aboveSea, float slope, float cover,
               vec4 region, vec4 seams, vec4 grains, float px, float timeS,
               inout vec3 base, inout vec2 tilt, inout vec3 micro, inout float rough,
               inout float ambient) {
  float cap = cover * smoothstep(-.25,1.5,aboveSea) * (1.-smoothstep(58.,240.,px));
  if (cap < .006) return;
  vec2 axis = asIce.xy;
  vec2 side = vec2(-axis.y,axis.x);
  float lane = dot(place,side);
  float fall = .75*dot(place,axis)-.31*elev;
  vec2 phase = asChart.zz*vec2(.123,.539);
  float lod = clamp(log2(px*.25),0.,8.);
  float valley = 2.*textureLod(uNoise,place/4096.+phase,lod).r-1.+.68*region.g;
  float folds = 2.*textureLod(uNoise,vec2(lane,fall)/1024.+valley*.14,lod).r-1.;
  float drift = lane+147.*valley+49.*folds;
  float trough = 2.*textureLod(uNoise,vec2(drift/2048.,fall/1024.)+phase,lod).r-1.;
  float ribbon = smoothstep(-.8,.35,trough+.29*valley+.26);
  float contact = cap*(.36+.64*ribbon);
  // Debris-rich moraines follow the slower edges of tributaries.
  float debris = (1.-smoothstep(.014,.079,abs(trough+.26+.15*folds)))*
                 (1.-smoothstep(15.,76.,px));
  // Leave cold shells fixed. Ice streams on wet worlds advance according
  // to the flight clock, independent of camera motion and frame count.
  float moving = fall-asIce.z*(timeS/86400.);
  float arc = moving+59.*folds-71.*ribbon*ribbon;
  float stria = 2.*textureLod(uNoise,vec2(drift,arc*.5)/512.+phase.yx,lod).r-1.;
  float ogive = sin(6.2831853*(arc/1024.)+1.17*stria+.32*folds);
  float snow = smoothstep(-.64,.78,.49*valley+stria+.28*ogive+.36);
  float stripe = (2.*textureLod(uNoise,vec2(drift/128.+folds,arc/1024.),lod+1.).r-1.)*
                 (1.-smoothstep(4.,26.,px));
  vec3 firn = mix(vec3(.123,.342,.449),vec3(.801,.881,.947),snow);
  firn *= .95+.09*stripe+.064*ogive+.083*folds;
  firn = mix(firn,vec3(.129,.125,.119)*(.77+.38*stripe),.85*debris);
  tilt += contact*(side*(.052*stripe+.051*folds)+axis*(.092*stria));

  float detail = 1.-smoothstep(3.,19.,px);
  float melt = 0.;
  if (detail>.001) {
    // Stress on steep breaks opens transverse crevasses. Rows terminate
    // under snow bridges. A blue wall faces a raised, snowy lip.
    vec4 twist = 2.*textureLod(uNoise,vec2(lane,moving)/512.+phase,lod)-1.;
    float wall = twist.b+.36*seams.g;
    float shear = (twist.a+.33*seams.r)*(1.-smoothstep(2.,12.,px));
    float grain = grains.g*(1.-smoothstep(.7,3.,px));
    float line = moving/32.+1.31*twist.r+.71*folds+.53*twist.g+.143*wall+.03*grain;
    float row = floor(line+.5);
    float segment = 2.*textureLod(uNoise,vec2(lane/128.+twist.r*.16,row/32.),lod).r-1.+.34*shear;
    float cut = 2.*(line-row)+.042*shear+.26*segment;
    float strain = smoothstep(.062,.46,slope);
    float stress = smoothstep(-.37,.63,.34*twist.r+wall+.32*stripe+.19);
    stress = (.34+.66*stress)*smoothstep(-.20,.54,segment)*(1.-.98*debris)*
             clamp(.35+.74*strain+.35*stria+.18*twist.r,0.,1.);
    float width = .042+.082*stress;
    float lip = detail*stress*(1.-smoothstep(0.,width*2.8+.013*px,abs(cut)));
    float slit = detail*stress*(1.-smoothstep(width*.23,width+.012*px,abs(cut)));
    vec3 blue = mix(vec3(.028,.173,.253),vec3(.188,.542,.664),.5+.5*wall);
    firn = mix(mix(firn,blue,.65*lip),blue*.19,slit);
    firn += lip*(1.-slit)*smoothstep(-width,width,cut)*vec3(.18,.24,.26);
    firn *= 1.+detail*(.056*shear+.072*grain);
    tilt += contact*(detail*(axis*(.135*wall+.16*grain)+side*(.087*shear+.096*grain))
                     +axis*(lip*cut/(.08+abs(cut))*.61));
    ambient *= 1.-.58*contact*slit;
    // Meltwater collects on gentle ice in a warm atmosphere only.
    if (asIce.w>267.15) {
      float warm = smoothstep(267.15,274.15,asIce.w-.0065*max(0.,elev));
      float pond = smoothstep(.39,.65,stria-.31*folds+.17*wall);
      melt = warm*pond*(1.-smoothstep(.06,.37,slope))*detail;
      float ripple = sin(6.2831853*arc/16.+wall*.74-timeS*2.6)*(1.-smoothstep(2.,6.,px));
      firn = mix(firn,vec3(.019,.287,.415)*(1.+ripple*.13),melt);
    }
  }
  base = mix(base,firn,.9*contact);
  micro *= 1.-.57*contact;
  rough = mix(rough,.18+.18*snow+.23*debris-.09*melt,contact);
}
#endif
`;
