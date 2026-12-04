import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import HoloSide from './HoloSide';
import { systemById } from './systems';
import { allWilds } from './wilds';
import { warNow } from './warState';

const NOW = 1_700_000_000_000;
const OATH = { war: 'gcw', side: null, sworn: 0, turncoat: false };
const noop = () => {};
const side = (pickedId, hereId = 'hoth') => {
  const table = warNow(NOW, 'gcw');
  const war = { ...table, byId: Object.fromEntries(table.systems.map((r) => [r.id, r])) };
  const picked = pickedId ? systemById(pickedId) : null;
  return renderToStaticMarkup(
    <MemoryRouter>
      <HoloSide picked={picked} here={systemById(hereId)} route={null} war={war} pickedWar={picked ? (war.byId[picked.id] ?? null) : null} view="gcw" now={NOW} oath={OATH} viewOath={OATH} pilots={{}} wide seen={{}} suggested={null} record={{ systems: [], battles: 0 }} current={hereId} jumpBtn={{ current: null }} onJump={noop} onClose={noop} onLeave={noop} onSwear={noop} onTheatre={noop} onPick={noop} onBack={noop} />
    </MemoryRouter>,
  );
};

// (the drop's nine Planets_* drawings are all the Galactic Republic's crest, a placeholder: a world's name wears none of them,
// lest Hoth or Endor carry the Republic's mark; lib/bf2017/icons.test.js holds the galaxy's rows to drawings of their own)
describe('the galaxy map’s side panel', () => {
  it('names a picked world in its own words, with the jump and its glyph, and no placeholder planet sprite', () => {
    const html = side('endor');
    expect(html).toContain('Course plotted');
    expect(html).toContain('Endor');
    expect(html).toContain('Jump to lightspeed');
    expect(html).not.toContain('planets.svg');
  });
  it('names where you are the same way when nothing is picked', () => {
    const html = side(null, 'hoth');
    expect(html).toContain('You are here');
    expect(html).toContain('Hoth');
    expect(html).not.toContain('planets.svg');
  });
  it('says an uncharted system is uncharted (or the official map’s sector), with its stars, its world and what it is, and no film, era or mission', () => {
    const wilds = allWilds();
    for (const sys of [wilds.find((s) => !s.listed), wilds.find((s) => s.listed && s.sector)]) {
      const html = side(sys.id);
      expect(html).toContain('Course plotted');
      expect(html).toContain(sys.name.replace(/'/g, '&#x27;'));
      expect(html).toContain(`${sys.listed ? (sys.sector ?? 'In the galactic atlas') : 'Uncharted'} · ${sys.region} · Grid ${sys.grid}`);
      expect(html).toContain('Jump to lightspeed');
      expect(html).toContain(sys.facts.find(([k]) => k === 'Stars')[1]);
      expect(html).not.toContain('Read its mission briefing');
      expect(html).not.toContain('There now');
    }
  });
  it('names an uncharted system you’re at the same way when nothing is picked', () => {
    const here = allWilds().find((s) => !s.listed);
    const html = side(null, here.id);
    expect(html).toContain('You are here');
    expect(html).toContain(`Uncharted · ${here.region}`);
  });
});
