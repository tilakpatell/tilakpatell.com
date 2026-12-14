// Projects station: hangar bay 01, the promenade, four project bays and the observation deck.
import { BAYS, WALK, buildSky, buildHangar, buildPromenade, buildBay, buildDeck } from '../world.js';
import { exGameBoy, exOpenSource, exGPU, exDevspace, exDeck } from '../exhibits.js';
import { buildExterior } from '../exterior.js';
import { dressPromenade, dressBays, dressDeck } from '../dress.js';
import { buildHangarControls, buildMarkers } from '../interact.js';
import { STOPS, ROLES, PROFILE, DECK_C, rolePos } from '../data.js';

const tick = () => new Promise(r => setTimeout(r, 0));
export default {
  id: 'projects', name: 'Projects', title: 'Tilak Patel orbital station', code: 'Orbital station TP-01',
  STOPS, ROLES, PROFILE, walk: WALK, hub: 'hangar',
  preload: [
    ['Rolling steel: generating surface textures', ['deck']], ['Painting wall panels', ['wall', 'hull']], ['Brushing metal', ['brushed', 'paint', 'gloss']],
    ['Laying floor tiles', ['panel', 'grate', 'hazard', 'crate', 'micro', 'fabric']], ['Rolling hull plate', ['plating', 'solar', 'foil']],
    ['Laying terrazzo and fluting the promenade', ['fluted', 'terrazzo', 'ceil']], ['Etching the circuit-board floor', ['pcb', 'molded']],
    ['Cutting walnut slats and oak boards', ['slats', 'planks']], ['Fitting the data hall', ['raised', 'mesh']],
    ['Pressing studded rubber and felt', ['stud', 'hexfelt']], ['Polishing stone and laying carbon', ['stone', 'carbon']],
  ],
  zones(Zone) {
    const Z = {};
    Z.hangar = new Zone('hangar', [-22, 0, -30], [22, 16, 30], [0, 7, 8], { exposure: 1.0 });
    Z.prom = new Zone('prom', [23, 0, 8], [74, 5, 16], [48, 2.6, 12], { exposure: 1.0 });
    for (const k of Object.keys(BAYS)) { const B = BAYS[k], z0 = B.front ? -6 : 16.6, z1 = B.front ? 7.4 : 30; Z[k] = new Zone(k, [B.cx - 8, 0, z0], [B.cx + 8, 6.5, z1], [B.cx, 3.2, (z0 + z1) / 2 + (B.front ? 2 : -2)], { exposure: B.front ? 1.0 : 1.12 }); }
    Z.deck = new Zone('deck', [74, 0, -2], [100, 8, 26], [87, 4, 12], { exposure: 1.1 });
    Z.ext = new Zone('ext', [-600, -600, -600], [600, 600, 600], [0, 70, -110], { exposure: .8, envIntensity: 2.4 }); Z.ext.contains = () => false;
    Z.bayB.sunDyn = true; Z.deck.sunDyn = true;
    return Z;
  },
  zoneOrder: ['bayA', 'bayB', 'bayC', 'bayD', 'deck', 'hangar', 'prom'],
  sun: { center: [39, 8, -3], bounds: [[-58, 103], [-8, 35], [-40, 33]] },
  orbit: { tgt: [34, 5, 0], az: -.62, el: .26, r: 125, min: 62, max: 280, ell: [86, 46, 52] },
  outside: p => p.z < -37.5 || p.y > 18 || p.x < -25 || p.x > 102 || p.z > 33,
  door: [[11, 4.2, -9], [0, 5, -25], [0, 6, -46]],
  farZones: ['bayA', 'bayB', 'deck', 'hangar'],
  roleStop(r, ZVIA) {
    const [x, z] = rolePos(r), dx = DECK_C[0] - x, dz = DECK_C[1] - z, l = Math.hypot(dx, dz);
    return { id: r.id, zone: 'deck', parent: 'deck', role: r, p: [x + dx / l * 3.5, 1.75, z + dz / l * 3.5], look: [x - dx / l * .3, 1.95, z - dz / l * .3], via: ZVIA.deck };
  },
  async build(ctx, step) {
    const Z = ctx.zones;
    await step(.38, 'Assembling the hangar');
    buildSky(ctx); buildHangar(ctx); await step(.42, 'Building the promenade and bays');
    buildPromenade(ctx); for (const k of Object.keys(BAYS)) buildBay(ctx, k); buildDeck(ctx); await tick(); buildExterior(ctx);
    dressPromenade(ctx); dressBays(ctx); dressDeck(ctx);
    await step(.5, 'Installing exhibits');
    exGameBoy(ctx); exOpenSource(ctx); await tick(); exGPU(ctx); exDevspace(ctx); await tick(); exDeck(ctx);
    await step(.58, 'Towing the interceptor onto pad 01');
    await ctx.loadShip().catch(e => console.warn('ship model unavailable', e));
    buildHangarControls(ctx); buildMarkers(ctx);
    Z.ext.rig = { spots: [Z.hangar.rig.spots[0], Z.bayA.rig.spots[0], Z.bayB.rig.spots[0], Z.deck.rig.spots[0]], points: [Z.deck.rig.points[1], Z.bayA.rig.points[1], Z.bayB.rig.points[1], Z.deck.rig.points[2]] };
  },
};
