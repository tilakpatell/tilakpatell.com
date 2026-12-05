import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import JobBoard from './JobBoard';
import { standingOf } from './jobRank';

const jobs = [
  { id: 'job:lothal:0', job: 'bounty', name: 'Bounty: stormtroopers', about: '4 stormtroopers at their camp.', pay: 1, far: 318, toward: 'north-east', war: true },
  { id: 'job:lothal:1', job: 'survey', name: 'Scout: something sighted', about: 'Go and see.', pay: 3, far: 1480, toward: 'south' },
];
const quests = [
  { id: 'map', name: 'The star map', about: 'Find it.', done: true },
  { id: 'factory', name: 'Shut down the factory', about: 'In and out.', done: false },
];
const board = (props) => renderToStaticMarkup(<JobBoard world="Lothal" quests={quests} jobs={jobs} standing={standingOf(0)} credits={120} onTake={() => {}} onClose={() => {}} {...props} />);

describe('the board of things to do and jobs', () => {
  it('lists the world’s own things, done ones held, and a way to shut it', () => {
    const html = board();
    expect(html).toContain('aria-label="Things to do on Lothal"');
    expect(html).toContain('Close');
    expect(html).toMatch(/<li data-done=""><button type="button" disabled="">/);
    expect(html).toContain('Shut down the factory');
  });

  it('says of each job how far and which way, what it pays, and its number key', () => {
    const html = board();
    expect(html).toContain('<em>320 m north-east</em>');
    expect(html).toContain('<em>1.5 km south</em>');
    expect(html).toContain('120 credits');
    expect(html).toContain('360 credits');
    expect(html).toContain('counts for your side');
    expect(html).toContain('<kbd class="hud-cap">1</kbd>');
    expect(html).toContain('<kbd class="hud-cap">2</kbd>');
    // (a touch screen has no keys to show)
    expect(board({ coarse: true })).not.toContain('<kbd');
  });

  it('says where you stand and pays the standing on top', () => {
    expect(board()).toContain('<b>Stranger</b> on Lothal · 3 more to Hired hand');
    const hired = board({ standing: standingOf(4) });
    expect(hired).toContain('<b>Hired hand</b> on Lothal · every job pays 120 more · 6 more to Trusted');
    expect(hired).toContain('240 credits');
    expect(hired).toContain('480 credits');
    expect(board({ standing: standingOf(99) })).toContain('<b>Known all over</b> on Lothal · every job pays 360 more</p>');
  });

  it('holds the jobs while you are on something, and offers the way to give it up', () => {
    const html = board({ on: { name: 'Bounty: stormtroopers', drop: true }, onDrop: () => {} });
    expect(html).toContain('On now: <b>Bounty: stormtroopers</b>');
    expect(html).toContain('Drop it');
    expect(html.match(/data-job="[a-z]+"><button type="button" disabled=""/g)?.length).toBe(2);
    // (a mission's own quest can't be dropped)
    expect(board({ on: { name: 'The run', drop: false }, onDrop: () => {} })).not.toContain('Drop it');
  });

  it('is the list alone on a world with no board', () => {
    const html = board({ jobs: [] });
    expect(html).not.toContain('Jobs');
    expect(html).not.toContain('Stranger');
  });
});
