import { resume, skillPattern } from '../data/resume';

// Deduplicated count of matching résumé lines across all active skills, so a
// bullet naming two selected skills is counted once.
export function countMatchingLines(active) {
  if (!active.length) return 0;
  const patterns = active.map(skillPattern);
  const matchesAny = (text) => patterns.some((re) => re.test(text));
  return [...resume.experience, ...resume.projects].reduce((n, e) => {
    const bulletHits = e.bullets.filter(matchesAny).length;
    return n + bulletHits + (bulletHits ? 0 : e.stack.some(matchesAny) ? 1 : 0);
  }, 0);
}
