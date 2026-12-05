// The endless space's sector worker: a sector made whole, the sectors past
// the 3 × 3 × 3 as specks, or the sky's far stars, each far sector's first
// systems read alone (gen/job.js, pure and tested there), answered with
// every buffer handed back without a copy. One job at a time (runtime/
// workers.js gives a worker one), so a cancel for a queued sector never
// reaches here; one for the sector being made comes after its answer, which
// the pool then ignores. The beyond's pool has one worker, so its cache of
// made sectors is one cache.

import { beyondJob, leadJob, sectorJob } from '../gen/job.js';

const cache = new Map();

self.onmessage = (e) => {
  const msg = e.data;
  if (!msg || msg.type === 'cancel') return;
  const { answer, transfer } = msg.type === 'beyond' ? beyondJob(msg, cache) : msg.type === 'lead' ? leadJob(msg) : sectorJob(msg);
  self.postMessage(answer, transfer);
};
