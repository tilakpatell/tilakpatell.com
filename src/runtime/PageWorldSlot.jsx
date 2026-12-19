// Where App mounts the pages' world (./PageWorldMount.jsx), beside the ambience:
// nothing, and nothing downloaded, until the first page scene wants it
// (./pageWants.js); from then on the world itself, mounted while any does.
// Its chunk failing to load refuses the scenes waiting, which fall back.

import { useEffect, useState } from 'react';
import { askAgain, onWanted, refuse, wanted } from './pageWants';

// (imported, not React.lazy: a Suspense boundary that resolves is shown up
// to 300 ms late, React's throttle against flashes, and the world's mount
// waited for it: the plane's first frame 0.3 s later than it needed to be)
let loading = null;
const load = () => {
  if (!loading) askAgain();
  return (loading ??= import('./PageWorldMount').then(
    (m) => m.default,
    () => {
      loading = null;
      refuse('no world');
      return null;
    },
  ));
};

export default function PageWorldSlot() {
  const [wants, setWants] = useState(wanted);
  const [Mount, setMount] = useState(null);
  useEffect(() => {
    let dead = false;
    const hear = (n) => {
      setWants(n);
      if (n > 0)
        load().then((m) => {
          if (!dead && m) setMount(() => m);
        });
    };
    hear(wanted());
    const off = onWanted(hear);
    return () => {
      dead = true;
      off();
    };
  }, []);
  return Mount ? <Mount wants={wants} /> : null;
}
