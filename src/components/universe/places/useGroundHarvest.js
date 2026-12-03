import { useCallback, useRef } from 'react';
import { local } from '../../../lib/hooks';
import { SHIP_KEY } from '../crews';
import { useEconomy } from '../EconomyProvider';
import { harvestRow } from '../market/harvest';
import { coreOf } from '../ships/tiers';

// A landed world's harvest, for the flight page (pages/Fly.jsx) while you walk
// a generated planet you dove into from the universe: market/harvest.js's
// harvestRow into the crew's hold, the one market's, its presses counted this
// visit as the orbit's are, so a planet worked out from orbit is worked out on
// the ground too.
//
// useGroundHarvest(row) → { can, reap() → the line to say, or null }
export function useGroundHarvest(row) {
  const { market, economy } = useEconomy();
  const presses = useRef(0);
  const ship = local.get(SHIP_KEY);
  const crew = typeof ship === 'string' ? ship : null;
  const can = Boolean(row?.id && market && economy && crew);
  const reap = useCallback(() => {
    if (!can) return null;
    const r = harvestRow({ market, crew, room: coreOf(economy, crew).hold, row, press: presses.current });
    if (r.got.length) presses.current += 1;
    return r.said;
  }, [can, market, economy, crew, row]);
  return { can, reap };
}
