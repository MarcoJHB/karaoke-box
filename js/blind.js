// The laptop's side of the buzzer blind test.
import { Blind } from './blindgame.js?v=mybu0r7h';
import { SONGS } from './songs.js?v=mybu0r7h';
import { openRoom, newCode } from './link.js?v=mybu0r7h';
import { qr, joinUrl } from './qr.js?v=mybu0r7h';
import { SOUNDS, playSound } from './sounds.js?v=mybu0r7h';
import { read, write } from './store.js?v=mybu0r7h';

const LISTEN = 45; // seconds of music before a song is given up
const ANSWER = 20;
const NEXT = 9;

export function setupBlind({ h, icon, toast, engine }) {
  const $ = (id) => document.getElementById(id);
  const layer = $('blind');
  const panel = $('blindPanel');
  let game = null; let room = null; let code = ''; let online = false; let visible = false; let paused = null;
  let loading = false; let left = 0; let fails = 0; let waiting = [];
  const people = new Map(); // connection -> player
  const fresh = () => new Blind(SONGS, { avoid: read('played', []) });
  const active = () => !!game && !['lobby', 'won'].includes(game.phase);
  const btn = (textContent, onclick, className = '') => h('button', { textContent, onclick, className });

  function open(restore) {
    if (!restore) { code = newCode(); game = fresh(); }
    online = false;
    room?.close();
    people.clear();
    room = openRoom(code, {
      ready() { online = true; draw(); },
      trouble() { /* the relay may still be up, and the direct route keeps retrying */ },
      left(conn) {
        const p = people.get(conn);
        people.delete(conn);
        if (p && ![...people.values()].includes(p)) { if (game.phase === 'lobby') game.remove(p); else p.on = false; }
        update();
      },
      message: onMessage,
    });
  }
  function onMessage(conn, msg) {
    if (msg.t === 'hello') {
      const p = game.join(typeof msg.pid === 'string' ? msg.pid.slice(0, 64) : '', msg.name);
      if (!p) { room.send(conn, { t: 'full' }); return; }
      people.set(conn, p);
      update();
      return;
    }
    const p = people.get(conn);
    if (!p) return;
    if (msg.t === 'start' && (game.phase === 'lobby' || game.phase === 'won')) start();
    else if (msg.t === 'leave') { people.delete(conn); drop(p); }
    else if (msg.t === 'buzz') buzz(p, msg);
    else if (msg.t === 'answer') answer(p, msg);
    else if (msg.t === 'sing' && p === game.buzzer) sing();
    else if (msg.t === 'next' && (game.phase === 'reveal' || (game.phase === 'sing' && p === game.buzzer))) next();
  }
  function drop(p) {
    const answering = game.phase === 'answer' && game.buzzer === p;
    game.remove(p);
    if (!game.players.length && game.phase !== 'lobby') { end(); return; }
    if (answering) { left = LISTEN; engine.resume(); }
    update();
  }

  function start() {
    if (!game.players.length) return;
    if (engine.busy() && game.phase !== 'won') { toast('Finish or end the other game first.'); return; }
    if (game.phase === 'won') { const { players } = game; game = fresh(); game.players = players; }
    if (game.start()) playSong();
  }
  function playSong() {
    loading = true;
    waiting = [];
    left = LISTEN;
    const { song, round } = game;
    write('played', [...read('played', []).filter((x) => x !== song.id), song.id].slice(-220));
    update();
    engine.mystery({ artist: song.artist, track: song.title, title: song.title, videoId: song.id }, {
      playing() { if (game?.round === round && loading) { loading = false; fails = 0; update(); } },
      ended() { if (game?.phase === 'listen') giveUp(); else if (game?.phase === 'sing') next(); },
      failed() {
        if (game?.round !== round) return;
        if (game.phase !== 'listen') { next(); return; }
        fails += 1;
        if (fails > 6) { fails = 0; loading = false; toast('YouTube isn’t playing videos right now. Check your connection, then skip the song.'); update(); return; }
        game.song = game.draw(); // quietly swap in another song
        playSong();
      },
    });
  }

  const chosen = () => read('buzzer', 'gameshow');
  const honk = (id = chosen()) => playSound(id, read('settings', {}).volume ?? 100);
  // Slower connections would lose every close race. So wait a moment, take each phone's delay
  // into account, and give it to whoever really pressed first.
  function buzz(p, msg) {
    if (loading || !game.canBuzz(p.pid, msg.round) || waiting.some((w) => w.p === p)) return;
    const lag = Number.isFinite(msg.lag) ? Math.min(400, Math.max(0, msg.lag)) / 2 : 0;
    waiting.push({ p, at: performance.now() - lag });
    if (waiting.length > 1) return;
    const { round } = game;
    engine.pause();
    honk();
    setTimeout(() => {
      const first = waiting.sort((a, b) => a.at - b.at).find((w) => game.canBuzz(w.p.pid, round));
      waiting = [];
      if (!first) { if (game.phase === 'listen' && game.round === round) engine.resume(); return; }
      game.buzz(first.p.pid, round);
      left = ANSWER;
      update();
    }, 200);
  }
  function answer(p, msg) {
    const r = game.answer(p.pid, msg);
    if (!r) return;
    if (game.phase === 'listen') left = Math.max(LISTEN - 20, 15); else left = NEXT;
    engine.resume();
    update();
  }
  function giveUp() { game.giveUp(); left = NEXT; engine.resume(); update(); }
  function sing() {
    if (game.phase !== 'reveal' || !(game.result.title && game.result.artist)) return;
    game.phase = 'sing';
    engine.reveal(game.buzzer.name);
    update();
  }
  function next() { if (game.next()) playSong(); }
  function end() {
    loading = false;
    if (engine.busy()) engine.release();
    const { players } = game;
    game = fresh();
    shown.clear();
    game.players = players.filter((p) => p.on).map((p) => ({ ...p, score: 0 }));
    update();
  }
  setInterval(() => {
    if (!active() || loading || waiting.length || game.phase === 'sing') return;
    left -= 1;
    if (left <= 0) {
      if (game.phase === 'listen') giveUp();
      // A second's grace, as the phone sends whatever was typed when its own clock runs out.
      else if (game.phase === 'answer') { if (left < -1) answer(game.buzzer, { round: game.round }); }
      else next();
      return;
    }
    const el = $('blindLeft');
    if (el) el.textContent = game.phase === 'reveal' ? `Next song in ${left}` : left;
  }, 1000);

  function update() {
    for (const [conn, p] of people) room.send(conn, { t: 'state', ...game.view(p.pid), loading, left });
    try { sessionStorage.setItem('karaoke-box:blind', JSON.stringify(active() ? { code, game: game.save() } : null)); } catch { /* only used after a reload */ }
    draw();
  }

  /* Big screen */
  // A race to ten. Bars grow and rows slide past each other, and carry on smoothly if the screen is redrawn meanwhile.
  const COLORS = ['#1fdf64', '#45b0ec', '#ec6bb4', '#f2a541', '#9d8bff', '#f0693c', '#2cc4b1', '#e8d44d', '#ff8fa3', '#7ee0ff', '#c5f06b', '#d3a4ff'];
  const colors = new Map();
  const colorOf = (p) => { if (!colors.has(p.pid)) colors.set(p.pid, COLORS[colors.size % COLORS.length]); return colors.get(p.pid); };
  const shown = new Map(); // player id -> { score, rank, move }
  const MOVE = 1100;
  function race() {
    const list = game.ranking();
    const now = performance.now();
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el = h('div', { className: `race${list.length > 5 ? ' many' : ''}` });
    el.style.setProperty('--n', list.length);
    list.forEach((p, rank) => {
      const score = p.score || 0;
      const was = shown.get(p.pid);
      let move = was?.move;
      if (was && (was.score !== score || was.rank !== rank)) move = { score: was.score, rank: was.rank, at: now };
      shown.set(p.pid, { score, rank, move });
      const width = (n) => `${Math.min(100, (n / game.goal) * 100)}%`;
      const bar = h('i', { style: `width:${width(score)};background:${colorOf(p)}` });
      const row = h('div', { className: `racer${p === game.buzzer ? ' hot' : ''}${game.locked.has(p.pid) && game.phase === 'listen' ? ' out' : ''}${p.on ? '' : ' off'}` },
        h('span', {}, rank === 0 && score ? crown() : null, h('em', { textContent: p.name })), h('div', {}, bar), h('b', { textContent: score }));
      el.append(row);
      if (move && now - move.at < MOVE && !calm) {
        const from = now - move.at;
        const run = (node, frames) => { const a = node.animate(frames, { duration: MOVE, easing: 'cubic-bezier(.3,1.25,.5,1)' }); a.currentTime = from; };
        if (move.score !== score) run(bar, [{ width: width(move.score) }, { width: width(score) }]);
        if (move.rank !== rank) { run(row, [{ transform: `translateY(calc(${move.rank - rank} * (100% + var(--gap))))` }, { transform: 'none' }]); if (move.rank > rank) row.style.zIndex = 1; }
      }
    });
    return el;
  }
  const crown = () => icon('M4 18h16l1.2-10-5.2 3.6L12 5l-4 6.6L2.8 8z', true);
  const bars = () => h('div', { className: `bars${loading || game.phase !== 'listen' ? ' still' : ''}`, 'aria-hidden': 'true' }, ...Array.from({ length: 9 }, () => h('i')));
  const said = (g) => [g.title, g.artist].filter(Boolean).join(' by ') || 'nothing';
  function drawLayer() {
    layer.hidden = !(visible || active()) || game?.phase === 'sing';
    if (layer.hidden) return;
    if (paused) {
      layer.replaceChildren(h('p', { className: 'big', textContent: 'Game paused' }), h('p', { className: 'sub', textContent: 'The page was reloaded. Phones will reconnect by themselves.' }),
        h('div', { className: 'actions' }, btn('Carry on', resume, 'go'), btn('End game', () => { paused = null; open(); update(); })));
      return;
    }
    if (game.phase === 'lobby') {
      const n = game.players.length;
      layer.replaceChildren(h('div', { className: 'join' }, online ? qr(joinUrl(code)) : h('div', { className: 'qr wait', textContent: 'Opening the room' }),
        h('div', { className: 'joinText' }, h('p', { className: 'big', textContent: 'Scan to buzz' }),
          h('p', { className: 'sub', textContent: 'Hear a song, hit the buzzer first, then name it. One point for the song, one for the artist. First to 10 wins.' }),
          h('p', { className: 'code' }, 'Code ', h('b', { textContent: code })),
          h('div', { className: 'names' }, ...game.players.map((p) => h('span', { textContent: p.name }))),
          h('button', { className: 'go', textContent: n ? 'Start game' : 'Waiting for players', disabled: !n, onclick: start }))));
      return;
    }
    if (game.phase === 'listen') {
      const last = game.misses[game.misses.length - 1];
      layer.replaceChildren(h('p', { className: 'big', textContent: last ? `Not ${last.p.name}’s day. Anyone else?` : 'Know it? Buzz!' }), bars(),
        h('p', { className: 'sub' }, loading ? 'Getting the next song ready' : h('span', {}, 'Time left ', h('strong', { id: 'blindLeft', textContent: left }))), race());
      return;
    }
    if (game.phase === 'answer') {
      layer.replaceChildren(h('p', { className: 'big yes', textContent: `${game.buzzer.name} buzzed!` }), h('p', { className: 'count', id: 'blindLeft', textContent: left }),
        h('p', { className: 'sub', textContent: 'Type the song and the artist' }), race());
      return;
    }
    const s = game.song; const r = game.result; const won = game.phase === 'won'; const both = r.title && r.artist;
    layer.replaceChildren(
      h('p', { className: `big ${r.points ? 'yes' : 'no'}`, textContent: won ? `${game.buzzer.name} wins!` : r.points ? `${r.points === 2 ? '2 points' : '1 point'} for ${game.buzzer.name}!` : 'Nobody got it' }),
      h('div', { className: 'reveal' }, h('img', { src: `https://i.ytimg.com/vi/${s.id}/mqdefault.jpg`, alt: '' }), h('div', {}, h('b', { textContent: s.year }), h('span', { textContent: s.title }), h('small', { textContent: s.artist }))),
      h('p', { className: 'sub' }, game.lead && !won ? h('strong', { textContent: `${game.buzzer.name} takes the lead! ` }) : null, r.points === 1 ? `Got the ${r.title ? 'song' : 'artist'}, not the ${r.title ? 'artist' : 'song'}.` : ''), race(),
      h('div', { className: 'actions' }, ...(won ? [btn('Play again', start, 'go'), btn('Back to the lobby', end)]
        : [btn('Next song', next, 'go'), both ? btn('Sing it', sing) : null, h('span', { className: 'small', id: 'blindLeft', textContent: `Next song in ${left}` })].filter(Boolean))));
  }
  function drawPanel() {
    if (!visible) return;
    const on = active();
    const rows = game.ranking().map((p) => h('div', { className: `gplayer${on && p === game.buzzer ? ' turn' : ''}${p.on ? '' : ' off'}` },
      h('span', { textContent: p.name }), h('small', { textContent: p.on ? '' : 'Reconnecting' }), h('b', { textContent: p.score || 0 }),
      h('button', { className: 'icon', title: 'Remove', 'aria-label': `Remove ${p.name}`, onclick: () => { for (const [c, x] of people) if (x === p) { room.send(c, { t: 'removed' }); people.delete(c); } drop(p); } }, icon('M6 6l12 12M18 6 6 18')),
      h('div', { className: 'prog' }, h('i', { style: `width:${Math.min(100, ((p.score || 0) / game.goal) * 100)}%;background:${colorOf(p)}` }))));
    const near = game.phase === 'reveal' && !game.result.points ? game.misses.filter((m) => m.guess.title || m.guess.artist) : [];
    panel.replaceChildren(...[
      h('h2', { textContent: 'Blind Test' }),
      h('p', { className: 'small', textContent: on ? `First to ${game.goal} points wins. Late? Scan to join in.` : 'Everyone’s phone is a buzzer.' }),
      h('div', { className: 'gplayers' }, ...(rows.length ? rows : [h('p', { className: 'small', textContent: 'Nobody has joined yet.' })])),
      on ? null : h('div', { className: 'sounds', role: 'radiogroup', 'aria-label': 'Buzzer sound' }, h('h3', { textContent: 'Buzzer sound' }),
        ...SOUNDS.map((x) => { const b = h('button', { textContent: x.name, onclick: () => { write('buzzer', x.id); honk(x.id); drawPanel(); } }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', x.id === chosen()); return b; })),
      ...near.map((m) => h('button', { style: 'white-space:normal', textContent: `Count ${m.p.name}’s “${said(m.guess)}”`, onclick: () => { game.allow(m); left = NEXT; update(); } })),
      ...(on ? [game.phase === 'sing' ? btn('Done singing', next, 'go') : btn('Skip this song', next), btn('End game', end),
        h('div', { className: 'miniqr' }, qr(joinUrl(code)), h('span', {}, 'Code ', h('b', { textContent: code })))] : [])].filter(Boolean));
  }
  function draw() { if (game) { drawLayer(); drawPanel(); } }
  function resume() {
    if (engine.busy()) { toast('Finish or end the other game first.'); return; }
    game = Blind.restore(SONGS, paused.game);
    paused = null;
    open(true);
    game.deal();
    playSong();
  }
  try {
    const old = JSON.parse(sessionStorage.getItem('karaoke-box:blind'));
    if (old?.game?.players?.length) { paused = old; code = old.code; game = new Blind(SONGS); }
  } catch { /* nothing to resume */ }

  return {
    show(on) {
      visible = on;
      if (on && !game) open();
      if (!on && game?.phase === 'lobby' && !game.players.length && !paused) { room?.close(); room = null; game = null; }
      draw();
      if (!on && !active()) layer.hidden = true;
    },
    waiting: () => !!paused,
    active,
  };
}
