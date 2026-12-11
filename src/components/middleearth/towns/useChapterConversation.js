import { useState } from 'react';
import { useCastConversation } from '../../../runtime/useCastConversation';
import { useTownMenu } from './townMenu';

// During free walking, a resident may share the current chapter objective.
// A scripted scene keeps its own dialogue, choices and progression.
export function useChapterConversation(live, list, quests) {
  const menu = useTownMenu();
  const enabled = live && !list && !menu?.open;
  const [cast, controls] = useCastConversation(enabled);
  const [person, setPerson] = useState(null);
  function read(raw, scene, state, nextId, say) {
    const walking = enabled && !state.busy && !state.talk && state.mode === 'walk';
    const id = walking && raw ? scene.nearSpeaker(state) : null;
    if (id !== person) setPerson(id);
    const result = cast.sample(raw, id, walking);
    if (result.action) {
      const answer = cast.respond(result.target, result.action, state.t)
        ?? quests.find(quest => quest.id === nextId)?.blurb ?? 'Our work here is done.';
      say(result.target + ' · ' + answer);
    }
    return state.talk || !enabled ? null : result.pad;
  }
  return [read, person && controls ? person + ' · ' + controls : ''];
}
