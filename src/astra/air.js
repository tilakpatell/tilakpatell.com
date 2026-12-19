import './cloudgate.js'
import {frontsGLSL} from './fronts.js'
import {squallGLSL,SQUALL} from './squall.js'
import {elevated} from './elevate.js'
import {airTableGLSL,AIR_GRADE} from './airtables.js'
import {cloudLightGLSL} from './cloudlight.js'
import {precipGLSL} from './precip.js'
import {fogGLSL,FOG} from './fog.js'
import {aerosolGLSL,aerosolTintGLSL} from './aerosol.js'
import {haloGLSL} from './halo.js'
import {boltGLSL} from './bolt.js'
// A number as GLSL writes a float.
const glf=x=>Number.isInteger(x)?x+'.':String(x)
// A periodic weather map shares one sampler with a small volume of smooth
// turbulent noise (red) and cellular erosion (green). Each 64x64 slice has
// a wrapping border for hardware bilinear filtering across tile boundaries.
function airVolume(dst,byte,rand) {
  const grid = new Float32Array(32*32*32*3);
  for(let i=0;i<grid.length;i++) grid[i]=rand()/255;
  function value(x,y,z,period) {
    const m=period-1, a=Math.floor(x), b=Math.floor(y), c=Math.floor(z);
    x-=a; y-=b; z-=c;
    x=x*x*(3-2*x); y=y*y*(3-2*y); z=z*z*(3-2*z);
    const l=a&m, r=(a+1)&m, u=(b&m)*32, v=((b+1)&m)*32;
    const p=(c&m)*1024, q=((c+1)&m)*1024;
    return (1-z)*((1-y)*((1-x)*grid[p+u+l]+x*grid[p+u+r])+
                      y*((1-x)*grid[p+v+l]+x*grid[p+v+r]))+
           z*((1-y)*((1-x)*grid[q+u+l]+x*grid[q+u+r])+
                  y*((1-x)*grid[q+v+l]+x*grid[q+v+r]))-.5;
  }
  function cell(x,y,z,period) {
    let min=1;
    const m=period-1, a=Math.floor(x), b=Math.floor(y), c=Math.floor(z);
    for(let k=c-1;k<=c+1;k++) for(let j=b-1;j<=b+1;j++) {
      const base=((k&m)*32+(j&m))*32;
      for(let i=a-1;i<=a+1;i++) {
        const index=(base+(i&m))*3;
        const dx=x-i-grid[index], dy=y-j-grid[index+1], dz=z-k-grid[index+2];
        min=Math.min(min,dx*dx+dy*dy+dz*dz);
      }
    }
    return .538-Math.sqrt(min);
  }
  for(let k=0;k<64;++k) {
    const base=66*((k%15)+Math.floor(k/15)*1024);
    for(let j=0;j<=64;++j) for(let i=0;i<=64;++i) {
      const x=(i&63)/16, y=(j&63)/16, z=k/16;
      const a=value(x,y,z,4)+.66*value(2*x,2*y,2*z,8)+
        .41*value(4*x,4*y,4*z,16)+.24*value(8*x,8*y,8*z,32);
      const b=cell(x*2,y*2,z*2,8)+.59*cell(x*4,y*4,z*4,16)+
        .31*cell(x*8,y*8,z*8,32);
      const index=4*(base+j*1024+i);
      dst[index]=byte(.5+a*.88); dst[index+1]=byte(.5+b*.85);
    }
  }
}

