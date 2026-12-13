// The wallet's hooks alone, for the shell's providers (the skill tree's,
// hangar/skills/SkillsProvider.jsx): ./wallet.js lends these too, with the
// levels and what each deed pays, which bring the economy and through it the
// ships' tables, so a provider above every page reads the wallet here and
// a Classic visit loads none of that.

export { useWallet, useWalletValue } from '../useWallet';
export { tellSkills } from '../skillsTaken';
