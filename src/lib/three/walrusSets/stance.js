// A 2017 figure's stance by the weapon it holds: the game's humanoid moves
// one way with a pistol, another with a rifle, another with a heavy
// repeater, and the drop has each as its own family (`C_HM_Pistol_*`,
// `C_HM_Rifle_*`, `C_HM_Lmg_*` on the humanoid and the cinematics' skeleton,
// the same rig). (The game's one-letter prefixes are its clip kinds, not the
// weapons': A an action, C a cycle, L a loop, P a pose, T a transition.) A
// stance's clips are packed under `stance.<key>.<name>` (scripts/
// bf2017-clips.mjs stance-p, stance-t, stance-l) and laid over the figure's
// base names when it takes that weapon up (footScene's gameFigure, through
// animator.js's restance). Pure.
//
//   STANCE_KEYS                    ['p', 't', 'l']: the pistol, the two-handed rifle, the heavy (long) gun
//   UNARMED                        { u, 'u-f', 'u-<hero>'… }: empty hands, the game's unarmed walk (a
//                                  man's, a woman's, and a hero's own where the game made one), stances
//                                  the figure takes as it takes a gun's (clips-stance-<key>.glb)
//   STANCE_SET(key)                → { 'stance.<key>.<name>': gameName | [gameName…] }
//   weaponClassOf(gun)             → 'pistol' | 'rifle' | 'long' | 'heavy' | 'bowcaster' | null (gunplay.js's GUNS ids)
//   stanceFor(weaponClass)         → 'p' | 't' | 'l' | 'humanoid' (the humanoid set as it is)
//   stanceClips(clips, key)        → { baseName: clip } the stance's clips by the names they stand in for
//   borrowsOf(key)                 → { name: other key }: clips an unarmed stance takes from another's pack
//   locomotionFor(kind, weaponClass, pack?) → the stance a figure of this cast kind walks in: 'own' (its hero
//                                  pack's own idle, walk and run: keep them, restance nothing), a gun's
//                                  stance, or an unarmed one; never the humanoid pack's rifle walk for
//                                  a figure that carries no rifle (the owner, 2026-12-15: "why are the
//                                  models holding the standard rebel soldier animation and rig like
//                                  darth vader is holding a gun")

// Empty hands, the game's own unarmed locomotion (extract/anims.jsonl, on
// the humanoid skeleton or the cinematics' one, the same rig): a man's
// (Loco_Unarmed_Pac_*), a woman's (Loco_Unarmed_Hannah_*), and a hero's own
// where the game made one. The idle stays the humanoid pack's, which is
// already the game's unarmed stand (L_Luke_Stand_Unarmed_Idle_01), but for
// a hero with an idle of their own.
export const UNARMED = {
  u: { walk: ['Loco_Unarmed_Pac_PatrolWalk_Fwd', 'Loco_Unarmed_WalkFwd_V2'], run: ['Loco_Unarmed_Pac_ReadyRun_Fwd', 'Loco_Unarmed_Stand_Run_Fwd'], sprint: 'Loco_Unarmed_SprintFwd_V2' },
  'u-f': { walk: 'Loco_Unarmed_Hannah_PatrolWalk_Fwd', run: 'Loco_Unarmed_Hannah_ReadyRun_Fwd', sprint: 'Loco_Unarmed_Hannah_Sprint_Fwd' },
  'u-han': { idle: 'HanSolo_Unarmed_Idle', walk: 'HanSolo_Unarmed_Walk_Fwd_New', run: 'HanSolo_Unarmed_Run_Fwd', sprint: 'HanSolo_Unarmed_Run_Fwd' },
  'u-iden': { walk: 'Iden_Unarmed_Walk_Fwd', run: 'Iden_Unarmed_Run_Fwd', sprint: 'Iden_Unarmed_Sprint', jump: 'Iden_Unarmed_Jump' },
  'u-luke': { idle: 'L_Luke_Stand_Unarmed_Idle_01', walk: 'C_Luke_Stand_Unarmed_Walk_Fwd_01', run: 'C_Luke_Stand_Unarmed_Run_Fwd_01' },
};
export const STANCE_KEYS = ['p', 't', 'l'];
const FAMILY = { p: 'Pistol', t: 'Rifle', l: 'Lmg' };