export function createAirTexture(THREE) {
  const w = 1024, h = 512, data = new Uint8Array(4 * w * h);
  let seed = 30789;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24);
  for (let i=0; i<data.length; i+=4) data[i] = rand();
  function noise(x, y) {
    const a = Math.floor(x), b = Math.floor(y);
    x -= a; y -= b;
    x *= x * (3 - 2*x); y *= y * (3 - 2*y);
    const l = a & 1023, r = (a+1) & 1023;
    const u = (b & 511) * w, v = ((b+1) & 511) * w;
    return (((1-x) * data[4*(u+l)] + x * data[4*(u+r)]) * (1-y) +
      ((1-x) * data[4*(v+l)] + x * data[4*(v+r)]) * y) / 255 - .5;
  }
  const fronts = [
    [61,-17,10,-1], [-38,31,16,1], [2,55,14,1], [-8,-43,19,-1],
    [137,22,9,1], [-118,16,10,1], [-162,47,17,1], [155,-38,18,-1],
    [-105,-46,19,-1], [86,-46,13,-1], [-75,59,16,1]
  ].map(([x,y,r,d])=>[x,y,r,d,Math.cos(y*Math.PI/180)]);
  const byte = f => Math.max(0, Math.min(255, f*255));
  for (let j=0; j<h; ++j) {
    const lat = (j+.5) * 180 / h - 90;
    const zone = Math.abs(lat);
    const row = fronts.filter(f => Math.abs(f[1]-lat) < f[2]*1.6);
    const bands = .041*Math.cos(lat*.145) + .029*Math.cos(lat*.237)
      - .13*Math.exp(-.01*(zone-25)**2) - .11*Math.exp(-.006*(zone-80)**2);
    for (let i=0; i<w; ++i) {
      const k = 4*(j*w+i);
      let lon = (i+.5) * 360 / w - 180, phi = lat, core = 0;
      const jitter = noise(lon/5.625,lat/5.625);
      // Rotate air masses around the local pressure minima. The ring of
      // highest density surrounds a small, clear cyclone eye.
      for (let l=0; l<row.length; ++l) {
        const f=row[l], y=phi-f[1], x=((lon-f[0]+540)%360-180)*f[4];
        const r2 = (x*x+y*y)/(f[2]*f[2]);
        if (r2>2.56) continue;
        const tropical = Math.abs(f[1])<35;
        const theta = f[3]*((tropical?5.2:3.45)+2.5*jitter)*Math.exp(-2.4*r2);
        const c = Math.cos(theta), s = Math.sin(theta);
        lon += ((c-1)*x - s*y) / f[4]; phi += s*x + (c-1)*y;
        core += (tropical?.245:.09)*Math.exp(-9*r2) - (tropical?.78:.4)*Math.exp(-260*r2);
      }
      const x = lon/22.5, y = phi/13.5;
      const b = x + 1.3*noise(2*x,y+22) + .19*noise(8*x,4*y);
      const a = y + .87*noise(x+130,1.7*y) + .12*noise(8*x+64,6*y);
      const front = noise(b,a);
      const v = noise(b*2,a*2+14)*.26 + noise(4*b,4*a)*.18 +
        noise(8*b,8*a)*.14 + noise(16*b,16*a)*.11 + noise(28*b,26*a)*.095;
      const trade = Math.exp(-.008*lat*lat) * (.105+.27*noise(4*x,3*y+7));
      const streak = noise(b*2,17*a)+.6*noise(b*6,34*a);
      data[k+2] = byte(.48 + bands + core + .39*front + v + .077*streak - trade);
      data[k+3] = byte(.5 + noise(b*.5,a*.71)*.65 + .21*front + core + .45*v+.23*streak);
    }
  }
  airVolume(data,byte,rand);
  const tex = new THREE.DataTexture(data,w,h,THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export const airGLSL = /* glsl */ `
uniform float uAir;
// Haze optical weight, circulation rate, synchronous climate, fine dust.
uniform vec4 uCirrus;
uniform vec3 uRay;
uniform float uCloud;
uniform float uTime,uSkyTime;
uniform sampler2D uAirNoise;

// Earth has 8 km molecular and 1.28 km aerosol scale heights. Other
// atmospheres retain their own generated scale height from the gas model.
float airH() {return uEarth>.5?8./uRadius:max(uAir*.10,1.e-6);}
const float airAerosol=6.25;
float airMie() {return (${elevated('air')?`${aerosolGLSL}`:`.010+.04*uCirrus.x+.023*uRegion.w`}+.05*uRegion.z+${elevated('air')?`(.10+.10*uWeather.y)`:`.052`}*uDesert${elevated('air')?`+.20*uRegion.z+.03*uRegion.y`:``})*sqrt(max(uRay.g,0.)/.122);}${elevated('air')?`
// Elevation 'air': rain and the humid air over forest are aerosol in the
// march too (rain about 0.16 per km near the ground, 1.6 km deep), not a
// blend toward a flat colour, which hid the ground 12 km off.
// Desert dust is aerosol in the march, 1.6 km deep on an
// Earth-like world, about 0.07 per km at the ground in calm air and up to
// 0.2 in wind; with the background haze (aerosol.js) visibility 26 to 14 km. Its share of the aerosol scatters
// less blue than it removes (single-scattering albedo near .97, .93, .82).
vec3 airDustTint(float mie){
  float share=clamp((.10+.10*uWeather.y)*uDesert*sqrt(max(uRay.g,0.)/.122)/max(mie,1.e-6),0.,1.);
  return mix(vec3(1.),vec3(.97,.93,.82),share);
}
// The background haze's colour (aerosol.js): its share of the column scatters
// and dims by the Ångström spectrum, blue more than red; dust and rain do not.
vec3 airHazeTint(float mie){
  float share=clamp((${aerosolGLSL})*sqrt(max(uRay.g,0.)/.122)/max(mie,1.e-6),0.,1.);
  return mix(vec3(1.),${aerosolTintGLSL},share);
}`:``}

// Approximate a spherical exponential column along a ray to the sun.
// For a descending ray subtract the outward half from a tangent column.
vec3 airLight(float h, float mu) {
  float H = airH();
  float r = 1. + H*h;
  float horizon = sqrt(max(0.,H*h*(r+1.)))/r;
  if (mu + horizon < -.006) return vec3(0.);
  vec2 q = vec2(1.,airAerosol);
  vec2 curvature = .63662*H/(r*q);
  vec2 tau = exp(-h*q)/(.53*abs(mu) + sqrt(.2209*mu*mu + curvature));
  if (mu < 0.) {
    float low = max(0., h-r*mu*mu/(H*(1.+sqrt(max(0.,1.-mu*mu)))));
    tau = 2.*exp(-low*q)*inversesqrt(curvature)-tau;
  }
  return smoothstep(-.006,.006,mu+horizon) * exp(-uRay*tau.x - airMie()*tau.y);
}
${elevated('air')?airTableGLSL+`
// Elevation 'air': the pigment that only absorbs, the absorber layer's
// column, and the aerosol column the planet's tables were built with.
uniform vec3 uAirAbs,uAirOzone;
// x: the aerosol column the tables were built with. y: the sky target's
// share after the twilight exposure.
uniform vec2 uAirBase;
// The sun through the planet's tables. Haze the local weather adds over the
// planet's own takes the closed-form aerosol column of airLight.
vec3 airSunAt(float r,float h,float mu) {
  vec3 sun=airTableSun(r,mu);
  float more=airMie()-uAirBase.x;
  if(more>1.e-5) {
    float H=airH(), curvature=.63662*H/(r*airAerosol);
    float tau=exp(-h*airAerosol)/(.53*abs(mu)+sqrt(.2209*mu*mu+curvature));
    if(mu<0.) {
      float low=max(0.,h-r*mu*mu/(H*(1.+sqrt(max(0.,1.-mu*mu)))));
      tau=2.*exp(-low*airAerosol)*inversesqrt(curvature)-tau;
    }
    sun*=exp(-more*max(0.,tau));
  }
  return sun;
}
// The hour's sky light against the sky light with the sun overhead.
vec3 airHour(float mus) {
  return airSkyLight(mus)/max(airSkyLight(1.),vec3(1.e-6));
}
vec3 airSun(vec3 p,vec3 sunDir) {
  if(uAir<=0.) return vec3(1.);
  float r = length(p);
  return airSunAt(r,max(0., (r-1.)/airH()),dot(p,sunDir)/r);
}
`:`vec3 airSun(vec3 p,vec3 sunDir) {
  if(uAir<=0.) return vec3(1.);
  float r = length(p);
  return airLight(max(0., (r-1.)/airH()),dot(p,sunDir)/r);
}`}

vec2 airSlice(vec2 uv, float z) {
  vec2 tile=vec2(mod(z,15.),floor(z/15.));
  return textureLod(uAirNoise,(uv+tile*66.+.5)/vec2(1024.,512.),0.).rg;
}
vec2 airNoise(vec3 p) {
  p=fract(p)*64.;
  float z=floor(p.z);
  return mix(airSlice(p.xy,z),airSlice(p.xy,mod(z+1.,64.)),fract(p.z))-.5;
}
${frontsGLSL}${elevated('clouds')?squallGLSL:''}
vec2 airWeather(vec3 n,float lod) {
  vec2 uv = vec2(atan(n.z,n.x+.0000001)*.159154943,
                 asin(clamp(n.y,-1.,1.))*.318309886) + .5;
  // A mean drift near 12 m/s on Earth. The 3D layer below uses the
  // same angular velocity as the synoptic chart, at all camera heights.
  uv.x += uCirrus.y * uSkyTime * .0000003 + (uMapped<.5 ? fract(uSeed*.1732) : 0.);
  if(uMapped<.5) {
    // Latitude-dependent shear and planetary waves move synoptic systems
    // while preserving continuity through the meridian.
    float phase=fract(uSeed*.03113)*6.2831853, lat=n.y;
    float flow=sin(phase+lat*6.1+uSkyTime*uCirrus.y*.0000045);
    uv.x+=.051*flow+.029*sin(phase+4.*n.x+3.*n.z-lat);
    uv.y+=.037*(1.-lat*lat)*sin(phase+3.2*n.z-2.3*n.x+lat*5.);
    if(fract(uSeed*.137)>.5)uv.y=1.-uv.y;
  }
  uv.y = clamp(uv.y,.001,.999);
  vec2 w = textureLod(uAirNoise,uv,lod).ba;
  w = mix(w,vec2(.48,.35),smoothstep(.987,1.,abs(n.y)));
  w.x += (uCloud-.55)*.91+.56*uWeather.x;
  if(uCirrus.z>.5&&uKind==1.)w.x+=.37*smoothstep(.0,.96,dot(n,uLight))-.125;${elevated('clouds')?`
  // A squall line a host places (squall.js): its band fills with cloud whose
  // towers reach the tropopause.
  w+=vec2(${SQUALL.lift.map(x=>String(x)).join(',')})*airSquall(n);`:``}
  return applyFronts(n,w,lod);
}

// Local wind advects the detail with the synoptic weather layer. Stay in
// Cartesian coordinates so the small billows continue across both poles.
float airDensity(vec3 p,float h,float footprint,bool detail) {
  if(h<.035 || h>1.46) return 0.;
  vec3 n=normalize(p);
  vec2 w=airWeather(n,max(0.,log2(1.+footprint*116.)));
  if(w.x<.12 && h<.92) return 0.;
  float a=uCirrus.y*uSkyTime*.000001884956;
  vec3 q=vec3(p.x*cos(a)-p.z*sin(a),p.y,p.z*cos(a)+p.x*sin(a));
  if(uMapped<.5) q+=fract(vec3(.021,.031,.013)*uSeed);
  vec3 eddy = sin(q.yzx*31. + q.zxy*11. + 2.*sin(q.zxy*21.));
  vec2 large=airNoise(q*25.+.32*eddy);
  float cells=dot(large,vec2(.326,.188))*(1.-.83*smoothstep(.00082,.005,footprint));
  if(footprint<.0013) {
    vec2 medium=airNoise(q*148.+vec3(.00010*uTime,0.,0.)+.17*large.x);
    cells+=dot(medium,vec2(.212,.171))*(1.-smoothstep(.00021,.0013,footprint));
    if(detail && footprint<.00026) {
      vec2 fine=airNoise(q*866.+.058*medium.x);
      cells+=${elevated('clouds')?`1.8*`:``}dot(fine,vec2(.114,.104))*(1.-smoothstep(.00003,.00026,footprint));
      if(footprint<.000065) {
        vec2 erosion=airNoise(q*4089.+.061*fine.x);
        cells+=${elevated('clouds')?`2.2*`:``}dot(erosion,vec2(.058,.069))*(1.-smoothstep(.000012,.000065,footprint));
${elevated('clouds')?`        // Elevation 'clouds': puffs of a few hundred metres on the edges.
        if(footprint<.000016) {
          vec2 puff=airNoise(q*16350.+.07*erosion.x);
          cells+=dot(puff,vec2(.07,.08))*(1.-smoothstep(.000003,.000016,footprint));
          // Turrets of about 100 m on a near cloud.
          if(footprint<.000004) {
            vec2 turret=airNoise(q*65400.+.09*puff.x);
            cells+=dot(turret,vec2(.045,.05))*(1.-smoothstep(.0000008,.000004,footprint));
          }
        }
`:``}      }
    }
  }
  // The humid boundary layer gives clouds a relatively flat base. The
  // tops rise with the local cell strength, breaking into rounded towers.
  float storm=smoothstep(.32,.90,w.y+.53*cells+.21*uRegion.z);
  float bottom=.116+${elevated('clouds')?`.008`:`.036`}*large.x-.045*uRegion.z-.017*uRegion.w;
  float top=.37+.82*storm+.21*cells;
  float rounding=smoothstep(bottom+.066,max(bottom+.081,top),h);
  float body=smoothstep(.352,.735,w.x+cells-${elevated('clouds')?`.5`:`.278`}*rounding);
  body*=smoothstep(bottom,bottom+${elevated('clouds')?`.024`:`.061`},h)*(1.-smoothstep(${elevated('clouds')?`mix(.67,.92,smoothstep(.85,1.,storm))`:`.67`},1.,rounding))${elevated('clouds')?`
    // Elevation 'clouds': a cumulus fills out as it builds above its base.
    *mix(.55,1.,smoothstep(bottom,bottom+.2,h))`:``};
  // Cold or saturated mountain basins retain a separate middle deck.
  // Heights stay relative to the planet, so higher ridges pierce the
  // bank naturally. Ray integration stops at the actual terrain hit.
  float lift=uRegion.x*(.63+.33*uRegion.w)+.52*uRegion.z;
  float bank=.506+.132*large.x+.073*storm;
  float deck=smoothstep(.27,.61,w.x+.67*cells+.093*lift)*min(1.,lift);
  deck*=smoothstep(.255,.442,h)*(1.-smoothstep(bank,bank+.104,h));
  // An independently sheared, thin layer, strongest near frontal systems.
  float cirrus=0.${elevated('clouds')?`,anvil=0.`:``};
  if(h>.92){
    vec3 streak=vec3(q.x*.34+q.z*.23,q.y*1.83+.057*eddy.z,q.z*.68-q.x*.56);
    vec2 filament=airNoise(streak*29.+vec3(uTime*.00011,0.,0.));
    float ice=mix(w.y,w.x,.34)+dot(filament,vec2(.42,.16))+.19*cells;
    cirrus=.083*smoothstep(.324,.762,ice)*smoothstep(.92,1.15,h)
                 *(1.-smoothstep(1.15,1.46,h));${elevated('clouds')?`
    // A storm's anvil: where the broad cells are strong the towers reach the
    // tropopause (1.4 scale heights, 11 km on Earth) and spread under it in a
    // flat sheet of ice far wider than they are, its top level, its edges
    // drawn out along the high wind's fibres; over the strongest towers the
    // tops overshoot it in a dome.
    // Along a line the broad cells feed it unevenly, so its anvils merge and
    // part. Each is a wedge, some 2 km deep over its storm and thinning to a
    // ragged edge; its top ripples where towers punch it.
    float broad=smoothstep(.32,.90,w.y+.53*dot(large,vec2(.326,.188))+.21*uRegion.z);
    if(broad>.45) {
      float sheet=smoothstep(.85,1.25,broad+.6*large.y+.35*filament.x);
      float roof=1.4+.06*smoothstep(.9,1.,storm)+.08*cells*sheet;
      float base=roof-.04-.24*sheet+.03*filament.y;
      anvil=.36*smoothstep(0.,.3,sheet)*smoothstep(base,base+.06,h)*(1.-smoothstep(roof-.02,roof,h));
    }`:``}
  }
  return (max(body,${elevated('clouds')?`max(deck,anvil)`:`deck`})+cirrus)*smoothstep(0.,.27,uCloud);
}

${elevated('clouds')?`// Cloud body: the weather's density, edged so thin fringes fall away and
// cores are liquid cloud, about 20 per km at the peak on Earth (cumulus run
// 20 to 100 per km).
const float cloudK=160.;
float cloudBody(float d){return cloudK*d*smoothstep(.12,.24,d);}
// The cloud's optical depth along the sun over a point under it: two coarse
// taps, on the deck and above it (one on Low), 60 with the sun down. What it
// takes from the sun is what the air and the fog under the cloud lose: the
// gaps between clouds are shafts, an overcast deck shades the haze under it.
float airCloudOver(vec3 p,float h,float mu,float footprint,vec3 sunDir,float H){
  if(mu<=.02) return 60.;
  float slant=1./max(mu,.08),wide=max(4.*footprint,.00008);
  if(uQuality<.6) return slant*.62*cloudBody(airDensity(p+sunDir*(H*max(0.,.35-h)*slant),max(h,.35),2.*wide,false));
  return slant*(.22*cloudBody(airDensity(p+sunDir*(H*max(0.,.2-h)*slant),max(h,.2),wide,false))
    +.4*cloudBody(airDensity(p+sunDir*(H*max(0.,.5-h)*slant),max(h,.5),2.*wide,false)));
}
`+cloudLightGLSL+precipGLSL+fogGLSL+haloGLSL+boltGLSL:``}float cloudShadow(vec3 p,vec3 sunDir) {
  if(uCloud<=0. || uAir<=0.) return 1.;
  float H=airH(), h=(length(p)-1.)/H, mu=dot(p,sunDir);
  if(h>1.44 || mu<0.) return 1.;${elevated('clouds')?`
  // Elevation 'clouds': the shadow of the cloud body itself, read at 500 m
  // through the layer the clouds stand in, so a cumulus casts a shadow with
  // an edge. What still lights the ground under it is the sky and the cloud.
  {
    // Most taps go through the cumulus layer (to .6 scale heights), the rest
    // above it. Each reads a footprint that widens with its height above the
    // ground, so a shadow's edge softens as its cloud stands higher: the
    // penumbra of a cloud's own soft edge, seen along the sun.
    float slant=1./max(.105,mu),from=max(h,.1),tau=0.;
    int n=2*uShadowTaps+2,upper=2;
    float span=max(0.,.6-from)/float(n-upper),high=(1.4-max(from,.6))/float(upper);
    for(int i=0;i<n;++i) {
      bool low=i<n-upper;
      float a=low?from+(float(i)+.5)*span:max(from,.6)+(float(i-n+upper)+.5)*high;
      float rise=(a-h)*H*slant;
      tau+=(low?span:high)*slant*cloudBody(airDensity(p+sunDir*rise,a,.00002+.06*rise,false));
    }
    // Fog over the point (fog.js) dims the sun on the ground as a thin cloud does.
    if(uFog.x>0.) {
      float z=(h-uFog.y)*uFog.z;
      if(z<6.) tau+=uFog.x*fogBank(p,2.)*(z<0.?1.-z:exp(-z))/uFog.z*slant;
    }
    // The bright base above still lights its own shadow a little.
    return .18+.82*exp(-tau);
  }`:``}
  float stepH=(1.45-h)/float(uShadowTaps);
  float slant=1./max(.105,mu);
  float depth=0.;
  for(int i=0;i<uShadowTaps;++i) {
    float a=(float(i)+.5)/float(uShadowTaps);
    float t=(1.45-h)*a*(.72+.28*a);
    depth+=(.72+.56*a)*airDensity(p+sunDir*(t*H*slant),h+t,.00049,false);
  }
  return .21+.79*exp(-depth*stepH*slant*7.8);
}

// Rayleigh and Henyey-Greenstein phases with incident solar irradiance
// expressed relative to a white Lambertian surface at local noon.
float airPhase(float cosine,float g) {
  float d=1.+g*g-2.*g*cosine;
  return .25*(1.-g*g)/(d*sqrt(d));
}

${elevated('clouds')?`
// Elevation 'clouds': the march runs in its own pass (cloudpass.js). It leaves
// what the air lets through in airThrough; airClear marches the air alone.
// uAirFrame: this frame's share of a step added to every pixel's jitter
// (cloudpass.js's airJitter).
uniform float uAirFrame;
uniform int uCloudTaps;
vec3 airThrough=vec3(1.);
bool airClear=false;
// airSteady: no jitter along the step (the aerial-perspective volume, airvolume.js,
// whose cells are too few for the frames to average it out).
bool airSteady=false;
// airSteadyShare: the volume cell's slice, 0 nearest to 1 furthest. A near
// slice's path is short (8 m at the first), so it takes fewer steps.
float airSteadyShare=1.;
`:``}vec3 applyAir(vec3 base,vec3 ro,vec3 rd,vec3 sunDir,float tGround) {
  if(uAir<=0.) return base;
  float H=airH(), center=-dot(ro,rd);
  vec3 tangent=ro+rd*center;
  float impact2=dot(tangent,tangent);
  float radius=1.+uAir;
  float delta=radius*radius-impact2;
  if(delta<=0.) return base;
  float halfRay=sqrt(delta);
  // Work relative to the closest point to avoid cancellation at orbit scale.
  float start=max(-center,-halfRay), end=min(tGround-center,halfRay);
  if(end<=start) return base;
  float layer=1.+H*1.46;
  float low=sqrt(max(0.,layer*layer-impact2));
  float enter=clamp(-low,start,end), leave=clamp(low,start,end);
  float thickness=(leave-enter)/H;
  float orbit=smoothstep(.008,.6,start+center);
  float muView=clamp(dot(sunDir,rd),-1.,1.);
  float phaseR=${elevated('air')?`.1875`:`.28`}*(1.+muView*muView);
  float phaseM=1.02*airPhase(muView,.84);
  float phaseC=.68+.68*airPhase(muView,.60)+.22*airPhase(muView,-.31);
  float mie=airMie();${elevated('air')?`
  vec3 dustTint=airDustTint(mie),hazeTint=airHazeTint(mie);`:``}
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))${elevated('clouds')?`+uAirFrame`:``})-.5;
  float blue=smoothstep(1.2,4.,uRay.b/max(.001,uRay.r));
  vec3 spectral=mix(vec3(1.),${elevated('air')?`vec3(${AIR_GRADE.map(c=>c.toFixed(3))})`:`vec3(.64,.87,1.25)`},blue);
  // Three ordered intervals: thin high atmosphere, dense lower atmosphere,
  // and the opposite limb. Quadratic spacing resolves the exponential tail.
  int nHigh=${elevated('air')?`7`:`3`}+int(3.*uQuality);
  int nFront=enter>start ? nHigh : 0, nBack=end>leave ? nHigh : 0;
  float samples=${elevated('clouds')?`mix(40.+120.*uQuality*uQuality,20.+56.*uQuality*uQuality,orbit)`:`mix(7.+19.*uQuality,3.+8.*uQuality,orbit)`};
  if(uCloud<=0.${elevated('clouds')?`||airClear`:``}) samples=3.+2.*uQuality;
  samples+=min(9.+10.*uQuality,.46*thickness);${elevated('clouds')?`
  if(airSteady) samples=mix(12.,samples,airSteadyShare);`:``}
  int nBody=leave>enter ? int(ceil(samples)) : 0;
  vec3 trans=vec3(1.), result=vec3(0.);
  float prev=start;
  for(int i=0;i<nFront+nBody+nBack;++i) {
    float nextT;
    if(i<nFront) {
      float a=1.-float(i+1)/float(nFront);
      nextT=mix(enter,start,a*a);
    } else if(i<nFront+nBody) {
      nextT=mix(enter,leave,${elevated('clouds')?`pow(min(1.,float(i+1-nFront)/samples),enter<=start&&!airClear?1.7:1.)`:`min(1.,float(i+1-nFront)/samples)`});
    } else {
      float a=float(i+1-nFront-nBody)/float(nBack);
      nextT=mix(leave,end,a*a);
    }
    float within=i>=nFront && i<nFront+nBody ? ${elevated('clouds')?`(airClear||airSteady?0.:.96*jitter)`:`mix(.17,.021,uQuality)*jitter*smoothstep(5.,27.,thickness)`} : 0.;
    float t=mix(prev,nextT,.5+within);
    float dt=(nextT-prev)/H;${elevated('clouds')?`
    float from=prev;`:``}
    prev=nextT;
    vec3 p=tangent+rd*t;
    float r=length(p),h=max(0.,(r-1.)/H);
    float mu=dot(p,sunDir)/r;
    vec3 direct=${elevated('air')?`airSunAt(r,h,mu)`:`airLight(h,mu)`};
    float daylight=smoothstep(-.19,.14,mu);
    vec3 dR=uRay*exp(-h);
    float dM=mie*airAerosol*exp(-airAerosol*h);
    ${elevated('air')?`
    // Light scattered once from the sun and, from the planet's table, light
    // scattered more than once. The grade keeps Astra's noon blue.
    vec3 extinction=dR+dM*hazeTint+uAirAbs*exp(-h)+uAirOzone*(max(0.,1.-abs(h-3.125)/1.875)/1.875);
    vec3 dS=dM*dustTint*hazeTint;${elevated('clouds')?`
    // Under the cloud the sun reaches the air through it (airCloudOver):
    // crepuscular rays where it has gaps, a shaded haze under a deck.
    float cloudOver=-1.;
    if(uCloud>0.&&!airClear&&h<.5&&i>=nFront&&i<nFront+nBody) cloudOver=airCloudOver(p,h,mu,(t+center)*max(uPx,.0004),sunDir,H);
    vec3 shafted=cloudOver<0.?direct:direct*exp(-cloudOver);
    vec3 source=spectral*(shafted*(phaseR*dR+phaseM*dS)+airPsi(r,mu)*(dR+dS));`:`
    vec3 source=spectral*(direct*(phaseR*dR+phaseM*dS)+airPsi(r,mu)*(dR+dS));`}
`:`vec3 extinction=dR+dM;
    vec3 source=direct*(phaseR*dR*spectral+phaseM*dM)+daylight*(dR*.10*spectral+dM*.13);`}
    // Fine suspended dust can forward scatter a blue aureole close to
    // the setting star, even when the sky far from it is ochre.
    if(uCirrus.w>.5){
      float lowSun=1.-smoothstep(.01,.32,abs(mu));
      float aureole=exp(-max(0.,1.-muView)*53.);
      source+=vec3(.12,.51,1.1)*aureole*lowSun*(dM*1.7+.24*dR.r)*smoothstep(-.11,.025,mu);
    }
    ${elevated('clouds')?`if(uCloud>0. && !airClear && i>=nFront && i<nFront+nBody) {
      // The footprint is the pixel's alone: the jitter and the frames cover
      // the step, so a cumulus edge stays sharp from kilometres away.
      float footprint=(t+center)*max(uPx,.0004);
      float dC=cloudBody(airDensity(p,h,footprint,uQuality>.28));
      if(dC>.0001) {
        // The sun's column through the cloud: taps whose reach and footprint
        // double, so the far ones read the coarse weather. The reach sums
        // to 1.9 scale heights whatever the number of taps.
        float tau=.03*dC,under=0.;
        if(mu>-.095) {
          float span=1.9/(exp2(float(uCloudTaps))-1.),from=0.,wide=footprint;
          for(int k=0;k<uCloudTaps;++k) {
            float mid=from+.5*span;
            tau+=span*cloudBody(airDensity(p+sunDir*(H*mid),h+mu*mid,wide,false));
            from+=span;span*=2.;wide*=2.;
          }
          // The cloud on the far side from the sun, to .6 scale heights: how
          // much there is to turn the light round. Two coarse taps, one on
          // the lower levels.
          wide=max(4.*footprint,.00008);
          if(uCloudTaps>2) {
            under=.15*cloudBody(airDensity(p-sunDir*(H*.075),h-mu*.075,wide,false))
              +.45*cloudBody(airDensity(p-sunDir*(H*.375),h-mu*.375,2.*wide,false));
          } else under=.6*cloudBody(airDensity(p-sunDir*(H*.2),h-mu*.2,2.*wide,false));
        }
        // The first two scatterings keep the sun's direction: each deeper one
        // sees a thinner cloud, carries less light and has a rounder phase.
        float lit=0.,thin=1.,carry=1.,round=1.;
        for(int k=0;k<2;++k) {
          lit+=carry*exp(-thin*tau)*mix(airPhase(muView,-.25*round),airPhase(muView,.8*round),.78);
          thin*=.5;carry*=.45;round*=.5;
        }
        // Powder: just inside a lit face the light has not yet built up by
        // scattering, so creases and the near side of a tower seen with the
        // sun behind are darker; toward the sun the effect fades.
        lit*=mix(1.,1.-exp(-2.*tau),.5-.5*muView);
        // Everything scattered after that has no direction left but toward
        // the sun or away (cloudlight.js): looking with the sun behind, the
        // light the cloud turns back, a deep deck's white top; looking toward
        // it, the light it passes on, a grey base. A level deck takes the sun
        // by its height; a tower's flank faces it.
        vec2 stream=cloudStreams(tau,under);
        lit+=mix(stream.x,stream.y,.5+.5*muView)*(.35+.65*max(0.,mu));
        // Sky light from above, dimmer under the cloud overhead, and the lit
        // ground below.
        float above=.22*cloudBody(airDensity(p*(1.+H*.11/r),h+.11,2.*footprint,false))
          +.4*cloudBody(airDensity(p*(1.+H*.32/r),h+.32,4.*footprint,false));
        vec3 ambient=${elevated('air')?`airSkyLight(mu)*(1.+.6*min(1.5,h))`:`vec3(.40,.56,.83)*(.142+.31*h)*daylight`}*(.12+.88*exp(-.5*above));
        ambient+=.12*direct*max(0.,mu)+vec3(.0014,.0019,.0034)${elevated('air')?`*uAirBase.y`:``};
        // The cirrus is ice: its first scattering throws the halos (halo.js),
        // as bright as the sun's column to it lets them be.
        float ice=smoothstep(.92,1.05,h);
        // A flash in the storm lights the cloud round its channel (bolt.js).
        source+=dC*(direct*(lit+ice*exp(-tau)*airHalo(muView))+ambient+.25*airBolt(p,H));
        extinction+=dC;
      }
      // Fog on the ground (fog.js): the step's share of the layer in closed
      // form between its two ends, so a layer thinner than the step is never
      // missed; its banks at the sample. Lit by the sun through the fog above
      // and whatever cloud stands that way (the gaps are shafts), by what a
      // deep layer passes on, and by the sky.
      if(uFog.x>0.) {
        // Heights over the layer's base, in depths; the ground may lie under the datum.
        float za=((length(tangent+rd*from)-1.)/H-uFog.y)*uFog.z;
        float zb=((length(tangent+rd*nextT)-1.)/H-uFog.y)*uFog.z;
        if(min(za,zb)<6.) {
          float bank=fogBank(p,dt*H*uRadius);
          float dF=uFog.x*bank*fogMean(za,zb);
          if(dF>.0001) {
            float z=((r-1.)/H-uFog.y)*uFog.z,slant=1./max(mu,.08);
            // The fog's optical depth over the point, and from the ground up
            // (the ground at the base, or at the point where it lies below).
            float column=uFog.x*bank/uFog.z,over=column*(z<0.?1.-z:exp(-z)),total=column*max(1.,1.-z);
            // The sun at the fog's top: through whatever cloud stands that
            // way, so the gaps between clouds are shafts in it.
            float cloud=${elevated('air')?`cloudOver>=0.?cloudOver:`:``}airCloudOver(p,h,mu,footprint,sunDir,H);
            vec3 sun=direct*exp(-cloud)*step(0.,mu);
            vec3 sky=${elevated('air')?`airSkyLight(mu)`:`vec3(.40,.56,.83)*.3*daylight`};
            // Once: the droplets' phase, its forward peak (g squared of it)
            // the glow round a sun seen through the fog, and the sun's beam
            // delta-scaled as the two-stream takes it. More than once:
            // fogDiffuse, over ground as white as its snow.
            float albedo=mix(${glf(FOG.ground[0])},${glf(FOG.ground[1])},clamp(uRegion.x,0.,1.));
            vec2 many=fogDiffuse(total,over,mu,albedo);
            float phase=${glf(1-FOG.g*FOG.g)}*airPhase(muView,${glf(FOG.g/(1+FOG.g))})+${glf(FOG.g*FOG.g)}*airPhase(muView,${glf(FOG.peak)});
            // In deep cold the fog is ice (halo.js): its tumbling crystals
            // throw the rings, its level plates the sundogs and the pillar.
            vec3 crystal=vec3(0.);
            if(uFogIce.x+uFogIce.y>0.) {
              crystal=uFogIce.x*airHalo(muView);
              if(uFogIce.y>0.) crystal+=uFogIce.y*airPlates(p/r,rd,sunDir);
            }
            source+=dF*(sun*(exp(-${glf(1-FOG.g*FOG.g)}*over*slant)*(phase+crystal)+.5*many.x)+.5*sky*many.y);
            extinction+=dF;
          }
        }
      }
      // What falls under the cloud (precip.js): rain and snow are a medium
      // too, lit by what reaches them. The cloud they fall from is read
      // once overhead and once along the sun, so a shower is grey in its
      // cloud's shade and bright where the sun gets under it.
      vec3 fall=precipAt(p,h,footprint);
      float dP=fall.x+fall.y;
      if(dP>.0001) {
        float snow=fall.y/dP,wide=max(4.*footprint,.00008),lift=max(0.,fall.z+.14-h),slant=1./max(mu,.1);
        float over=.3*cloudBody(airDensity(p*(1.+H*lift/r),h+lift,wide,false));
        float shade=mu>.02?.3*slant*cloudBody(airDensity(p+sunDir*(H*lift*slant),h+lift,wide,false)):60.;
        // Drops throw light forward, flakes every way.
        float phase=mix(airPhase(muView,.72),airPhase(muView,-.2),.12+.5*snow);
        vec3 sky=${elevated('air')?`airSkyLight(mu)`:`vec3(.40,.56,.83)*.3*daylight`};
        source+=dP*(direct*(exp(-shade)*phase+.25*max(0.,mu)*cloudStreams(shade,0.).y)+.25*sky/(1.+cloudBeta*over)+.25*airBolt(p,H));
        extinction+=dP;
      }
    }
`:`if(uCloud>0. && i>=nFront && i<nFront+nBody) {
      // Band-limit both across the pixel and along the integration segment.
      // A grazing ray can cover tens of kilometres between adjacent samples.
      float footprint=max(dt*H*.18,(t+center)*max(uPx,.0004));
      float dC=8.05*airDensity(p,h,footprint,uQuality>.28);
      if(dC>.0001) {
        // Estimate the solar column through adjacent lobes. Dense towers
        // receive more diffuse skylight near their sunlit tops.
        float stepH=.118+.081*min(1.,h);
        float shadow=.061*dC;
        if(mu>-.095) {
          shadow+=2.14*airDensity(p+sunDir*(H*stepH),h+mu*stepH,footprint,false);
          if(uQuality>.4) shadow+=3.65*airDensity(p+sunDir*(H*.493),h+mu*.493,footprint,false);
        }
        vec3 ambient=vec3(.40,.56,.83)*(.142+.31*h)*${elevated('air')?`dot(airHour(mu),vec3(.3333))`:`daylight`}+vec3(.0014,.0019,.0034)${elevated('air')?`*uAirBase.y`:``};
        // Broad, weak multiple-scattering tail in the dense regions and
        // brighter narrow forward scattering through the thinner edges.
        float diffuse=.112+.287*exp(-.265*shadow)+.88*exp(-1.25*shadow);
        vec3 light=direct*(phaseC*diffuse*(.48+.7*max(0.,mu)))+ambient;
        source+=dC*light;
        extinction+=dC;
      }
    }`}
    vec3 atten=exp(-extinction*dt);
    result+=trans*(1.-atten)*source/max(extinction,vec3(1.e-7));
    trans*=atten;
    if(max(trans.r,max(trans.g,trans.b))<.002) break;
  }
  vec3 hdr=result*uTint+trans*base;${elevated('clouds')?`
  airThrough=trans;`:``}
  // Wind-blown droplets and ice crystals add a low-altitude extinction
  // layer. Use the ray's physical length so nearby objects retain contrast.
  if(uRegion.z+.3*uRegion.y>0.${elevated('air')?`&&false`:``}) {
   float km=min(32.,max(0.,end-start)*uRadius);
   float haze=1.-exp(-km*(.285*uRegion.z+.095*uRegion.y));
   float day=${elevated('air')?`dot(airHour(dot(normalize(ro),sunDir)),vec3(.3333))`:`smoothstep(-.18,.25,dot(normalize(ro),sunDir))`};
   vec3 diffuse=mix(vec3(.36,.44,.52),vec3(.64,.77,.92),uRegion.x);
   diffuse=mix(diffuse,vec3(.43,.51,.44),uRegion.y*.73);
   hdr=mix(hdr,diffuse*(day*.50+.0012)*uTint,min(.87,haze));${elevated('clouds')?`
   airThrough*=1.-min(.87,haze);`:``}
  }
  if(uDesert>0.${elevated('air')?`&&false`:``}){
    float km=min(16.,max(0.,end-start)*uRadius);
    float sunlit=${elevated('air')?`dot(airHour(dot(normalize(ro),sunDir)),vec3(.3333))`:`smoothstep(-.1,.31,dot(normalize(ro),sunDir))`};
    float dust=.48*(1.-exp(-km*(.084+.07*uWeather.y)))*uDesert;
    hdr=mix(hdr,vec3(.73,.48,.28)*sunlit*uTint,dust);${elevated('clouds')?`
    airThrough*=1.-dust;`:``}
  }
  return hdr;
}
`;
