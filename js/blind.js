// The laptop's side of the buzzer blind test.
import { Blind, FIRE } from './blindgame.js?v=myc7y4lh';
import { stock, heardLately, heardNow, dropSong } from './stock.js?v=myc7y4lh';
import { openRoom, newCode } from './link.js?v=myc7y4lh';
import { qr, joinUrl } from './qr.js?v=myc7y4lh';
import { SOUNDS, playSound } from './sounds.js?v=myc7y4lh';
import { BUILD } from './fresh.js?v=myc7y4lh';
import { makeFinale, statsTable } from './finale.js?v=myc7y4lh';
import { face, colorOf } from './face.js?v=myc7y4lh';
import { read, write } from './store.js?v=myc7y4lh';

const LISTEN = 30; // seconds of music per song, however many people have a go
const ANSWER = 20;
const NEXT = 9;

export function setupBlind({ h, icon, toast, engine }) {
  const $ = (id) => document.getElementById(id);
  const layer = $('blind');
  const panel = $('blindPanel');
  let game = null; let room = null; let code = ''; let online = false; let visible = false; let paused = false;
  let loading = false; let left = 0; let fails = 0; let waiting = []; let startedAt = 0; let playedAt = 0; let first = null;
  let songs = []; // played this game, for the music at the end
  const people = new Map(); // connection -> player
  const fresh = () => new Blind(stock(), { avoid: heardLately() });
  const keep = () => { try { sessionStorage.setItem('karaoke-box:blind', JSON.stringify({ code, live: paused || active(), game: game.save() })); } catch { /* only used after a reload */ } };
  const active = () => !!game && !['lobby', 'won'].includes(game.phase);
  const btn = (textContent, onclick, className = '') => h('button', { textContent, onclick, className });

  function open(restore) {
    code ||= newCode(); // the same all evening, so a refresh never leaves phones behind
    if (!restore) { game = fresh(); }
    online = false;
    room?.close();
    people.clear();
    room = openRoom(code, {
      ready() { online = true; draw(); },
      trouble() { /* the relay may still be up, and the direct route keeps retrying */ },
      left(conn) {
        const p = people.get(conn);
        people.delete(conn);
        if (p && ![...people.values()].includes(p)) { p.on = false; }
        update();
      },
      message: onMessage,
    });
    keep();
  }
  setInterval(() => { if (game && !paused && game.prune(Date.now())) update(); }, 5000);
  function onMessage(conn, msg) {
    if (msg.t === 'hello') {
      if (msg.build !== BUILD) window.dispatchEvent(new Event('karaoke-version'));
      const p = game.join(typeof msg.pid === 'string' ? msg.pid.slice(0, 64) : '', msg.name, msg.look);
      if (!p) { room.send(conn, { t: 'full' }); return; }
      for (const [c, x] of people) if (x === p && c !== conn) { people.delete(c); room.drop(c); } // the same phone, back on a new line
      people.set(conn, p);
      update();
      return;
    }
    const p = people.get(conn);
    if (!p || paused) return;
    if (game.phase === 'won' && msg.t === 'award') { finale.skip(); return; }
    if (game.phase === 'won' && msg.t === 'lobby') { end(); return; }
    if (msg.t === 'start' && (game.phase === 'lobby' || game.phase === 'won')) start();
    else if (msg.t === 'leave') { people.delete(conn); drop(p); }
    else if (msg.t === 'buzz') buzz(p, msg);
    else if (msg.t === 'answer') answer(p, msg);
    else if (msg.t === 'hold') hold(msg.on === true);
    else if (msg.t === 'sing' && p === game.buzzer) sing();
    else if (msg.t === 'next' && ((game.phase === 'reveal' && !game.held) || (game.phase === 'sing' && p === game.buzzer))) next();
  }
  function drop(p) {
    const answering = game.phase === 'answer' && game.buzzer === p;
    game.remove(p);
    if (!game.players.length && game.phase !== 'lobby') { end(); return; }
    if (answering) engine.resume();
    update();
  }

  function start() {
    if (!game.players.length) return;
    if (engine.busy() && game.phase !== 'won') { toast('Finish or end the other game first.'); return; }
    if (game.phase === 'won') { const { players } = game; game = fresh(); game.players = players; }
    finale.over();
    songs = [];
    game.recent = read('awards', []);
    game.fill(stock(), heardLately()); // songs found since the lobby opened can join in
    if (game.start()) playSong();
  }
  function playSong() {
    loading = true;
    waiting = [];
    first = null;
    const { song, round } = game;
    heardNow(song);
    update();
    engine.mystery({ artist: song.artist, track: song.title, title: song.title, videoId: song.id }, {
      toggle() { if (game.phase === 'sing') return false; if (game.phase === 'won') return finale.toggle(); hold(!game.held); return true; },
      playing() { if (game?.round === round && loading) { loading = false; playedAt = performance.now(); fails = 0; songs.push(song); update(); } },
      ended() { if (game?.phase === 'listen') giveUp(); else if (game?.phase === 'sing') next(); },
      failed() {
        if (game?.round !== round) return;
        dropSong(song);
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
    const lag = Number.isFinite(msg.lag) ? Math.min(400, Math.max(0, msg.lag)) / 2 : 0;
    const at = performance.now() - lag;
    // Just missed it: note how close they were.
    if (first && game.phase === 'answer' && at - first.at < 2000) { if (game.late(p.pid, msg.round, first.time + (at - first.at) / 1000)) update(); return; }
    if (loading || !game.canBuzz(p.pid, msg.round) || waiting.some((w) => w.p === p)) return;
    waiting.push({ p, at });
    if (waiting.length > 1) return;
    const { round } = game;
    const base = { pos: engine.at() || (performance.now() - playedAt) / 1000, now: performance.now() };
    const time = (t) => Math.max(0.1, base.pos + (t - base.now) / 1000);
    engine.pause();
    honk();
    setTimeout(() => {
      const line = waiting.sort((a, b) => a.at - b.at).filter((w) => game.canBuzz(w.p.pid, round));
      waiting = [];
      if (!line.length) { if (game.phase === 'listen' && game.round === round && !game.held) engine.resume(); return; }
      first = { at: line[0].at, time: time(line[0].at) };
      game.buzz(line[0].p.pid, round, first.time);
      for (const w of line.slice(1)) game.late(w.p.pid, round, time(w.at));
      left = ANSWER;
      startedAt = performance.now();
      update();
    }, 200);
  }
  function hold(on) {
    if (game.held === on || loading || waiting.length) return;
    if (!game.hold(on)) { toast('You can pause once they’ve answered.'); return; }
    if (on) engine.pause(); else music();
    update();
  }
  // Music carries on only while there is some of the 30 seconds left.
  const music = () => { if (engine.at() < LISTEN) engine.resume(); };
  function answer(p, msg) {
    const r = game.answer(p.pid, msg, (performance.now() - startedAt) / 1000);
    if (!r) return;
    first = null;
    if (game.phase !== 'listen') left = NEXT;
    if (game.phase === 'won') finale.begin(songs);
    if (game.phase !== 'won') music();
    update();
  }
  function giveUp() { game.giveUp(); left = NEXT; music(); update(); }
  function sing() {
    if (game.phase !== 'reveal' || !(game.result.title && game.result.artist)) return;
    game.phase = 'sing';
    game.held = false;
    engine.reveal(game.buzzer.name);
    engine.resume();
    update();
  }
  function next() { if (game.next()) playSong(); }
  function end() {
    loading = false;
    finale.over();
    if (engine.busy()) engine.release();
    const { players } = game;
    game = fresh();
    shown.clear();
    game.players = players.map((p) => ({ ...p, score: 0 }));
    update();
  }
  setInterval(() => {
    if (!game || loading || waiting.length || game.held || !['listen', 'reveal'].includes(game.phase)) return;
    const over = engine.at() >= LISTEN;
    if (game.phase === 'listen') {
      const el = $('blindLeft');
      if (el) el.textContent = remaining();
      if (over) { engine.pause(); giveUp(); }
    } else if (engine.heard() >= LISTEN) engine.pause();
  }, 150);
  const remaining = () => Math.max(0, Math.ceil(LISTEN - Math.max(0, engine.at())));
  setInterval(() => {
    if (!active() || loading || waiting.length || game.held || !['answer', 'reveal'].includes(game.phase)) return;
    left -= 1;
    if (game.phase === 'answer' && left <= 3 && left > 0) playSound(left === 1 ? 'last' : 'tick', read('settings', {}).volume ?? 100);
    if (left <= 0) {
      if (game.phase === 'reveal') next();
      // A second's grace, as the phone sends whatever was typed when its own clock runs out.
      else if (left < -1) answer(game.buzzer, { round: game.round });
      return;
    }
    const el = $('blindLeft');
    if (el) el.textContent = left;
  }, 1000);

  const n = (x) => (x === null ? '' : `${x.toFixed(1)}s`);
  const finale = makeFinale({
    h, getGame: () => game, engine, read, write, winner: (g) => g.buzzer, update, draw,
    table: (g) => [statsTable(h, ['Points', 'Right', 'Wrong', 'Fastest', 'Average', 'Best run', 'Games won'],
      g.ranking().map((p) => { const x = p.stats; return [p, p.score, x.right, x.wrong + x.blank, n(x.right ? x.fastest : null), n(x.right ? x.total / x.right : null), x.best, p.wins || 0]; }))],
  });

  function update() {
    for (const [conn, p] of people) room.send(conn, paused ? { t: 'state', build: BUILD, wait: true } : { t: 'state', build: BUILD, ...game.view(p.pid), loading, left });
    keep();
    draw();
  }

  /* Big screen */
  // A race to ten. Bars grow and rows slide past each other, and carry on smoothly if the screen is redrawn meanwhile.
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
      const row = h('div', { className: `racer${p === game.buzzer ? ' hot' : ''}${p.stats.streak >= FIRE ? ' burning' : ''}${game.locked.has(p.pid) && game.phase === 'listen' ? ' out' : ''}${p.on ? '' : ' off'}` },
        h('span', {}, rank === 0 && score ? crown() : null, p.stats.streak >= FIRE && game.phase !== 'lobby' ? h('u', { className: 'fire', textContent: '🔥', title: 'On fire' }) : null, h('em', { textContent: p.name }), face(p.look)), h('div', {}, bar), h('b', { textContent: score }));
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
      layer.replaceChildren(h('p', { className: 'big', textContent: 'Game paused' }), h('p', { className: 'sub', textContent: 'The page was reloaded. Everyone keeps their place.' }),
        h('div', { className: 'actions' }, btn('Carry on', resume, 'go'), btn('End game', () => { paused = false; end(); })));
      return;
    }
    if (game.phase === 'lobby') {
      const n = game.players.length;
      layer.replaceChildren(h('div', { className: 'join' }, online ? qr(joinUrl(code)) : h('div', { className: 'qr wait', textContent: 'Opening the room' }),
        h('div', { className: 'joinText' }, h('p', { className: 'big', textContent: 'Scan to buzz' }),
          h('p', { className: 'sub', textContent: 'Hear a song, hit the buzzer first, then name it. One point for the song, one for the artist. First to 10 wins.' }),
          h('p', { className: 'code' }, 'Code ', h('b', { textContent: code })),
          h('div', { className: 'names' }, ...game.players.map((p) => h('span', {}, face(p.look), p.name))),
          h('button', { className: 'go', textContent: n ? 'Start game' : 'Waiting for players', disabled: !n, onclick: start }))));
      return;
    }
    const buzzes = () => (game.order.length ? h('div', { className: 'order' }, ...game.order.map((o, n) => h('span', {}, h('b', { textContent: n + 1 }), o.p.name, h('small', { textContent: n ? `+${(o.time - game.order[0].time).toFixed(2)}s` : `${o.time.toFixed(2)}s` })))) : null);
    const put = (...kids) => layer.replaceChildren(...kids.filter(Boolean));
    if (game.held) {
      put(h('p', { className: 'big', textContent: 'Paused' }), h('p', { className: 'sub', textContent: 'Grab a drink. Nobody can buzz.' }), race());
      return;
    }
    if (game.phase === 'listen') {
      const last = game.misses[game.misses.length - 1];
      put(h('p', { className: 'big', textContent: last ? `Not ${last.p.name}’s day. Anyone else?` : 'Know it? Buzz!' }), bars(),
        h('p', { className: 'sub' }, loading ? 'Getting the next song ready' : h('span', {}, game.fire === 'out' ? `${last.p.name}’s fire is out! ` : '', 'Time left ', h('strong', { id: 'blindLeft', textContent: remaining() }))), race());
      return;
    }
    if (game.phase === 'answer') {
      put(h('p', { className: 'big yes' }, face(game.buzzer.look), `${game.buzzer.name} buzzed!`), h('p', { className: 'count', id: 'blindLeft', textContent: left }), buzzes(), race());
      return;
    }
    const s = game.song; const r = game.result; const won = game.phase === 'won';
    if (won) { put(...finale.kids()); return; }
    const who = game.buzzer?.name;
    const news = game.fire === 'new' ? `${who} is on fire! ${FIRE} in a row! ` : game.fire === 'on' ? `Still on fire! ${game.buzzer.stats.streak} in a row! ` : '';
    put(
      h('p', { className: `big ${r.points ? 'yes' : 'no'}`, textContent: r.points ? `${r.points === 2 ? '2 points' : '1 point'} for ${who}!` : 'Nobody got it' }),
      h('div', { className: 'reveal named' }, h('img', { src: `https://i.ytimg.com/vi/${s.id}/mqdefault.jpg`, alt: '' }), h('div', {}, h('b', { textContent: s.title }), h('span', { textContent: s.artist }), h('small', { textContent: s.year }))),
      news || game.lead || r.points === 1 ? h('p', { className: 'sub' }, news ? h('strong', { className: 'hotnews', textContent: news }) : null, game.lead ? h('strong', { textContent: `${who} takes the lead! ` }) : null, r.points === 1 ? `Got the ${r.title ? 'song' : 'artist'}, not the ${r.title ? 'artist' : 'song'}.` : '') : null,
      buzzes(), race(), h('div', { className: 'nextbar', role: 'presentation' }, h('i', { style: `animation:fill ${NEXT}s linear both;animation-delay:${left - NEXT}s` })));
  }
  function drawPanel() {
    if (!visible) return;
    const on = active();
    const rows = game.ranking().map((p) => h('div', { className: `gplayer${on && p === game.buzzer ? ' turn' : ''}${p.on ? '' : ' off'}` },
      h('span', {}, face(p.look), p.name), h('small', { textContent: !p.on ? 'Away' : on && p.stats.streak >= FIRE ? '🔥' : '' }), h('b', { textContent: p.score || 0 }),
      h('button', { className: 'icon', title: 'Remove', 'aria-label': `Remove ${p.name}`, onclick: () => { for (const [c, x] of people) if (x === p) { room.send(c, { t: 'removed' }); people.delete(c); } drop(p); } }, icon('M6 6l12 12M18 6 6 18')),
      h('div', { className: 'prog' }, h('i', { style: `width:${Math.min(100, ((p.score || 0) / game.goal) * 100)}%;background:${colorOf(p)}` })),
      !on && p.wins ? h('small', { className: 'mini', textContent: `Won ${p.wins} ${p.wins === 1 ? 'game' : 'games'} tonight` }) : null));
    const near = game.phase === 'reveal' && !game.result.points ? game.misses.filter((m) => m.guess.title || m.guess.artist) : [];
    panel.replaceChildren(...[
      h('h2', { textContent: 'Blind Test' }),
      h('p', { className: 'small', textContent: on ? `First to ${game.goal} points wins. Late? Scan to join in.` : `Everyone’s phone is a buzzer. ${stock().length} songs ready.` }),
      h('div', { className: 'gplayers' }, ...(rows.length ? rows : [h('p', { className: 'small', textContent: 'Nobody has joined yet.' })])),
      on ? null : h('div', { className: 'sounds', role: 'radiogroup', 'aria-label': 'Buzzer sound' }, h('h3', { textContent: 'Buzzer sound' }),
        ...SOUNDS.map((x) => { const b = h('button', { textContent: x.name, onclick: () => { write('buzzer', x.id); honk(x.id); drawPanel(); } }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', x.id === chosen()); return b; })),
      ...near.map((m) => h('button', { style: 'white-space:normal', textContent: `Count ${m.p.name}’s “${said(m.guess)}”`, onclick: () => { game.allow(m); if (game.phase === 'won') finale.begin(songs); left = NEXT; update(); } })),
      on && ['listen', 'reveal'].includes(game.phase) ? btn(game.held ? 'Carry on' : 'Pause game', () => hold(!game.held), game.held ? 'go' : '') : null,
      ...(on ? [game.phase === 'sing' ? btn('Done singing', next, 'go') : btn('Skip this song', next), btn('End game', end),
        h('div', { className: 'miniqr' }, qr(joinUrl(code)), h('span', {}, 'Code ', h('b', { textContent: code })))] : [])].filter(Boolean));
  }
  function draw() { if (game) { drawLayer(); drawPanel(); } }
  function resume() {
    if (engine.busy()) { toast('Finish or end the other game first.'); return; }
    paused = false;
    if (!game.players.length) { end(); return; }
    game.deal();
    playSong();
  }
  // After a refresh the room opens again straight away, with the same code and players. Only the music waits for a click.
  try {
    const old = JSON.parse(sessionStorage.getItem('karaoke-box:blind'));
    if (/^[A-Z2-9]{6}$/.test(old?.code)) code = old.code;
    if (code && old.game?.players?.length) {
      paused = old.live !== false;
      game = Blind.restore(stock(), old.game);
      game.phase = 'lobby';
      if (!paused) game.players.forEach((p) => { p.score = 0; });
      open(true);
    }
  } catch { /* nothing to go back to */ }

  return {
    show(on) {
      visible = on;
      if (!on && game?.phase === 'won') finale.leave();
      if (on && !game) open();
      if (!on && game?.phase === 'lobby' && !game.players.length && !paused) { room?.close(); room = null; game = null; }
      draw();
      if (!on && !active()) layer.hidden = true;
    },
    waiting: () => (paused ? 2 : game?.players.length ? 1 : 0),
    active,
  };
}