// the base names a stance stands in for, each the game's spellings best first
// (<W> the family; the cinematics' skeleton spells a few without the _01)
const NAMES = {
  idle: { p: ['L_HM_Pistol_DeployScreen_Idle_01', 'P_HM_Pistol_StandIdle_01'], t: ['L_HM_Stand_Combat_IdleLoop', 'P_HM_Rifle_StandIdle_01'], l: ['P_HM_Lmg_StandIdle_01', 'L_HM_LMG_CollectScreen_Idle_03'] },
  aim: ['P_HM_<W>_StandIdle_01'],
  walk: ['C_HM_<W>_Walk_Fwd_01', 'C_HM_<W>_Walk_Fwd'],
  run: ['C_HM_<W>_Run_Fwd_01', 'C_HM_<W>_Run_Fwd'],
  sprint: ['C_HM_<W>_Sprint_Fwd_01', 'C_HM_<W>_Sprint_Fwd'],
  'walk.back': ['C_HM_<W>_Walk_Bwd_01', 'C_HM_<W>_Walk_Bwd'],
  'walk.left': ['C_HM_<W>_Walk_Left1_01', 'C_HM_<W>_Walk_Left1'],
  'walk.right': ['C_HM_<W>_Walk_Right1_01', 'C_HM_<W>_Walk_Right1'],
  'run.back': ['C_HM_<W>_Run_Bwd_01', 'C_HM_<W>_Run_Bwd'],
  'run.left': ['C_HM_<W>_Run_Left1_01', 'C_HM_<W>_Run_Left1'],
  'run.right': ['C_HM_<W>_Run_Right1_01', 'C_HM_<W>_Run_Right1'],
  'turn.left': ['L_HM_<W>_Stand_TurnLeftSlow90_01'],
  'turn.right': ['L_HM_<W>_Stand_TurnRightSlow90_01'],
  'turn.back': ['T_HM_<W>_Stand_Turn180Left'],
  crouch: ['P_HM_<W>_CrouchIdle_01', 'A_HM_<W>_Stand_to_Crouch_01', 'A_HM_<W>_Stand_To_Crouch'],
  'crouch.run': ['C_HM_<W>_Crouch_Run_Fwd_01', 'C_HM_DualPistol_Crouch_Run_Fwd_01'],
  stop: ['A_HM_<W>_Run_FwdToStand_01', 'A_HM_<W>_Run_FwdToStand', 'T_HM_<W>_RunToStand_Fwd_01'],
  // (the heavy's and the rifle's crouch run are one family in the drop: the heavy takes the rifle's)
};

export function STANCE_SET(key) {
  if (UNARMED[key]) return Object.fromEntries(Object.entries(UNARMED[key]).map(([name, spell]) => [`stance.${key}.${name}`, spell]));
  const w = FAMILY[key];
  if (!w) return {};
  const out = {};
  for (const [name, spell] of Object.entries(NAMES)) {
    const list = Array.isArray(spell) ? spell.map((s) => s.replaceAll('<W>', w)) : spell[key];
    // (the heavy's crouch run: the rifle's)
    if (key === 'l' && name === 'crouch.run') list.push('C_HM_Rifle_Crouch_Run_Fwd_01');
    out[`stance.${key}.${name}`] = list.length === 1 ? list[0] : list;
  }
  return out;
}

// the site's guns (universe/gunplay.js's GUNS) by the game's classes: a
// one-handed blaster a pistol, the bowcaster its own, the DLT-19 the heavy,
// the sniper's the long; the rest rifles; the saber and the cartoon guns none
const CLASS = {
  blaster: 'pistol',
  pistol: 'pistol',
  revolver: 'pistol',
  coppistol: 'pistol',
  westar: 'pistol',
  laser: 'pistol',
  portal: 'pistol',
  freeze: 'pistol',
  shrink: 'pistol',
  bowcaster: 'bowcaster',
  rifle: 'rifle',
  a280: 'rifle',
  e11: 'rifle',
  dc15: 'rifle',
  e5: 'rifle',
  ee3: 'rifle',
  shotgun: 'rifle',
  smg: 'rifle',
  sniper: 'long',
  dlt19: 'heavy',
  // (the skill tree's four: the Amban a long rifle, the M60 a heavy, the gauntlet's palm held as a pistol)
  amban: 'long',
  particle: 'rifle',
  m60: 'heavy',
  gauntlet: 'pistol',
};
export const weaponClassOf = (gun) => CLASS[gun] ?? null;

