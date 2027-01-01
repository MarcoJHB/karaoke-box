// The laptop's side of the timeline game: the room, the big screen and the panel on the left.
import { Game, points } from './game.js?v=mycaldzc';
import { stock, heardLately, heardNow, dropSong } from './stock.js?v=mycaldzc';
import { openRoom, newCode } from './link.js?v=mycaldzc';
import { BUILD } from './fresh.js?v=mycaldzc';
import { makeFinale, statsTable } from './finale.js?v=mycaldzc';
import { face } from './face.js?v=mycaldzc';
import { read, write } from './store.js?v=mycaldzc';
import { qr, joinUrl as urlFor } from './qr.js?v=mycaldzc';

const CLIP = 30; // seconds of music per turn, the last two fading out
const FADE = 2;
const NEXT = 12; // seconds before the next turn starts by itself

export function setupHitster({ h, icon, toast, engine }) {
  const $ = (id) => document.getElementById(id);
  const layer = $('game');
  const panel = $('gamePanel');
  let game = null; let room = null; let code = ''; let online = false;
  let visible = false; let loading = false; let timer = null; let fails = 0; let paused = false; let stopped = false; let fading = false; let revealed = 0; let playedAt = 0; let heldAt = 0;
  let songs = []; // played this game, for the music at the end
  const people = new Map(); // connection -> player

  const keep = () => { try { sessionStorage.setItem('karaoke-box:game', JSON.stringify({ code, live: paused || active(), game: game.save() })); } catch { /* only used after a reload */ } };
  const active = () => !!game && !['lobby', 'won'].includes(game.phase);
  const joinUrl = () => urlFor(code);

  /* Room */
  function open(restore) {
    // The code stays the same all evening, so a refresh never leaves phones behind.
    code ||= newCode();
    if (!restore) { game = new Game(stock(), { avoid: heardLately() }); }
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
      message(conn, msg) { onMessage(conn, msg); },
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
    const mine = p === game.current;
    if (msg.t === 'start' && (game.phase === 'lobby' || game.phase === 'won')) start();
    else if (msg.t === 'leave') { people.delete(conn); drop(p); }
    else if (msg.t === 'preview' && mine && game.phase === 'listen' && Number.isInteger(msg.slot) && msg.slot >= -1 && msg.slot <= p.cards.length) { game.preview = msg.slot; draw(); }
    else if (msg.t === 'answer' && mine) answer(p, msg);
    else if (msg.t === 'hold') hold(msg.on === true);
    else if (msg.t === 'sing' && mine) sing();
    else if (msg.t === 'next' && (mine || game.phase === 'reveal') && !game.held) { if (game.phase === 'reveal' ? mine || !game.result.named : game.phase === 'sing') next(); }
  }
  function drop(p) {
    const was = p === game.current && active();
    game.remove(p);
    if (!game.players.length && game.phase !== 'lobby') { end(); return; }
    if (was) { game.turn = (game.turn - 1 + game.players.length) % game.players.length; next(); } else update();
  }

  /* Turns */
  function start() {
    if (!game.players.length) return;
    if (engine.busy() && !['won'].includes(game.phase)) { toast('Finish or end the other game first.'); return; }
    if (game.phase === 'won') { const { players } = game; game = new Game(stock(), { avoid: heardLately() }); game.players = players; }
    finale.over();
    songs = [];
    game.recent = read('awards', []);
    game.fill(stock(), heardLately()); // songs found since the lobby opened can join in
    if (game.start()) playSong();
  }
  async function playSong() {
    clearTimeout(timer);
    stopped = false;
    loading = true;
    const { song, round } = game;
    heardNow(...game.players.flatMap((p) => p.cards), song); // everyone's cards, so late joiners' first ones count too
    update();
    engine.mystery({ artist: song.artist, track: song.title, title: song.title, videoId: song.id }, {
      toggle() { if (!game || game.phase === 'sing') return false; if (game.phase === 'won') return finale.toggle(); hold(!game.held); return true; },
      playing() { if (game?.round === round && loading) { loading = false; playedAt = performance.now(); fails = 0; songs.push(song); update(); } },
      ended() { if (game?.phase === 'listen') { stopped = true; draw(); } else if (game?.phase === 'sing') next(); },
      failed() {
        if (game?.round !== round) return;
        dropSong(song);
        if (game.phase !== 'listen') { next(); return; }
        fails += 1;
        if (fails > 6) { fails = 0; loading = false; toast('YouTube isn’t playing videos right now. Check your connection, then skip the turn.'); update(); return; }
        game.song = game.draw(game.current.cards); // quietly swap in another song
        playSong();
      },
    });
  }
  function answer(p, msg) {
    if (loading || !game.answer(p.pid, msg, (performance.now() - playedAt) / 1000)) return;
    if (game.phase === 'won') finale.begin(songs);
    if (game.phase === 'reveal' && !game.result.named) autoNext();
    update();
  }
  setInterval(() => {
    if (!game || loading || stopped || game.held || !['listen', 'reveal'].includes(game.phase)) { fading = false; return; }
    const heard = engine.heard();
    if (heard < CLIP - FADE) { if (engine.playing()) fading = false; return; }
    if (!fading) { fading = true; engine.fadeOut(Math.max(200, (CLIP - heard) * 1000)); }
    if (heard >= CLIP - 0.15) { stopped = true; if (game.phase === 'listen') draw(); }
  }, 100);
  function autoNext() {
    clearTimeout(timer);
    revealed = performance.now();
    timer = setTimeout(next, NEXT * 1000);
  }
  function hold(on) {
    if (game.held === on || loading) return;
    if (!game.hold(on)) return;
    if (on) {
      heldAt = performance.now();
      clearTimeout(timer);
      engine.pause();
    } else {
      // Nothing that was counting should have moved while paused.
      const gap = performance.now() - heldAt;
      playedAt += gap;
      revealed += gap;
      if (game.phase === 'reveal' && !game.result.named) timer = setTimeout(next, Math.max(0, NEXT * 1000 - (performance.now() - revealed)));
      if (!stopped) engine.resume();
    }
    update();
  }
  function sing() {
    if (game.phase !== 'reveal' || !game.result.named) return;
    clearTimeout(timer);
    game.phase = 'sing';
    game.held = false;
    game.current.stats.sung += 1;
    engine.reveal(game.current.name);
    engine.resume();
    update();
  }
  function next() {
    clearTimeout(timer);
    if (game.next()) playSong();
  }
  function end() {
    clearTimeout(timer);
    loading = false;
    finale.over();
    if (engine.busy()) engine.release();
    const { players } = game;
    game = new Game(stock(), { avoid: heardLately() });
    game.players = players.map((p) => ({ ...p, cards: [] }));
    update();
  }

  function update() {
    for (const [conn, p] of people) room.send(conn, paused ? { t: 'state', build: BUILD, wait: true } : { t: 'state', build: BUILD, ...game.view(p.pid), loading });
    keep();
    draw();
  }

  /* Big screen */
  const decade = (y) => `d${Math.floor(y / 10) % 10}`;
  const cardEl = (c, cls = '') => h('div', { className: `gcard ${decade(c.year)} ${cls}` }, h('b', { textContent: c.year }), h('span', { textContent: c.title }), h('small', { textContent: c.artist }));
  function timeline() {
    const p = game.current;
    const r = game.result;
    const kids = p.cards.map((c) => cardEl(c, r?.ok && c === game.song ? 'new' : ''));
    if (game.phase === 'listen' && game.preview >= 0) kids.splice(game.preview, 0, h('div', { className: 'gcard mystery' }, h('b', { textContent: '?' })));
    if (r && !r.ok) kids.splice(r.slot, 0, cardEl(game.song, 'wrong'));
    return h('div', { className: 'gline' }, ...kids);
  }
  const bars = () => h('div', { className: `bars${loading || stopped ? ' still' : ''}`, 'aria-hidden': 'true' }, ...Array.from({ length: 9 }, () => h('i')));
  const nextBar = () => h('div', { className: 'nextbar', role: 'presentation' }, h('i', { style: `animation:fill ${NEXT}s linear both;animation-delay:${Math.round(revealed - performance.now())}ms` }));
  const btn = (textContent, onclick, className = '') => h('button', { textContent, onclick, className });

  const finale = makeFinale({
    h, getGame: () => game, engine, read, write, winner: (g) => g.current, update, draw,
    extra: (g) => h('p', { className: 'sub', textContent: `Song number ${g.goal}: ${g.song.title} by ${g.song.artist}, ${g.song.year}` }),
    table: (g) => [timeline(), statsTable(h, ['Right', 'Wrong', 'Named', 'Sung', 'Best run', 'Average turn', 'Games won'],
      [...g.players].sort((a, b) => b.cards.length - a.cards.length).map((p) => { const x = p.stats; const n = x.right + x.wrong; return [p, x.right, x.wrong, x.named, x.sung, x.best, n ? `${Math.round(x.total / n)}s` : '', p.wins || 0]; }))],
  });
  function drawLayer() {
    layer.hidden = !(visible || active()) || game?.phase === 'sing';
    if (layer.hidden) return;
    layer.className = 'game';
    if (paused) {
      layer.replaceChildren(h('p', { className: 'big', textContent: 'Game paused' }), h('p', { className: 'sub', textContent: 'The page was reloaded. Everyone keeps their place.' }),
        h('div', { className: 'actions' }, btn('Carry on', resume, 'go'), btn('End game', () => { paused = false; end(); })));
      return;
    }
    if (game.phase === 'lobby') {
      const n = game.players.length;
      layer.replaceChildren(
        h('div', { className: 'join' }, online ? qr(joinUrl()) : h('div', { className: 'qr wait', textContent: 'Opening the room' }),
          h('div', { className: 'joinText' }, h('p', { className: 'big', textContent: 'Scan to play' }),
            h('p', { className: 'sub', textContent: 'Hear a song, put it in the right place on your timeline. First to 10 songs wins. Name the song and artist too, and you get to sing it.' }),
            h('p', { className: 'code' }, 'Code ', h('b', { textContent: code })),
            h('div', { className: 'names' }, ...game.players.map((p) => h('span', {}, face(p.look), p.name))),
            h('button', { className: 'go', textContent: n ? 'Start game' : 'Waiting for players', disabled: !n, onclick: start }))));
      return;
    }
    if (game.held) {
      layer.replaceChildren(h('p', { className: 'big', textContent: 'Paused' }), h('p', { className: 'sub', textContent: 'Grab a drink. The timeline can wait.' }), timeline());
      return;
    }
    if (game.phase === 'won') { layer.replaceChildren(...finale.kids().filter(Boolean)); return; }
    const who = game.current.name;
    const r = game.result;
    if (game.phase === 'listen') {
      layer.replaceChildren(...[h('p', { className: 'big' }, face(game.current.look), `${who}, when is this from?`), bars(),
        loading || !game.current.on ? h('p', { className: 'sub', textContent: loading ? 'Getting the next song ready' : `${who}’s phone lost connection. It should come back by itself.` }) : null, timeline()].filter(Boolean));
      return;
    }
    const s = game.song;
    const verdict = r.ok ? 'Right place!' : 'Wrong place';
    const extra = r.named ? h('p', { className: 'sub' }, h('strong', { textContent: 'Song and artist too! ' }), `${who} gets to sing the rest.`)
      : h('p', { className: 'sub', textContent: r.guess.artist || r.guess.title ? `${who} said ${[r.guess.title, r.guess.artist].filter(Boolean).join(' by ')}` : '' });
    layer.replaceChildren(
      h('p', { className: `big ${r.ok ? 'yes' : 'no'}`, textContent: verdict }),
      h('div', { className: 'reveal' }, h('img', { src: `https://i.ytimg.com/vi/${s.id}/mqdefault.jpg`, alt: '' }), h('div', {}, h('b', { textContent: s.year }), h('span', { textContent: s.title }), h('small', { textContent: s.artist }))),
      extra, timeline(), r.named ? '' : nextBar());
  }
  function drawPanel() {
    if (!visible) return;
    const on = active();
    const r = game.result;
    const rows = game.players.map((p) => h('div', { className: `gplayer${on && p === game.current ? ' turn' : ''}${p.on ? '' : ' off'}` },
      h('span', {}, face(p.look), p.name), h('small', { textContent: !p.on ? 'Away' : on && p === game.current ? (game.phase === 'sing' ? 'Singing' : 'Playing') : '' }),
      h('b', { textContent: points(p) }), h('div', { className: 'prog' }, h('i', { style: `width:${Math.min(100, (points(p) / game.goal) * 100)}%` })),
      h('button', { className: 'icon', title: 'Remove', 'aria-label': `Remove ${p.name}`, onclick: () => { for (const [c, x] of people) if (x === p) { room.send(c, { t: 'removed' }); people.delete(c); } drop(p); } }, icon('M6 6l12 12M18 6 6 18'))));
    panel.replaceChildren(
      h('h2', { textContent: 'Hitster' }),
      h('p', { className: 'small', textContent: on ? `First to ${game.goal} songs wins. Late? Scan to join in.` : `Everyone plays on their own phone. ${stock().length} songs ready.` }),
      h('div', { className: 'gplayers' }, ...(rows.length ? rows : [h('p', { className: 'small', textContent: 'Nobody has joined yet.' })])),
      ...(on ? [
        game.phase === 'reveal' && !r.named && (r.guess.artist || r.guess.title) ? btn('Count their answer anyway', () => { clearTimeout(timer); game.allow(); update(); }) : null,
        ['listen', 'reveal'].includes(game.phase) ? btn(game.held ? 'Carry on' : 'Pause game', () => hold(!game.held), game.held ? 'go' : '') : null,
        game.phase === 'sing' ? btn('Done singing', next, 'go') : btn('Skip this turn', next),
        btn('End game', end),
        h('div', { className: 'miniqr' }, qr(joinUrl()), h('span', {}, 'Code ', h('b', { textContent: code }))),
      ].filter(Boolean) : []));
  }
  function draw() { if (game) { drawLayer(); drawPanel(); } }

  function resume() {
    if (engine.busy()) { toast('Finish or end the other game first.'); return; }
    paused = false;
    if (!game.players.length) { end(); return; }
    game.players.forEach((p) => { if (!p.cards.length) p.cards = [game.draw()]; }); // joined during the break
    game.deal();
    playSong();
  }
  // After a refresh the room opens again straight away, with the same code and players. Only the music waits for a click.
  try {
    const old = JSON.parse(sessionStorage.getItem('karaoke-box:game'));
    if (/^[A-Z2-9]{6}$/.test(old?.code)) code = old.code;
    if (code && old.game?.players?.length) {
      paused = old.live !== false && old.game.phase !== 'won';
      game = Game.restore(stock(), old.game);
      game.phase = 'lobby';
      if (!paused) game.players.forEach((p) => { p.cards = []; });
      open(true);
    }
  } catch { /* nothing to go back to */ }

  return {
    show(on) {
      visible = on;
      if (!on && game?.phase === 'won') finale.leave();
      if (on && !game) open();
      if (!on && game?.phase === 'lobby' && !game.players.length && !paused) { room?.close(); room = null; game = null; layer.hidden = true; }
      draw();
      if (!on && !active()) layer.hidden = true;
    },
    waiting: () => (paused ? 2 : game?.players.length ? 1 : 0),
    active,
  };
}
