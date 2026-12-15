import { cloudSurvey } from './astraAir';
import { glacierFunctions } from './astraGlacier';

// Adapted from Astra terrain.js trScan, glacier.js and lava.js. Spatial
// inputs are now metres in the streamed chart. No displacement is applied
// here, so walking, rubble and landing still meet the worker's triangles.
export const surfaceFunctions = /* glsl */ `
varying vec4 vClimate; // normalized temperature, moisture, rock, sediment
uniform vec4 asChart, asWeather;
uniform float asGrass; // radius of the instanced blades in metres
uniform float asReach; // the scans' range against High's, by the level drawn
uniform vec4 asGrain; // noise texel, scan tiles per metre, bedding frequency
uniform vec4 asRipple; // wave vector in cycles per metre, unit direction
uniform vec4 asShadow; // sun offsets, strength, current rainfall
uniform vec4 asClimate; // baseline cold, ground temperature (C), wind, sea level
uniform vec4 asDeposit; // retained water, snow, runoff, dust
${cloudSurvey}
${glacierFunctions}
float asAmbient = 1.;
float asKey = 1.;
vec3 asGlow = vec3(0.);

#ifdef AS_SCANNED
uniform sampler2D asScan, asFinish;
#ifdef AS_SOIL
// The flat ground's own scan (sand, snow, gravel: Poly Haven's, under
// public/astra/soil/): x one over the metres its tile is across, y its
// roughness, z how much of it is in (0 until both maps are, then eased up).
uniform sampler2D asSoil, asSoilN;
uniform vec4 asSoilK;
#endif
// A rotated scan per triangular-lattice corner. Centre each sample on its
// vertex before rotating, so the tangent-space normal can be transformed
// back and the 32 km origin wrap is exact. Derivatives bypass tile edges.
// xyz: the relief map is a whole normal (Poly Haven's), not slope XY with
// a measured roughness in its last channel.
void asLattice(sampler2D asColour, sampler2D asRelief, bool xyz, vec2 tile, vec2 dx, vec2 dy, out vec3 pigment, out vec2 gradient, out float finish) {
  vec2 g = vec2(tile.x - .5 * tile.y, tile.y);
  vec2 f = fract(g);
  bool low = f.x + f.y < 1.;
  vec3 w = low ? vec3(1. - f.x - f.y, f) : vec3(f.x + f.y - 1., 1. - f.x, 1. - f.y);
  w = w*w*(3.-2.*w);
  w /= max(.0001, w.x+w.y+w.z);
  vec3 mean = textureLod(asColour, vec2(.5), 12.).rgb;
  pigment = vec3(0.);
  gradient = vec2(0.);
  finish = 0.;
  for (int j=0; j<3; ++j) {
    vec2 corner = j==0 ? vec2(0.) : j==1 ? vec2(1.,0.) : vec2(0.,1.);
    vec2 cell = floor(g) + (low ? corner : 1.-corner);
    ivec2 at = ivec2(cell) * ivec2(47,61) + ivec2(asGrain.xy);
    vec4 seed = texelFetch(uNoise, at & ivec2(255), 0);
    float theta = seed.r * 11.31;
    float a = cos(theta), b = sin(theta), k = .74 + .52 * seed.g;
    mat2 turn = mat2(a,b,-b,a);
    vec2 uv = turn * ((tile - vec2(cell.x + .5*cell.y,cell.y)) * k) + seed.ba * 13.4;
    vec2 gx = turn * (dx*k), gy = turn * (dy*k);
    vec3 mineral = textureGrad(asColour, uv, gx, gy).rgb;
    vec3 facet = textureGrad(asRelief, uv, gx, gy).rgb;
    pigment += w[j] * (mineral - mean);
    vec2 tangent = facet.xy*2.-1.;
    // Poly Haven's normals are XYZ. The other two material sets store
    // slope XY and a measured roughness in their last channel.
    if (xyz) {
      tangent /= max(.45,facet.z*2.-1.);
      finish += w[j] * .84;
    } else finish += w[j] * facet.z;
    gradient += w[j] * (tangent * turn);
  }
  float correction = inversesqrt(max(.333, dot(w,w)));
  pigment = clamp(mean + pigment * mix(1.,correction,.88), .012, 1.);
  gradient *= correction;
  #ifndef AS_LAVA
    // Preserve this planet's albedo. Each scan supplies relative reflectance.
    pigment = clamp(pigment / max(mean,vec3(.08)), .27, 2.);
    pigment *= pigment;
  #endif
}
void asStone(vec2 tile, vec2 dx, vec2 dy, out vec3 pigment, out vec2 gradient, out float finish) {
  #ifdef AS_FOREST
    asLattice(asScan, asFinish, true, tile, dx, dy, pigment, gradient, finish);
  #else
    asLattice(asScan, asFinish, false, tile, dx, dy, pigment, gradient, finish);
  #endif
}
#endif
`;

