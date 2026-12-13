import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { profile } from '../../../../data/profile';
import { resume } from '../../../../data/resume';
import { Press } from './resumeSheets';

describe('the archive’s press', () => {
  it('prints the one-page résumé’s own lines, and hands over the PDF to take away', () => {
    const h = renderToStaticMarkup(<Press close={() => {}} />);
    for (const r of resume.experience) expect(h).toContain(r.title);
    for (const p of resume.projects) expect(h).toContain(p.title.replace(/&/g, '&amp;'));
    expect(h).toContain(`href="${profile.resume.href}"`);
    expect(h).toContain(`download="${profile.resume.filename}"`);
    expect(h).toContain('data-sheet-first');
    expect(Press.title).toBeTruthy();
  });
});
