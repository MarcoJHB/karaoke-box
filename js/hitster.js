// The laptop's side of the timeline game: the room, the big screen and the panel on the left.
import { Game } from './game.js?v=mybrgab4';
import { SONGS } from './songs.js?v=mybrgab4';
import { openRoom, newCode } from './link.js?v=mybrgab4';
import { read, write } from './store.js?v=mybrgab4';
import qrcode from '../vendor/qrcode.mjs?v=mybrgab4';

export function setupHitster({ h, icon, toast, engine }) {
  const $ = (id) => document.getElementById(id);
  const layer = $('game');
  const panel = $('gamePanel');
  let game = null; let room = null; let code = ''; let online = false;
  let visible = false; let loading = false; let timer = null; let left = 0; let fails = 0; let paused = null;
  const people = new Map(); // connection -> player

  const keep = () => { try { sessionStorage.setItem('karaoke-box:game', JSON.stringify(game && game.phase !== 'lobby' ? { code, game: game.save() } : null)); } catch { /* only used after a reload */ } };
  const active = () => !!game && !['lobby', 'won'].includes(game.phase);
  const joinUrl = () => { const u = new URL('play.html', location.href); u.search = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? location.search : ''; u.hash = code; return u.href; };

  function qr(text) {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `-3 -3 ${n + 6} ${n + 6}`);
    svg.setAttribute('class', 'qr');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'QR code to join the game');
    svg.setAttribute('shape-rendering', 'crispEdges');
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
    return svg;
  }

  /* Room */
  function open(restore) {
    if (!restore) { code = newCode(); game = new Game(SONGS, { avoid: read('played', []) }); }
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
      message(conn, msg) { onMessage(conn, msg); },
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
    const mine = p === game.current;
    if (msg.t === 'start' && (game.phase === 'lobby' || game.phase === 'won')) start();
    else if (msg.t === 'leave') { people.delete(conn); drop(p); }
    else if (msg.t === 'preview' && mine && game.phase === 'listen' && Number.isInteger(msg.slot) && msg.slot >= -1 && msg.slot <= p.cards.length) { game.preview = msg.slot; draw(); }
    else if (msg.t === 'answer' && mine) answer(p, msg);
    else if (msg.t === 'again' && mine && game.phase === 'listen' && !loading) engine.replay();
    else if (msg.t === 'sing' && mine) sing();
    else if (msg.t === 'next' && (mine || game.phase === 'reveal')) { if (game.phase === 'reveal' ? mine || !game.result.named : game.phase === 'sing') next(); }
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
    if (game.phase === 'won') { const { players } = game; game = new Game(SONGS, { avoid: read('played', []) }); game.players = players; }
    if (game.start()) playSong();
  }
  async function playSong() {
    clearInterval(timer);
    loading = true;
    const { song, round } = game;
    write('played', [...read('played', []).filter((x) => x !== song.id), song.id].slice(-220));
    update();
    engine.mystery({ artist: song.artist, track: song.title, title: song.title, videoId: song.id }, {
      playing() { if (game?.round === round && loading) { loading = false; fails = 0; update(); } },
      ended() { if (game?.phase === 'listen') engine.replay(); else if (game?.phase === 'sing') next(); },
      failed() {
        if (game?.round !== round) return;
        if (game.phase !== 'listen') { next(); return; }
        fails += 1;
        if (fails > 6) { fails = 0; loading = false; toast('YouTube isn’t playing videos right now. Check your connection, then skip the turn.'); update(); return; }
        game.song = game.draw(game.current.cards); // quietly swap in another song
        playSong();
      },
    });
  }
  function answer(p, msg) {
    if (loading || !game.answer(p.pid, msg)) return;
    if (game.phase === 'reveal' && !game.result.named) autoNext();
    update();
  }
  function autoNext() {
    clearInterval(timer);
    left = 12;
    timer = setInterval(() => {
      left -= 1;
      const el = $('gameLeft');
      if (el) el.textContent = `Next turn in ${left}`;
      if (left <= 0) next();
    }, 1000);
  }
  function sing() {
    if (game.phase !== 'reveal' || !game.result.named) return;
    clearInterval(timer);
    game.phase = 'sing';
    engine.reveal(game.current.name);
    update();
  }
  function next() {
    clearInterval(timer);
    if (game.next()) playSong();
  }
  function end() {
    clearInterval(timer);
    loading = false;
    if (engine.busy()) engine.release();
    const { players } = game;
    game = new Game(SONGS, { avoid: read('played', []) });
    game.players = players.filter((p) => p.on).map((p) => ({ ...p, cards: [] }));
    update();
  }

  function update() {
    for (const [conn, p] of people) room.send(conn, { t: 'state', ...game.view(p.pid), loading });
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
  const bars = () => h('div', { className: `bars${loading ? ' still' : ''}`, 'aria-hidden': 'true' }, ...Array.from({ length: 9 }, () => h('i')));
  const btn = (textContent, onclick, className = '') => h('button', { textContent, onclick, className });

  function drawLayer() {
    layer.hidden = !(visible || active()) || game?.phase === 'sing';
    if (layer.hidden) return;
    layer.className = 'game';
    if (paused) {
      layer.replaceChildren(h('p', { className: 'big', textContent: 'Game paused' }), h('p', { className: 'sub', textContent: 'The page was reloaded. Phones will reconnect by themselves.' }),
        h('div', { className: 'actions' }, btn('Carry on', resume, 'go'), btn('End game', () => { paused = null; code = newCode(); open(); update(); })));
      return;
    }
    if (game.phase === 'lobby') {
      const n = game.players.length;
      layer.replaceChildren(
        h('div', { className: 'join' }, online ? qr(joinUrl()) : h('div', { className: 'qr wait', textContent: 'Opening the room' }),
          h('div', { className: 'joinText' }, h('p', { className: 'big', textContent: 'Scan to play' }),
            h('p', { className: 'sub', textContent: 'Hear a song, put it in the right place on your timeline. First to 10 songs wins. Name the song and artist too, and you get to sing it.' }),
            h('p', { className: 'code' }, 'Code ', h('b', { textContent: code })),
            h('div', { className: 'names' }, ...game.players.map((p) => h('span', { textContent: p.name }))),
            h('button', { className: 'go', textContent: n ? 'Start game' : 'Waiting for players', disabled: !n, onclick: start }))));
      return;
    }
    const who = game.current.name;
    const r = game.result;
    if (game.phase === 'listen') {
      layer.replaceChildren(h('p', { className: 'big', textContent: `${who}, when is this from?` }), bars(),
        h('p', { className: 'sub', textContent: loading ? 'Getting the next song ready' : game.current.on ? 'Drag it into place on your phone' : `${who}’s phone lost connection. It should come back by itself.` }), timeline());
      return;
    }
    const s = game.song;
    const verdict = r.won ? `${who} wins!` : r.ok ? 'Right place!' : 'Wrong place';
    const extra = r.named ? h('p', { className: 'sub' }, h('strong', { textContent: 'Song and artist too! ' }), r.won ? '' : `${who} gets to sing the rest.`)
      : h('p', { className: 'sub', textContent: r.guess.artist || r.guess.title ? `${who} said ${[r.guess.title, r.guess.artist].filter(Boolean).join(' by ')}` : '' });
    layer.replaceChildren(
      h('p', { className: `big ${r.ok ? 'yes' : 'no'}`, textContent: verdict }),
      h('div', { className: 'reveal' }, h('img', { src: `https://i.ytimg.com/vi/${s.id}/mqdefault.jpg`, alt: '' }), h('div', {}, h('b', { textContent: s.year }), h('span', { textContent: s.title }), h('small', { textContent: s.artist }))),
      extra, timeline(),
      h('div', { className: 'actions' }, ...(r.won ? [btn('Play again', start, 'go'), btn('Back to the lobby', end)]
        : r.named ? [btn('Sing it', sing, 'go'), btn('Next turn', next)] : [btn('Next turn', next, 'go'), h('span', { className: 'small', id: 'gameLeft', textContent: `Next turn in ${left}` })])));
  }
  function drawPanel() {
    if (!visible) return;
    const on = active();
    const r = game.result;
    const rows = game.players.map((p) => h('div', { className: `gplayer${on && p === game.current ? ' turn' : ''}${p.on ? '' : ' off'}` },
      h('span', { textContent: p.name }), h('small', { textContent: !p.on ? 'Reconnecting' : on && p === game.current ? (game.phase === 'sing' ? 'Singing' : 'Playing') : '' }),
      h('b', { textContent: p.cards.length }), h('div', { className: 'prog' }, h('i', { style: `width:${Math.min(100, (p.cards.length / game.goal) * 100)}%` })),
      h('button', { className: 'icon', title: 'Remove', 'aria-label': `Remove ${p.name}`, onclick: () => { for (const [c, x] of people) if (x === p) { room.send(c, { t: 'removed' }); people.delete(c); } drop(p); } }, icon('M6 6l12 12M18 6 6 18'))));
    panel.replaceChildren(
      h('h2', { textContent: 'Hitster' }),
      h('p', { className: 'small', textContent: on ? `First to ${game.goal} songs wins. Late? Scan to join in.` : 'Everyone plays on their own phone.' }),
      h('div', { className: 'gplayers' }, ...(rows.length ? rows : [h('p', { className: 'small', textContent: 'Nobody has joined yet.' })])),
      ...(on ? [
        game.phase === 'reveal' && !r.named && (r.guess.artist || r.guess.title) ? btn('Count their answer anyway', () => { clearInterval(timer); game.allow(); update(); }) : null,
        game.phase === 'sing' ? btn('Done singing', next, 'go') : btn('Skip this turn', next),
        btn('End game', end),
        h('div', { className: 'miniqr' }, qr(joinUrl()), h('span', {}, 'Code ', h('b', { textContent: code }))),
      ].filter(Boolean) : []));
  }
  function draw() { if (game) { drawLayer(); drawPanel(); } }

  function resume() {
    game = Game.restore(SONGS, paused.game);
    paused = null;
    open(true);
    if (game.phase === 'won' || !game.players.length) { end(); return; }
    game.deal();
    playSong();
  }
  try {
    const old = JSON.parse(sessionStorage.getItem('karaoke-box:game'));
    if (old?.game?.players?.length && old.game.phase !== 'won') { paused = old; code = old.code; game = new Game(SONGS); }
  } catch { /* nothing to resume */ }

  return {
    show(on) {
      visible = on;
      if (on && !game) open();
      if (!on && game?.phase === 'lobby' && !game.players.length && !paused) { room?.close(); room = null; game = null; layer.hidden = true; }
      draw();
      if (!on && !active()) layer.hidden = true;
    },
    waiting: () => !!paused,
    active,
  };
}
