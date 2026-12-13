import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PARTY_SOLIDS } from './partywalk';
import { ARCH_SWAG, BOOM, CLIP, COUNT, DANCES, ENTRY, MUSIC, PARTY_VIEW, PLAYLIST, REVEAL, SLOW, VIDEOS, advance, cueAt, embedFor, embedListFor, embedPick, musicAfter, poseOf, titleAt } from './hero';

describe('the hero entry’s timeline', () => {
  it('counts down from five, a whole second each', () => {
    expect(cueAt(0).phase).toBe('count');
    expect(cueAt(0).n).toBe(5);
    expect(cueAt(0.99).n).toBe(5);
    expect(cueAt(1).n).toBe(4);
    expect(cueAt(COUNT - 0.01).n).toBe(1);
  });

  it('goes boom, then slow motion, then the reveal, then the party', () => {
    expect(cueAt(COUNT + 0.01).phase).toBe('boom');
    expect(cueAt(COUNT + BOOM + 0.01).phase).toBe('slowmo');
    expect(cueAt(COUNT + BOOM + SLOW + 0.01).phase).toBe('reveal');
    expect(cueAt(ENTRY + 0.01).phase).toBe('party');
    expect(ENTRY).toBe(COUNT + BOOM + SLOW + REVEAL);
  });

  it('runs each phase from nought to one', () => {
    expect(cueAt(COUNT).u).toBeCloseTo(0);
    expect(cueAt(COUNT + BOOM / 2).u).toBeCloseTo(0.5);
    expect(cueAt(COUNT + BOOM + SLOW / 4).u).toBeCloseTo(0.25);
    expect(cueAt(ENTRY + 100).u).toBe(1);
  });

  it('slows the party’s clock in slow motion only', () => {
    expect(cueAt(COUNT + BOOM + 1).speed).toBeLessThan(0.5);
    expect(cueAt(ENTRY + 1).speed).toBe(1);
    expect(cueAt(1).speed).toBe(1);
  });

  it('cuts to the party at the middle of the boom', () => {
    expect(cueAt(COUNT + 0.1).party).toBe(false);
    expect(cueAt(COUNT + BOOM * 0.6).party).toBe(true);
    expect(cueAt(ENTRY + 1).party).toBe(true);
  });

  it('holds at the last second of the count until the party is built', () => {
    let clock = 0;
    for (let i = 0; i < 400; i++) clock = advance(clock, 0.05, false);
    expect(clock).toBeLessThan(COUNT);
    expect(cueAt(clock).n).toBe(1);
    expect(advance(clock, 0.05, true)).toBeGreaterThan(clock);
  });

  it('keeps to the clock however slow the frames, a quarter-second at most', () => {
    expect(advance(0, 3, true)).toBeCloseTo(0.25);
    expect(advance(1, -1, true)).toBe(1);
  });

  it('puts the title cards up in slow motion, in order', () => {
    const seen = [];
    for (let t = 0; t < ENTRY + 2; t += 0.05) {
      const card = titleAt(t);
      if (card && seen.at(-1) !== card.id) seen.push(card.id);
    }
    expect(seen).toEqual(['presents', 'introducing', 'name', 'mass']);
    expect(titleAt(1)).toBe(null);
    expect(titleAt(ENTRY + 1)).toBe(null);
  });
});

