// Per vent family (volcano.js order). T0 eruption temperature in K (Kilauea
// basalt 1420-1440 K, andesite 1270-1370 K); eta0 melt viscosity in Pa s at
// T0; Q effusion rate in m3/s for a site of scale 1 (Mauna Loa 1984 ran at a
// few hundred); span the longest flow in km a vent's episode can feed.
export const LAVA_FAMILIES=Object.freeze([
 {name:'shield',T0:1425,eta0:150,Q:320,span:46},
 {name:'scoria',T0:1405,eta0:400,Q:22,span:9},
 {name:'fissure',T0:1435,eta0:100,Q:520,span:34},
 {name:'caldera',T0:1395,eta0:700,Q:160,span:24},
 {name:'strato',T0:1310,eta0:2e5,Q:9,span:6}
])
// Crust (lavaflow.js crustSurfaceT, lavashade.js lavaCrustT): conductivity
// of crusted basalt in W/m/K, Hon et al. 1994's growth in m per sqrt(hour),
// and the skin a crack's glass has from the first second, in m.
export const CRUST=Object.freeze({K:1,GROW:.0779,MIN:.002})
