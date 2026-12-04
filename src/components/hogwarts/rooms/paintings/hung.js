// A room’s pictures gathered as it is built and hung at the end (the rooms’
// own picture() calls, common/dress.js, and the walls they add): each spot
// asked for while the kit is filled is kept on the kit, and hangPictures,
// called before the kit is built, gives each a subject (rules/paintings.js’s
// hang, nothing hung twice within sight) and puts the lot up as one gallery.
//
//   pictureSpot(kit, { at, ry, w, h, kinds?, subject?, frame?, fine? })
//   hangPictures(kit, { renderer, tier, rt, seed, apart }) → gallery | null (its group to add, its dispose to call)
//   hangWall(kit, { …walls.js’s wallSpots }): a stretch of wall hung crowded

import { hang } from '../../rules/paintings';
import { createGallery } from './index';
import { wallSpots } from './walls';

const SPOTS = Symbol('pictures');

export function pictureSpot(kit, spot) {
  if (!kit[SPOTS]) kit[SPOTS] = [];
  kit[SPOTS].push({ fine: true, ...spot, id: spot.id ?? `pic:${kit[SPOTS].length}` });
}

export function hangPictures(kit, { renderer = null, tier = 'high', rt = null, seed = 1, apart = 12 } = {}) {
  const spots = kit[SPOTS];
  if (!spots?.length) return null;
  kit[SPOTS] = [];
  const hung = hang(spots, { seed, apart, kinds: ['portrait', 'landscape'] });
  return createGallery({ frames: hung, kit, renderer, tier, rt });
}

// a stretch of wall hung crowded (./walls.js cuts it): every piece a spot, as picture() makes one
export function hangWall(kit, opts) {
  // (low only gets cheaper: a room’s new walls of pictures are left bare there, its old pictures painted)
  if (kit.tier === 'low') return;
  for (const s of wallSpots(opts)) pictureSpot(kit, s);
}
