import { useEffect, useState } from 'react';
import { panelBack } from './navList';

// The nav map's side panel put away, the chart given the whole dialog
// (NavMap.jsx's `wide`, the chart's tool), and brought back for what speaks
// only there: a place picked, a search, a kind chosen or the list shown
// (navList.js's panelBack). A place you know off the chart's ask lights
// nothing on the chart, so with the panel away a search looked dead. Each
// brings it back as it comes or changes, so the panel can be put away again
// during a search.
//
// useWide({ pick, query, kind, mode }) → [wide, setWide]

export function useWide({ pick = null, query = '', kind = 'all', mode = 'chart' } = {}) {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    if (panelBack({ pick, query, kind, mode })) setWide(false);
  }, [pick, query, kind, mode]);
  return [wide, setWide];
}
