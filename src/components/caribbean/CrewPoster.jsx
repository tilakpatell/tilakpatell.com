import { useCallback, useEffect, useRef, useState } from 'react';
import { createConversation } from '../../lib/ai/conversation';
import { PAD_CONVERSATION } from '../games/padConversation';

export default function CrewPoster({ member, art, caption, label, onHelp }) {
  const control = useRef(null);
  const [respond] = useState(() => createConversation());
  const [reply, setReply] = useState(null);
  const [hint, setHint] = useState('');
  const address = useCallback((action) => {
    const line = respond(member.id, action, performance.now() / 1000);
    setReply(line);
    if (!line) onHelp();
  }, [member.id, onHelp, respond]);
  useEffect(() => {
    const button = control.current;
    const receive = ({ detail }) => {
      setHint(detail.hint);
      if (detail.action) address(detail.action);
    };
    button.addEventListener(PAD_CONVERSATION, receive);
    return () => button.removeEventListener(PAD_CONVERSATION, receive);
  }, [address]);

  const instructionId = 'crew-pad-' + member.id;
  return (
    <li className="cb-poster">
      <p className="cb-poster-head">Wanted</p>
      <img src={art} alt="" width="600" height="800" loading="lazy" decoding="async" />
      <h3 className="cb-poster-name">{member.name}</h3>
      <p className="cb-poster-of">{member.of}</p>
      <p className="cb-poster-charge" aria-live="polite">{reply ?? caption}</p>
      <p className="cb-poster-reward">Reward · {member.reward}</p>
      <button ref={control} type="button" className="cb-poster-act" data-pad-conversation={member.id} aria-describedby={hint ? instructionId : undefined} onClick={() => address('talk')}>
        {label}
      </button>
      {hint && <p id={instructionId} className="cb-poster-of" aria-live="polite">{hint}</p>}
      <details className="cb-poster-conversation">
        <summary>Speak to {member.name}</summary>
        <div>
          <button type="button" onClick={() => address('greet')}>Greet</button>
          <button type="button" onClick={() => address('challenge')}>Challenge</button>
        </div>
      </details>
    </li>
  );
}
