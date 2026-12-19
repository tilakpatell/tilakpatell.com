// What the first view wants, fetched and made behind its loading page.
// The map’s stations and sky get first choice of a connection. The two
// Imperial kinds outside the starting traffic (sides.js) wait for the
// foreground to finish. Their files then travel while prepareScene sends
// the first view to the chip. glbFleet.js readies them in idle slices.
//
// startAhead(jobs, { ms, onStep, log, timer, clear, background }) → Promise<{ late: string[] }>
//   jobs: [[name, () => Promise], …]. A failed asset keeps its usual fallback.
//   background: optional non-blocking jobs started once foreground jobs settle.
//   onStep(f): 0…1, the share of foreground work done. The map returns
//   false once disposed, so a late job cannot start more requests.
//   late: names still coming on a timeout. On the map only, where a 4K
//   hull set alone takes over a minute at 9 Mbit/s, bound a stall, as the
//   asset pool does. A completed job or new hull bytes renew the wait.

import { assetPool } from '../../lib/assetLoad';
import { device } from '../../lib/device';
import { hullMapUrls } from '../../lib/three/hull/materials';

export const AHEAD_MS = 45000;
export const reserveHull = (name) => name === 'tiestriker' || name === 'tiedefender';
const first = new Set(['decoders', 'hull', 'sky']);

// A station’s 14 maps share one job. Count each file’s fraction once,
// keeping one share for decoding and fitting. The site and the bucket
// both prefix the same path with their hash. A retry must pass the old
// mark before it counts. Tell the bar at most once per 128 KiB per file.
function watchHull(tell) {
  const files = new Map([...hullMapUrls(device().detail)].map((url) => [url, { bytes: 0, share: 0 }]));
  let received = 0;
  return assetPool().watch((url, bytes, total) => {
    if (typeof url !== 'string') return;
    const file = files.get(url.slice(url.lastIndexOf('/textures/space/hull/')));
    if (!file || bytes <= file.bytes || (bytes !== total && bytes - file.bytes < 128 * 1024)) return;
    const share = total ? Math.min(1, bytes / total) : file.share;
    received += share - file.share;
    file.bytes = bytes;
    file.share = share;
    tell(received / (files.size + 1));
  });
}

function begin(run) {
  try {
    return Promise.resolve(run()).catch(() => {});
  } catch {
    return Promise.resolve();
  }
}

export function startAhead(jobs, { ms = AHEAD_MS, onStep = null, log = (m) => console.info(m), timer = setTimeout, clear = clearTimeout, background = [] } = {}) {
  const list = jobs.filter(([, run]) => typeof run === 'function');
  const bg = Array.isArray(background) ? background.filter(([, run]) => typeof run === 'function') : [];
  if (!list.length) {
    if (onStep?.(1) !== false) for (const [, run] of bg) begin(run);
    return Promise.resolve({ late: [] });
  }
  const map = list.some(([name]) => name === 'hull') && list.some(([name]) => name === 'sky');
  const later = map ? list.filter(([name]) => reserveHull(name)) : [];
  const now = list.filter((job) => !later.includes(job));
  now.sort(([a], [b]) => Number(first.has(b)) - Number(first.has(a)));
  const pending = new Set(now);
  if (onStep?.(0) === false) return Promise.resolve({ late: [] });
  return new Promise((resolve) => {
    let done = false;
    let stop = null;
    let hull = 0;
    const finish = (late = []) => {
      done = true;
      clear(t);
      stop?.();
      resolve({ late });
    };
    const timeout = () => {
      const late = [...pending].map(([name]) => name);
      log?.(`[reveal] start-ahead timed out after ${ms} ms, lifting with ${late.join(', ')} still coming`);
      finish(late);
    };
    let t = timer(timeout, ms);
    const progress = () => {
      if (onStep?.((now.length - pending.size + hull) / now.length) === false) return finish();
      if (!pending.size) {
        for (const [, run] of later) begin(run);
        for (const [, run] of bg) begin(run);
        finish();
      } else if (map) {
        clear(t);
        t = timer(timeout, ms);
      }
    };
    if (map) stop = watchHull((share) => {
      hull = share;
      progress();
    });
    for (const job of now) {
      begin(job[1]).then(() => {
        if (done) return;
        pending.delete(job);
        if (job[0] === 'hull') {
          stop?.();
          stop = null;
          hull = 0;
        }
        progress();
      });
    }
  });
}
