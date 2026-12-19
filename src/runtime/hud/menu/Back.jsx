// By touch, one Back at a sheet's head, left of its title, on every level and both ways up; on the first level it
// shuts the menu (the game UI's design, §4.4, A16).
//   Back({ onBack })
import { Chev } from './Row.jsx';

export default function Back({ onBack }) {
  return (
    <button type="button" className="hm-back" aria-label="Back" onClick={onBack}>
      <Chev left />
    </button>
  );
}
