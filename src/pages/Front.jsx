import { Navigate, useLocation } from 'react-router-dom';
import { readStart } from '../lib/view';
import Universe from './Universe';

// The universe, at the front door (/) and at /universe/:id. Both routes
// render this, so moving between them (a planet picked at /, the wordmark
// from /universe/marvel) keeps the one map instead of building it again.
// What a visitor meets at the front door is lib/visit's doorFor, decided in
// index.html before this loads: a first visit the welcome, a return the
// view it picked (the classic site's address swapped in there, so this is
// never fetched for it). This is the same rule for a visitor already in the
// site who comes to the front door: the home page for a kept classic pick,
// the universe for a kept universe pick, and with no pick kept the choice
// over the map (universe/StartChoice). The view switch changes the pick
// from anywhere.
export default function Front() {
  const atRoot = useLocation().pathname === '/';
  const start = readStart();
  if (atRoot && start === 'home') return <Navigate to="/home" replace />;
  return <Universe ask={atRoot && start !== 'universe'} />;
}
