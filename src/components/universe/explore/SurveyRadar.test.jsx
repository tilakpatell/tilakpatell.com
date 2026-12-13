import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup as html } from 'react-dom/server';
import FlightHud from '../../../runtime/hud/flight/FlightHud.jsx';
import SurveyRadar from './SurveyRadar';

const result = { paid: 12, survey: { sector: '0,0,0', scanned: 2, total: 3, bank: 25, next: { id: 'star', name: 'Aldara' } } };
const radar = (props = {}) => html(<FlightHud radarTools={<SurveyRadar {...props} />} />);

describe('the flight scanner', () => {
  it('keeps the radar canvas and offers a native scan button without opening a result at rest', () => {
    const out = radar();
    expect(out).toContain('<canvas class="fc-radar"');
    expect(out).toMatch(/<button[^>]*aria-label="Scan sector"[^>]*aria-keyshortcuts="Z"/);
    expect(out).not.toContain('class="survey-readout');
  });

  it('shows the current sector count and exposes the suggested destination to a keyboard or touch', () => {
    const out = radar({ pulse: result, cooling: true });
    expect(out).toContain('aria-disabled="true"');
    expect(out).toContain('2 of 3 systems scanned');
    expect(out).toContain('aria-label="Set course to Aldara"');
    expect(out).toContain('aria-label="Dismiss survey"');
  });

  it('shows where to sell the data once the sector is complete', () => {
    const out = radar({ pulse: { ...result, survey: { ...result.survey, scanned: 3, next: null } } });
    expect(out).toContain('Sector surveyed');
    expect(out).toContain('Sell 25 data at a station');
    expect(out).not.toContain('Set course');
  });

  it('still reports a pulse while the current sector is loading', () => {
    expect(radar({ pulse: { paid: 0, survey: null } })).toContain('No new returns');
    expect(radar({ pulse: { paid: 8, survey: null } })).toContain('+8 data');
  });

  it('names what’s in reach to mine, a rich one “· rich”, a lean one by its name alone, a lone shard “· ice”, and adds no line when there are none', () => {
    const out = radar({ pulse: { ...result, ore: [{ id: 'f1', name: 'Deselu Belt', grade: 'rich', kind: 'field' }, { id: 'f2', name: 'Kava Drift', grade: 'lean', kind: 'field' }, { id: 'r1', name: 'Civol', grade: 'rich', kind: 'rock' }, { id: 'i1', name: 'Oslo', grade: null, kind: 'ice' }] } });
    expect(out).toContain('Deselu Belt · rich, Kava Drift, Civol · rich, Oslo · ice');
    expect(out).not.toContain('lean');
    expect(radar({ pulse: { ...result, ore: [] } })).not.toContain('survey-ore');
  });

  it('offers a course to a rich field, and none to a lean one', () => {
    const out = radar({ pulse: { ...result, ore: [{ id: 'E:1,0:w20075', name: 'Aleba Belt', grade: 'rich' }, { id: 'E:1,0:w20024', name: 'Caala Belt', grade: 'lean' }] } });
    expect(out).toMatch(/<button[^>]*class="survey-course survey-ore-course"[^>]*aria-label="Set course to Aleba Belt, rich ore"/);
    expect(out).not.toContain('Set course to Caala Belt');
    expect(out.match(/survey-ore-course/g)).toHaveLength(1);
    // (a rich lone rock: its course as a field's)
    const rock = radar({ pulse: { ...result, ore: [{ id: 'E:1,0:w867', name: 'Civol', grade: 'rich', kind: 'rock' }] } });
    expect(rock).toMatch(/aria-label="Set course to Civol, rich ore"/);
  });

  it('leaves the ordinary radar on other maps and puts the flight scanner away on foot', () => {
    expect(html(<FlightHud />)).not.toContain('Scan sector');
    expect(html(<FlightHud foot radarTools={<SurveyRadar />} />)).not.toContain('Scan sector');
  });
});
