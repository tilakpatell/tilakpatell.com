import { useCallback, useLayoutEffect, useRef } from 'react';
import { gaugeEls } from './gauges';

// useGauges(rootOf, write) → gauge(key): a town's gauges, kept off React's
// state (./gauges.js). `write(els)` writes every gauge from what the town's
// rules hold now; it runs after each render, before the paint (so a meter
// React has just made is never seen empty), and from the frame whenever
// `key` (the gauges' quantised values, joined) is not the last one. A frame
// in which only a meter moved commits nothing in React.
export function useGauges(rootOf, write) {
  const els = useRef({});
  const last = useRef('');
  const fn = useRef(write);
  fn.current = write;
  useLayoutEffect(() => {
    gaugeEls(rootOf(), els.current);
    fn.current(els.current);
  });
  return useCallback((key) => {
    if (key === last.current) return;
    last.current = key;
    fn.current(els.current);
  }, []);
}
