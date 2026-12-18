// Conversations as data: who says what, the replies you can pick, and how
// it ends. { start, nodes: { id: { who, say, next?, choices?: [{ text, to }],
// end?: 'won' | 'lost' } } }. A node with choices waits for one; one with
// `next` goes on when you click; one with `end` finishes the conversation.

export const newTalk = (convo) => ({ at: convo.start, end: null });

// Whose voice someone you walk up to speaks in: their id without the scene
// it's for ('gimli-wood' is Gimli; 'strider-dawn' is Strider, whom
// lib/voiced.js hears as Aragorn), or none for the ones who say nothing
// aloud (the stone trolls, the man with a carrot).
const SILENT = new Set(['trolls', 'carrot']);
export function personVoice(id) {
  const who = typeof id === 'string' ? id.split('-')[0] : '';
  return who && !SILENT.has(who) ? who : null;
}

// Whose voice a conversation's line is said in: whoever says it, or its
// `voice` where the words in it are someone else's (the narrator, quoting
// Gollum; the Voice of Saruman, who is Saruman). Choice prompts ("What do you
// do?") and explicitly silent nodes are read on screen, never spoken aloud.
const PROMPT = /^What do you (do|say|ask him)\?$/i;
export function nodeVoice(node) {
  if (!node || node.silent) return null;
  if (!node.voice && typeof node.say === 'string' && PROMPT.test(node.say.trim())) return null;
  return node.voice ?? node.who ?? null;
}

export const talkNode = (convo, talk) => convo.nodes[talk.at] ?? null;

// On from where the talk is: by the choice picked, or to what comes next.
export function talkOn(convo, talk, choice = null) {
  if (talk.end) return talk;
  const node = talkNode(convo, talk);
  if (!node) return { ...talk, end: 'lost' };
  if (node.end) return { ...talk, end: node.end };
  if (node.choices) {
    const c = node.choices[choice];
    return c ? { at: c.to, end: null } : talk;
  }
  return node.next ? { at: node.next, end: null } : { ...talk, end: 'won' };
}
