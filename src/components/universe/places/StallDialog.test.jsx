import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEconomy } from '../economy';
import { createMarket } from '../market/store';
import { GOODS } from '../market/goods';
import { WalletContext } from '../useWallet';
import { createTicker } from '../walletStore';
import { BAR, COUNTER, DOCK_WORDS, HAGGLE, MARKET } from '../words';
import { stationFor } from '../market/trade';
import { tradesOf } from '../market/stations';
import { SIGNS, BOARD_SIGN, SERVICES } from './spots';
import StallDialog from './StallDialog';

const dest = { id: 'E:4,2:w10003', cube: [4, 0, 2], name: 'Dykry Dock' };
const station = stationFor(dest);
const sells = tradesOf(station.type, station.area).sells;
const wallet = () => {
  const economy = createEconomy();
  economy.credit(2000, 'test');
  return { economy, market: createMarket(), record: null, want: () => {}, marks: () => null, changes: createTicker() };
};
const html = (spot, w = wallet(), vendor = null) =>
  renderToStaticMarkup(
    <WalletContext.Provider value={w}>
      <StallDialog stall={{ spot, dest, vendor }} crew="rv" onClose={() => {}} />
    </WalletContext.Provider>,
  );
const prices = (h) => [...h.matchAll(/data-price="([0-9]+)"/g)].map((m) => Number(m[1]));
const families = (h) => [...h.matchAll(/data-family="([a-z]+)"/g)].map((m) => m[1]);

describe("a stall's dialog", () => {
  const family = GOODS[sells[0]].family;
  const stall = { id: 'stall:0', kind: 'stall', family, sign: SIGNS[family], goods: sells.filter((id) => GOODS[id].family === family) };

  it('is a dialog named for its sign and the station, its family’s goods alone', () => {
    const h = html(stall);
    expect(h).toContain('role="dialog"');
    expect(h).toContain('aria-modal="true"');
    expect(h).toContain(SIGNS[family]);
    expect(h).toContain('Dykry Dock');
    // (the dialog's own family, then each row's)
    const rows = families(h).slice(1);
    expect(rows.length).toBe(stall.goods.length);
    expect(new Set(rows)).toEqual(new Set([family]));
  });

  it('leaves the station’s works, jobs, cover and repairs to the side panel', () => {
    const h = html(stall);
    expect(h).not.toContain('universe-market-works');
    expect(h).not.toContain('universe-market-jobs');
    expect(h).not.toContain('data-insure');
    expect(h).not.toContain('data-repair');
  });

  it('the exchange’s board is the whole market', () => {
    const h = html({ id: 'board:0', kind: 'board', family: null, sign: BOARD_SIGN, goods: sells });
    expect(h).toContain(BOARD_SIGN);
    expect(h).toContain('data-spot="board"');
    expect(new Set(families(h))).toEqual(new Set(sells.map((id) => GOODS[id].family)));
  });

  it('has its vendor, named over its rows, asking over the board, with Haggle on every row and no sell-all', () => {
    const vendor = { kind: 'junk', family: 'sw', level: 3, feared: false };
    const h = html(stall, wallet(), vendor);
    expect(h).toContain('class="universe-market-vendor" data-vendor="junk"');
    expect(h).toContain(HAGGLE.who('junk', 'sw'));
    expect([...h.matchAll(/data-haggle="0"/g)].length).toBe(stall.goods.length);
    expect(h).not.toContain('data-kind=');
    const board = prices(html(stall));
    const asks = prices(h);
    expect(asks.length).toBe(board.length);
    asks.forEach((a, i) => expect(a).toBeGreaterThanOrEqual(board[i]));
    expect(asks.some((a, i) => a > board[i])).toBe(true);
  });

  it('the exchange’s board has no vendor and no Haggle', () => {
    const h = html({ id: 'board:0', kind: 'board', family: null, sign: BOARD_SIGN, goods: sells });
    expect(h).not.toContain('universe-market-vendor');
    expect(h).not.toContain('data-haggle');
  });

  it('says it’s opening until the wallet’s in', () => {
    const h = html(stall, { economy: null, market: null, record: null, want: () => {}, marks: () => null, changes: createTicker() });
    expect(h).toContain(MARKET.opening);
  });
});

