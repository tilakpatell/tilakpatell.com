// Pluto ("Something Ricked This Way Comes"): a flat blue-grey plain under a
// black sky with a ring of rocks across it and two close moons; mushrooms of
// three sizes, mushroom-shaped houses, the king's pyramid palace at the north
// with his podium before it; King Flippy Nips on the steps, Scroopy Noopers
// with his protest sign, and Plutonians gathered to hear the speech. On the
// palace's front hang four banners, each a claim about Pluto: the deal's
// things (../games/deal.js), weighed up and told the king; a claim told and
// the king cheers, and the rally with him.

import { CYL, fitText } from '../interiors/shell';
import { stage } from './stage';
import { surfacePaint } from './surfacePaint';

const LIGHT = { sun: [0xffe8cb, 1.8], hemi: [0xbddffa, 0x455774, 1.5], fog: [0x738baa, 95, 285] };

export async function buildPluto(kit) {
  const S = stage(kit, 'pluto', { ground: surfacePaint('pluto'), groundTile: 12 });
  const { R, P } = S;

  // A masonry terrace carries the four playable banners at their original
  // positions. The palace rises directly behind it, outside the walking area.
  const [px, pz] = P(0, -19);
  const pal = R.frame(px, pz, 0);
  pal.box(0x59697d, 0, 0, 0, 14, 4.65, 8).box(0xabbbbd, 0, 4.65, 0, 14.4, 0.22, 8.2);
  for (const u of [-6.8, -3.8, 0, 3.8, 6.8]) pal.box(0xc1ae7b, u, 0.2, 4.02, 0.16, 4.44, 0.16);
  S.setPiece('/models/galaxy/surface/catopalace.lod1.glb', 0, -39, 16);
  // the steps down its front to the podium, and the king's banners: his
  // crest over a claim, west to east as the claims' spots stand
  pal.box(0xc8d4ee, 0, 0, 4.4, 4, 0.35, 1.2);
  for (const [u, id, a, b] of [
    [-5.4, 'claim-growing', 'IS', 'GROWING'],
    [-2.2, 'claim-moons', 'HAS TWO', 'MOONS'],
    [2.2, 'claim-mines', 'HAS NO', 'MINES'],
    [5.4, 'claim-planet', 'IS A', 'PLANET'],
  ]) {
    R.cell(`pluto-${id}`, 96, 192, (g, w, h) => {
      g.fillStyle = '#8a1a2a';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#e8c84a';
      g.beginPath();
      g.arc(w / 2, 34, 18, 0, Math.PI * 2);
      g.fill();
      fitText(g, 'PLUTO', w / 2, 84, w - 12, 24, { color: '#f6e8b0' });
      fitText(g, a, w / 2, 118, w - 12, 20, { color: '#f6e8b0' });
      fitText(g, b, w / 2, 148, w - 12, 22, { color: '#e8c84a' });
    });
    pal.decal(`pluto-${id}`, u, 3.2, 4.02, 1.4, 2.8);
  }
  // the podium
  R.frame(...P(0, -9.2), 0).box(0x5a3a2a, 0, 0, 0, 1.2, 1.15, 0.8).cyl(0x2a2a2a, 0, 1.15, -0.2, 0.03, 0.35);

  // Scroopy's protest sign
  R.cell('plutosign', 128, 64, (g, w, h) => {
    g.fillStyle = '#f6f2e6';
    g.fillRect(0, 0, w, h);
    fitText(g, 'PLUTO IS', w / 2, 18, w - 16, 16, { color: '#2a2a5a' });
    fitText(g, 'SHRINKING', w / 2, 44, w - 16, 20, { color: '#b8262c' });
  });
  R.frame(...P(12.6, -2), -Math.PI / 2).cyl(0x6a4a2a, 0, 0, 0, 0.05, 2.2).box(0xf6f2e6, 0, 1.6, 0, 1.4, 0.8, 0.05).decal('plutosign', 0, 2.0, 0.03, 1.36, 0.7);

  // The squat domed dwellings sit on the house colliders; luminous caps
  // mark their doors and smaller fungi spring from the sheltered seams.
  const house = '/models/galaxy/surface/nevarrodomehouse.lod1.glb';
  for (const [dx, dz, turn] of [[-20, -8, 0.4], [-22, 7, 1.1], [21, 8, -1.2]]) {
    S.setPiece(house, dx, dz, 3.35, turn);
    S.plant('Mushroom_RedCap', dx - 1.5, dz + 1.8, 1.55, turn);
    S.plant('Mushroom_Common', dx - 2.1, dz + 1.1, 0.65, turn + 1);
  }
  for (const [dx, dz] of [[-15, 13], [13, 11], [-13, -1], [28, -14], [-29, -18], [21, -21]]) {
    for (let i = 0; i < 4; i++) {
      const a = i * 2.4 + dx;
      S.plant(i % 2 ? 'Mushroom_Common' : 'Mushroom_RedCap', dx + Math.cos(a) * 1.4, dz + Math.sin(a) * 1.4, 0.38 + i * 0.23, a);
    }
  }
  const dome = '/models/galaxy/surface/tipocadome.lod1.glb';
  const ice = '/models/galaxy/surface/mygeetoblock.lod1.glb';
  // Different rooflines remain clear of the palace, its flags and its crowds.
  for (const [model, dx, dz, h, turn] of [
    [dome, -37, -53, 24, 0.35], [ice, 43, -61, 29, -0.6],
    [dome, 83, -102, 36, 1.4], [ice, -91, -101, 38, 0.8],
    [house, -55, -39, 7, 1.2], [house, 58, -32, 6.5, -0.4],
  ]) S.setPiece(model, dx, dz, h, turn);

  // lamps on posts round the gathering
  for (const dx of [-6, 6]) R.frame(...P(dx, -7), 0).cyl(0x3a3a4a, 0, 0, 0, 0.08, 3).glow(CYL, 0x9adcff, 1.5, 0, 3, 0, 0, 0.5, 0.3, 0.5);

  // the king, to cheer a claim told; and the rally hops with him
  let king = null;
  S.people({ who: { flippynips: { onPlace: (c) => (king = c) } } });
  let told = 0;
  const area = S.done(LIGHT, () => {
    const n = S.taken().length;
    if (n > told) {
      area.actions.hop?.();
      king?.play?.('cheer', { hold: 0.2 });
    }
    told = n;
  });
  return area;
}
