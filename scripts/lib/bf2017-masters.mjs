// The bucket's best maps for a cut of the 2017 game's models (the max cut,
// docs/assets/bucket-best.md): each map from the owner's texture library in
// `bf2017-assets` at the game's native size, encoded once as UASTC KTX2 with
// its full mip chain, where the web tier (`web/textures/`) holds the same map
// capped at 2,048 and, for a colour map, as ETC1S (the lossy kind, 25 to 31
// dB: scripts/ktx2.mjs's header).
//
// libraryKey(at) → the library's key for a map the drop's GLBs name
//   (`web/textures/<path>.ktx2`): `library/derived/textures/<path>.png` for a
//   derived `__normal` or `__orm_<hash>` map, `library/masters/<path>.png`
//   for the game's own (mip 0 at full resolution)
// masterMaps(doc, { root, encode }) → how many maps it encoded: every texture
//   the import marked as the game's (`ktx2:<at>`) written as UASTC KTX2 from
//   the picture in the document (the staged master), stamped sRGB or linear
//   as the game says (ktx2-colour.mjs), KHR_texture_basisu required

import { KHRTextureBasisu } from '@gltf-transform/extensions';
import { listTextureSlots } from '@gltf-transform/functions';
import { encodeImage, roleOf } from '../ktx2.mjs';
import { loadGameWord, slotTransfer, wantedTransfer, withTransfer } from './ktx2-colour.mjs';

const NATIVE = 'ktx2:';

export function libraryKey(at) {
  const path = String(at).replace(/^web\/textures\//, '').replace(/\.(ktx2|png)$/, '');
  return /__(normal|orm_[0-9a-f]+)$/.test(path) ? `library/derived/textures/${path}.png` : `library/masters/${path}.png`;
}

export async function masterMaps(doc, { root, encode = encodeImage } = {}) {
  const word = loadGameWord(root);
  let n = 0;
  for (const t of doc.getRoot().listTextures()) {
    const name = t.getName();
    if (!name.startsWith(NATIVE) || !t.getImage() || t.getMimeType() === 'image/ktx2') continue;
    const at = name.slice(NATIVE.length);
    const slots = listTextureSlots(t);
    const said = word ? wantedTransfer(at, { word }) : null;
    const colour = said ? said === 'srgb' : slots.some((s) => slotTransfer(s) === 'srgb');
    const role = colour ? 'color' : roleOf(slots) === 'color' ? 'other' : roleOf(slots);
    const { ktx2 } = await encode(Buffer.from(t.getImage()), { role });
    const stamped = withTransfer(Buffer.from(ktx2), colour ? 'srgb' : 'linear');
    t.setImage(new Uint8Array(stamped.buffer, stamped.byteOffset, stamped.length)).setMimeType('image/ktx2').setName(at.split('/').pop());
    n++;
  }
  if (n) doc.createExtension(KHRTextureBasisu).setRequired(true);
  return n;
}
