import { useEffect, useRef, useState } from 'react';

// Only mounted for a fresh flight into the addressed page. Content can arrive
// asynchronously in the feed, so wait for its own heading before placing the hull.
export default function PageArrival({ arrival, path, onBoard }) {
  const host = useRef(null);
  const [line, setLine] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let started = false;
    let observer;
    const start = () => {
      if (started || signal.aborted) return;
      const feed = document.querySelector('[data-feed-entry]');
      const id = path.split('/').filter(Boolean)[0] ?? 'home';
      const page = feed ? feed.querySelector(`[data-feed-page="${CSS.escape(id)}"]`) : document.getElementById('main');
      const anchor = page?.querySelector('[data-page-title],h1,h2');
      if (!anchor || !anchor.getBoundingClientRect().height) return;
      started = true;
      observer?.disconnect();
      import('./arrival')
        .then(({ mountArrival }) => {
          if (!signal.aborted) return mountArrival(host.current, { arrival, anchor, onBoard, onLine: setLine, signal });
        })
        .catch(() => {}); // The existing landed card remains available on a lost context or missing asset.
    };
    observer = new MutationObserver(start);
    observer.observe(document.getElementById('main') ?? document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-wait', 'data-active'],
    });
    start();
    return () => {
      controller.abort();
      observer.disconnect();
    };
  }, [arrival, onBoard, path]);
  return (
    <>
      <div ref={host} aria-hidden="true" className="page-arrival" />
      <div className="page-arrival-caption" aria-live="polite" aria-atomic="true">
        {line && (
          <span>
            <strong>{line.speaker}</strong> {line.text}
          </span>
        )}
      </div>
    </>
  );
}
