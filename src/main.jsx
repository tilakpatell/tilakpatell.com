import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './index.css';
import './styles/extras.css';
import './styles/caribbean-themes.css';
import './styles/middleearth-themes.css';
import './styles/fan-dark-themes.css';
import './styles/house-nights.css';
import './styles/dialogs.css';
import './styles/feel.css';
import App from './App.jsx';
import { cleanHref, mayReload, reloadFresh, session } from './lib/stale';
import { registerWorker } from './lib/sw';
import { categoryAt } from './components/feed/feed';
import { holdThemes } from './theme/themeSheets';

// (back from a reload for the new build: the address as it was)
const clean = cleanHref(window.location.href);
if (clean) window.history.replaceState(window.history.state, '', clean);

// A preloaded stylesheet or chunk that 404s right after a deploy fires
// vite:preloadError before React sees it: reload once for the fresh build.
window.addEventListener('vite:preloadError', (e) => {
  if (!mayReload(session())) return;
  e.preventDefault();
  reloadFresh();
});

// The first page's code, asked for now, before React starts: the feed's page
// is two lazy imports deep (the feed, then its page), each else waiting on
// the one before to run. These are the same files App.jsx's route and
// Feed.jsx's loaders ask for, so nothing comes twice.
const FIRST = {
  home: () => import('./pages/Home'),
  experience: () => import('./pages/Experience'),
  projects: () => import('./pages/Projects'),
  resume: () => import('./pages/Resume'),
  travel: () => import('./pages/Travel'),
  contact: () => import('./pages/Contact'),
};
const first = categoryAt(window.location.hash.replace(/^#/, '').split('?')[0]);
if (first) {
  import('./components/feed/Feed.jsx').catch(() => {});
  FIRST[first.id]?.().catch(() => {});
}

// (a fan theme waits on its sheet before it's worn: theme/themeSheets.js)
holdThemes();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// back on for a visitor with a world installed (public/sw.js serves its pack)
registerWorker();
