import { useEffect, useState } from 'react';

// Whether a tour's running (html[data-touring], set by Tour.jsx), for what
// the shell does differently under one: the universe's panel comes out of
// hiding, and achievement toasts wait their turn until it ends. And, read
// the same way, whether the launch covers the page (html[data-covered],
// Launch.jsx): a toast waits for that too, or it would come and go unseen.
const flag = (name) => typeof document !== 'undefined' && name in document.documentElement.dataset;

function useHtmlFlag(name) {
  const [on, setOn] = useState(() => flag(name));
  useEffect(() => {
    const watch = new MutationObserver(() => setOn(flag(name)));
    watch.observe(document.documentElement, { attributes: true, attributeFilter: [`data-${name}`] });
    setOn(flag(name));
    return () => watch.disconnect();
  }, [name]);
  return on;
}

export const useTouring = () => useHtmlFlag('touring');
export const useCovered = () => useHtmlFlag('covered');