describe('the dances', () => {
  it('gives every dance a finite, bounded pose at any moment', () => {
    for (const kind of DANCES) {
      for (let t = 0; t < 12; t += 0.137) {
        const p = poseOf(kind, t, 3);
        for (const v of [p.bob, p.sway, p.twist, p.lean, p.nod, ...p.fwd, ...p.out, ...p.elbow, ...p.hip, ...p.knee]) {
          expect(Number.isFinite(v)).toBe(true);
          expect(Math.abs(v)).toBeLessThan(Math.PI);
        }
        expect(p.bob).toBeGreaterThanOrEqual(kind === 'sit' || kind === 'eat' ? -0.5 : -0.4);
        expect(p.bob).toBeLessThan(0.5);
      }
    }
  });

  it('sits the Tiffin House’s guests down, eats with the right hand, and carries plates in both', () => {
    const sit = poseOf('sit', 1, 0);
    expect(sit.bob).toBeLessThan(-0.4);
    expect(Math.min(...sit.hip)).toBeGreaterThan(1.3);
    let reach = 0;
    for (let t = 0; t < 4; t += 0.1) reach = Math.max(reach, poseOf('eat', t, 0).elbow[1]);
    expect(reach).toBeGreaterThan(2);
    const carry = poseOf('carry', 0.3, 0);
    expect(Math.min(...carry.fwd)).toBeGreaterThan(0.7);
  });

  it('jumps the floor up between beats and lands it on the beat', () => {
    const beat = 60 / 128;
    expect(poseOf('jump', beat * 0.5, 0).bob).toBeGreaterThan(0.3);
    expect(poseOf('jump', beat * 3, 0).bob).toBeLessThan(0.02);
    expect(poseOf('handsup', 1, 0).out[0]).toBeGreaterThan(2);
  });

  it('crouches the tigers low with their claws up at the face, the whole time', () => {
    for (let t = 0; t < 6; t += 0.2) {
      const p = poseOf('tiger', t, 3);
      expect(p.bob).toBeLessThan(-0.12);
      expect(Math.min(...p.knee)).toBeGreaterThan(0.5);
      expect(Math.min(...p.fwd)).toBeGreaterThan(1);
      expect(Math.min(...p.elbow)).toBeGreaterThan(0.8);
    }
  });

  it('kicks a knee up and flings an arm over the head in theenmaar, the other side each beat', () => {
    const beat = 60 / 128;
    const left = poseOf('theenmaar', beat * 0.25, 0);
    const right = poseOf('theenmaar', beat * 0.75, 0);
    expect(left.knee[0]).toBeGreaterThan(0.6);
    expect(right.knee[1]).toBeGreaterThan(0.6);
    expect(Math.max(...left.out)).toBeGreaterThan(2);
  });

  it('is the same pose for the same moment and seed', () => {
    expect(poseOf('bolly', 2.5, 7)).toEqual(poseOf('bolly', 2.5, 7));
    expect(poseOf('bolly', 2.5, 7)).not.toEqual(poseOf('bolly', 2.5, 8));
  });

  it('keeps the Pushpa hand at the chin the whole time', () => {
    for (let t = 0; t < 8; t += 0.25) {
      const p = poseOf('pushpa', t, 1);
      expect(p.fwd[1]).toBeGreaterThan(1.3);
      expect(p.elbow[1]).toBeGreaterThan(1.8);
    }
  });

  it('falls back to a sway for a dance it doesn’t know', () => {
    const p = poseOf('nonsense', 1, 1);
    expect(Number.isFinite(p.sway)).toBe(true);
  });
});

describe('the playlist and the screen', () => {
  it('has the birthday video and the album as YouTube ids', () => {
    expect(VIDEOS.birthday).toBe('7GrxUtMTMcg');
    for (const id of Object.values(VIDEOS)) expect(id).toMatch(/^[\w-]{11}$/);
    expect(PLAYLIST.tracks.length).toBeGreaterThan(5);
    expect(PLAYLIST.tracks[0].title).toMatch(/Dhurandhar/);
  });

  it('plays the wall silent, on a loop, with no controls', () => {
    const src = new URL(embedFor(VIDEOS.birthday, { origin: 'https://example.com', wall: true }));
    expect(src.origin).toBe('https://www.youtube-nocookie.com');
    expect(src.pathname).toBe(`/embed/${VIDEOS.birthday}`);
    expect(src.searchParams.get('mute')).toBe('1');
    expect(src.searchParams.get('loop')).toBe('1');
    expect(src.searchParams.get('playlist')).toBe(VIDEOS.birthday);
    expect(src.searchParams.get('controls')).toBe('0');
    expect(src.searchParams.get('origin')).toBe('https://example.com');
  });

  it('plays the music out loud from a second', () => {
    const src = new URL(embedFor(VIDEOS.album, { origin: 'https://example.com', start: 42.8 }));
    expect(src.searchParams.get('mute')).toBe(null);
    expect(src.searchParams.get('autoplay')).toBe('1');
    expect(src.searchParams.get('start')).toBe('42');
  });

  it('refuses an id that isn’t one', () => {
    expect(embedFor('nope', { origin: 'https://example.com' })).toBe(null);
  });

  it('asks YouTube’s own player when it’s told to', () => {
    expect(new URL(embedFor(VIDEOS.album, { player: 'https://www.youtube.com' })).origin).toBe('https://www.youtube.com');
  });

  it('falls from one source to the next when one won’t play, and to the hype beat after them all', () => {
    expect(MUSIC[0]).toBe('album');
    for (const m of MUSIC) expect(VIDEOS[m]).toMatch(/^[\w-]{11}$/);
    expect(musicAfter(new Set())).toBe('album');
    expect(musicAfter(new Set(['album']))).toBe('full');
    expect(musicAfter(new Set(['album', 'full']))).toBe('score');
    expect(musicAfter(new Set(MUSIC))).toBe('hype');
    expect(musicAfter(new Set(['full']))).toBe('album');
  });
});

