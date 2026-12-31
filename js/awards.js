// End-of-game awards for the blind test, in the spirit of party games: everybody goes home with something.
const EMOJI = {
  'Fastest finger': '⚡', 'The slow cooker': '🐌', Butterfingers: '🧈', 'Itchy trigger finger': '🤠', 'Stage fright': '😱', 'So close': '🤏',
  'The thief': '🦝', 'Strong silent type': '🗿', 'Here for the snacks': '🍕', Robbed: '😭', Pyromaniac: '🔥', Sniper: '🎯', 'Name dropper': '🎤',
  'Sorry, who?': '🤷', 'Quote of the night': '💬', 'Confidence over accuracy': '😎', 'Moral support': '📣', 'Participation trophy': '🏅',
  'Background vocals': '🎶', 'Mystery guest': '👻', 'Good sport': '🤝',
};
const DECADES = { 1960: '🌼', 1970: '🕺', 1980: '🎸', 1990: '📼', 2000: '💿', 2010: '📱', 2020: '🎧' };
const secs = (n) => `${n.toFixed(1)} seconds`;
const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const said = (g) => [g.title, g.artist].filter(Boolean).join(' by ');
const most = (list, f, min = 1) => {
  const top = Math.max(...list.map(f));
  return top >= min ? list.filter((p) => f(p) === top) : [];
};

// Every award someone has earned: { p, title, text }
export function earned(players, winner) {
  const out = [];
  const give = (list, title, text) => list.forEach((p) => out.push({ p, title, text: typeof text === 'function' ? text(p.stats, p) : text }));
  const s = (p) => p.stats;
  const right = players.filter((p) => s(p).right);
  const group = players.length > 1;
  if (right.length) {
    const fastest = Math.min(...right.map((p) => s(p).fastest));
    give(right.filter((p) => s(p).fastest === fastest), 'Fastest finger', (x) => `Buzzed after ${secs(x.fastest)} and got it right. Suspicious.`);
    const slow = Math.max(...right.map((p) => s(p).slowest));
    if (slow > 12) give(right.filter((p) => s(p).slowest === slow), 'The slow cooker', (x) => `Took ${secs(x.slowest)} to buzz, and still got it. Low and slow.`);
    const typer = right.filter((p) => s(p).typing > 13);
    give(most(typer, (p) => s(p).typing, 13), 'Butterfingers', (x) => `Spent ${Math.round(x.typing)} seconds typing one answer. The phone is fine, right?`);
  }
  give(most(players, (p) => s(p).wrong, 2), 'Itchy trigger finger', (x) => `${x.wrong} wrong answers. Zero regrets.`);
  give(most(players, (p) => s(p).blank), 'Stage fright', (x) => `Won the buzz ${times(x.blank)}, then typed nothing at all.`);
  if (group) {
    give(most(players, (p) => s(p).late), 'So close', (x) => `Beaten to the buzzer ${times(x.late)}. Closest was ${x.closest < 0.1 ? 'under a tenth of a second' : secs(x.closest)}.`);
    give(most(players, (p) => s(p).steals), 'The thief', (x) => `Stole ${x.steals === 1 ? 'a song' : `${x.steals} songs`} after someone else got it wrong.`);
    give(most(players, (p) => -s(p).buzzes, -99).filter((p) => s(p).buzzes && s(p).buzzes < 3), 'Strong silent type', (x) => `Won the buzzer ${times(x.buzzes)} all game. A listener.`);
    give(players.filter((p) => !s(p).buzzes), 'Here for the snacks', 'Never won the buzzer. Excellent company, though.');
    if (winner) give(players.filter((p) => p !== winner && winner.score - p.score <= 2 && p.score), 'Robbed', (x, p) => `Lost by ${winner.score - p.score || 'nothing'}. Will be bringing this up all night.`);
  }
  give(most(players, (p) => s(p).best, 3), 'Pyromaniac', (x) => `${x.best} right in a row. Someone open a window.`);
  give(players.filter((p) => s(p).right >= 3 && !s(p).wrong), 'Sniper', (x) => `${x.right} answers, ${x.right} right. Slightly scary.`);
  give(most(players, (p) => s(p).singers, 2), 'Name dropper', (x) => `Knew the singer but not the song ${times(x.singers)}.`);
  give(most(players, (p) => s(p).titles, 2), 'Sorry, who?', (x) => `Knew the song but not who sings it ${times(x.titles)}.`);
  for (const p of players) {
    const [d, n] = Object.entries(s(p).decades).sort((a, b) => b[1] - a[1])[0] || [];
    if (n >= 2) out.push({ p, title: `Stuck in the ${d >= 2000 ? d : String(d).slice(2)}s`, emoji: DECADES[d], text: `${n} right answers from the ${d}s. It’s okay to move on.` });
    const quote = s(p).quotes.find((q) => said(q.guess).length > 2);
    if (quote) out.push({ p, title: 'Quote of the night', text: `Heard ${quote.song} and typed “${said(quote.guess)}”.` });
    if (s(p).wrong > s(p).right && s(p).right) out.push({ p, title: 'Confidence over accuracy', text: `${s(p).right} right, ${s(p).wrong} wrong. Never once in doubt.` });
  }
  return out;
}

// Pick a different mix each game: one for everybody first, then extras, never the same award twice.
export function awards(players, winner, rand = Math.random, limit = 6) {
  const pool = earned(players, winner).map((a) => [rand(), a]).sort((a, b) => a[0] - b[0]).map(([, a]) => a);
  const used = new Set();
  const picks = [];
  const take = (a) => { used.add(a.title); picks.push(a); };
  // Whoever has the least choice picks first.
  const order = [...players].sort((a, b) => pool.filter((x) => x.p === a).length - pool.filter((x) => x.p === b).length);
  const spare = [['Moral support', 'Kept the energy up. Somebody has to.'], ['Participation trophy', 'Was in the room. That counts.'], ['Background vocals', 'Mostly hummed along. Beautifully.'], ['Mystery guest', 'Nobody is sure what happened here, including the app.']];
  for (const p of order) {
    const a = pool.find((x) => x.p === p && !used.has(x.title));
    if (a) take(a); else { const [title, text] = spare.shift() || ['Good sport', 'Played along and smiled.']; take({ p, title, text }); }
  }
  for (const a of pool) if (picks.length < limit && !used.has(a.title) && picks.filter((x) => x.p === a.p).length < 3) take(a);
  return picks.map((a) => ({ ...a, emoji: a.emoji || EMOJI[a.title] || '🏆' }));
}