describe('a station’s services, in the same dialog (lane 4d)', () => {
  const service = (kind, family = 'own') => ({ id: `${kind}:0`, kind, family: null, sign: typeof SERVICES[kind].sign === 'string' ? SERVICES[kind].sign : SERVICES[kind].sign[family], goods: [] });

  it('the workshop’s bench: the works, the repairs and the cover, and no goods', () => {
    const h = html(service('bench'));
    expect(h).toContain('The workshop');
    expect(h).toContain('data-spot="bench"');
    expect(h).not.toContain('universe-market-rows');
    expect(h).not.toContain('data-haggle');
    expect(h).not.toContain('universe-market-jobs');
    // (Dykry Dock's works, or the word that there's nothing to work on)
    expect(h.includes('universe-market-works') || h.includes(DOCK_WORDS.noWork)).toBe(true);
  });

  it('the job board: the deliveries and the station’s orders alone', () => {
    const h = html(service('jobs'));
    expect(h).toContain('The job board');
    expect(h).not.toContain('universe-market-rows');
    expect(h).not.toContain('universe-market-works');
    expect(h).not.toContain('data-insure');
    expect(h.includes('universe-market-jobs') || h.includes(DOCK_WORDS.noJobs)).toBe(true);
  });

  it('the bar: who keeps it by the station’s family, and their word, never a market', () => {
    for (const family of ['own', 'rm', 'sw']) {
      const h = html(service('bar', family), wallet(), { kind: 'barkeep', family });
      expect(h).toContain(family === 'sw' ? 'The cantina' : 'The bar');
      expect(h).toContain(BAR.who(family));
      expect(h).toContain('stall-bar-lines');
      expect(h).not.toContain('universe-market');
      // (nothing docked at elsewhere, so no tip: where a good's wanted, or that there's nothing)
      expect([...h.matchAll(/<li>/g)].length).toBeGreaterThanOrEqual(1);
    }
  });

  it('says it’s opening until the wallet’s in, at the bar too', () => {
    const h = renderToStaticMarkup(<StallDialog stall={{ spot: service('bar'), dest, vendor: { kind: 'barkeep', family: 'own' } }} crew="rv" onClose={() => {}} />);
    expect(h).toContain(MARKET.opening);
  });
});

describe('drawn as the station’s counter', () => {
  const family = GOODS[sells[0]].family;
  const stall = { id: 'stall:0', kind: 'stall', family, sign: SIGNS[family], goods: sells.filter((id) => GOODS[id].family === family) };
  const at = (props, w = wallet()) =>
    renderToStaticMarkup(
      <WalletContext.Provider value={w}>
        <StallDialog crew="rv" onClose={() => {}} {...props} />
      </WalletContext.Provider>,
    );

  it('wears the station’s look, the universe’s own where it isn’t said', () => {
    for (const look of ['own', 'rm', 'sw']) expect(at({ stall: { spot: stall, dest, vendor: null, look } })).toContain(`data-look="${look}"`);
    expect(at({ stall: { spot: stall, dest, vendor: null } })).toContain('data-look="own"');
  });

  it('heads it with the service’s mark, and the ship’s money and hold under it, the Market tab’s own head put away', () => {
    const h = at({ stall: { spot: stall, dest, vendor: null } });
    expect(h).toContain('class="stall-mark"');
    expect(h).toContain('class="stall-purse"');
    expect(h).toContain(COUNTER.money);
    expect(h).toMatch(/<b>0 \/ [0-9]+<\/b>/); // (COUNTER.holdOf: nothing aboard, the ship's room)
    expect(COUNTER.holdOf(3, 16)).toBe('3 / 16');
    expect(h).toMatch(/style="--full:0"/);
    // (the bar has no purse: nothing is bought there)
    const bar = { id: 'bar:0', kind: 'bar', family: null, sign: 'The bar', goods: [] };
    expect(at({ stall: { spot: bar, dest, vendor: { kind: 'barkeep', family: 'own' } } })).not.toContain('stall-purse');
  });

  it('names the hands’ keys at its foot, and none by touch', () => {
    const keys = at({ stall: { spot: stall, dest, vendor: null }, hands: 'keys' });
    for (const [cap, does] of COUNTER.keys.keys) expect(keys).toContain(`<kbd class="kbd">${cap}</kbd>${does}`);
    const pad = at({ stall: { spot: stall, dest, vendor: null }, hands: 'pad' });
    for (const [cap] of COUNTER.keys.pad) expect(pad).toContain(`<kbd class="kbd">${cap}</kbd>`);
    expect(at({ stall: { spot: stall, dest, vendor: null }, hands: 'touch' })).not.toContain('stall-keys');
  });
});
