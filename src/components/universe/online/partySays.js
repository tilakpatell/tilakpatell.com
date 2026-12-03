// Your party in words, as the online corner's line and the flight menu's
// Online tab both say it: whose it is, how many of it are online and what
// you're playing with them (the first of the expansions with a chip), and
// what waits in it (invites, lines you haven't read). Pure, tested.
//
//   partySays(online) → { says, waits }
//     online: useOnline()'s ({ party: { party, invites }, unread, x })
//     says: 'Not in a party' | 'Your party · 2 of 3 online · Hunt 2/5'
//     waits: '1 invite, 2 unread' | ''

export function partySays(online) {
  const party = online?.party?.party ?? null;
  const invites = online?.party?.invites?.length ?? 0;
  const unread = online?.unread ?? 0;
  const lead = party?.members.find((m) => m.leader) ?? null;
  const on = party ? party.members.filter((m) => m.present).length : 0;
  const says = !party ? 'Not in a party' : `${lead?.you ? 'Your party' : `${lead?.name ?? 'Their'}’s party`} · ${on} of ${party.members.length} online`;
  const waits = [invites && `${invites} ${invites === 1 ? 'invite' : 'invites'}`, unread && `${unread} unread`].filter(Boolean).join(', ');
  const playing = online?.x?.find((pack) => pack.view.chip)?.view.chip ?? null;
  return { says: playing ? `${says} · ${playing}` : says, waits };
}
