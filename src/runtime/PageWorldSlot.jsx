// Where App mounts the pages' world (./PageWorldMount.jsx), beside the ambience:
// nothing, and nothing downloaded, until the first page scene wants it
// (./pageWants.js); from then on the world itself, mounted while any does.
// Its chunk failing to load refuses the scenes waiting, which fall back.

import { lazy, Suspense, useEffect, useState } from 'react';
import { onWanted, refuse, wanted } from './pageWants';

const PageWorldMount = lazy(() =>
  import('./PageWorldMount').catch(() => {
    refuse('no world');
    return { default: () => null };
  }),
);

export default function PageWorldSlot() {
  const [wants, setWants] = useState(wanted);
  const [asked, setAsked] = useState(() => wanted() > 0);
  useEffect(() => {
    const hear = (n) => {
      setWants(n);
      if (n > 0) setAsked(true);
    };
    hear(wanted());
    return onWanted(hear);
  }, []);
  if (!asked) return null;
  return (
    <Suspense fallback={null}>
      <PageWorldMount wants={wants} />
    </Suspense>
  );
}
