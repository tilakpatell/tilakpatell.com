import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEconomy } from '../economy';
import { createMarket } from '../market/store';
import { GOODS } from '../market/goods';
import { WalletContext } from '../useWallet';
import { createTicker } from '../walletStore';
import { MARKET } from '../words';
import { stationFor } from '../market/trade';
import { tradesOf } from '../market/stations';
import { SIGNS, BOARD_SIGN } from './spots';
import StallDialog from './StallDialog';

const dest = { id: 'E:4,2:w10003', cube: [4, 0, 2], name: 'Dykry Dock' };
const station = stationFor(dest);
const sells = tradesOf(station.type, station.area).sells;
const wallet = () => {
  const economy = createEconomy();
  economy.credit(2000, 'test');
  return { economy, market: createMarket(), record: null, want: () => {}, marks: () => null, changes: createTicker() };
};
const html = (spot, w = wallet()) =>
  renderToStaticMarkup(
    <WalletContext.Provider value={w}>
      <StallDialog stall={{ spot, dest }} crew="rv" onClose={() => {}} />
    </WalletContext.Provider>,
  );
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

  it('says it’s opening until the wallet’s in', () => {
    const h = html(stall, { economy: null, market: null, record: null, want: () => {}, marks: () => null, changes: createTicker() });
    expect(h).toContain(MARKET.opening);
  });
});
