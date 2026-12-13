import { useEffect, useMemo, useRef, useState } from 'react';
import { readPad } from '../games/pad';
import { local } from '../../lib/hooks';
import { createWorldPad } from './pad';
import { ASK_MS, askOf, questionsOf } from './quiz';
import { createQuizLink } from './quizlink';
import { SAYS } from './quiztable';
import './quiz.css';

// “Who knows him best?”, the picture hall's quiz (./quiz.js its questions,
// ./quiztable.js a game's truth, ./quizlink.js the table between friends):
// a card over the hall, from the lobby (who's here, who hosts, ready, start)
// to the questions, the board after each and the winner. With friends it's
// played round the world's own room for it, sealed; alone, or offline, the
// same game with nothing sent, and the best kept here (`tp-dickansh-quiz`).
//
// The answers are four big buttons, by touch or mouse; 1 to 4 on the keys;
// and on a controller, its four face buttons, each answer marked with its
// own. The d-pad moves between the card's buttons and A presses one, B or
// Esc leaves. While it's open the card has the keys and the controller: the
// walk and the hall's own controls wait (it's a dialog, aria-modal, which
// the world's controller loop steps aside for).
//
// <QuizCard museum photos room online onClose />
// `room`: the hall's { room, key } (./hall.js roomOf), or null before it's
// made; `online`: the site's (useOnline: on, name, goOnline, suggest);
// `photos`: the friendship wall's, opened ([{ url, caption }], ./photos.js).

export const BEST_KEY = 'tp-dickansh-quiz';
const FACES = ['A', 'B', 'X', 'Y']; // (a controller's face buttons, in the answers' order)
const SAID_MS = 3200;

const best = () => {
  const b = local.get(BEST_KEY, null);
  return { best: Number.isFinite(b?.best) ? b.best : 0, played: Number.isInteger(b?.played) ? b.played : 0 };
};

