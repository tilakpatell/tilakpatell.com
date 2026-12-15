// The galaxy's face for a crew kind's repainted maps (../surface/crewPaint.js:
// Darth Vader's, 8,192 at Ultra and 4,096 at High), for a world that draws
// the same body off the galaxy's worlds (the universe map's people on foot
// and aboard: universe/footFigures.js), so there is one Vader, painted, and
// not a second look of him. A kind with no paint is left as its loader made
// it: this dresses nobody else.
//
//   paintedKind(url) → the kind a 2017 crew file is, where that kind has paint; else null
//   wearPaint(model, url) → that kind, its paint laid on the first frame it is drawn (crewSurface.js's watchCrew:
//     a cut swapped in later is painted as it lands); null, and nothing done, for any other file

import { PAINT } from '../surface/crewPaint';
import { watchCrew } from '../surface/crewSurface';

export function paintedKind(url) {
  const m = /\/bf2017\/crew\/([\w-]+?)(?:\.lod1|\.ultra)?\.glb$/.exec(url ?? '');
  return m && Object.hasOwn(PAINT, m[1]) ? m[1] : null;
}

export function wearPaint(model, url, { watch = watchCrew } = {}) {
  const kind = paintedKind(url);
  if (kind && model) watch(model, kind);
  return kind;
}
