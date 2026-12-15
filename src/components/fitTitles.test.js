import { expect, it } from 'vitest';
import { fitTitles } from './fitTitles';

it('batches the column reads, test words, measurements and writes across titles', () => {
  const log = [];
  const titles = ['fits', 'too long', 'unchanged'].map((words, i) => ({
    element: {
      get clientWidth() { log.push('column'); return 100; },
      textContent: words,
      cloneNode: () => ({
        style: {},
        setAttribute() {},
        removeAttribute() {},
        remove() { log.push('remove'); },
        getBoundingClientRect() { log.push('measure'); return { width: i ? 200 : 75 }; },
      }),
      parentElement: { appendChild(node) { log.push(node.textContent); } },
      style: { removeProperty() { log.push('reset'); }, set fontSize(v) { log.push(v); } },
    },
    width: i === 2 ? 100 : 0,
  }));
  fitTitles(titles, () => ({ fontSize: '40px' }));
  expect(log).toEqual(['column', 'column', 'column', 'fits', 'long', 'measure', 'measure', 'remove', 'reset', 'remove', '19.6px']);
  expect(titles.map((t) => t.width)).toEqual([100, 100, 100]);
});
