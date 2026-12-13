import { peopleIn } from './rules';
import { SAY } from './say';
import { TALK_TO } from './goals';
import { lineHold } from './living';
import { nameOf } from './dimensions/names';

// The authored cast determines who exists here. Walking residents and
// hunters must also have a current position from their simulation.
export function residentFocus(morty, cast, live, preferred = null, canSee = () => true) {
  let best = null, bestDistance = Infinity;
  for (const person of cast) {
    const pose = live?.find(p => p.id === person.id);
    if ((!pose && !person.rendered && (person.roams || person.ai?.hunt || person.ai?.wander)) || pose?.dead || pose?.hunting || pose?.visible === false) continue;
    const at = pose ?? person;
    if (Math.abs((at.y ?? person.y ?? 0) - (morty.y ?? 0)) > 2) continue;
    const dx = at.x - morty.x, dz = at.z - morty.z;
    const distance = Math.hypot(dx, dz);
    if (distance > 3.2 || (distance > 0.6 && dx * Math.cos(morty.face) - dz * Math.sin(morty.face) < 0.35 * distance)) continue;
    if (person.id !== preferred && distance >= bestDistance) continue;
    if (!canSee(morty, at)) continue;
    best = { ...person, x: at.x, z: at.z };
    bestDistance = distance;
    if (person.id === preferred) break;
  }
  return best;
}

// Sample before the same frame reaches the ordinary movement and combat bindings.
export function residentPad({ worldPad, available, scene, s, done, conversation, act, say }) {
  const spotId = s.near?.kind === 'spot' ? s.near.id : null;
  const speakerId = spotId && SAY[spotId] ? TALK_TO[spotId] ?? spotId : null;
  let person = null;
  if (worldPad && available) {
    // Refresh on a hold or a change of area immediately. While idle the
    // hint needs only an occasional sample of the moving cast.
    const changed = s.castArea !== s.area || s.castDone !== done;
    if (changed) {
      s.castArea = s.area;
      s.castDone = done;
      s.castRows = peopleIn(s.area, s.castDone);
    }
    if (changed || worldPad.lt || worldPad.ltv >= 0.5 || s.t >= (s.castAt ?? 0)) {
      const residents = scene.act(s.area, 'residents');
      const poses = Array.isArray(residents) ? null : scene.act(s.area, 'npcs');
      s.castPerson = residentFocus(s.m, Array.isArray(residents) ? residents : s.castRows, poses, speakerId, (from, to) => scene.canSeeResident(s.area, from, to));
      s.castAt = s.t + 0.12;
    }
    person = s.castPerson;
  }
  const personName = SAY[spotId]?.who && person?.id === speakerId ? SAY[spotId].who : person?.name ?? nameOf(person?.who ?? person?.id) ?? person?.who ?? person?.id;
  const social = conversation.sample(worldPad, person?.id ?? null, available, personName);
  if (social.action && social.target === person?.id) {
    if (person.id === speakerId) act(social.action);
    else {
      const memoryId = s.area + '/' + person.id;
      const line = conversation.respond(memoryId, social.action, s.t) ?? person.ai?.bark?.lines?.[0] ?? 'I’m listening.';
      say({ kind: 'say', who: personName, text: line });
      s.talk = { id: person.id, n: ++s.talkN, hold: lineHold(line), x: person.x, z: person.z, at: s.t, area: s.area };
    }
  }
  return social.pad;
}
