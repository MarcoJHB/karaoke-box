// The end of a game: the winner, then the awards one at a time, then everything together.
import { face, colorOf } from './face.js?v=myc2864w';

// getGame() -> game with { phase, awards, shown }. winner(game), extra(game) and table(game) come from each game.
export function makeFinale({ h, btn, getGame, winner, extra, table, start, end, update, draw }) {
  let since = 0;
  let scores = false;
  const onward = () => { getGame().shown += 1; since = performance.now(); update(); };
  // Phones only learn their award once the big screen has shown it, so each step is an update for everyone.
  setInterval(() => {
    const game = getGame();
    if (game?.phase !== 'won' || scores || game.shown > game.awards.length) return;
    if (performance.now() - since > (game.shown === 0 ? 4500 : 5500)) onward();
  }, 250);
  return {
    begin() { since = performance.now(); scores = false; },
    kids() {
      const game = getGame();
      const all = game.awards;
      const at = game.shown;
      const who = winner(game);
      const again = btn('Play again', start, 'go');
      if (scores) {
        return [h('p', { className: 'big yes', textContent: `${who.name} wins!` }), ...table(game),
          h('div', { className: 'actions' }, again, btn('Awards', () => { scores = false; game.shown = all.length + 1; update(); }), btn('Lobby', end))];
      }
      if (at === 0) {
        return [h('div', { className: 'spot' }, face(who.look)), h('p', { className: 'big yes', textContent: `${who.name} wins!` }), extra?.(game), h('p', { className: 'sub', textContent: 'And now, the awards' }),
          h('div', { className: 'actions' }, btn('Show me', onward, 'go'))];
      }
      if (at <= all.length) {
        const a = all[at - 1];
        return [h('div', { className: 'spot' }, h('span', { className: 'emoji', textContent: a.emoji })), h('p', { className: 'sub title', textContent: a.title }),
          h('p', { className: 'big', style: `color:${colorOf(a.p)}` }, face(a.p.look), a.p.name), h('p', { className: 'sub say', textContent: a.text }),
          h('div', { className: 'actions' }, btn('Next', onward), h('span', { className: 'small', textContent: `${at} of ${all.length}` }))];
      }
      return [h('p', { className: 'big yes', textContent: `${who.name} wins!` }),
        h('div', { className: `awards${all.length > 6 ? ' many' : ''}` }, ...all.map((a) => h('div', { className: 'award' }, h('small', {}, h('i', { textContent: a.emoji }), a.title), h('b', { style: `color:${colorOf(a.p)}`, textContent: a.p.name }), h('span', { textContent: a.text })))),
        h('div', { className: 'actions' }, again, btn('Scores and stats', () => { scores = true; draw(); }), btn('Lobby', end))];
    },
  };
}

export const statsTable = (h, heads, rows) => h('table', { className: 'stats' }, h('tr', {}, ...['', ...heads].map((textContent) => h('th', { textContent }))),
  ...rows.map(([p, ...cells]) => h('tr', {}, h('th', { style: `color:${colorOf(p)}` }, face(p.look), p.name), ...cells.map((v) => h('td', { textContent: v })))));
