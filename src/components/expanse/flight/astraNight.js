// Local sky frame of a generated landing. The map owns the catalogue and
// observer-dependent Galactic bearing. The landing owns the local tangent
// and the rotation taking the planet's substellar point to its actual star.
import { Matrix3, Matrix4, Quaternion, Vector3, Vector4 } from 'three';
import { canSurvey, createSurvey, surveyGain, vantageAt } from '../../universe/shared/sky';
import { frameAt } from '../../../lib/land/flight/sphere';
import { orbitAt } from '../gen/orbits';
import { noonOf } from './skyLook';
import { touchScreen } from './water';
import { starPlate } from './starPlate';
import { loadTexture } from '../../../lib/three/textures';

const Y = new Vector3(0,1,0);

export function nightChart(spec, source) {
  if (!spec?.astra || !source?.row) return null;
  const { system, row } = source;
  const position = row.centre ? orbitAt(row,0) : row.at;
  if (!position?.every(Number.isFinite)) return null;
  const site = vantageAt(position);
  const spot = spec.round?.at || [0,1,0];
  const { up,east,north } = frameAt(spot);
  const base = new Matrix4().makeBasis(new Vector3(...east),new Vector3(...up),new Vector3(...north).negate());
  const planet = new Quaternion().setFromRotationMatrix(base);
  const toSun = system?.at && new Vector3(...system.at).sub(new Vector3(...position));
  if (toSun?.lengthSq()>0) {
    const alignment = new Quaternion().setFromUnitVectors(new Vector3(...noonOf(spec)),toSun.normalize());
    planet.premultiply(alignment);
  }
  const disc = new Quaternion().setFromUnitVectors(new Vector3(...site.axis),Y);
  const core = new Vector3(...site.core).applyQuaternion(disc);
  planet.premultiply(disc);
  const eye = new Matrix3();
  const turn = new Quaternion(), axis = new Vector3(), full = new Quaternion();
  const radius = spec.round?.radius || 0;
  let x = NaN, z = NaN;
  // Parallel transport the tangent frame along the chart geodesic. Unlike
  // recomputing east from latitude every frame, this stays smooth at a pole.
  function update(u,v) {
    if (x===u && z===v) return;
    x=u; z=v;
    const r = Math.hypot(x,z);
    if (radius && r>.001) turn.setFromAxisAngle(axis.set(z/r,0,-x/r),r/radius);
    else turn.identity();
    full.copy(planet).multiply(turn);
    eye.setFromMatrix4(base.makeRotationFromQuaternion(full));
  }
  update(0,0);
  // Retain the orbit's band radii and seeded gap placement. A landed
  // moon's row is its host, so only use this for a planet with rings.
  const ring = row.ringBand && row.radius > 0
    ? new Vector4(row.ringBand.inner / row.radius, row.ringBand.outer / row.radius,
      Number(BigInt.asUintN(20, BigInt(row.seed ?? 0))) / 1048576, 0)
    : new Vector4(1.45, 2.3, 0, 0);
  return { eye, site, core, ring, update };
}

export function nightLayers(chart, renderer, tier, visible, rings = false) {
  if (!chart) return null;
  const { eye, site, core } = chart;
  const detail = (visible || rings) && canSurvey(renderer, touchScreen(), tier);
  const use = visible && surveyGain(site)>0 && detail;
  const ringAtlas = rings && detail && renderer.capabilities.maxTextureSize >= 8192 && typeof document !== 'undefined' ? { value: null } : null;
  let asked = false, gone = false;
  const survey = use && typeof document!=='undefined' ? createSurvey(renderer, tier) : null;
  const catalog = survey && typeof Worker === 'function' ? starPlate(site, tier) : null;
  // The star field, unlike a local weather seed, is common to nearby
  // worlds. Distant systems see a different path through the disc.
  const stars = new Vector4(...site.drift.map((c) => c%1024),site.band);
  const uniforms = {
    ...(rings && { asRing: { value: chart.ring } }),
    ...(ringAtlas && { asRingAtlas: ringAtlas }),
    asDisc: { value: eye },
    asCore: { value: core },
    asDrift: { value: stars },
    asOld: { value: new Vector3(...site.old) },
    asYoung: { value: new Vector3(...site.young) },
    ...survey?.uniforms,
    ...catalog?.uniforms,
  };
  return {
    uniforms,
    defines: { AS_CHART:1, ...(survey ? { SKY_SURVEY:1 } : {}), ...(catalog ? { AS_CATALOGUE:1 } : {}), ...(ringAtlas && { AS_RING_ATLAS:1 }) },
    tick(x,z) {
      if (gone) return;
      if (ringAtlas && !asked) {
        asked = true;
        // The orbit and the landing share the cached, mipmapped texture.
        loadTexture('/astra/sky/ring-bands.webp', { color: true, wrap: false, aniso: 4 }).then((texture) => {
          if (gone || !texture) return;
          ringAtlas.value = texture;
          chart.ring.w = 1;
        }).catch(() => {});
      }
      chart.update(x,z);
      survey?.update(site);
      catalog?.tick();
    },
    dispose() {
      gone = true;
      if (ringAtlas) {
        ringAtlas.value = null;
        chart.ring.w = 0;
      }
      survey?.dispose();
      catalog?.dispose();
    },
  };
}
