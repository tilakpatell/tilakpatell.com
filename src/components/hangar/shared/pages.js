// The Hangar's face for the pages that are the crew's alone: their looks
// (CrewTab), their two powers (PowersTab) and the skill tree (SkillsTab), in
// the Hangar's own dress (hangar.css). For the ground menu's Crew tab
// (universe/menu/CrewBody.jsx), the menu every world has on foot: a face
// without the Hangar's panel and its Arms, Systems and Shipyard pages, so a
// world that imports the menu takes in no ship's 3D (the Shipyard's
// showroom). pages.test.js pins its names.
import '../hangar.css';

export { default as CrewTab } from '../CrewTab';
export { default as PowersTab } from '../PowersTab';
export { default as SkillsTab } from '../SkillsTab';
