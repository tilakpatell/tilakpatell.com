// The ground's six layers, weighted by what the land is at a point: the splat of the new planet engine's
// ground material (src/astra/surface/, the ground layers lane's; the interface is on #3001, 7774924042).
//
//   bedrock   bare where loose cover cannot rest: past the angle of repose, sooner on a crest
//             (groundfields.js's rockShare); its strata are cliffbands.js's
//   scree     talus at the foot of steep ground: on slopes near repose, in their hollows, not on crests
//   sediment  gravel and silt along the flow paths, on gentle ground only
//   cover     the biome's ground layer (litter, turf, moss), by its plant cover and the moisture
//   soil      what is left: bare soil or regolith
//   snow      above the snowline (by latitude), and wherever the ground clock's pack lies (groundstate.js),
//             spread by shape and sun (snowlie.js); it buries the rest
//
// Every rule is a clamp or a smoothstep of the point's own numbers, so the weights are deterministic from the
// world's seed and fields and the same on the CPU and in the shader (gsSplat, below).
import { REPOSE, CREST_SHED, SNOW_SLIDE, SNOW_DRIFT, rockShare, groundFieldsGLSL } from '../groundfields.js';
import { snowLies, snowLieGLSL } from '../snowlie.js';

export const LAYERS = Object.freeze(['bedrock', 'scree', 'soil', 'sediment', 'cover', 'snow']);
export const SPLAT = Object.freeze({
  scree: [0.25, 0.5], // slopes (rise over run) on which talus collects, rising to full near repose
  talus: 0.5, //        a hollow holds it fully, a crest of this much sheds it
  flow: [0.3, 0.7], //  drained area (log, 0..1) over which a flow path lays sediment
  wash: [0.12, 0.3], // slopes over which sediment no longer stays
  moist: [0.1, 0.5], // moisture over which the biome's cover comes in
  snowline: 5000, //    metres: the snowline at the equator
  snowPow: 2.2, //      how it falls toward the poles (cos(latitude) to this power)
  snowBand: 400, //     metres either side of the line over which snow comes in
  snowJitter: 300, //   metres the noise moves the line by
});

const sat = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// The snowline's height at a latitude (radians), metres over the datum: about 5 km in the tropics, at sea
// level past about 70 degrees, as on Earth's mountains.
export const snowlineAt = (lat) => SPLAT.snowline * Math.cos(Math.min(Math.PI / 2, Math.abs(lat))) ** SPLAT.snowPow - SPLAT.snowJitter;

export function splatOf(p) {
  const rock = rockShare(p.steep, p.crest);
  const scree = (1 - rock) * smooth(SPLAT.scree[0], SPLAT.scree[1], p.steep) * sat(SPLAT.talus - p.crest);
  const loose = (1 - rock) * (1 - smooth(SPLAT.scree[0], SPLAT.scree[1], p.steep) * sat(SPLAT.talus - p.crest));
  const sediment = loose * smooth(SPLAT.flow[0], SPLAT.flow[1], p.flow) * (1 - smooth(SPLAT.wash[0], SPLAT.wash[1], p.steep));
  const rest = loose - sediment;
  const cover = rest * sat(p.plants) * smooth(SPLAT.moist[0], SPLAT.moist[1], p.moisture);
  const soil = rest - cover;
  const line = snowlineAt(p.lat);
  const climate = smooth(line - SPLAT.snowBand, line + SPLAT.snowBand, p.height + SPLAT.snowJitter * 2 * (p.noise - 0.5));
  const snow = snowLies(Math.max(p.pack, climate), p.steep, p.crest, p.sunward, p.noise);
  const k = 1 - snow;
  return [rock * k, scree * k, soil * k, sediment * k, cover * k, snow];
}

const f = (x) => { const t = String(x); return /[.e]/.test(t) ? t : `${t}.`; };
// groundfields.js's rules without its relief sampler (the engine has no relief march), then snowlie's.
const rules = groundFieldsGLSL.slice(groundFieldsGLSL.indexOf('float trCrest'));
export const splatGLSL = /* glsl */ `
${rules}${snowLieGLSL}
float gsSnowline(float lat){return ${f(SPLAT.snowline)}*pow(cos(min(1.5707963,abs(lat))),${f(SPLAT.snowPow)})-${f(SPLAT.snowJitter)};}
// The six weights (bedrock, scree, soil, sediment, cover, snow) at a point; see splat.js.
void gsSplat(float steep,float crest,float flow,float moisture,float height,float lat,float sunward,float pack,float noise,float plants,out float w[6]){
  float rock=trRockShare(steep,crest);
  float talus=smoothstep(${f(SPLAT.scree[0])},${f(SPLAT.scree[1])},steep)*clamp(${f(SPLAT.talus)}-crest,0.,1.);
  float scree=(1.-rock)*talus,loose=(1.-rock)*(1.-talus);
  float sediment=loose*smoothstep(${f(SPLAT.flow[0])},${f(SPLAT.flow[1])},flow)*(1.-smoothstep(${f(SPLAT.wash[0])},${f(SPLAT.wash[1])},steep));
  float rest=loose-sediment;
  float cover=rest*clamp(plants,0.,1.)*smoothstep(${f(SPLAT.moist[0])},${f(SPLAT.moist[1])},moisture);
  float line=gsSnowline(lat);
  float climate=smoothstep(line-${f(SPLAT.snowBand)},line+${f(SPLAT.snowBand)},height+${f(SPLAT.snowJitter)}*2.*(noise-.5));
  float snow=slSnowLies(max(pack,climate),steep,crest,sunward,noise);
  float k=1.-snow;
  w[0]=rock*k;w[1]=scree*k;w[2]=(rest-cover)*k;w[3]=sediment*k;w[4]=cover*k;w[5]=snow;
}
`;
// (the constants groundfields.js keeps, which the rules above read through it)
export const SPLAT_READS = Object.freeze({ REPOSE, CREST_SHED, SNOW_SLIDE, SNOW_DRIFT });
