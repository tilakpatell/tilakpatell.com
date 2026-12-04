import { describe, expect, it } from 'vitest';
import { createMarket } from './store';
import { TIP_GAIN, tipsFor } from './tips';
import { galaxyPort, placeMarket, priceAt } from './trade';
import { distanceOf } from './areas';

const T = 5e9;
const post = placeMarket('starwars'); // (the smugglers' post at the Maelstrom's gate: spice is cheap there)
const home = placeMarket('home');

describe('the trade log’s tips', () => {
  it('has none till another station’s been docked at', () => {
    const market = createMarket();
    expect(tipsFor({ market, station: post, goods: [{ id: 'spice' }], t: T })).toEqual({ spice: null });
    market.know(post, T);
    expect(tipsFor({ market, station: post, goods: [{ id: 'spice' }], t: T })).toEqual({ spice: null }); // (not here, again)
  });

  it('names the known station that pays best for a good, and how far it is', () => {
    const market = createMarket();
    market.know(home, T);
    const tip = tipsFor({ market, station: post, goods: [{ id: 'spice' }], t: T }).spice;
    expect(tip).toMatchObject({ stationId: 'home', label: 'The Core’s exchange', d: distanceOf(post.sector) });
    expect(tip.sell).toBe(priceAt(market, home, 'spice', { sector: post.sector, pocket: null }, T).sell);
    expect(tip.sell).toBeGreaterThanOrEqual(priceAt(market, post, 'spice', { sector: post.sector, pocket: null }, T).sell * TIP_GAIN);
  });

  it('gives no tip where here pays as well, near enough', () => {
    const market = createMarket();
    market.know(post, T);
    // (spice at Home: the post pays less for what's cheap there)
    expect(tipsFor({ market, station: home, goods: [{ id: 'spice', from: { sector: [0, 0, 0], pocket: null } }], t: T }).spice).toBe(null);
  });

  it('says a station in another pocket universe is there', () => {
    const market = createMarket();
    const citadel = placeMarket('citadel');
    market.know(citadel, T);
    // (the Curve wants megaseeds: its market pays well for them)
    expect(tipsFor({ market, station: home, goods: [{ id: 'megaseeds' }], t: T }).megaseeds).toMatchObject({ stationId: 'citadel', pocket: 'curve' });
  });
});

describe('a tip from a pocket universe', () => {
  it('names a station back in the universe as there, not by the pocket’s sectors', () => {
    const market = createMarket();
    market.know(home, T);
    const tip = tipsFor({ market, station: galaxyPort({ id: 'tatooine', name: 'Tatooine' }), goods: [{ id: 'spice' }], t: T }).spice;
    expect(tip).toMatchObject({ stationId: 'home', pocket: 'main' });
  });
});
