import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup as html } from 'react-dom/server';
import Cap, { outlineOf } from './Cap.jsx';
import { Bar, Rule } from './Edge.jsx';
import Row from './Row.jsx';
import { Act, Choice, Slider, Switch } from './fields.jsx';
import List from './List.jsx';
import Tabs from './Tabs.jsx';
import Rail from './Rail.jsx';
import Legend from './Legend.jsx';
import Sheet from './Sheet.jsx';
import Cover from './Cover.jsx';
import Dialog from './Dialog.jsx';
import { capOf } from './cap.js';
import { legendFor } from './legend.js';
import { sheetLook } from './look.js';

const count = (s, re) => (s.match(re) ?? []).length;
const PANEL = /class="[^"]*\bhm-(sheet|dialog)\b/g;

describe('the cap', () => {
  it('is one SVG in every family, and nothing by touch', () => {
    for (const [legend, hand] of [['Esc', 'keys'], ['B', 'letters'], ['circle', 'shapes'], ['e', 'diamond']]) {
      const s = html(<Cap cap={capOf(legend, hand)} cut="chamfer" />);
      expect(count(s, /<svg/g)).toBe(1);
      expect(s).not.toMatch(/clip-path/);
    }
    expect(html(<Cap cap={capOf('Esc', 'touch')} />)).toBe('');
  });

  it('draws a place as one filled dot of four, and a refused act as an outline', () => {
    const s = html(<Cap cap={capOf('s', 'diamond')} />);
    expect(count(s, /<circle/g)).toBe(4);
    expect(count(s, /hm-c-on/g)).toBe(1);
    expect(count(s, /hm-c-ring/g)).toBe(3);
    expect(s).toMatch(/class="hm-c-on" cx="10" cy="15.5" r="3"/);
    expect(html(<Cap cap={capOf('R', 'keys')} outline />)).toMatch(/data-outline/);
  });
});

describe('the hold, on the cap’s own outline (A28)', () => {
  it('draws the cap’s path again, closing by the share given, and grows nothing past the cap', () => {
    const at = html(<Cap cap={capOf('Enter', 'keys')} />);
    const half = html(<Cap cap={capOf('Enter', 'keys')} hold={0.5} />);
    expect(at).not.toMatch(/hm-c-hold/);
    expect(half).toMatch(/stroke-dasharray="0.500 1"/);
    expect(html(<Cap cap={capOf('Enter', 'keys')} hold={2} />)).toMatch(/stroke-dasharray="1.000 1"/);
    const body = half.match(/class="hm-c-body" d="([^"]+)"/)[1];
    expect(half).toContain(`class="hm-c-hold" d="${body}"`);
    expect(half.match(/viewBox="[^"]+"/)[0]).toBe(at.match(/viewBox="[^"]+"/)[0]);
  });

  it('starts at the top’s middle, for every cut', () => {
    for (const cut of ['square', 'round', 'wedge', 'chamfer']) expect(outlineOf(40, cut)).toMatch(/^M20 0.5H/);
  });
});

describe('the edge', () => {
  it('draws the rule and the bar from edge.js', () => {
    expect(count(html(<Rule edge="stencilled" width={440} />), /<path/g)).toBe(5);
    expect(count(html(<Bar edge="doubled" />), /<path/g)).toBe(2);
  });
});

describe('the row', () => {
  it('is focus as one mark: the bar, and nothing else drawn about it', () => {
    const s = html(<Row name="Subtitles" focus edge="ticked" />);
    expect(s).toMatch(/data-focus/);
    expect(count(s, /hm-bar/g)).toBe(1);
    expect(html(<Row name="Subtitles" />)).not.toMatch(/hm-bar/);
  });

  it('says why it cannot be used, in its note line, while in focus', () => {
    expect(html(<Row name="Jump" refused="The drive is cold" focus />)).toMatch(/The drive is cold/);
    expect(html(<Row name="Jump" refused="The drive is cold" note="2 s" />)).not.toMatch(/drive is cold/);
    expect(html(<Row name="Jump" refused="x" />)).toMatch(/aria-disabled="true"/);
  });

  it('marks that it opens with a chevron', () => {
    expect(html(<Row name="Graphics" opens />)).toMatch(/hm-chev/);
  });
});

describe('the four fields', () => {
  it('a switch says on or off', () => {
    expect(html(<Switch name="Subtitles" on />)).toMatch(/data-on.*On/);
  });

  it('a choice of four or fewer stands side by side, of more is stepped between two marks', () => {
    const side = html(<Choice name="Quality" values={['Low', 'Medium', 'High', 'Ultra']} at={2} />);
    expect(count(side, /aria-pressed="true"/g)).toBe(1);
    expect(side).not.toMatch(/hm-step/);
    const stepped = html(<Choice name="Language" values={['English', 'Français', 'Deutsch', 'Español', 'Italiano']} at={1} />);
    expect(stepped).toMatch(/hm-step/);
    expect(stepped).toMatch(/Français/);
    expect(stepped).not.toMatch(/Deutsch/);
  });

  it('a slider is a meter with its figure', () => {
    const s = html(<Slider name="Music" value={0.4} figure="40" />);
    expect(s).toMatch(/hm-meter/);
    expect(s).toMatch(/M0 0H64.0/);
    expect(s).toMatch(/>40</);
  });

  it('an act is a row: the confirm’s cap only in focus, none by touch, a warning held on that cap', () => {
    const enter = capOf('Enter', 'keys');
    expect(html(<Act name="Go" primary cap={enter} />)).toMatch(/data-primary/);
    expect(html(<Act name="Go" primary cap={enter} />)).not.toMatch(/hm-cap/);
    expect(html(<Act name="Go" primary cap={enter} focus />)).toMatch(/hm-cap/);
    expect(html(<Act name="Go" primary cap={capOf('Enter', 'touch')} focus />)).not.toMatch(/hm-cap/);
    const s = html(<Act name="Start over" warn hold={0.5} cap={enter} focus />);
    expect(s).toMatch(/data-warn/);
    expect(s).toMatch(/hm-c-hold/);
  });
});