describe('playlists through the player', () => {
  it('plays a list, and loops it muted on the wall', () => {
    const url = new URL(embedListFor('PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG', { origin: 'https://tilakpatell.com' }));
    expect(url.pathname).toBe('/embed/videoseries');
    expect(url.searchParams.get('list')).toBe('PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG');
    expect(url.searchParams.get('mute')).toBeNull();
    const wall = new URL(embedListFor('OLAK5uy_kAbCdEfGhIjKlMnOpQrStUvWxYz0123', { wall: true }));
    expect(wall.searchParams.get('mute')).toBe('1');
    expect(wall.searchParams.get('loop')).toBe('1');
    expect(embedListFor('bad list!')).toBeNull();
  });
  it('plays a pick of either kind', () => {
    expect(embedPick({ kind: 'video', id: '7GrxUtMTMcg' })).toContain('/embed/7GrxUtMTMcg?');
    expect(embedPick({ kind: 'list', id: 'PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG' })).toContain('/embed/videoseries?');
    expect(embedPick(null)).toBeNull();
  });
});

describe('the real entry', () => {
  it('holds nothing for the clip: the slow motion runs its own course under it', () => {
    let clock = COUNT + BOOM;
    for (let i = 0; i < 100; i++) clock = advance(clock, 0.1, true);
    expect(clock).toBeCloseTo(COUNT + BOOM + 10);
  });
  it('plays the birthday video from 2:30 to 3:55, out loud', () => {
    expect(CLIP).toEqual({ id: VIDEOS.birthday, start: 150, end: 235 });
    const url = new URL(embedFor(CLIP.id, { origin: 'https://x.test', start: CLIP.start, end: CLIP.end }));
    expect(url.searchParams.get('start')).toBe('150');
    expect(url.searchParams.get('end')).toBe('235');
    expect(url.searchParams.get('mute')).toBeNull();
    // (cued behind the count and told to play at the boom: not playing by itself)
    expect(new URL(embedFor(CLIP.id, { origin: 'https://x.test', start: CLIP.start, end: CLIP.end, autoplay: false })).searchParams.get('autoplay')).toBe('0');
    expect(url.searchParams.get('autoplay')).toBe('1');
  });
});

describe('the party’s own view', () => {
  it('opens on the carpet and the house, the cutouts at the gate below the frame', () => {
    const camera = new THREE.PerspectiveCamera(50, 1440 / 900, 0.1, 500);
    const [tx, ty, tz] = PARTY_VIEW.target;
    camera.position.set(tx, ty + Math.sin(PARTY_VIEW.pitch) * PARTY_VIEW.dist, tz + Math.cos(PARTY_VIEW.pitch) * PARTY_VIEW.dist);
    camera.lookAt(tx, ty, tz);
    camera.updateMatrixWorld();
    const seen = (x, y, z) => new THREE.Vector3(x, y, z).project(camera);
    // the cutouts (partywalk's solids twelve metres tall): every corner of their boxes, to their tops, under the frame
    const cutouts = PARTY_SOLIDS.filter((s) => s.box && s.y1 === 12);
    expect(cutouts).toHaveLength(2);
    for (const { box: [x0, x1, z0, z1], y1 } of cutouts)
      for (const x of [x0, x1]) for (const z of [z0, z1]) for (const y of [0, y1 + 0.5]) expect(seen(x, y, z).y, `${x} ${y} ${z}`).toBeLessThan(-1);
    // and the carpet, the dance floor and the house's front in it
    for (const [x, y, z] of [[0, 0, 30], [0, 0, 8], [0, 8, -26]]) {
      const p = seen(x, y, z);
      expect(Math.abs(p.x)).toBeLessThan(1);
      expect(Math.abs(p.y)).toBeLessThan(1);
    }
  });
});

describe('the garlands on the carpet’s arches', () => {
  it('hang from the arch, over a walker’s head and above the eye’s frame on foot', () => {
    expect(Math.hypot(ARCH_SWAG.x, ARCH_SWAG.y)).toBeLessThanOrEqual(3.45);
    const lowest = ARCH_SWAG.y - ARCH_SWAG.sag;
    expect(lowest).toBeGreaterThan(2.5);
    // stood 1.4 m short of the first arch (the walk's start), eyes at 1.7 m: above a 56° lens's top edge
    expect(Math.atan2(lowest - 1.7, 1.4)).toBeGreaterThan((56 / 2) * (Math.PI / 180));
  });
  it('poses into a kept pose exactly as into a new one, every dance, its arrays kept', () => {
    const kept = {};
    for (const kind of DANCES)
      for (const t of [0, 0.37, 1.9, 7.25])
        for (const seed of [0, 3.4]) {
          const was = { fwd: kept.fwd, out: kept.out };
          expect(poseOf(kind, t, seed, kept)).toEqual(poseOf(kind, t, seed));
          if (was.fwd) expect(kept.fwd).toBe(was.fwd);
          if (was.out) expect(kept.out).toBe(was.out);
        }
  });
});