export default function QuizCard({ museum, photos = [], room = null, online = null, onClose = () => {} }) {
  const [mode, setMode] = useState(null); // null (choosing), 'solo', 'friends'
  const [, setTick] = useState(0);
  const [said, setSaid] = useState({}); // id → { i, at }
  const [kept, setKept] = useState(best);
  const link = useRef(null);
  const card = useRef(null);
  const ended = useRef(null); // the round whose score was kept
  const canFriends = Boolean(online?.on && online?.name && room);

  // the table: made as you choose, let go as you leave or close
  useEffect(() => {
    if (!mode) return undefined;
    let gone = false;
    let made = null;
    (async () => {
      let join = null;
      if (mode === 'friends') {
        // (the QA scripts can hand in a room of their own, in development only)
        join = import.meta.env.DEV && window.__TOWN_RELAY__ ? await window.__TOWN_RELAY__() : (await import('../universe/shared/room')).joinAsVisitor;
      }
      if (gone) return;
      made = createQuizLink({
        join,
        key: mode === 'friends' ? room.key : null,
        room: room?.room ?? 'quiz',
        name: online?.name ?? 'You',
        answers: () => questions.current.map((q) => q.answer),
        onChange: () => setTick((n) => n + 1),
        onSay: (id, i) => setSaid((s) => ({ ...s, [id]: { i, at: Date.now() } })),
      });
      link.current = made;
      if (import.meta.env.DEV) window.__dkQuiz = made;
      setTick((n) => n + 1);
    })().catch(() => {});
    // (the clock on the card: a few times a second is smooth enough for a bar)
    const clock = setInterval(() => setTick((n) => n + 1), 200);
    return () => {
      gone = true;
      clearInterval(clock);
      made?.leave();
      link.current = null;
      if (import.meta.env.DEV && window.__dkQuiz === made) window.__dkQuiz = null;
    };
    // (the room and the name are read as the table is made: a new one is made only by choosing again)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const v = link.current?.view() ?? { s: null, left: 0, host: false, mine: -1, ready: false };
  const s = v.s;
  const seed = s?.seed ?? null;
  const count = s?.n ?? 0;
  const qs = useMemo(() => (seed == null ? [] : questionsOf(museum, seed, count)), [museum, seed, count]);
  const questions = useRef(qs);
  questions.current = qs;
  const q = s && s.q >= 0 ? qs[s.q] : null;
  const self = link.current?.self;
  const board = s
    ? Object.entries(s.players)
        .map(([id, p]) => ({ id, ...p }))
        .sort((a, b) => b.s - a.s || a.n.localeCompare(b.n))
    : [];

  // a game over: your score kept, if it's your best
  useEffect(() => {
    if (s?.phase !== 'end' || !self || ended.current === `${s.id}:${s.round}`) return;
    ended.current = `${s.id}:${s.round}`;
    const mine = s.players[self]?.s ?? 0;
    const was = best();
    const next = { best: Math.max(was.best, mine), played: was.played + 1 };
    local.set(BEST_KEY, next);
    setKept(next);
  }, [s, self]);

  // set words fade
  useEffect(() => {
    const ids = Object.keys(said);
    if (!ids.length) return undefined;
    const t = setTimeout(() => setSaid((x) => Object.fromEntries(Object.entries(x).filter(([, w]) => Date.now() - w.at < SAID_MS))), SAID_MS);
    return () => clearTimeout(t);
  }, [said]);

  const leave = () => {
    if (mode) setMode(null);
    else onClose();
  };
  const primary = () => {
    const l = link.current;
    if (!mode) return setMode(canFriends ? 'friends' : 'solo');
    if (!l || !s) return;
    if (s.phase === 'lobby') return v.host ? l.start() : l.ready(!v.ready);
    if (s.phase === 'end' && v.host) l.again();
  };
  const pick = (i) => link.current?.answer(i);

  // the keys: 1–4 answer, Enter the main button, Esc leaves; none of them reach the walk
  const onKey = (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      leave();
    } else if (s?.phase === 'ask' && /^[1-4]$/.test(e.key)) pick(Number(e.key) - 1);
  };

  // the controller: face buttons answer; otherwise the d-pad moves, A presses, B leaves
  const act = useRef(null);
  act.current = { s, pick, leave, primary };
  useEffect(() => {
    const sample = createWorldPad();
    const timer = setInterval(() => {
      const { pad, pressed } = sample(readPad(), document.hidden);
      if (!pad) return;
      const a = act.current;
      if (a.s?.phase === 'ask') {
        const i = ['a', 'b', 'x', 'y'].findIndex((k) => pressed[k]);
        if (i >= 0) a.pick(i);
        if (pressed.start) a.leave();
        return;
      }
      const buttons = [...(card.current?.querySelectorAll('button:not(:disabled)') ?? [])];
      const at = buttons.indexOf(document.activeElement);
      if (pressed.down || pressed.right) buttons[(at + 1) % buttons.length]?.focus();
      else if (pressed.up || pressed.left) buttons[(at - 1 + buttons.length) % buttons.length]?.focus();
      else if (pressed.a) {
        if (at >= 0) buttons[at].click();
        else a.primary();
      } else if (pressed.b || pressed.start) a.leave();
    }, 50);
    return () => clearInterval(timer);
  }, []);

  // the card takes the focus as it opens, so the keys are its own: on its main button (or the
  // first answer), so a controller's A or the Enter key does the next thing, never leaves
  useEffect(() => {
    const el = card.current;
    (el?.querySelector('.dk-quiz-main:not(:disabled), .dk-quiz-choice:not(:disabled)') ?? el?.querySelector('button'))?.focus({ preventScroll: true });
  }, [mode, s?.phase, v.host]);

  const photo = q?.kind === 'photo' ? photos.find((p) => p.caption === museum?.photos?.[q.photo]?.caption) : null;
  const hostName = s ? (s.players[s.host]?.n ?? 'the host') : '';
  const here = board.filter((p) => !p.off);
  const all = s?.phase === 'ask' ? here.filter((p) => p.a >= 0).length : 0;
  const sayRow = mode === 'friends' && s && (
    <div className="dk-quiz-says" role="group" aria-label="Say">
      {SAYS.map((w, i) => (
        <button key={w} type="button" className="dk-chip" onClick={() => link.current?.say(i)}>
          {w}
        </button>
      ))}
    </div>
  );
  const players = (scores) => (
    <ol className="dk-quiz-board">
      {board.map((p, n) => (
        <li key={p.id} data-off={p.off ? '' : undefined} data-you={p.id === self ? '' : undefined}>
          {scores && <span className="dk-quiz-place">{n + 1}</span>}
          <span className="dk-quiz-name">
            {p.n}
            {p.id === self && <span className="dk-quiz-tag">you</span>}
            {p.id === s.host && <span className="dk-quiz-tag">hosts</span>}
            {p.off && <span className="dk-quiz-tag">gone</span>}
          </span>
          {said[p.id] && <span className="dk-quiz-said">“{SAYS[said[p.id].i]}”</span>}
          {!scores && s.phase === 'lobby' && <span className="dk-quiz-ready">{p.r ? 'Ready' : 'Not yet'}</span>}
          {s.phase === 'ask' && <span className="dk-quiz-ready">{p.a >= 0 ? 'Locked in' : '…'}</span>}
          {scores && s.phase === 'show' && p.d > 0 && <span className="dk-quiz-gain">+{p.d}</span>}
          {scores && <span className="dk-quiz-score">{p.s}</span>}
        </li>
      ))}
    </ol>
  );

  let body;
  if (!mode) {
    body = (
      <>
        <p className="dk-quiz-lede">Eight questions about him, from the museum. Answer quicker, score more.</p>
        <div className="dk-quiz-actions">
          {canFriends ? (
            <button type="button" className="dk-chip dk-quiz-main" onClick={() => setMode('friends')}>
              Play with friends
            </button>
          ) : online?.goOnline ? (
            <button type="button" className="dk-chip dk-quiz-main" onClick={() => online.goOnline(online.suggest?.())} disabled={!room}>
              Go online to play with friends
            </button>
          ) : null}
          <button type="button" className="dk-chip" onClick={() => setMode('solo')}>
            Play alone
          </button>
        </div>
        {kept.played > 0 && <p className="dk-quiz-note">Your best: {kept.best} over {kept.played} {kept.played === 1 ? 'game' : 'games'}.</p>}
      </>
    );
  } else if (!s) {
    body = (
      <p className="dk-quiz-lede" role="status">
        Looking for friends at the table…
      </p>
    );
  } else if (s.phase === 'lobby') {
    const others = here.filter((p) => p.id !== self);
    const waiting = others.filter((p) => !p.r).length;
    body = (
      <>
        <p className="dk-quiz-lede">{mode === 'solo' ? 'Just you. Ready when you are.' : others.length ? `${here.length} at the table. ${v.host ? 'You host.' : `${hostName} hosts.`}` : 'No one else yet. Friends who open the quiz in the hall join this table.'}</p>
        {mode === 'friends' && players(false)}
        <div className="dk-quiz-actions">
          {v.host ? (
            <button type="button" className="dk-chip dk-quiz-main" onClick={() => link.current?.start()}>
              {mode === 'solo' || !others.length ? 'Start' : waiting ? `Start anyway (${waiting} not ready)` : 'Start: everyone’s ready'}
            </button>
          ) : (
            <button type="button" className="dk-chip dk-quiz-main" aria-pressed={v.ready} onClick={() => link.current?.ready(!v.ready)}>
              {v.ready ? `Ready: waiting for ${hostName}` : 'I’m ready'}
            </button>
          )}
        </div>
        {sayRow}
      </>
    );
  } else if (s.phase === 'count') {
    body = (
      <p className="dk-quiz-count" aria-live="assertive">
        {Math.max(1, Math.ceil(v.left / 1000))}
      </p>
    );
  } else if ((s.phase === 'ask' || s.phase === 'show') && q) {
    const showing = s.phase === 'show';
    body = (
      <>
        <div className="dk-quiz-top">
          <span>
            Question {s.q + 1} of {s.n}
          </span>
          {!showing && mode === 'friends' && (
            <span>
              {all} of {here.length} in
            </span>
          )}
        </div>
        {!showing && (
          <div className="dk-quiz-clock" aria-hidden="true">
            <span style={{ transform: `scaleX(${Math.min(1, v.left / ASK_MS)})` }} />
          </div>
        )}
        <p className="dk-quiz-ask">{askOf(q)}</p>
        {q.kind === 'photo' && (photo ? <img className="dk-quiz-photo" src={photo.url} alt="The photo the question is about" /> : <p className="dk-quiz-note">The photo is still opening.</p>)}
        <div className="dk-quiz-choices">
          {q.choices.map((c, i) => (
            <button key={c} type="button" className="dk-quiz-choice" disabled={showing || v.mine >= 0} data-mine={v.mine === i ? '' : undefined} data-right={showing && i === q.answer ? '' : undefined} data-wrong={showing && v.mine === i && i !== q.answer ? '' : undefined} onClick={() => pick(i)}>
              <kbd className="hud-cap">{FACES[i]}</kbd>
              <span>{c}</span>
            </button>
          ))}
        </div>
        {showing ? (
          <>
            <p className="dk-quiz-note" role="status">
              {v.mine === q.answer ? `Right: +${s.players[self]?.d ?? 0}` : v.mine >= 0 ? 'Not that one.' : 'Out of time.'}
            </p>
            {players(true)}
            {sayRow}
          </>
        ) : (
          v.mine >= 0 && <p className="dk-quiz-note">Locked in. {mode === 'friends' && all < here.length ? 'Waiting for the others…' : ''}</p>
        )}
      </>
    );
  } else if (s.phase === 'end') {
    const top = board[0];
    const tie = board[1] && board[1].s === top?.s;
    body = (
      <>
        <p className="dk-quiz-win">{mode === 'solo' ? `${top?.s ?? 0} points` : tie ? 'A tie at the top' : top?.id === self ? 'You know him best' : `${top?.n} knows him best`}</p>
        {mode === 'friends' && players(true)}
        <p className="dk-quiz-note">Your best: {kept.best}.</p>
        <div className="dk-quiz-actions">
          {v.host ? (
            <button type="button" className="dk-chip dk-quiz-main" onClick={() => link.current?.again()}>
              Play again
            </button>
          ) : (
            <span className="dk-quiz-note">{hostName} can start another.</span>
          )}
        </div>
        {sayRow}
      </>
    );
  } else {
    body = <p className="dk-quiz-lede">The museum has too little to ask about.</p>;
  }

  return (
    <div ref={card} className="dk-quiz hud" role="dialog" aria-modal="true" aria-labelledby="dk-quiz-title" onKeyDown={onKey} onKeyUp={(e) => e.stopPropagation()}>
      <div className="dk-quiz-head">
        <h2 id="dk-quiz-title">Who knows him best?</h2>
        <button type="button" className="dk-chip" onClick={leave}>
          {mode ? (mode === 'friends' ? 'Leave the table' : 'Stop') : 'Close'}
        </button>
      </div>
      {body}
    </div>
  );
}