describe('a list longer than its window', () => {
  it('draws at most 30 rows and fades the rule at the edge that has more', () => {
    const s = html(<List count={200} first={10} size={50} row={(i) => <Row key={i} name={`Row ${i}`} />} />);
    expect(count(s, /class="hm-row/g)).toBe(30);
    expect(s).toMatch(/data-at="before"/);
    expect(s).toMatch(/data-at="after"/);
    expect(s).toMatch(/Row 10</);
  });
});

describe('the tabs and the rail', () => {
  it('puts the two caps at the row’s ends and the open tab selected, and no caps by touch', () => {
    const s = html(<Tabs tabs={['Ship', 'Cargo', 'Settings']} open="Settings" last={capOf('Q', 'keys')} next={capOf('T', 'keys')} />);
    expect(count(s, /aria-selected="true"/g)).toBe(1);
    expect(count(s, /hm-cap/g)).toBe(2);
    expect(count(html(<Tabs tabs={['Ship']} open="Ship" last={capOf('Q', 'touch')} next={null} />), /hm-cap/g)).toBe(0);
  });

  it('marks the open section and the one in focus', () => {
    const s = html(<Rail sections={['General', 'Graphics', 'Sound']} open="Graphics" focus={2} />);
    expect(count(s, /aria-current="true"/g)).toBe(1);
    expect(count(s, /data-focus/g)).toBe(1);
  });
});

describe('the legend', () => {
  const acts = [
    { verb: 'confirm', words: 'Select', cap: capOf('Enter', 'keys') },
    { verb: 'back', words: 'Back', cap: capOf('Esc', 'keys') },
  ];
  it('puts Back first and says Live only while the world goes on', () => {
    const s = html(<Legend legend={legendFor({ acts, hand: 'keys', live: true })} />);
    expect(s.indexOf('Back')).toBeLessThan(s.indexOf('Select'));
    expect(s).toMatch(/hm-live/);
    expect(html(<Legend legend={legendFor({ acts, hand: 'keys' })} />)).not.toMatch(/hm-live/);
  });
  it('is not drawn by touch', () => {
    expect(html(<Legend legend={legendFor({ acts, hand: 'touch' })} />)).toBe('');
  });
});

describe('the sheet, the cover and the dialog', () => {
  const rows = ['General', 'Graphics'].map((n) => <Row key={n} name={n} />);

  it('a sheet at a side is one panel, with no box inside it', () => {
    const s = html(
      <Sheet title="Things to do" look={sheetLook({ skin: 'falcon' })} legend={legendFor({ acts: [], hand: 'keys' })}>
        {rows}
      </Sheet>,
    );
    expect(count(s, PANEL)).toBe(1);
    expect(s).toMatch(/data-side="right"/);
    expect(s).toMatch(/--hm-accent:#ffb347/);
  });

  it('by touch puts one Back at its head and draws no legend', () => {
    const s = html(
      <Sheet title="Guide" touch legend={legendFor({ acts: [{ verb: 'back', words: 'Back', cap: capOf('Esc', 'keys') }], hand: 'keys' })}>
        {rows}
      </Sheet>,
    );
    expect(count(s, /hm-back/g)).toBe(1);
    expect(s).not.toMatch(/hm-legend/);
  });

  it('a cover is rows on the held picture with no panel; live, no picture and the darker scrim', () => {
    const held = html(
      <Cover title="Settings" held="held.webp">
        {rows}
      </Cover>,
    );
    expect(count(held, PANEL)).toBe(0);
    expect(held).toMatch(/hm-held/);
    const live = html(
      <Cover title="Settings" held="held.webp" live>
        {rows}
      </Cover>,
    );
    expect(live).not.toMatch(/hm-held/);
    expect(live).toMatch(/data-live/);
  });

  it('a dialog is one panel in the middle, two to four answers, the safe one in focus', () => {
    const answers = [
      { words: 'Keep playing', cap: capOf('Esc', 'keys') },
      { words: 'Start over', warn: true, hold: 0 },
    ];
    const enter = capOf('Enter', 'keys');
    const s = html(<Dialog title="Start over?" line="Your ship, cargo and place are lost." answers={answers} confirm={enter} />);
    expect(count(s, PANEL)).toBe(1);
    expect(count(s, /data-focus/g)).toBe(1);
    expect(s.indexOf('data-focus')).toBeLessThan(s.indexOf('Start over<'));
    // a row wears only its own key (Esc on the safe one), never the confirm's
    expect(s).toMatch(/aria-label="Esc"/);
    expect(s).not.toMatch(/aria-label="Enter"/);
    // what cannot be undone is a hold on its row: the confirm's cap, its outline closing, while in focus
    const held = html(<Dialog title="Start over?" line="" answers={[answers[0], { ...answers[1], hold: 0.5 }]} focus={1} confirm={enter} />);
    expect(held).toMatch(/aria-label="Enter"/);
    expect(held).toMatch(/hm-c-hold/);
    expect(() => html(<Dialog title="?" line="" answers={answers.slice(0, 1)} />)).toThrow(/two to four/);
  });
});
