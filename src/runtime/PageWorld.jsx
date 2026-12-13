// The pages' world (./pageWorld.js), mounted beside the ambience in App
// while any page scene on it (./usePageScene.js) wants it: the runtime's
// one canvas and loop for every scene a page shows, each a view (lane FL2,
// the page scenes). Its box is the window's, held to the screen and hidden,
// as the Death Star's is: the canvas lives in a view's box while one leads
// (./views.js), the buffer is sized to fit any view, and a box that's
// fixed is never off screen (the runtime's loop stops for one that is) and
// never a layer of its own to the compositor while hidden.
//
// A scene waiting for the world is refused (it falls back, as one whose own
// renderer failed did) when the mount fails or the world is lost, and asked
// again once nobody wants it. The runtime holds one world at a time: a page
// with a world of its own keeps its scenes on their own renderers.

import { useEffect, useRef, useState } from 'react';
import pageWorld, { askAgain, onWanted, refuse, wanted } from './pageWorld';
import { useWorld } from './useWorld';

export default function PageWorld() {
  const [wants, setWants] = useState(wanted);
  useEffect(() => {
    setWants(wanted());
    return onWanted(setWants);
  }, []);
  const world = useWorld(pageWorld, { enabled: wants > 0 });
  const tried = useRef(false);
  useEffect(() => {
    if (wants === 0) {
      tried.current = false;
      askAgain();
    } else if (world.status === 'loading') tried.current = true;
    else if (tried.current && (world.status === 'failed' || world.status === 'lost' || world.status === 'slow')) refuse(world.status);
  }, [wants, world.status]);
  return <div ref={world.host} className="page-world" aria-hidden="true" />;
}
