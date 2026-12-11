import { useEffect, useState } from 'react';
import { audioContext } from '../../lib/audio';
import { createPadRest } from '../../lib/padRest';
import { edges, readNavigationPad } from '../games/pad';
import { activePadModal } from '../games/padModal';
import { musicAudioStatus } from './world/pad';
import { MUSIC_BUTTONS, musicBank, musicKey } from './world/padNotes';

// Each instrument owns notes only while its playing surface has focus. The
// D-pad remains available to move to another instrument or a panel control.
export function useInstrumentPad(ref, instrument) {
  const [hint, setHint] = useState('');
  useEffect(() => {
    const target = ref.current;
    if (!target) return undefined;
    const ready = createPadRest();
    const held = new Map();
    let previous = null, bank = 0, timer = null, audioHint = '';
    const emit = (type, key, shiftKey = false) => target.dispatchEvent(new KeyboardEvent(type, { key, shiftKey, bubbles: true, cancelable: true }));
    const release = () => {
      for (const key of held.values()) emit('keyup', key);
      held.clear();
      ready(null, true);
      previous = null;
    };
    const sample = () => {
      const modal = activePadModal();
      const pad = ready(readNavigationPad(), document.hidden || !document.hasFocus() || (modal && !modal.contains(target)));
      const pressed = edges(pad, previous);
      previous = pad;
      for (const [button, key] of held) if (!pad?.[button]) {
        emit('keyup', key);
        held.delete(button);
      }
      if (!pad) { setHint(''); return; }
      bank = musicBank(instrument, bank, Number(!!pressed.rb) - Number(!!pressed.lb));
      const notes = MUSIC_BUTTONS.filter(button => pressed[button]).map(button => [button, musicKey(instrument, bank, button)]);
      if (pressed.rt && (instrument === 'sitar' || instrument === 'harmonium')) notes.push(['rt', ' ']);
      if (pressed.r3 && instrument === 'sitar') notes.push(['r3', 'ArrowUp']);
      if (notes.length) {
        const status = musicAudioStatus(audioContext());
        audioHint = status === 'waiting' ? ' Your browser needs a click or keyboard press to enable sound.' : status === 'unavailable' ? ' Sound is unavailable.' : '';
        if (status === 'ready') for (const [button, key] of notes) if (key) {
          held.set(button, key);
          emit('keydown', key, pad.lt);
        }
      }
      setHint(`Cross/A, Square/X and Triangle/Y play notes. L1/LB and R1/RB change the group (${bank + 1}).` + audioHint);
    };
    const start = () => {
      if (timer !== null) return;
      release();
      bank = 0;
      audioHint = '';
      sample();
      timer = setInterval(sample, 40);
    };
    const stop = () => {
      clearInterval(timer);
      timer = null;
      release();
      setHint('');
    };
    target.addEventListener('focus', start);
    target.addEventListener('blur', stop);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', release);
    if (document.activeElement === target) start();
    return () => {
      stop();
      target.removeEventListener('focus', start);
      target.removeEventListener('blur', stop);
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', release);
    };
  }, [ref, instrument]);
  return hint;
}
