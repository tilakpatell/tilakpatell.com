// Texture registry: every procedural map by name, painted the first time something asks for it.
// A station lists the names it wants up front (so the loader can show progress); anything else is made on demand.
import * as TX from './tex.js';
import * as TX2 from './tex2.js';

const REG = {
  deck: (S, Q) => TX.texDeck(Q.deck), wall: S => TX.texWall(S), hull: S => TX.texHull(S / 2), brushed: S => TX.texBrushed(S / 2),
  paint: S => TX.texPaint(S / 2), gloss: S => TX.texGloss(S), panel: S => TX.texPanel(S), grate: S => TX.texGrate(S / 2),
  hazard: S => TX.texHazard(S / 2), crate: S => TX.texCrate(S / 2), micro: S => TX.texMicro(S / 2), fabric: () => TX.texFabric(256),
  plating: S => TX.texPlating(S), solar: S => TX.texSolar(S / 2), foil: S => TX.texFoil(S / 2),
  detail: () => TX2.texDetail(512), fluted: S => TX2.texFluted(S), terrazzo: S => TX2.texTerrazzo(S), ceil: S => TX2.texCeil(S / 2),
  pcb: S => TX2.texPCB(S), molded: S => TX2.texMolded(S), slats: S => TX2.texSlats(S), planks: S => TX2.texPlanks(S),
  raised: S => TX2.texRaised(S), mesh: S => TX2.texMesh(S), stud: S => TX2.texStud(S), hexfelt: S => TX2.texHexFelt(S),
  stone: S => TX2.texStone(S), carbon: S => TX2.texCarbon(S),
};
/** Add painters (a station's own surfaces). fn(S, Q) returns { map, normalMap, orm }. */
export function register(defs) { Object.assign(REG, defs); }
export function lazyTextures(S, Q) {
  return new Proxy({}, { get(t, k) { if (typeof k !== 'string') return undefined; if (!(k in t)) { const f = REG[k]; if (!f) throw new Error('no texture named ' + k); t[k] = f(S, Q); } return t[k]; } });
}
