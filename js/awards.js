// End-of-game awards for the blind test, in the spirit of party games: everybody goes home with something.
const EMOJI = {
  'Fastest finger': '⚡', 'The slow cooker': '🐌', Butterfingers: '🧈', 'Itchy trigger finger': '🤠', 'Stage fright': '😱', 'So close': '🤏',
  'The thief': '🦝', 'Strong silent type': '🗿', 'Here for the snacks': '🍕', Robbed: '😭', Pyromaniac: '🔥', Sniper: '🎯', 'Name dropper': '🎤',
  'Sorry, who?': '🤷', 'Quote of the night': '💬', 'Confidence over accuracy': '😎', 'Moral support': '📣', 'Participation trophy': '🏅',
  'Time traveller': '⏳', 'Human calendar': '📅', 'Tight squeeze': '🧵', 'Show-off': '🎓', 'Microphone hog': '🎙️', 'Deep thinker': '🤔', 'No hesitation': '⚡',
  'On a roll': '🔥', 'Lost in time': '🌀', 'Blind spot': '🙈', 'Lips sealed': '🤐',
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

// The same for the timeline game, from its own stats.
export function earnedTimeline(players, winner) {
  const out = [];
  const s = (p) => p.stats;
  const give = (list, title, text, extra) => list.forEach((p) => out.push({ p, title, text: text(s(p), p), ...extra }));
  const group = players.length > 1;
  const years = (n) => (n === 1 ? '1 year' : `${n} years`);
  give(most(players, (p) => s(p).miss, 5), 'Time traveller', (x) => `Put ${x.missSong} ${years(x.miss)} away from where it belongs.`);
  give(players.filter((p) => s(p).right >= 3 && !s(p).wrong), 'Human calendar', (x) => `${x.right} songs, ${x.right} in the right place. Do you sleep?`);
  const tight = players.filter((p) => s(p).squeeze <= 4);
  if (tight.length) { const best = Math.min(...tight.map((p) => s(p).squeeze)); give(tight.filter((p) => s(p).squeeze === best), 'Tight squeeze', (x) => `Slotted ${x.squeezeSong} into a gap of ${x.squeeze ? years(x.squeeze) : 'no years at all'}.`); }
  give(most(players, (p) => s(p).named, 1), 'Show-off', (x) => `Named the song and the artist ${times(x.named)}. We get it, you know music.`);
  give(most(players, (p) => s(p).sung, 1), 'Microphone hog', (x) => `Grabbed the mic ${times(x.sung)}.`);
  give(most(players, (p) => Math.round(s(p).slowest), 35), 'Deep thinker', (x) => `Took ${Math.round(x.slowest)} seconds over one song. We all aged a little.`);
  const quick = players.filter((p) => s(p).right && s(p).fastest < 15);
  if (quick.length) { const f = Math.min(...quick.map((p) => s(p).fastest)); give(quick.filter((p) => s(p).fastest === f), 'No hesitation', (x) => `Placed one right after ${secs(x.fastest)}.`); }
  give(most(players, (p) => s(p).best, 3), 'On a roll', (x) => `${x.best} right in a row.`);
  give(most(players, (p) => s(p).wrong, 3), 'Lost in time', (x) => `${x.wrong} songs in the wrong place. Time is a concept.`);
  give(most(players, (p) => s(p).singers, 2), 'Name dropper', (x) => `Knew the singer but not the song ${times(x.singers)}.`);
  give(most(players, (p) => s(p).titles, 2), 'Sorry, who?', (x) => `Knew the song but not who sings it ${times(x.titles)}.`);
  give(players.filter((p) => s(p).right + s(p).wrong >= 3 && !s(p).guesses), 'Lips sealed', () => 'Never once tried to name a song. Took the mystery home.');
  if (group) {
    give(players.filter((p) => s(p).wrong && !s(p).right), 'Here for the snacks', () => 'Not one song in the right place. Excellent company, though.');
    if (winner) give(players.filter((p) => p !== winner && winner.cards.length - p.cards.length <= 2), 'Robbed', (x, p) => `Finished ${winner.cards.length - p.cards.length === 1 ? 'one song' : 'two songs'} short. Will be bringing this up all night.`);
  }
  for (const p of players) {
    const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0] || [];
    const [d, n] = top(s(p).decades);
    if (n >= 2) out.push({ p, title: `Stuck in the ${d >= 2000 ? d : String(d).slice(2)}s`, emoji: DECADES[d], text: `${n} right answers from the ${d}s. It’s okay to move on.` });
    const [bad, m] = top(s(p).lost);
    if (m >= 2) out.push({ p, title: 'Blind spot', text: `Got the ${bad}s wrong ${times(m)}. Were you there?` });
    const quote = s(p).quotes.find((q) => said(q.guess).length > 2);
    if (quote) out.push({ p, title: 'Quote of the night', text: `Heard ${quote.song} and typed “${said(quote.guess)}”.` });
  }
  return out;
}

// Pick a different mix each game: one for everybody first, then extras, never the same award twice.
export function awards(players, winner, rand = Math.random, limit = 6, from = earned) {
  const pool = from(players, winner).map((a) => [rand(), a]).sort((a, b) => a[0] - b[0]).map(([, a]) => a);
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
