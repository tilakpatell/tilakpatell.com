// Keep each native weather or relief texture until its last view goes away.
// A scene change can overlap a late download or an active reflection pass.
import * as T from 'three';
import { forgetTexture, loadTexture } from '../../../lib/three/textures';

const shared = new Map();

export function takeAstraMap(name, load = loadTexture) {
  const url = '/astra/' + name + '.webp';
  let entry = shared.get(url);
  if (!entry) {
    const ready = load(url, { color: false, wrap: true, aniso: 4 }).then(t => {
      if (!t) return null;
      t.wrapS = T.RepeatWrapping;
      t.wrapT = name.startsWith('weather') ? T.ClampToEdgeWrapping : T.RepeatWrapping;
      t.needsUpdate = true;
      return t;
    }).catch(() => null);
    entry = { ready, refs: 0 };
    shared.set(url, entry);
  }
  entry.refs++;
  let released = false;
  return {
    ready: entry.ready,
    dispose() {
      if (released) return;
      released = true;
      if (--entry.refs > 0) return;
      shared.delete(url);
      forgetTexture(url);
      entry.ready.then(t => t?.dispose());
    },
  };
}
