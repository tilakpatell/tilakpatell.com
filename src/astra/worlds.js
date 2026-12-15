// The orbital solution and bulk energy budget live in generate.js. This
// lower-cost model predicts possible visible atmospheres, not measured
// abundances, resolved spectra or a 3D general circulation simulation.
import {elevated} from './elevate.js'
const {min,max,sqrt,cbrt}=Math
const sat=x=>min(1,max(0,x))
const ramp=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t)}
function blend(a,b,t){
  const channel=i=>Math.round(((a>>i)&255)*(1-t)+((b>>i)&255)*t)<<i
  return channel(16)|channel(8)|channel(0)
}

// Approximate clear-column to uniform-temperature transition. The pressure
// and temperature exponents are those of Koll (2022), equation 9, with an
// illustrative grey IR optical depth and order-one heat-engine constant.
// https://arxiv.org/abs/1907.13145
export function transport(pressure,eq,opticalDepth){
  const x=cbrt(opticalDepth*pressure**2*(600/eq)**4)
  return x/(1+x)
}

// Cloud regimes follow broad condensation ranges. The palette endpoints
// are artistic, not the output of a chemical equilibrium solver.
// https://arxiv.org/abs/astro-ph/9910504
// https://science.nasa.gov/solar-system/why-uranus-and-neptune-are-different-colors/
function giantDeck(o,dust){
  const T=o.temp
  if(T<165){
    if(o.k===4&&T<130){
      // Methane snow removes haze particles. Use the share of the outgoing
      // flux supplied by internal heat as a proxy for vertical mixing.
      const mixing=ramp(.16,.58,(o.internalHeat/T)**4)
      return ['Methane absorption','Methane ice',0x2f74b1,0xb2ded7,
        .16+.73*dust*(1-.8*mixing),.11+.11*mixing]
    }
    return ['Cold ammonia belts','Ammonia ice',0xb88965,0xe9d4b6,.19+.34*dust,.22]
  }
  if(T<350)return ['Water cloud deck','Water ice and droplets',0x80a5c2,0xdee7e9,.26+.25*dust,.46]
  if(T<850)return ['Clear upper gas','Deep clouds only',0x24488b,0x558aab,.025+.1*dust,0]
  if(T<1350)return ['Alkali absorption','Deep silicates',0x413c56,0x9f7865,.065+.15*dust,.05]
  if(T<2050)return ['Mineral cloud deck','Silicates and iron',0x9f756c,0xe3b49d,.21+.34*dust,.32]
  return ['Thermal dissociation','Hot clear gas',0x5c3549,0xad6246,.022+.045*dust,0]
}