const STANCE = { pistol: 'p', rifle: 't', bowcaster: 't', long: 't', heavy: 'l' };
export const stanceFor = (weaponClass) => STANCE[weaponClass] ?? 'humanoid';

export function stanceClips(clips, key) {
  const pre = `stance.${key}.`;
  const out = {};
  for (const [name, clip] of clips instanceof Map ? clips : Object.entries(clips ?? {})) if (name.startsWith(pre)) out[name.slice(pre.length)] = clip;
  return out;
}

// The cast kinds whose hero pack carries their own idle, walk and run (the
// game's C_<Hero>_Stand_* cycles: walrusClips.js's HERO_SET, measured on the
// published packs 2026-12-15), kept whatever they hold; the women, who walk
// the woman's unarmed set where the game made them none of their own.
export const OWN_LOCOMOTION = new Set(['luke', 'vader', 'anakin', 'obiwan', 'dooku', 'maul', 'palpatine']);
export const WOMEN = new Set(['leia', 'iden', 'leiaboushh', 'leiaendor', 'leiagoldvest', 'leiaprincess', 'bodhi_f']);

// (pack: the figure's clip pack, bodies.js's row.pack: a hero's other cuts,
// Luke on Hoth, the young Han, walk as the hero does)
export function locomotionFor(kind, weaponClass = null, pack = null) {
  const gun = STANCE[weaponClass];
  if (gun) return gun;
  if (OWN_LOCOMOTION.has(kind) || OWN_LOCOMOTION.has(pack)) return 'own';
  for (const k of [kind, pack]) if (UNARMED[`u-${k}`]) return `u-${k}`;
  return WOMEN.has(kind) || WOMEN.has(pack) ? 'u-f' : 'u';
}

// What an empty-handed stance takes from another's pack where its own has
// none: the game made one unarmed jump on the humanoid rig (Iden_Unarmed_Jump,
// clips-stance-u-iden.glb); the rest jumped with a gun (the humanoid pack's
// A_HM_Pistol_Stand_Jump). { name: stance key it comes from }
export const borrowsOf = (key) => (UNARMED[key] && !UNARMED[key].jump ? { jump: 'u-iden' } : {});

// What a clip's hands hold, read from the game's own name for it (a pack's
// clip keeps it in userData.source, walrus.js): 'rifle' (the two-handed
// and heavy cycles), 'pistol', 'saber' (a hero's own C_<Hero>_Stand_*, A_<Hero>_Jump_*
// and L_<Hero>_Stand_* cycles, made for a blade or empty hands), or 'empty'.
// The hand check: a figure's walk, run, idle and jump hold what it carries.
//   holdOf(source)                 → 'rifle' | 'pistol' | 'saber' | 'empty' | null (not a game name)
//   holdsFor(key)                  → the holds a stance's clips may show
const HERO = /^(?:[ACLP])_(?:Luke|Vader|Anakin|ObiWan|Dooku|Maul|Palpatine)_(?:Stand|Jump|StandIdle)/;
export function holdOf(source) {
  if (typeof source !== 'string' || !source) return null;
  if (/Rifle|Lmg|Heavy/.test(source)) return 'rifle';
  if (/Pistol/.test(source)) return 'pistol';
  if (/Unarmed/.test(source)) return 'empty';
  if (HERO.test(source)) return 'saber';
  return null;
}
export const holdsFor = (key) => (key === 'own' ? ['saber', 'empty'] : key === 'p' ? ['pistol'] : key === 't' || key === 'l' ? ['rifle'] : UNARMED[key] ? ['empty'] : []);
