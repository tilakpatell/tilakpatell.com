// The stations of the home system. `built` ones have a module beside this file.
export const STATIONS = [
  { id: 'home', name: 'Home', what: 'The concourse: who I am, and what I do', accent: '#ffd27a', built: true },
  { id: 'experience', name: 'Experience', what: 'The hall of roles: six roles, AWS to SRC', accent: '#6aa8ff', built: false },
  { id: 'projects', name: 'Projects', what: 'The workshop bays: the Game Boy emulator and more', accent: '#9bbc0f', built: true },
  { id: 'resume', name: 'Résumé', what: 'The archive: one page, as a PDF', accent: '#e9e4d6', built: false },
  { id: 'contact', name: 'Contact', what: 'The comms array: say hello', accent: '#5fe0d0', built: false },
  { id: 'terminal', name: 'Terminal', what: 'The core: the whole site as a shell', accent: '#3ee6b0', built: false },
];
const KEY = 'tp01-station';
/** Which station to show: a test override, then the hash (`#home` or `#home-stop`; a bare stop name is a Projects stop), then the last choice, then Home. */
export function pickStation() {
  const ok = id => STATIONS.some(s => s.id === id && s.built);
  if (window.__ST && ok(window.__ST)) return window.__ST;
  const h = (location.hash || '').slice(1), first = h.split('-')[0];
  if (ok(first)) return first;
  if (h) return 'projects';
  try { const s = sessionStorage.getItem(KEY); if (s && ok(s)) return s; } catch (e) { /* storage unavailable */ }
  return 'home';
}
/** Leave for another station: the page reloads into it. */
export function openStation(id) {
  try { sessionStorage.setItem(KEY, id); } catch (e) { /* storage unavailable */ }
  try { history.replaceState(null, '', '#' + id); } catch (e) { /* hash is optional */ }
  location.reload();
}
