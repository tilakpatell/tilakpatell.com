import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import DosaShift, { Report, Served, Ticket } from './DosaShift';
import { DOSAS, perfect, score, shift } from './rules';

const plan = shift(7);

describe('the dosa stall’s screen', () => {
  it('opens on a start card, a modal dialog with a title and a way out', () => {
    const out = renderToStaticMarkup(<DosaShift onClose={() => {}} seed={7} />);
    expect(out).toContain('role="dialog"');
    expect(out).toContain('aria-modal="true"');
    expect(out).toContain('aria-labelledby="dosa-title"');
    expect(out).toContain('id="dosa-title"');
    expect(out).toContain(`Your shift: ${plan.guests.length} guests`);
    expect(out).toContain('Start the shift');
    expect(out).toContain('Back to the party');
    expect(out).toMatch(/aria-label="Close Live dosa[^"]*"/);
  });

  it('works with nothing but onClose', () => {
    expect(renderToStaticMarkup(<DosaShift onClose={() => {}} />)).toContain('Live dosa');
  });

  it('writes the ticket in Telugu and English, or in English alone', () => {
    const entry = plan.guests.at(-1);
    const both = renderToStaticMarkup(<Ticket entry={entry} te />);
    expect(both).toContain(DOSAS.mla.te);
    expect(both).toContain('MLA pesarattu');
    expect(both).toContain('Family size');
    const en = renderToStaticMarkup(<Ticket entry={entry} te={false} />);
    expect(en).not.toContain(DOSAS.mla.te);
    // (beside the plate, only the plate's part)
    const plate = renderToStaticMarkup(<Ticket entry={entry} te={false} only="plate" />);
    expect(plate).toContain('Sides');
    expect(plate).not.toContain('Fold');
  });

  it('says how a dosa went, and adds up the shift', () => {
    const results = plan.guests.map(({ order }) => score(order, perfect(order), 5));
    const served = renderToStaticMarkup(<Served entry={plan.guests[0]} result={results[0]} line="Lovely." last={false} onNext={() => {}} />);
    expect(served).toContain('5 of 5 stars');
    expect(served).toContain('Next guest');
    const report = renderToStaticMarkup(<Report plan={plan} results={results} best={{ best: 'S', stars: 40 }} earned onAgain={() => {}} onClose={() => {}} />);
    expect(report).toContain('data-grade="S"');
    expect(report).toContain('Play again');
    expect(report).toContain('Back to the party');
    expect(report).toContain('Tawa master');
  });
});