export function characterizeWorld(o,rng,home=false){
  const {pressure:p,temp:T,eq,k,g,star}=o
  const giant=k===3||k===4
  const stellarLock=o.locked&&!o.primary
  const column=p*9.80665/(g*1.01325) // hydrostatic gas mass / reference Earth column
  const dust=rng(),redox=rng(),minerals=rng()
  const dark=1-ramp(.095,.26,o.albedo)
  const capture=ramp(.001,.23,column)
  const active=ramp(.006,.7,o.tidalHeating)
  let regime,condensate='None',haze=0,cloud=0,mass=42
  let scattering=[.052,.122,.296],aerosol=[.088,.087,.080]
  if(giant){
    const deck=giantDeck(o,dust)
    regime=deck[0];condensate=deck[1];haze=deck[4];cloud=deck[5]
    const pigment=k===4&&T<130?haze:dust
    o.tint=blend(deck[2],deck[3],.77*pigment+.23*ramp(.24,.53,o.albedo))
    o.composition=T>2050?'Hydrogen, helium, atomic hydrogen':
      T>1000?'Hydrogen, helium, carbon monoxide':'Hydrogen, helium, methane'
    o.chemistry=condensate
    mass=T>2050?1.65:o.k===4?2.55+.75*redox:2.3
    scattering=[.036,.081,.182]
    if(k===4&&T<130)aerosol=[.044,.103,.152]
  }else if(k===5){
    regime='Dense greenhouse';condensate='Sulfuric acid droplets'
    o.tint=blend(0xcc9860,0xffe4b4,dust)
    mass=43.5;haze=.78+.21*dust;cloud=.46+.21*minerals
    aerosol=[.22,.15,.071];scattering=[.095,.098,.067]
  }else if(k===1){
    // Oxygenation is an assumed history. It is not inferred from the
    // presence of an ocean, and some generated seas have no oxygen.
    const oxygen=home||star.age>1.7&&redox>.33
    if(!oxygen)o.composition='Nitrogen, carbon dioxide, water vapor'
    regime=stellarLock?'Substellar convection':T<270?'Glacial ocean':T>306?'Warm ocean':'Maritime'
    condensate='Water and ice'
    mass=oxygen?29:30+7*dust
    haze=home?.15:.056+.18*dust+.14*ramp(297,345,T)
    cloud=home?o.cloud:min(.78,max(.24,o.cloud+.15*(o.ocean-.65)+.10*ramp(288,327,T)-.14*ramp(281,249,T)))
  }else if(k===6){
    const methane=T>=65&&T<127&&o.air>0&&redox>.27
    const salts=active>.19||minerals>.63
    const frost=T<57
    regime=frost?'Volatile frost':methane?'Hydrocarbon haze':salts?'Fractured salty ice':'Water ice shell'
    o.chemistry=frost?'Nitrogen and methane frost':salts?'Water ice, hydrated salts':'Water ice, silicates'
    o.tint=frost?blend(0xbf9481,0xe7edf1,minerals):
      salts?blend(0xb88568,0xf1e3ce,minerals):blend(0x78b4ce,0xd9eef5,minerals)
    if(p){
      o.composition=methane||frost?'Nitrogen, methane':T>183?'Nitrogen, carbon dioxide':'Nitrogen'
      mass=methane?27:T>183?31:28
      if(methane){
        condensate='Methane';haze=(.58+.4*dust)*ramp(.003,.049,column)
        cloud=.16+.22*capture
        aerosol=[.4,.17,.032];scattering=[.047,.075,.117]
      }else if(o.air){
        if(T>193){condensate='Water ice';cloud=.16+.34*capture}
        else if(T<62){condensate='Nitrogen frost';cloud=.12+.12*capture}
        haze=(.06+.24*dust)*capture
      }
    }
  }else if(k===2){
    const lava=eq>1100
    const volcanic=!lava&&o.tidalHeating>.4
    const oxide=redox>.41
    regime=lava?'Molten crust':volcanic?'Tidal volcanism':!o.air?'Exposed silicates':
      oxide?'Iron oxide dust':'Basaltic plains'
    o.tint=lava?blend(0x715040,0x946655,redox):volcanic?blend(0xc69352,0xffe48a,minerals):
      oxide?blend(0xa65535,0xe0a36d,minerals):blend(0x6d6770,0xc6b39a,minerals)
    o.chemistry=lava?'Silicate melt':volcanic?'Sulfur, basalt':oxide?'Iron oxides, silicates':'Basalt, silicates'
    if(o.air){
      if(lava||volcanic){
        o.composition='Carbon dioxide, sulfur dioxide';mass=46
        haze=(.12+.26*dust)*capture
        aerosol=[.23,.128,.073]
      }else{
        mass=37+6*minerals
        haze=(.33+.48*dust)*ramp(.0005,.018,column)
        aerosol=oxide?[.22,.097,.041]:[.152,.124,.103]
      }
      scattering=[.043,.086,.175]
    }
  }else{
    const iron=o.density>6.4
    regime=iron?'Metal-rich regolith':dark>.5?'Basaltic regolith':'Silicate highlands'
    o.chemistry=iron?'Iron, silicates':dark>.5?'Basalt, silicates':'Feldspar, silicates'
    o.tint=blend(iron?0xc0a490:0xe3d4c0,iron?0x786258:0x635f62,.81*dark+.19*minerals)
  }
  if(!o.air){cloud=0;haze=0;condensate='None'}
  // Pressure in bar and molar mass in g/mol. Drag uses density in kg/m³
  // and scale height in km. Thin, invisible gases retain physical metadata.
  o.scaleHeight=p?8.314*T/(mass*g):0
  o.atmosphericDensity=p*100*mass/(8.314*T)
  if(!home&&o.air){
    o.air=min(giant?.022:.045,max(.003,10*o.scaleHeight/o.r))
    // Effective RGB optical depths. Blend a molecular column and a
    // pigment-dependent aerosol component. Saturate very opaque columns
    // for the single scattering renderer, which omits multiple scattering.
    // Elevation 'air' has the multiple-scattering table, so the column
    // keeps growing to twelve Earth columns before it saturates, and the
    // pigment absorbs the colours it does not scatter.
    const tau=elevated('air')?12*column/(11+column):1.65*column/(.65+column)
    o.ray=scattering.map((c,i)=>c*tau*(1-.78*haze)+aerosol[i]*haze)
    if(elevated('air'))o.absorb=aerosol.map(c=>haze*(max(...aerosol)-c))
  }
  if(!o.air)o.ray=[0,0,0]
  o.cloud=cloud
  const opacity=(k===1?1.22:k===5?2.55:k===6?.23:.82)*column
  const redistribution=giant?.85:transport(p,o.eq,opacity)
  const jet=home?1:.5+.95*sat(.37*sqrt(T/320)+.16*sqrt(1/o.spin)+.17*stellarLock+.29*dust-.15*haze)
  // A small fraction of the flux is stored in shallow regolith through
  // the night. Synchronous moons still move around their star each day.
  const storage=stellarLock?0:min(.38,(k===6?.195:.087)/sqrt(o.spin))
  o.world={regime,condensate,haze,column,jet,stellarLock,redistribution,storage,molarMass:mass}
}

// The incidence cosine is clamped at the terminator. 4*max(0,mu) has
// spherical mean one, so interpolation preserves the absorbed energy.
// Surface heating varies with the *current* orbit while geology stays fixed.
export function radiativeTemperature(o,mu,annual=false){
  const {redistribution,storage}=o.world
  const transported=redistribution+(1-redistribution)*storage
  const a=(o.primary||o).axis*149597870.7
  const radius=annual?a:o.localPos?.length()||a
  const flux=(a/radius)**2*(transported+4*(1-transported)*max(0,mu))
  return (o.eq**4*flux+o.internalHeat**4)**.25+o.greenhouse
}
