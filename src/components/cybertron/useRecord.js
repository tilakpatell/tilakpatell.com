import { useSyncExternalStore } from 'react';
import { record } from './record';

// Cybertron's record (./record.js), read live: whoever calls this is drawn
// again the moment a mission ends, a side is joined or a relic is found,
// wherever on the page (or in the world) that happened.
export const useRecord = () => useSyncExternalStore(record.subscribe, record.get, record.get);
