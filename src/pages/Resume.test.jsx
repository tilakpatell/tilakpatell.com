import { describe, expect, it } from 'vitest';
import { resume, skillCount, skillPattern } from '../data/resume';
import { countMatchingLines } from '../components/resumeLines';

describe('Resume multi-skill line counting', () => {
  it('returns 0 when no skills are selected', () => {
    expect(countMatchingLines([])).toBe(0);
  });

  it('matches skillCount for any single skill', () => {
    for (const skill of ['Python', 'MCP', 'React', 'Docker']) {
      expect(countMatchingLines([skill])).toBe(skillCount(skill));
    }
  });

  it('deduplicates lines that match more than one selected skill', () => {
    const all = [...resume.experience, ...resume.projects].flatMap((e) => e.bullets);
    const pair = ['Python', 'MCP'];
    const both = all.filter((b) => pair.every((s) => skillPattern(s).test(b)));
    expect(both.length).toBeGreaterThan(0);
    expect(countMatchingLines(pair)).toBeLessThan(skillCount('Python') + skillCount('MCP'));
    expect(countMatchingLines(pair)).toBeGreaterThan(0);
  });
});
