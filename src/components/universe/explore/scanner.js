// The keyboard and the flight radar share this scanner. Its recharge uses
// elapsed seconds, as the hyperdrive does, so a parked ship can let its
// renderer sleep. Only an accepted pulse looks through the loaded sectors.
import { sectorAt, sectorKey } from '../../../lib/space/address.js';
import { EXPLORE } from '../words';
import { sweep } from './scan';

export function createScanner({ emit, note }) {
  let readyAt = 0;
  let timer;
  return {
    pulse({ record, ship, core, loaded, t, rowAt, areaOf, left }) {
      if (!ship || !record) return false;
      const now = performance.now();
      if (now < readyAt) {
        note(EXPLORE.charging((readyAt - now) / 1000), 1.5);
        return false;
      }
      const at = [ship.x, ship.y, ship.z];
      const sectors = loaded();
      if (!sectors.has(sectorKey(...sectorAt(...at)))) {
        note(EXPLORE.loading, 2);
        return false;
      }
      const reach = core?.scanReach ?? 10000;
      const every = core?.scanEvery ?? 8;
      readyAt = now + every * 1000;
      clearTimeout(timer);
      timer = setTimeout(() => {
        readyAt = 0;
        emit({ type: 'scannerReady' });
      }, every * 1000);
      const result = sweep({ sectors: sectors.values(), at, reach, t, record, rowAt, areaOf, left });
      emit({ type: 'scan', reach, every, ...result });
      return true;
    },
    dispose() {
      clearTimeout(timer);
    },
  };
}
