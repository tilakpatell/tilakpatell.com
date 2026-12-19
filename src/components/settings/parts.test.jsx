import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Row, Segmented, Slider } from './parts.jsx';
import { nextRadioIndex } from './sections.js';

describe('Segmented radiogroup', () => {
  const options = [
    ['low', 'Low'],
    ['mid', 'Medium', true, 'Held'],
    ['high', 'High'],
    ['ultra', 'Ultra'],
  ];

  it('gives the checked enabled option roving tabIndex 0 and the rest -1', () => {
    const html = renderToStaticMarkup(<Segmented label="Quality" value="high" options={options} onChange={() => {}} describedBy="q-hint" />);
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('aria-describedby="q-hint"');
    const buttons = [...html.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map((m) => ({
      tag: m[0],
      label: m[1],
    }));
    expect(buttons.map((b) => b.label)).toEqual(['Low', 'Medium', 'High', 'Ultra']);
    expect(buttons[0].tag).toContain('tabindex="-1"');
    expect(buttons[1].tag).toContain('disabled=""');
    expect(buttons[2].tag).toContain('aria-checked="true"');
    expect(buttons[2].tag).toContain('tabindex="0"');
    expect(buttons[3].tag).toContain('tabindex="-1"');
  });

  it('puts roving tabIndex 0 on the first enabled option when nothing is chosen yet', () => {
    const html = renderToStaticMarkup(
      <Segmented
        label="Open the site in"
        value={null}
        options={[
          ['a', 'First', true],
          ['b', 'Second'],
          ['c', 'Third'],
        ]}
        onChange={() => {}}
      />,
    );
    const buttons = [...html.matchAll(/<button[^>]*>/g)].map((m) => m[0]);
    expect(buttons[0]).toContain('tabindex="-1"');
    expect(buttons[1]).toContain('tabindex="0"');
    expect(buttons[2]).toContain('tabindex="-1"');
  });

  it('wraps ArrowLeft, ArrowRight, Home and End across enabled options only', () => {
    expect(nextRadioIndex(options, 0, 'ArrowRight')).toBe(2);
    expect(nextRadioIndex(options, 3, 'ArrowRight')).toBe(0);
    expect(nextRadioIndex(options, 0, 'ArrowLeft')).toBe(3);
    expect(nextRadioIndex(options, 2, 'ArrowLeft')).toBe(0);
    expect(nextRadioIndex(options, 2, 'Home')).toBe(0);
    expect(nextRadioIndex(options, 0, 'End')).toBe(3);
    expect(nextRadioIndex(options, 0, 'Enter')).toBe(-1);
    expect(nextRadioIndex(options, 0, 'ArrowRight', true)).toBe(-1);
  });
});

describe('Slider and Row hints', () => {
  it('wires aria-describedby from Row hint to Slider input', () => {
    const html = renderToStaticMarkup(
      <Row id="res-hint" title="Render resolution" hint="Scales the 3D picture.">
        <Slider label="Render resolution" value={1} min={0.5} max={2} step={0.25} onChange={() => {}} describedBy="res-hint" />
      </Row>,
    );
    expect(html).toContain('id="res-hint"');
    expect(html).toContain('aria-describedby="res-hint"');
    expect(html).toContain('aria-valuetext="100%"');
  });
});
