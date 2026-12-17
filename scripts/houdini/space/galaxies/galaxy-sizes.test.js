// Prints the baked galaxies' size table (run with vitest so the site's modules resolve as the game's do):
//   npx vitest run scripts/houdini/space/galaxies/galaxy-sizes.test.js
// and checks the rows hold together: every made galaxy on the one law, larger than today's, inside its cell.
import { describe, expect, it } from 'vitest';
import { SECTOR } from '../../../../src/lib/space/address.js';
import { GALAXY_CELL } from '../../../../src/lib/space/galaxies.js';
import { betweenSystems, neighbourSpacing } from '../../../../src/components/universe/sizes.js';
import { CELL_LY, REFERENCE, galaxyRadiusLy, radiusLy, toMap } from '../../../../src/components/universe/sky/bakedGalaxyScale.js';

describe('the baked galaxies’ size table', () => {
  it('puts every type on the one law, bigger than today and inside its cell', () => {
    const rows = [];
    const today = [7 * SECTOR, 15 * SECTOR]; // galaxies.js REACH, sectors
    for (const [type, ref] of Object.entries(REFERENCE)) {
      const r = radiusLy(ref);
      const u = toMap(r);
      rows.push(`| ${type} | ${ref.name} | ${ref.majorArcmin}′ at ${ref.mpc} Mpc (${ref.mly.toFixed(1)} Mly; ${ref.source}) | ${Math.round(r).toLocaleString('en')} ly | ${u.toExponential(3)} | ${(u / today[1]).toFixed(0)} to ${(u / today[0]).toFixed(0)}× today |`);
      expect(u).toBeGreaterThan(today[1]);
      expect(toMap(galaxyRadiusLy(type, 1))).toBeLessThan(toMap(CELL_LY) / 2);
    }
    console.log(`spacing ${neighbourSpacing().toFixed(0)} u between neighbouring systems; ${betweenSystems(1).toFixed(1)} u a light-year`);
    console.log(`cell: ${Math.round(CELL_LY).toLocaleString('en')} ly = ${toMap(CELL_LY).toExponential(3)} u = ${(toMap(CELL_LY) / SECTOR).toFixed(0)} sectors (today ${GALAXY_CELL})`);
    console.log(rows.join('\n'));
  }, 120000); // (it measures the generator's spacing: 20 s on a busy machine)
});
