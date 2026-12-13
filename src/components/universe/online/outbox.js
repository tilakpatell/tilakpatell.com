// One room's outgoing bundles. Signing can take longer than the send interval on
// a busy device. Keep accepting actions while a bundle is in flight and fold
// movement into the next bundle until signing can actually start.
export function createOutbox({ latest, limit, flushMs, send }) {
  let queue = [];
  let timer = 0;
  let lastFlush = -Infinity;
  let signing = false;
  let closed = false;
  const replaceable = (m) => latest.has(m[0]);

  function schedule() {
    if (!closed && !signing && !timer && queue.length) timer = setTimeout(flush, Math.max(0, lastFlush + flushMs - Date.now()));
  }
  async function flush() {
    timer = 0;
    const pending = queue;
    queue = [];
    signing = true;
    lastFlush = Date.now();
    try {
      // As on the wire before: game actions in order, then the latest states.
      await send([...pending.filter((m) => !replaceable(m)), ...pending.filter(replaceable)]);
    } finally {
      signing = false;
      schedule();
    }
  }

  return {
    post(m) {
      if (closed) return;
      if (replaceable(m)) {
        const i = queue.findIndex((old) => old[0] === m[0] && old[2] === m[2]);
        if (i >= 0) {
          queue[i] = m;
          return;
        }
      }
      if (queue.length >= limit) {
        const i = queue.findIndex(replaceable);
        if (i < 0 && replaceable(m)) return;
        queue.splice(Math.max(0, i), 1);
      }
      queue.push(m);
      schedule();
    },
    hurry() {
      lastFlush = -Infinity;
      clearTimeout(timer);
      timer = 0;
      schedule();
    },
    close() {
      closed = true;
      clearTimeout(timer);
      queue = [];
    },
  };
}
