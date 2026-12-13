import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import CargoTab, { WayThere } from './CargoTab';
import CargoBody from './CargoBody';
import { placeMarket } from '../market/trade';
import { wantedOf } from '../market/wanted';

const NOW = 1_800_000_000_000;
const job = (o = {}) => ({ id: 'j1', to: 'core', toLabel: 'The Core’s exchange', good: 'food', n: 6, pay: 180, until: NOW + 12 * 60000, ...o });

describe('the Cargo tab’s deliveries', () => {
  it('lists each under the hold as the Market tab says it, what it pays, and a way there', () => {
    const html = renderToStaticMarkup(<CargoTab jobs={[job()]} onFly={() => {}} now={NOW} />);
    expect(html).toContain('Deliveries');
    expect(html).toContain('6 food to The Core’s exchange · 12 min left');
    expect(html).toContain('pays 180 cr');
    expect(html).toContain('Fly there');
  });

  it('says one past its time is late, and offers no way there on a page that can’t fly to it', () => {
    const html = renderToStaticMarkup(<CargoTab jobs={[job({ until: NOW - 1 })]} now={NOW} />);
    expect(html).toContain('· late');
    expect(html).toContain('data-late');
    expect(html).not.toContain('Fly there');
  });

  it('shows no deliveries section when none are taken on', () => {
    expect(renderToStaticMarkup(<CargoTab now={NOW} />)).not.toContain('Deliveries');
  });
});

describe('the Cargo tab’s hold', () => {
  const manifest = {
    used: 4,
    room: 20,
    families: [
      { family: 'raw', colour: '#b48a5a', n: 3 },
      { family: 'made', colour: '#5ec79a', n: 1 },
    ],
    rows: [
      { id: 'iron', name: 'Iron ore', n: 3, look: { shape: 'ore', colour: '#a0705a', grade: null }, story: 'Mined 2 sectors out, in The Rime', worth: 36, best: { stationId: 'home', label: 'The Core’s exchange', sell: 14 }, makes: ['Alloys'], use: null },
      { id: 'patches', name: 'Hull patches', n: 1, look: { shape: 'patch', colour: '#5ec79a', grade: null }, story: null, worth: 70, best: null, makes: [], use: 'patch' },
    ],
  };

  it('draws a card a good: its icon, where it came from, its worth, the best known price and what it makes', () => {
    const html = renderToStaticMarkup(<CargoTab manifest={manifest} now={NOW} />);
    expect(html).toContain('data-shape="ore"');
    expect(html).toContain('Mined 2 sectors out, in The Rime');
    expect(html).toContain('14 ¢ at The Core’s exchange');
    expect(html).toContain('Makes alloys at a station’s works');
    expect(html).toContain('4 of 20 room · worth 106 ¢');
    expect(html).toContain('data-family="raw"');
  });

  it('offers a patch to a worn hull, and keeps it on a sound one', () => {
    expect(renderToStaticMarkup(<CargoTab manifest={manifest} wear={0.45} onUse={() => {}} now={NOW} />)).toContain('Patch the hull · 45% worn, −30%');
    const sound = renderToStaticMarkup(<CargoTab manifest={manifest} wear={0} onUse={() => {}} now={NOW} />);
    expect(sound).toContain('Hull sound');
    expect(sound).toMatch(/disabled=""[^>]*>Hull sound/);
  });

  it('says the hold is empty, with a word on the works', () => {
    expect(renderToStaticMarkup(<CargoTab now={NOW} />)).toContain('a station’s works make it into more');
  });
});

describe('the Cargo tab parked at a station’s market (Trade here)', () => {
  const home = placeMarket('home');
  it('puts the station’s Market first, named, when the ship’s parked at one', () => {
    const html = renderToStaticMarkup(<CargoTab trade={{ station: home, name: home.label }} crew="rv" now={NOW} />);
    expect(html).toContain(`Trade here · ${home.label}`);
    expect(html.indexOf('Trade here')).toBeLessThan(html.indexOf('Credits'));
  });
  it('has no Trade here when the ship isn’t parked at a market, or there’s no ship', () => {
    expect(renderToStaticMarkup(<CargoTab crew="rv" now={NOW} />)).not.toContain('Trade here');
    expect(renderToStaticMarkup(<CargoTab trade={{ station: home, name: home.label }} now={NOW} />)).not.toContain('Trade here');
  });
  it('has none on foot: the ground menu’s Cargo is the purse and the hold alone', () => {
    expect(renderToStaticMarkup(<CargoBody ship="rv" />)).not.toContain('Trade here');
    });
});

describe('the Cargo tab’s way to where a good is paid more', () => {
  const card = { id: 'iron', name: 'Iron ore', n: 3, look: null, story: null, worth: 36, best: null, makes: [], use: null, wanted: wantedOf('iron') };

  it('says not charted yet where no station you know pays more (no market yet: none known)', () => {
    const html = renderToStaticMarkup(<CargoTab manifest={{ used: 3, room: 20, families: [], rows: [card] }} onFly={() => {}} now={NOW} />);
    expect(html).toContain('Paid ');
    expect(html).toContain('Nearest you know: not charted yet');
    expect(html).not.toContain('fm-good-go');
  });

  it('names the nearest station you know that pays more and how far, with Fly there where the page can fly', () => {
    const way = { station: { stationId: 'st-3-0-1', label: 'Forge works' }, mul: 1.4, d: 3 };
    const html = renderToStaticMarkup(<WayThere way={way} onFly={() => {}} />);
    expect(html).toContain('Nearest you know: Forge works, 3 sectors off');
    expect(html).toContain('data-to="st-3-0-1"');
    expect(html).toMatch(/class="fm-chip fm-good-go"[^>]*>Fly there</);
    expect(renderToStaticMarkup(<WayThere way={{ ...way, d: 0 }} onFly={() => {}} />)).toContain('Forge works, this sector');
    // (a page that can't fly there, the ground menu's: said, no button)
    expect(renderToStaticMarkup(<WayThere way={way} onFly={null} />)).not.toContain('Fly there');
  });
});
