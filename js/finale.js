// The end of a game: the winner, then the awards one at a time, then everything together.
import { face, colorOf } from './face.js?v=myc7oe6o';

// getGame() -> game with { phase, awards, shown }. winner(game), extra(game) and table(game) come from each game.
const FIRST = 30;  // the winning song plays out its half minute
const CLIP = 22;   // then the other songs of the game, last one first
const SOFT = 0.45; // quiet enough to read the awards out loud
export function makeFinale({ h, getGame, winner, extra, table, update, draw, engine, read, write }) {
  let since = 0;
  let scores = false;
  // Background music
  let mine = false; let on = false; let list = []; let clip = null; let stop = FIRST; let fadeAt = 0; let askedAt = 0; let started = false; let token = 0;
  const caption = () => (on && clip && started ? `♪ ${clip.title} by ${clip.artist}` : '');
  const label = () => { const el = document.querySelector('.finaleSong'); if (el) el.textContent = caption(); };
  const toggle = () => { if (!fadeAt) { if (engine.playing()) engine.pause(); else engine.resume(); } return true; };
  function nextSong() {
    fadeAt = 0;
    token += 1;
    const now = token;
    const good = () => mine && now === token && getGame()?.phase === 'won';
    clip = list.shift();
    started = false;
    if (!clip) { on = false; engine.pause(); label(); return; }
    stop = CLIP;
    askedAt = performance.now();
    const skip = () => { if (good()) nextSong(); };
    engine.mystery({ artist: clip.artist, track: clip.title, title: clip.title, videoId: clip.id }, { open: true, toggle, ended: skip, failed: skip, playing() { if (good()) { started = true; label(); } } }, SOFT);
  }
  setInterval(() => {
    if (!on || getGame()?.phase !== 'won') return;
    const now = performance.now();
    if (fadeAt) { if (now - fadeAt > 1700) nextSong(); return; }
    if (!started) { if (now - askedAt > 12000) nextSong(); return; }
    const at = engine.at();
    if (at >= stop) nextSong(); else if (at >= stop - 1.6 && engine.playing()) { fadeAt = now; engine.fadeOut(1500); }
  }, 150);
  const onward = () => { getGame().shown += 1; since = performance.now(); update(); };
  // Phones only learn their award once the big screen has shown it, so each step is an update for everyone.
  setInterval(() => {
    const game = getGame();
    if (game?.phase !== 'won') return;
    // Everything has been shown: take turns between the awards and the scores. The buttons are on the phones.
    if (game.shown > game.awards.length) { if (performance.now() - since > 13000) { since = performance.now(); scores = !scores; draw(); } return; }
    if (performance.now() - since > (game.shown === 0 ? 4500 : 5500)) onward();
  }, 250);
  return {
    toggle,
    skip() { const game = getGame(); if (game.shown <= game.awards.length) onward(); },
    // songs: what was played this game, in order
    begin(songs) {
      since = performance.now();
      scores = false;
      const game = getGame();
      write('awards', [...read('awards', []), ...game.awards.map((a) => a.title)].slice(-24));
      list = [...songs].reverse().filter((x) => x.id !== game.song.id);
      clip = game.song; mine = true; on = true; started = true; stop = FIRST; fadeAt = 0; token += 1;
      engine.soften(SOFT);
      engine.unmask();
      if (engine.at() < FIRST - 3) engine.resume(); else nextSong();
    },
    // A new game or the lobby takes over the player.
    over() { mine = false; on = false; token += 1; },
    // Someone went to another tab: give the player back.
    leave() { if (!mine) return; this.over(); if (engine.busy()) engine.release(); },
    kids() { return [...this.scene().filter(Boolean), h('p', { className: 'finaleSong', textContent: caption() })]; },
    scene() {
      const game = getGame();
      const all = game.awards;
      const at = game.shown;
      const who = winner(game);
      if (scores) {
        return [h('p', { className: 'big yes', textContent: `${who.name} wins!` }), ...table(game)];
      }
      if (at === 0) {
        return [h('div', { className: 'spot' }, face(who.look)), h('p', { className: 'big yes', textContent: `${who.name} wins!` }), extra?.(game), h('p', { className: 'sub', textContent: 'And now, the awards' })];
      }
      if (at <= all.length) {
        const a = all[at - 1];
        return [h('div', { className: 'spot' }, h('span', { className: 'emoji', textContent: a.emoji })), h('p', { className: 'sub title', textContent: a.title }),
          h('p', { className: 'big', style: `color:${colorOf(a.p)}` }, face(a.p.look), a.p.name), h('p', { className: 'sub say', textContent: a.text }),
          h('span', { className: 'small', textContent: `${at} of ${all.length}` })];
      }
      return [h('p', { className: 'big yes', textContent: `${who.name} wins!` }),
        h('div', { className: `awards${all.length > 6 ? ' many' : ''}` }, ...all.map((a) => h('div', { className: 'award' }, h('small', {}, h('i', { textContent: a.emoji }), a.title), h('b', { style: `color:${colorOf(a.p)}`, textContent: a.p.name }), h('span', { textContent: a.text }))))];
    },
  };
}

export const statsTable = (h, heads, rows) => h('table', { className: 'stats' }, h('tr', {}, ...['', ...heads].map((textContent) => h('th', { textContent }))),
  ...rows.map(([p, ...cells]) => h('tr', {}, h('th', { style: `color:${colorOf(p)}` }, face(p.look), p.name), ...cells.map((v) => h('td', { textContent: v })))));