export const surfacePatch = /* glsl */ `
{
  vec2 place = vGround.xz + asChart.xy;
  vec3 worldN = normalize(vGroundN);
  float flatness = clamp(worldN.y,0.,1.);
  float distanceM = length(vGround - cameraPosition);
  vec2 dx = dFdx(place), dz = dFdy(place);
  vec3 asDx = dFdx(vGround), asDy = dFdy(vGround);
  float px = max(.00005, max(length(asDx),length(asDy)));
  float closeMask = 1. - smoothstep(120.*asReach, 780.*asReach, distanceM);
  float timeS = asWeather.x;
  float seaHeight = vGround.y - asClimate.w;
  vec2 phase = asGrain.xy / 256.;
  vec2 field = mat2(asRipple.x,-asRipple.y,asRipple.y,asRipple.x) * place;
  vec4 region = gTex(field/512. + phase) - .5;
  vec4 seams = gTex(field/32. + phase.yx + region.rb*.085) - .5;
  vec4 grains = gTex(field/2. + phase + seams.rg*.16) - .5;
  float ridge = smoothstep(.045,.43,1.-flatness + .37*vClimate.z + .16*seams.g);
  float bed = (vGround.y + 64.*region.r + 6.5*seams.g + .84*grains.r) * asGrain.w;
  float bedAA = 1. - smoothstep(.55,3.,fwidth(bed));
  // Stratification belongs to exposed rock faces. Continuous bands
  // through turf produce a conspicuous contour map over distant hills.
  float cliff = 1.-smoothstep(.53,.84,flatness+.19*region.g);
  #if defined(AS_FOREST) || defined(AS_COAST)
    cliff *= .27;
  #endif
  float bands = (.66*sin(bed) + .34*sin(bed*2.32 + region.b*6.)) * bedAA * cliff;
  float soil = smoothstep(.48,.85,flatness) * (1.-.63*ridge);
  float sediment = vClimate.w * soil;
  float moisture = clamp(vClimate.y + .29*region.b + .28*seams.g + .24*sediment,0.,1.);
  vec3 base = diffuseColor.rgb;
  base *= (1.+region.r*.32+region.a*.14+seams.g*.21+grains.a*.19);
  base *= 1.+ridge*(.12*bands + .29*seams.r);
  base = mix(base, mix(uRock, uHigh, .56), .28*sediment);
  #if defined(AS_FOREST) || defined(AS_COAST)
    // tufts.js uses the same bent waves, moisture and rock at each
    // candidate root. Let litter show through sparse stands and wash.
    // Beyond the blades, ease into the orbit map's biome coverage.
    vec2 p = 6.2831853 * fract(vec2(dot(place,vec2(5.,3.))/128.,
      dot(place,vec2(-3.,7.))/256.) + vec2(asChart.z,1.7*asChart.z));
    float wave = .58*sin(p.x+1.15*sin(p.y))+.42*cos(p.y+.53*sin(p.x));
    float growth = clamp(.87+.32*wave+.25*(vClimate.y-.4)-.5*vClimate.z,.12,1.);
    float distant = smoothstep(1.2,6.,px);
    float plants = mix(growth,1.,distant)*smoothstep(.80,.87,flatness)*smoothstep(.3,1.1,seaHeight);
    float beyond = smoothstep(.32*asGrass,1.22*asGrass+1.,distanceM);
    float lightness = dot(base,vec3(.2126,.7152,.0722));
    vec3 earth = mix(vec3(1.27,.947,.68),vec3(1.58,.89,.44),clamp(.47+seams.b+.53*grains.r,0.,1.));
    base = mix(lightness*earth,base,plants*beyond);
    asAmbient *= 1.-.19*(1.-beyond)*plants;
  #endif
  vec3 chips = vec3(.42,.0,.0);
  vec3 asSlope = vec3(0.);
  float finish = .78, scan = 0.;
  #ifdef AS_SCANNED
    float scale = asGrain.z;
    // Footprint filtering also suppresses high-frequency reflections at
    // grazing angles. On vertical walls transfer detail onto the steep axis.
    scan = asChart.w * closeMask * (1.-smoothstep(.15,.87,px));
    if (scan > .001) {
      // Skip negligible projections. On oblique faces all tangent
      // gradients are expressed in the common world frame before mixing.
      vec3 w = worldN * worldN;
      w = max(vec3(0.), w*w*w-.009);
      w /= w.x+w.y+w.z;
      vec3 paint; vec2 grad; float gloss;
      float soilLay = 0.;
      chips = vec3(0.);
      finish = 0.;
      if (w.y>0.) {
        asStone(place*scale,dx*scale,dz*scale,paint,grad,gloss);
        #ifdef AS_SOIL
          // Where soil lies the ground is its own scan, not the bedrock's: a dune is sand to the
          // grain, a snowfield snow. The rock keeps the ridges and whatever the soil has not covered.
          soilLay = asSoilK.z * soil;
          if (soilLay > .01) {
            vec3 paint2; vec2 grad2; float gloss2;
            asLattice(asSoil, asSoilN, true, place*asSoilK.x, dx*asSoilK.x, dz*asSoilK.x, paint2, grad2, gloss2);
            paint = mix(paint, paint2, soilLay);
            grad = mix(grad, grad2, soilLay);
            gloss = mix(gloss, asSoilK.y, soilLay);
          }
        #endif
        chips += paint*w.y;
        asSlope += vec3(grad.x,0.,grad.y)*w.y;
        finish += gloss*w.y;
      }
      if (w.x>0.) {
        asStone(vec2(place.y,vGround.y)*scale,asDx.zy*scale,asDy.zy*scale,paint,grad,gloss);
        chips += paint*w.x;
        asSlope += vec3(0.,grad.y,grad.x)*w.x;
        finish += gloss*w.x;
      }
      if (w.z>0.) {
        asStone(vec2(place.x,vGround.y)*scale,asDx.xy*scale,asDy.xy*scale,paint,grad,gloss);
        chips += paint*w.z;
        asSlope += vec3(grad.x,grad.y,0.)*w.z;
        finish += gloss*w.z;
      }
      #ifndef AS_LAVA
        float strength = scan * (.36 + .42*ridge);
        #ifdef AS_FOREST
          strength = scan * (.35 + .37*soil);
        #endif
        #ifdef AS_DUNES
          strength *= .34 + .66*ridge;
        #endif
        #ifdef AS_ICE
          strength *= .28 + .72*ridge;
        #endif
        // (the soil's own grain is not held back as the bedrock's is on a dune or a drift)
        strength = mix(strength, scan*.62, soilLay*w.y);
        base *= mix(vec3(1.), chips, strength);
        asAmbient *= 1.-strength*.31*(1.-smoothstep(.22,.96,dot(chips,vec3(.21,.72,.07))));
      #endif
      roughnessFactor = mix(roughnessFactor, clamp(finish,.24,.96), scan*.68);
    }
    #ifndef AS_LAVA
    {
      // The same ground carried on past the footprint its fine tiling is drawn to (Astra shades
      // every distance from one erosion field; a mesh has only what its material reads): about
      // nine times the size from where a pixel is a hand across to where it is a stride, then
      // seventy times out to the haze. Each band is read twice, turned, and the two are mixed by
      // the region's own noise, so neither repeats as a grid from the air. The soil's scan where
      // soil lies, the bedrock's on the ridges; reflectance against the scan's mean again, so the
      // planet's albedo stays the palette's.
      float carryNear = asChart.w * smoothstep(.12,.7,px) * (1.-smoothstep(2.4,9.,px));
      float carryFar = asChart.w * smoothstep(1.6,7.,px) * (1.-smoothstep(22.,70.,px));
      float lay = 0.;
      #ifdef AS_SOIL
        lay = asSoilK.z * soil;
      #endif
      // (bedrock blown up is slabs the size of a house: only where rock shows, unless it is all there is)
      float rockBy = (.5 + .3*ridge) * (1.-lay);
      #if defined(AS_SOIL) || defined(AS_DUNES) || defined(AS_ICE)
        rockBy *= smoothstep(.12,.6,ridge);
      #endif
      if (carryNear + carryFar > .001 && rockBy > .01) {
        vec3 mean = max(textureLod(asScan, vec2(.5), 12.).rgb, vec3(.08));
        vec2 q = place*scale*.125;
        vec3 a = texture2D(asScan, mat2(.8,-.6,.6,.8)*q + phase).rgb;
        vec3 b = texture2D(asScan, mat2(-.28,.96,-.96,-.28)*q*.83 + phase.yx).rgb;
        vec3 rel = mix(a, b, smoothstep(-.16,.16,seams.r)) / mean;
        base *= mix(vec3(1.), clamp(rel*rel,.3,2.2), rockBy*carryNear);
        q = place*scale*.015625;
        a = texture2D(asScan, mat2(.6,.8,-.8,.6)*q + phase.yx).rgb;
        b = texture2D(asScan, mat2(.96,.28,-.28,.96)*q*.71 + phase).rgb;
        rel = mix(a, b, smoothstep(-.14,.14,region.g)) / mean;
        base *= mix(vec3(1.), clamp(rel*rel,.35,2.), .8*rockBy*carryFar);
      }
      #ifdef AS_SOIL
      if (carryNear + carryFar > .001 && lay > .01) {
        vec3 mean = max(textureLod(asSoil, vec2(.5), 12.).rgb, vec3(.08));
        vec2 q = place*asSoilK.x*.11;
        vec3 a = texture2D(asSoil, mat2(.8,-.6,.6,.8)*q + phase).rgb;
        vec3 b = texture2D(asSoil, mat2(-.28,.96,-.96,-.28)*q*.83 + phase.yx).rgb;
        vec3 rel = mix(a, b, smoothstep(-.16,.16,seams.r)) / mean;
        base *= mix(vec3(1.), clamp(rel*rel,.4,1.9), .6*lay*carryNear);
        q = place*asSoilK.x*.014;
        a = texture2D(asSoil, mat2(.6,.8,-.8,.6)*q + phase.yx).rgb;
        b = texture2D(asSoil, mat2(.96,.28,-.28,.96)*q*.71 + phase).rgb;
        rel = mix(a, b, smoothstep(-.14,.14,region.g)) / mean;
        base *= mix(vec3(1.), clamp(rel*rel,.45,1.8), .5*lay*carryFar);
      }
      #endif
    }
    #endif
  #endif
  vec2 tilt = vec2(0.);
  float shadow = smoothstep(.14,.45,-seams.y-.72*grains.z-.13*bands);
  asAmbient *= 1. - (.11+.13*ridge)*shadow;
  asKey *= 1. - .12*shadow*closeMask;
  if (asShadow.z>.001 && asWeather.w>.015) {
    vec2 over = place + asShadow.xy * max(0.,1460.+390.*asWeather.w-vGround.y);
    vec2 uv = asCloudUV(over,timeS,asWeather.y,asWeather.z);
    float coverage = asCoverage(asBank(uNoise,uv,.9),asWeather.w);
    asKey *= 1.-.4*coverage*asShadow.z;
    asAmbient *= 1.-.062*coverage;
  }

  #ifdef AS_DUNES
    float wave = fract(2.*field.x)*6.2831853 + 11.*seams.g + 2.*grains.r;
    float dune = soil * (1.-smoothstep(.10,.53,px)) * (1.-.55*moisture);
    base *= 1.+.074*dune*sin(wave);
    tilt += .14*asRipple.zw*cos(wave)*dune;
  #endif
  #ifdef AS_FOREST
    // Broken crowns above the grass, exposed stone on the spurs.
    // Tens-of-metres stands bridge the scale between mapped biomes and
    // the scanned forest floor. Both noise periods divide the chart wrap.
    vec4 stand = gTex(place/256.+region.rb*.24+phase.yx)-.5;
    vec4 crown = gTex(place/32.+stand.bg*.27+phase)-.5;
    float leafDetail = (1.-smoothstep(780.,1330.,distanceM))*(1.-smoothstep(1.3,5.,px));
    float canopy = (.61*crown.r+.34*crown.g+.21*crown.a)*leafDetail;
    float exposure = 1.-flatness+.09*vClimate.z+.24*region.g+.24*stand.g+.17*canopy;
    float ledge = smoothstep(.15,.44,exposure);
    base *= max(.46,1.+.6*stand.g+.28*stand.a+.96*canopy);
    vec3 stone = mix(max(uRock,vec3(.11,.087,.069)),vec3(.18,.158,.135),.43);
    stone *= max(.54,1.+.36*region.g+.48*seams.b+.54*stand.b+.46*canopy+.13*bands);
    base = mix(base,stone,ledge*.82);
    tilt += vec2(crown.r,crown.b)*.235*leafDetail*smoothstep(28.,110.,distanceM);
    asAmbient *= 1.-.22*smoothstep(.014,.26,-canopy);
    asGlow += base*.055*asAmbient*asShadow.z;
  #endif
  #if defined(AS_ICE) || defined(AS_FOREST) || defined(AS_COAST)
    // A cooler, wetter highland retains firn. Exposed ridges shed snow.
    float frost = asClimate.x*.51 + (1.-vClimate.x)*.54 + vGround.y*.00041
                  + .13*moisture + .21*region.g + .14*seams.b;
    float cover = smoothstep(.79,1.04,frost) * (1.-.77*ridge);
    #ifdef AS_ICE
      cover = max(cover, .91-.65*ridge);
    #endif
    #ifdef AS_GLACIER
      asGlacier(place, vGround.y, seaHeight, length(worldN.xz), cover, region, seams,
                grains, px, timeS, base, tilt, asSlope, roughnessFactor, asAmbient);
    #elif defined(AS_ICE)
      float fineIce = 1.-smoothstep(1.2,5.7,px);
      // A fixed, cheaper fracture field on cold shells at lower quality.
      vec2 chart = vec2(place.x+.5*place.y, place.y-.5*place.x);
      float row = chart.y/32. + .8*region.b+.35*seams.r+.086*grains.b;
      float slot = floor(row+.5);
      float cut = 2.*(row-slot);
      float stress = smoothstep(.38,.75,textureLod(uNoise,vec2(chart.x/512.,slot/32.),0.).g);
      float width = .085+min(.19,px*.066);
      float crack = (1.-smoothstep(.02,width,abs(cut)))*fineIce*stress;
      float lip = (1.-smoothstep(width,width*2.3,abs(cut)))*fineIce*stress;
      float stripe = textureLod(uNoise,vec2(chart.x/256.,chart.y/1024.),clamp(log2(px*.7),0.,7.)).b;
      float debris = smoothstep(.5,.87,stripe+.55*seams.g) * (.23+.65*vClimate.w);
      vec3 firn = mix(vec3(.38,.58,.69),vec3(.79,.875,.93),smoothstep(.16,.66,vClimate.y+region.g));
      firn = mix(firn,vec3(.032,.176,.245),min(1.,.48*lip+.76*crack));
      firn = mix(firn,vec3(.135,.126,.119),debris);
      base = mix(base, firn*(1.+.21*grains.g+.16*seams.b),cover*.83);
      tilt += vec2(-.5,1.)*lip*cut/(.08+abs(cut))*.49;
      asSlope *= 1.-.45*cover;
      asAmbient *= 1.-.58*crack;
      roughnessFactor = mix(roughnessFactor,.39 + .31*debris - .15*lip,cover);
    #else
      base = mix(base,vec3(.71,.79,.86)*(1.+seams.r*.28),cover);
      roughnessFactor = mix(roughnessFactor,.49,cover);
    #endif
  #endif
  #ifdef AS_LAVA
    // Melt.r is height, .g/.b emissive fractures at two stages of cooling.
    // The bank chars and cools with height above the existing liquid plane.
    float above = max(0.,seaHeight);
    float contact = exp(-above*(1.15+.48*seams.b));
    float toast = exp(-above*.18);
    float vent = smoothstep(.54,.84, .5+seams.g+.3*grains.b);
    float cracks = mix(vent*max(0.,grains.r), max(chips.g,chips.b*.69),scan);
    float fresh = .84+.095*sin(timeS*1.91+seams.b*5.)+.066*sin(timeS*3.83+region.b*10.);
    base *= clamp(1.-.49*toast+scan*.83*(chips.r-.48),.27,1.38);
    asGlow = vec3(1.,.154,.017) * fresh * (contact*.83+cracks*(toast*3.25+.033*vent));
    asGlow += vec3(.31,.055,.009) * toast * max(.17,1.-flatness);
    roughnessFactor = mix(roughnessFactor,.49,.6*contact);
  #endif
  #ifdef AS_COAST
    // Let weathered ledges show through steep, densely tinted greens.
    vec3 exposed = max(uRock,vec3(.089,.078,.061));
    float ledge = smoothstep(.16,.48,1.-flatness+.21*region.g+.15*seams.r);
    base = mix(base, exposed*(.97+.36*region.g+.48*seams.b+.13*bands),ledge*.58);
    asGlow += base*.04*asAmbient*asShadow.z;
  #endif
  // Wind scours exposed ridges. Lee pockets keep dust and snow longer,
  // and retain water in rock fissures as the open ground dries.
  float windExposure = clamp(1.-flatness+.36*ridge+.25*region.b+.32*seams.r,0.,1.);
  float shelter = (1.-windExposure*asClimate.z)*smoothstep(.25,.95,flatness);
  float dust = asDeposit.w*shelter*(1.-asDeposit.x)*(.63+.39*seams.b);
  base = mix(base,mix(uHigh,vec3(.37,.28,.18),.4),dust);
  roughnessFactor = mix(roughnessFactor,.9,dust);
  #ifndef AS_LAVA
    float land = smoothstep(-.25,.65,seaHeight);
    float frozen = 1.-smoothstep(-2.,2.,asClimate.y+1.7*region.g);
    float fissure = smoothstep(.11,.42,-seams.y-.48*grains.z-.21*bands);
    float pooling = smoothstep(.68,.98,flatness)*smoothstep(.45,.89,moisture+.63*asDeposit.x-.35*seams.r);
    float film = asDeposit.x*(.37+.32*shelter+.44*pooling+.28*fissure);
    float channel = asDeposit.z*smoothstep(.25,.88,fissure+.52*sediment);
    float wet = clamp(film+channel,0.,1.)*land;
    #if defined(AS_FOREST) || defined(AS_COAST)
      wet = max(wet,soil*max(.28*moisture,1.-smoothstep(.05,1.65,seaHeight+seams.b)));
    #endif
    base *= mix(vec3(1.),vec3(.46,.53,.58),wet);
    base = mix(base,vec3(.32,.53,.65),.53*wet*frozen);
    roughnessFactor = mix(roughnessFactor,mix(.23,.075,max(frozen,channel)),wet);
    asSlope *= 1.-.64*wet*max(channel,pooling);
    // Only active rainfall disturbs unfrozen puddles. Retained wetness
    // and runoff have separate decay times in the scene's weather.
    float rain = asShadow.w*(1.-frozen);
    if (rain>.001 && px<.042) {
      vec2 asPatch = place*2.;
      float birth = gHash(mod(floor(asPatch),512.));
      float life = fract(2.35*timeS+birth*9.);
      vec2 drop = fract(asPatch)-.5;
      float r = length(drop);
      float ring = r-.31*life;
      float ripple = exp(-430.*ring*ring)*sin(ring*64.)*(1.-life)*(1.-smoothstep(.008,.042,px));
      tilt += drop/max(.02,r)*(.17*rain*pooling*ripple);
    }
    float packSnow = asDeposit.y*land*shelter*(.62+.38*frozen);
    float blanket = smoothstep(.04,.78,packSnow*(1.1+.44*region.a+.49*seams.g+.33*fissure));
    base = mix(base,vec3(.73,.82,.9)*(1.+.22*grains.r+.12*seams.b),blanket);
    roughnessFactor = mix(roughnessFactor,.54,blanket);
    asSlope *= 1.-.79*blanket;
    tilt *= 1.-.68*blanket;
  #endif
  vec3 perturb = vec3(tilt.x,0.,tilt.y) + asSlope * (.58*scan);
  perturb -= worldN*dot(worldN,perturb);
  normal = normalize(normal + (viewMatrix * vec4(perturb,0.)).xyz);
  // Specular antialiasing. Unresolved slope variance widens the lobe.
  float variance = dot(dFdx(normal),dFdx(normal))+dot(dFdy(normal),dFdy(normal));
  roughnessFactor = sqrt(clamp(roughnessFactor*roughnessFactor + min(.18,.23*variance),.015,1.));
  diffuseColor.rgb = max(base,vec3(.001));
}
`;

export const surfaceLighting = /* glsl */ `
reflectedLight.indirectDiffuse *= asAmbient;
reflectedLight.indirectSpecular *= asAmbient;
reflectedLight.directDiffuse *= asKey;
reflectedLight.directSpecular *= asKey;
totalEmissiveRadiance += asGlow;
`;
