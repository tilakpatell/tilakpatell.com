import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { bestText, clockOf, payOf, starsOf } from './rows';
import { clockOf as chaseClock } from '../../galaxy/surface/missions/chase';
import JobRows from './JobRows';
import MissionRow from './MissionRow';
import { planetWin } from './wins';

describe('the planet HUD’s rows', () => {
  it('say what a job pays: its units of the wallet’s job pay', () => {
    expect(payOf({ pay: 1 })).toBe(120);
    expect(payOf({ pay: 2 })).toBe(240);
    expect(payOf({})).toBe(120);
  });

  it('list the board’s jobs, each with its way and pay, none taken while something’s on', () => {
    const jobs = [{ id: 'job:g:0', job: 'courier', name: 'Delivery to the gate', about: 'A jar.', pay: 2, far: 320, toward: 'north' }];
    const html = renderToStaticMarkup(<JobRows jobs={jobs} onTake={() => {}} />);
    expect(html).toContain('Odd jobs');
    expect(html).toContain('Delivery to the gate');
    expect(html).toContain('Pays 240 Schmeckles.');
    expect(html).not.toContain('disabled');
    expect(renderToStaticMarkup(<JobRows jobs={jobs} busy="A lap" onTake={() => {}} />)).toContain('disabled');
    expect(renderToStaticMarkup(<JobRows jobs={[]} onTake={() => {}} />)).toBe('');
  });

  it('show a mission’s stars from its best run, or that it’s not been run', () => {
    expect(starsOf(null)).toBe(0);
    expect(starsOf({ t: 50, stars: 2 })).toBe(2);
    expect(starsOf({ t: 50, stars: 9 })).toBe(3);
    expect(bestText(null)).toBe('Not run yet');
    expect(bestText({ t: 61.2, stars: 2 })).toBe('2 of 3 stars, best 1:01.2');
    const m = { id: 'sledchase', name: 'The sled chase' };
    const html = renderToStaticMarkup(<MissionRow mission={m} best={{ t: 61.2, stars: 2 }} onPlay={() => {}} />);
    expect(html).toContain('Missions');
    expect(html.match(/data-on="true"/g)).toHaveLength(2);
    expect(html).toContain('Best 1:01.2');
    expect(renderToStaticMarkup(<MissionRow mission={null} onPlay={() => {}} />)).toBe('');
  });

  it('say a run’s time as the chase card does', () => {
    for (const t of [0, 9.94, 59.96, 61.2, 125.05]) expect(clockOf(t), String(t)).toBe(chaseClock(t));
  });

  it('name a planet’s win for the adventure', () => {
    expect(planetWin('gazorpazorp', 'mission')).toBe('planet:gazorpazorp:mission');
  });
});
