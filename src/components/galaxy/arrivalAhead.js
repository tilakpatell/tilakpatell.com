// The first system’s comms can open on a battle before the ship even
// drops out of hyperspace. Ask for the same lines as the page and decode
// them into the cache playFile uses, without taking a turn on the radio.
import { loadBuffer, soundOn, voicesOn } from '../../lib/audio';
import { CLIPS } from '../../lib/clips';
import { voiceOf, voicedSrc } from '../../lib/voiced';
import { artooPhrase, crewById, speakerFor, startAhead, warmProps } from '../universe/shared/ahead';
import { flightHudReady } from './flightHudReady';
import { galaxyCrew } from './lines';
import { mine } from './warState';
import { battleSay } from './warVoice';

function opening(crew, sys, oath, battle) {
  // A front can open while the system loads. The unsworn crew’s question
  // is the same wherever that happens.
  if (!oath?.side) return battleSay({ sub: 'ask', sys }, crew.id);
  const { side, war } = oath;
  if (!battle?.fighting) return [];
  const against = battle.sides.find((s) => s !== side);
  return battleSay({ sub: 'front', sys, side, against, war }, crew.id, mine(war));
}

async function recording(crew, line) {
  const [who, text, clip] = line;
  const speaker = speakerFor(line, crew);
  if (!speaker) return;
  // As in Comms and sounds.speak, an explicit clip takes precedence.
  let src = CLIPS[clip]?.src;
  if (!src && speaker.voice === 'r2') src = CLIPS[artooPhrase(text).clip ?? 'r2Phrases'].src;
  if (!src && speaker.voice === 'chewie') src = CLIPS[/laugh/i.test(text) ? 'chewieLaugh' : 'chewieRoar'].src;
  const voice = voiceOf(speaker.voiced ?? who);
  if (!src && voice) src = await voicedSrc(voice, text);
  if (src) await loadBuffer(src);
}

export function arrivalAhead({ tier, ship, system, allegiance, reduced, battle, models }, onStep) {
  const jobs = models?.arrivals() ?? [];
  if (ship) jobs.push(['flight HUD', () => flightHudReady()]);
  // Both crash effects ask for the plate at createCrash’s default of
  // Mid even on Low. Promote that same deferred queue on every device.
  jobs.push(['props', () => warmProps({ tier: tier === 'low' ? 'mid' : tier, now: true })]);
  const crew = galaxyCrew(crewById(ship));
  if (crew && soundOn() && voicesOn()) {
    const lines = [crew.events.course, crew.launch];
    if (!reduced) lines.push(crew.arrive[system], opening(crew, system, allegiance, battle));
    for (const line of lines.flat()) if (line) jobs.push([`voice ${jobs.length}`, () => recording(crew, line)]);
  }
  return startAhead(jobs, { onStep });
}
