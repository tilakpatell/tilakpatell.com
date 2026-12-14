// A place's climate for the woodland's rule (./woodlandRules.js), read off
// the planet's own sphere through the chart the flight flies: the biome that
// weighs most there, by its id, and how warm and how wet it is, 0 to 1. The
// terrain worker reads the same field, so a tree's species agrees with the
// ground it was planted on. Null for a world with no sphere of its own.
import { chartOf } from '../../../lib/land/flight/sphere';
import { sphereField } from '../../../lib/land/flight/sphereField';

export function climateOf(spec) {
  if (!spec?.round || !spec.biomes?.length) return null;
  let field, chart;
  try {
    field = sphereField(spec);
    chart = chartOf(spec.round.at, spec.round.radius);
  } catch {
    return null;
  }
  return (x, z) => {
    const dir = chart.toDir(x, z);
    const [warm, moist] = field.climateAt(dir);
    return { biome: spec.biomes[field.biomeAt(dir)]?.id ?? null, warm, moist };
  };
}
