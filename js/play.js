import { BUILD, update } from './fresh.js?v=myc7oe6o';
import { face, randomLook, cleanLook, another, COLORS, STYLES } from './face.js?v=myc7oe6o';
import { joinRoom, cleanCode, newId } from './link.js?v=myc7oe6o';

const $ = (id) => document.getElementById(id);
const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el) el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.filter((x) => x !== null && x !== undefined && x !== false));
  return el;
};
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(`karaoke-play:${k}`); localStorage.setItem(`karaoke-play:${k}`, v); } catch { /* private mode */ } return v; };
const id = store('id') || store('id', newId());
let code = cleanCode(location.hash.slice(1));
let name = store('name') || '';
let look;
try { look = cleanLook(JSON.parse(store('look'))); } catch { look = randomLook(); }
let link = null; let state = null; let drawn = ''; let slot = -1; let sent = 0; let joined = false;
const show = (...kids) => $('view').replaceChildren(...kids.filter(Boolean));
const say = (t) => { $('status').textContent = t; };
const btn = (textContent, onclick, className = '') => h('button', { textContent, onclick, className });

function joinScreen(problem = '') {
  drawn = 'join';
  const who = h('input', { value: name, placeholder: 'Your name', maxLength: 16, autocomplete: 'off', 'aria-label': 'Your name' });
  const room = h('input', { value: code, placeholder: 'Code on the big screen', maxLength: 6, autocapitalize: 'characters', autocomplete: 'off', 'aria-label': 'Game code' });
  const known = code.length === 6 && !problem;
  const pic = h('div', { className: 'pic' });
  const kinds = h('div', { className: 'kinds', role: 'radiogroup', 'aria-label': 'Style' });
  const dots = h('div', { className: 'dots', role: 'radiogroup', 'aria-label': 'Colour' });
  const paint = () => {
    store('look', JSON.stringify(look)); // kept from the first moment, and for every game after
    pic.replaceChildren(face(look));
    if (!kinds.children.length) kinds.append(...STYLES.map(([, label], s) => { const b = h('button', { type: 'button', onclick: () => { if (look.s !== s) look = { ...look, s }; paint(); } }, face({ s, n: s === 3 ? 6 : 1, c: 0 })); b.setAttribute('role', 'radio'); b.setAttribute('aria-label', label); return b; }));
    [...kinds.children].forEach((b, s) => b.setAttribute('aria-checked', s === look.s));
    dots.replaceChildren(...COLORS.map((c, i) => { const b = h('button', { type: 'button', style: `background:${c}`, onclick: () => { look = { ...look, c: i }; paint(); } }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', i === look.c); b.setAttribute('aria-label', `Colour ${i + 1}`); return b; }));
  };
  paint();
  show(h('form', { className: 'center', onsubmit: (e) => {
    e.preventDefault();
    name = who.value.trim();
    code = cleanCode(room.value);
    if (!name) { who.focus(); return; }
    if (code.length !== 6) { room.focus(); return; }
    store('name', name);
    store('look', JSON.stringify(look));
    enter();
  } }, h('h1', { textContent: 'Join the game' }), problem && h('p', { className: 'no', textContent: problem }), who, known ? null : room, pic, kinds, h('button', { type: 'button', textContent: 'Another one', onclick: () => { look = another(look); paint(); } }), dots, btn('Join', () => {}, 'go')));
}
const here = (v) => { try { if (v === undefined) return sessionStorage.getItem('karaoke-play:in'); sessionStorage.setItem('karaoke-play:in', v); } catch { /* private mode */ } return ''; };
let late; let away = false; let answered = null; let fresh = false; let locked = false;
// Most breaks are over before anyone would notice, so only mention the ones that aren't.
const lost = () => { away = true; clearTimeout(late); late = setTimeout(() => { if (away) say('Reconnecting'); }, 5000); };
const found = () => { away = false; clearTimeout(late); say(''); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && away) { say(''); lost(); } });
// Asks the browser not to freeze this page while another app is open.
const stay = () => { if (locked) return; locked = true; navigator.locks?.request(`karaoke-${newId()}`, () => new Promise(() => {})).catch(() => {}); };
function enter() {
  link?.close();
  joined = false;
  found();
  const giveUp = (why) => { link.close(); found(); joinScreen(why); };
  const help = h('div', { className: 'late', hidden: true }, h('p', { className: 'dim', textContent: 'Still trying. Is the big screen showing the game?' }), btn('Type the code again', () => giveUp('Use the code on the big screen.')));
  show(h('div', { className: 'center' }, h('h1', { textContent: 'Joining' }), help));
  setTimeout(() => { help.hidden = false; }, 5000);
  let tries = 0;
  drawn = 'joining';
  link = joinRoom(code, () => ({ t: 'hello', pid: id, name, look, build: BUILD }), {
    status(s) {
      if (s === 'joined') { fresh = true; return; }
      if (s === 'joining') return;
      if (joined) { lost(); return; }
      tries += 1;
      if (s === 'missing' || tries > 1) giveUp('No game with that code. Scan the big screen again, or type the code here. If the code is right, join the same Wi-Fi as the laptop.');
    },
    message(m) {
      if (m.t === 'full') { here(''); giveUp('This game is full.'); return; }
      if (m.t === 'removed') { here(''); giveUp('You were removed from the game.'); return; }
      if (m.t !== 'state') return;
      joined = true; here(code); stay(); found();
      // An answer sent just as the line dropped never arrived, so send it again.
      const open = answered && m.mine && m.round === answered.round && ['listen', 'answer'].includes(m.phase);
      if (!open) answered = null; else if (fresh) link.send(answered);
      fresh = false;
      state = { awards: [], ...m };
      if (m.build !== BUILD) update(() => m.wait || ['lobby', 'won'].includes(m.phase));
      // Never get stuck on a blank or old screen because the laptop speaks an older version.
      try { draw(); } catch (e) {
        console.warn(e);
        drawn = 'old';
        show(h('div', { className: 'center' }, h('h1', { textContent: 'You’re in, but the laptop needs a refresh' }), h('p', { className: 'dim', textContent: 'Press Ctrl + R on the laptop. This screen carries on by itself.' })));
      }
    },
  });
}
const send = (m) => { if (m.t === 'answer') answered = m; if (!link?.send(m) && m.t !== 'preview') lost(); };

let wake = null;
async function awake() { try { if (!wake && !document.hidden) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch { wake = null; } }
document.addEventListener('visibilitychange', () => { if (joined) awake(); });

const card = (c) => h('div', { className: `card d${Math.floor(c.year / 10) % 10}` }, h('b', { textContent: c.year }), h('span', { textContent: c.title }), h('small', { textContent: c.artist }));
const score = () => h('div', { className: 'score', id: 'score' }, ...state.players.map((p) => h('span', { className: `${p.turn ? 'turn' : ''}${p.on ? '' : ' off'}` }, face(p.look), `${p.fire ? '🔥' : ''}${p.me ? 'You' : p.name}`, h('b', { textContent: p.count }))));
const myLine = () => h('div', { className: 'line', style: 'gap:6px' }, ...state.cards.map(card));

const ending = () => h('div', { className: 'names' }, state.more ? btn('Next award', () => send({ t: 'award' })) : btn('Lobby', () => send({ t: 'lobby' })), btn('Play again', () => send({ t: 'start' }), 'go'));
const awardList = () => (state.awards.length ? state.awards.map((a) => h('div', { className: 'award' }, h('strong', { textContent: `${a.emoji} ${a.title}` }), h('p', { textContent: a.text }))) : [h('p', { className: 'dim', textContent: 'Your award is coming up on the big screen.' })]);

/* Blind test */
let blindTimer; let deadline = 0; let pressed = false; let grace = 0; let graceTimer;
const orderList = () => (state.order.length ? h('div', { className: 'order' }, ...state.order.map((o, n) => h('p', { className: o.me ? 'me' : '' }, h('b', { textContent: n + 1 }), h('span', { textContent: o.me ? 'You' : o.name }), h('small', { textContent: n ? `+${(o.time - state.order[0].time).toFixed(2)}s` : `${o.time.toFixed(2)}s` })))) : null);
const songCard = (c) => h('div', { className: `card named d${Math.floor(c.year / 10) % 10}` }, h('span', { textContent: c.title }), h('strong', { textContent: c.artist }), h('small', { textContent: c.year }));
const myStats = () => { const y = state.you; return y ? h('p', { className: 'dim', textContent: `You: ${y.right} right, ${y.wrong} wrong${y.fastest === null ? '' : `, fastest ${y.fastest.toFixed(1)}s, average ${y.average.toFixed(1)}s`}` }) : null; };
const counts = new Map();
const race = () => h('div', { className: 'race', id: 'score' }, ...state.players.map((p) => {
  const w = (n) => `${Math.min(100, (n / state.goal) * 100)}%`;
  const bar = h('i', { style: `width:${w(p.count)}` });
  const was = counts.get(p.name) ?? p.count;
  if (was !== p.count) bar.animate([{ width: w(was) }, { width: w(p.count) }], { duration: 900, easing: 'ease-out' });
  counts.set(p.name, p.count);
  return h('div', { className: p.me ? 'me' : '' }, h('span', { textContent: `${p.fire ? '🔥' : ''}${p.me ? 'You' : p.name}` }), h('p', {}, bar), h('b', { textContent: p.count }));
}));
function drawBlind() {
  const s = state;
  // Someone else got there first. Leave the buzzer up for a moment, to see how close the others were.
  if (s.phase === 'answer' && !s.mine && !s.locked && !pressed && drawn.startsWith('blisten') && Date.now() < (grace ||= Date.now() + 1300)) {
    clearTimeout(graceTimer);
    graceTimer = setTimeout(() => { if (state?.game === 'blind') draw(); }, grace - Date.now() + 20);
    return;
  }
  const key = `b${s.phase}${s.round}${s.mine}${s.locked}${s.loading}${s.held}${s.tries}${s.phase === 'answer' && !s.mine ? s.order.length : ''}${s.awards.length}${s.more}`;
  if (key === drawn) { $('score')?.replaceWith($('score').className === 'race' ? race() : score()); return; }
  drawn = key;
  awake();
  clearInterval(blindTimer);
  if (s.phase !== 'answer') { grace = 0; pressed = false; }
  if (s.held) {
    show(h('div', { className: 'center' }, h('h1', { textContent: 'Paused' }), h('p', { className: 'dim', textContent: 'Nobody can buzz.' }), race(), btn('Carry on', () => send({ t: 'hold', on: false }), 'go')));
  } else if (s.phase === 'listen') {
    const b = h('button', { textContent: s.loading ? 'Next song coming' : s.locked ? 'You’re out for this song' : 'BUZZ', disabled: s.locked || s.loading, onpointerdown: press, onclick: press });
    let done = false;
    function press() {
      if (done || b.disabled) return;
      done = true;
      pressed = true;
      navigator.vibrate?.(60);
      send({ t: 'buzz', round: s.round, lag: link.lag() });
      setTimeout(() => { done = false; pressed = false; }, 1500); // in case it got lost on the way
    }
    show(score(), h('div', { className: 'buzz' }, b), s.loading ? null : btn('Pause', () => send({ t: 'hold', on: true }), 'quiet'));
  } else if (s.phase === 'answer' && s.mine) {
    navigator.vibrate?.([80, 60, 80]);
    const song = h('input', { placeholder: 'Song', maxLength: 80, autocomplete: 'off', 'aria-label': 'Song', enterKeyHint: 'next' });
    const artist = h('input', { placeholder: 'Artist', maxLength: 60, autocomplete: 'off', 'aria-label': 'Artist', enterKeyHint: 'send' });
    const clock = h('p', { className: 'clock', textContent: s.left });
    let gone = false;
    const go = () => { if (gone) return; gone = true; clearInterval(blindTimer); send({ t: 'answer', round: s.round, title: song.value, artist: artist.value }); };
    show(h('form', { onsubmit: (e) => { e.preventDefault(); if (!artist.value && document.activeElement === song) { artist.focus(); return; } go(); }, style: 'display:grid;gap:12px' },
      h('h1', { textContent: 'You’re first! What is it?' }), clock, song, artist, h('button', { className: 'go', type: 'button', textContent: 'Send', onclick: go }), h('button', { type: 'submit', hidden: true })));
    song.focus();
    deadline = Date.now() + s.left * 1000;
    blindTimer = setInterval(() => { const n = Math.ceil((deadline - Date.now()) / 1000); clock.textContent = Math.max(0, n); if (n <= 0) go(); }, 200);
  } else if (s.phase === 'answer') show(score(), h('div', { className: 'center' }, h('h1', { textContent: `${s.who} buzzed first` }), h('p', { className: 'dim', textContent: s.locked ? 'You’re out for this song.' : 'Stay ready. If they miss, you can still buzz.' }), orderList()));
  else if (s.phase === 'reveal') show(h('h1', { className: s.result.points ? 'yes' : 'no', textContent: s.result.points ? `${s.mine ? 'You get' : `${s.who} gets`} ${s.result.points === 2 ? '2 points' : '1 point'}!` : 'Nobody got it' }),
    s.mine && s.you.streak >= 3 ? h('p', { className: 'burn', textContent: `🔥 You’re on fire! ${s.you.streak} in a row` }) : null, songCard(s.song), orderList(), race(), myStats(),
    h('div', { style: 'flex:1' }), h('div', { className: 'names' }, btn('Pause', () => send({ t: 'hold', on: true })), s.mine && s.result.title && s.result.artist ? btn('Sing it', () => send({ t: 'sing' })) : null), btn('Next song', () => send({ t: 'next' }), 'go'));
  else if (s.phase === 'sing') show(h('div', { className: 'center' }, h('h1', { textContent: s.mine ? 'Sing!' : `${s.who} is singing` }), h('p', { className: 'dim', textContent: 'The words are on the big screen.' }), score(), s.mine ? btn('Done singing', () => send({ t: 'next' }), 'go') : null));
  else if (s.phase === 'won') show(h('h1', { className: 'yes', textContent: s.mine ? 'You win!' : `${s.who} wins!` }), ...awardList(), race(), myStats(), h('div', { style: 'flex:1' }), ending());
}

function draw() {
  const s = state;
  if (s.wait) {
    $('over')?.remove();
    clearInterval(blindTimer);
    drawn = 'wait';
    show(h('div', { className: 'center' }, h('h1', { textContent: 'You’re in!' }), h('p', { className: 'dim', textContent: 'Press Carry on on the laptop to keep playing.' })));
    return;
  }
  if (s.game === 'blind' && s.phase !== 'lobby') {
    $('over')?.remove();
    drawBlind(); return; }
  // The pause sits on top, so a half-placed song or half-typed name is still there afterwards.
  let over = $('over');
  if (s.held && !over) { over = h('div', { id: 'over' }, h('h1', { textContent: 'Paused' }), h('p', { className: 'dim', textContent: 'The timeline can wait.' }), btn('Carry on', () => send({ t: 'hold', on: false }), 'go')); document.body.append(over); } else if (!s.held) over?.remove();
  // While someone is dragging or typing, only the scores and the button may change.
  const key = `${s.phase}${s.round}${s.mine}${s.result?.named || ''}${s.awards.length}${s.more}`;
  if (key === drawn) {
    $('score')?.replaceWith(score());
    if (s.phase === 'listen' && s.mine) refresh();
    if (s.phase !== 'lobby') return;
  }
  drawn = key;
  awake();
  if (s.phase === 'lobby') {
    const n = s.players.length;
    show(h('div', { className: 'center' }, h('h1', { textContent: 'You’re in!' }), h('p', { className: 'dim', textContent: n > 1 ? 'Start when everyone has joined.' : 'Waiting for others, or start on your own.' }), score(), btn('Start game', () => send({ t: 'start' }), 'go'), btn('Change picture', () => { link.close(); found(); joinScreen(); }, 'quiet')));
  } else if (s.phase === 'listen' && s.mine) {
    slot = -1; sent = 0;
    navigator.vibrate?.(120);
    turnScreen();
  } else if (s.phase === 'listen') show(h('h1', { textContent: `${s.who} is guessing` }), score(), h('p', { className: 'dim', textContent: 'Your timeline' }), myLine(), btn('Pause', () => send({ t: 'hold', on: true }), 'quiet'));
  else if (s.phase === 'reveal') {
    const who = s.mine ? 'You' : s.who;
    show(h('h1', { className: s.result.ok ? 'yes' : 'no', textContent: s.result.ok ? 'Right place!' : 'Wrong place' }), card(s.song), score(),
      s.result.named ? h('p', {}, `${who} got the song and artist${s.mine ? '. Take the mic!' : ' and can sing it.'}`) : null, myLine(),
      s.mine && s.result.named ? h('div', { className: 'names' }, btn('Sing it', () => send({ t: 'sing' }), 'go'), btn('Next turn', () => send({ t: 'next' })))
        : s.result.named ? null : btn('Next turn', () => send({ t: 'next' }), 'go'), btn('Pause', () => send({ t: 'hold', on: true }), 'quiet'));
  } else if (s.phase === 'sing') show(h('div', { className: 'center' }, h('h1', { textContent: s.mine ? 'Sing!' : `${s.who} is singing` }), h('p', { className: 'dim', textContent: 'The words are on the big screen.' }), score(), s.mine ? btn('Done singing', () => send({ t: 'next' }), 'go') : null));
  else if (s.phase === 'won') show(h('h1', { className: 'yes', textContent: s.mine ? 'You win!' : `${s.who} wins!` }), score(), ...awardList(), myLine(), ending());
}

/* Your turn */
let sendBtn; let songIn; let artistIn;
const mineCard = (extra = '') => h('div', { className: `mine ${extra}`, id: extra ? '' : 'mine' }, h('b', { textContent: '?' }), h('span', { textContent: slot < 0 ? 'Drag me into your timeline' : 'This song' }));
function lineWithGaps() {
  const box = h('div', { className: 'line', id: 'line' }, h('div', { className: 'end', textContent: 'Older' }));
  const { cards } = state;
  for (let i = 0; i <= cards.length; i += 1) {
    if (i === slot) { const m = mineCard(); grab(m); box.append(m, i < cards.length ? '' : ''); }
    else box.append(h('button', { className: 'gap', 'data-slot': i, type: 'button', 'aria-label': i === 0 ? `Before ${cards[0].year}` : i === cards.length ? `After ${cards[i - 1].year}` : `Between ${cards[i - 1].year} and ${cards[i].year}`, onclick: () => place(i) }));
    if (i < cards.length) box.append(card(cards[i]));
  }
  box.append(h('div', { className: 'end', textContent: 'Newer' }));
  return box;
}
function turnScreen() {
  songIn = h('input', { placeholder: 'Song', maxLength: 80, autocomplete: 'off', 'aria-label': 'Song', enterKeyHint: 'next' });
  artistIn = h('input', { placeholder: 'Artist', maxLength: 60, autocomplete: 'off', 'aria-label': 'Artist', enterKeyHint: 'done' });
  sendBtn = btn('Send', submit, 'go');
  const tray = mineCard();
  grab(tray);
  show(h('h1', { textContent: 'When is this from?' }), score(), h('div', { id: 'tray' }, tray), lineWithGaps(),
    h('p', { className: 'dim', textContent: 'Know it? Name both and you get to sing it.' }), h('div', { className: 'names' }, songIn, artistIn),
    h('div', { className: 'send' }, btn('Pause', () => send({ t: 'hold', on: true })), sendBtn));
  refresh();
}
function refresh() {
  if (!sendBtn) return;
  sendBtn.disabled = slot < 0 || state.loading || Date.now() - sent < 4000;
  sendBtn.textContent = state.loading ? 'Loading the song' : slot < 0 ? 'Place the song first' : 'Send';
}
function place(i) {
  slot = i;
  const old = $('line');
  const top = old.scrollTop;
  $('tray').replaceChildren();
  $('tray').hidden = true;
  const line = lineWithGaps();
  old.replaceWith(line);
  line.scrollTop = top;
  $('mine').scrollIntoView({ block: 'nearest' });
  send({ t: 'preview', slot });
  refresh();
}
function submit() {
  if (slot < 0) return;
  sent = Date.now();
  send({ t: 'answer', slot, round: state.round, title: songIn.value, artist: artistIn.value });
  refresh();
  setTimeout(refresh, 4100);
}
function grab(el) {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    document.activeElement?.blur?.();
    const r = el.getBoundingClientRect();
    const dy = e.clientY - r.top;
    const ghost = mineCard('ghost');
    ghost.style.width = `${r.width}px`;
    document.body.append(ghost);
    el.classList.add('lifted');
    let at = -1; let y = e.clientY; let moved = false; let raf = 0;
    const line = $('line');
    const near = () => {
      const box = line.getBoundingClientRect();
      let best = null; let d = Infinity;
      if (y > box.top - 50 && y < box.bottom + 40) {
        for (const g of line.querySelectorAll('.gap')) {
          const b = g.getBoundingClientRect();
          const gap = Math.abs((b.top + b.bottom) / 2 - y);
          if (gap < d) { d = gap; best = g; }
        }
        // Closest to where it already sits: leave it there.
        const own = line.querySelector('.mine');
        if (own) { const b = own.getBoundingClientRect(); if (Math.abs((b.top + b.bottom) / 2 - y) < d) best = null; }
      }
      line.querySelectorAll('.near').forEach((g) => { if (g !== best) g.classList.remove('near'); });
      best?.classList.add('near');
      at = best ? Number(best.dataset.slot) : -1;
    };
    const scroll = () => {
      const box = line.getBoundingClientRect();
      if (moved && y < box.top + 44) line.scrollTop -= 6; else if (moved && y > box.bottom - 44) line.scrollTop += 6;
      if (moved) near();
      raf = requestAnimationFrame(scroll);
    };
    const move = (ev) => { if (ev.pointerId !== e.pointerId) return; moved = true; y = ev.clientY; ghost.style.left = `${r.left + (ev.clientX - e.clientX) * 0.15}px`; ghost.style.top = `${ev.clientY - dy}px`; };
    const stop = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      cancelAnimationFrame(raf);
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', stop);
      document.removeEventListener('pointercancel', stop);
      ghost.remove();
      el.classList.remove('lifted');
      line.querySelectorAll('.near').forEach((g) => g.classList.remove('near'));
      if (moved && at >= 0 && ev.type === 'pointerup') place(at);
    };
    ghost.style.left = `${r.left}px`; ghost.style.top = `${r.top}px`;
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', stop);
    document.addEventListener('pointercancel', stop);
    raf = requestAnimationFrame(scroll);
  });
}

window.addEventListener('hashchange', () => { code = cleanCode(location.hash.slice(1)); link?.close(); found(); joinScreen(); });
// Back after a refresh, or after the phone cleared this page from memory: straight into the game.
if (name && code && here() === code) enter(); else joinScreen();
