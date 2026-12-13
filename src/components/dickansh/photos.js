import { useEffect, useState, useSyncExternalStore } from 'react';
import SEALED from './sealed.json';
import { KEPT, boxKey, unsealBytes } from './seal';
import { storage } from '../../lib/hooks';
import { onPhotos, publish, worldPhotos } from './photostore';

// His photos, opened: each sealed file fetched and decrypted with the key
// the visit's password gives (the same as the exhibits'), as object URLs for
// the page and the 3D. [] until then, or when there are none; the URLs are
// let go when the page goes. Each is { url, caption, w, h, use, focus }
// (./photofit.js reads `use` and `focus`; a photo sealed before they were
// is a wall photo, its focus a little above the middle).
//
// The world's places read them from ./photostore.js, as it's set here.

export function usePhotos(museum) {
  const [photos, setPhotos] = useState([]);
  useEffect(() => {
    const list = museum?.photos ?? [];
    const password = storage.get(KEPT);
    if (!list.length || !password) return undefined;
    let live = true;
    const urls = [];
    (async () => {
      const key = await boxKey(SEALED, password);
      if (!key) return;
      const each = await Promise.all(
        list.map(async (p) => {
          try {
            const res = await fetch(p.src);
            if (!res.ok) return null;
            const plain = await unsealBytes(await res.arrayBuffer(), key);
            if (!plain) return null;
            const url = URL.createObjectURL(new Blob([plain], { type: 'image/webp' }));
            urls.push(url);
            return { url, caption: p.caption, w: p.w, h: p.h, use: Array.isArray(p.use) && p.use.length ? p.use : ['wall'], focus: Array.isArray(p.focus) ? p.focus : [0.5, 0.4] };
          } catch {
            return null;
          }
        }),
      );
      if (!live) return;
      const got = each.filter(Boolean);
      setPhotos(got);
      publish(got);
    })();
    return () => {
      live = false;
      publish([]);
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, [museum]);
  return photos;
}

// the opened photos, for a part of the page that isn't handed them (the menu)
export const useWorldPhotos = () => useSyncExternalStore(onPhotos, worldPhotos, worldPhotos);
