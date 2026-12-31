// End-of-game awards, in the spirit of party games: everybody goes home with something.
// Each award is [title, emoji, who earns it, ways to say it]. One way is picked at random, so even the same award reads differently.
const DECADES = { 1960: '🌼', 1970: '🕺', 1980: '🎸', 1990: '📼', 2000: '💿', 2010: '📱', 2020: '🎧' };
const secs = (n) => `${n.toFixed(1)} seconds`;
const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const said = (g) => [g.title, g.artist].filter(Boolean).join(' by ');
const s = (p) => p.stats;
const most = (list, f, min = 1) => {
  const top = Math.max(...list.map(f));
  return top >= min ? list.filter((p) => f(p) === top) : [];
};
const least = (list, f, max) => most(list, (p) => -f(p), -max);
const best = (o) => Object.entries(o).map(([d, n]) => [Number(d), n]).sort((a, b) => b[1] - a[1])[0] || [0, 0];
const short = (d) => (d >= 2000 ? `${d}s` : `${String(d).slice(2)}s`);
const quote = (p) => s(p).quotes.find((q) => said(q.guess).length > 2);
const average = (p) => { const n = s(p).right + s(p).wrong; return n ? s(p).total / n : 0; };

// Things that can happen in either game. `score` says how far someone got.
const shared = (all, { winner, score, group }) => {
  const others = all.filter((p) => p !== winner);
  const second = Math.max(0, ...others.map(score));
  const lead = winner && group ? score(winner) - second : 0;
  const decades = (p) => Object.keys(s(p).decades).length;
  const only = (yes) => (winner && yes ? [winner] : []);
  return [
    ['Name dropper', '🎤', most(all, (p) => s(p).singers, 2), [(p) => `Knew the singer but not the song ${times(s(p).singers)}.`, (p) => `“It’s that singer!” Which song? Silence. ${count(s(p).singers, 'time')}.`]],
    ['Sorry, who?', '🤷', most(all, (p) => s(p).titles, 2), [(p) => `Knew the song but not who sings it ${times(s(p).titles)}.`, (p) => `Knows every word, but not who’s singing them. ${count(s(p).titles, 'time')}.`]],
    ['Quote of the night', '💬', all.filter(quote), [(p) => `Heard ${quote(p).song} and typed “${said(quote(p).guess)}”.`, (p) => `“${said(quote(p).guess)}.” It was ${quote(p).song}.`]],
    ['Creative writing', '✍️', most(all, (p) => s(p).quotes.length, 3), [(p) => `Made up ${s(p).quotes.length} songs tonight. Some of them sound pretty good.`, (p) => `${s(p).quotes.length} answers that were pure fiction.`]],
    ['On a roll', '🎳', most(all, (p) => s(p).best, 3), [(p) => `${s(p).best} right in a row.`, (p) => `${s(p).best} in a row. Nobody dared to speak.`, (p) => `Got ${s(p).best} right without a break. Check for headphones.`]],
    ['Coin flip', '🪙', all.filter((p) => s(p).right >= 3 && s(p).right === s(p).wrong), [(p) => `${s(p).right} right, ${s(p).wrong} wrong. Exactly as good as a coin.`, () => 'Half right, half wrong, fully confident.']],
    ['One-hit wonder', '🌟', all.filter((p) => s(p).right === 1), [() => 'Got exactly one right. Retired at the top.', () => 'One right answer. We’ll be hearing about it for years.']],
    ['Confidence over accuracy', '😎', all.filter((p) => s(p).right && s(p).wrong > s(p).right), [(p) => `${s(p).right} right, ${s(p).wrong} wrong. Never once in doubt.`, (p) => `Wrong ${times(s(p).wrong)}, and said it like they meant it.`]],
    ['Jack of all decades', '🃏', most(all, decades, 4), [(p) => `Right answers from ${decades(p)} different decades.`, (p) => `At home in ${decades(p)} decades. How old are you, exactly?`]],
    ['Crate digger', '📦', most(all, (p) => s(p).decades[1960] || 0, 2), [(p) => `${s(p).decades[1960]} songs from the 60s. Smells of old vinyl in here.`, () => 'Knows the 60s better than people who were there.']],
    ['Chart watcher', '📈', most(all, (p) => s(p).decades[2020] || 0, 2), [(p) => `${s(p).decades[2020]} songs from the 2020s. Still listens to the radio, apparently.`, () => 'Actually knows what the kids are listening to.']],
    ['By a hair', '💇', only(lead === 1), [() => 'Won by just one. We’re calling it skill.', () => 'One in it. Blink and this was somebody else’s night.']],
    ['Landslide', '🏔️', only(lead >= 5), [() => `Won by ${lead}. Was anyone else playing?`, () => `${lead} ahead at the end. That’s not a game, that’s a lecture.`]],
    ['Trophy cabinet', '👑', only(winner?.wins >= 2), [() => `${winner.wins} wins tonight. Let someone else have a go.`, () => `Win number ${winner.wins}. Running out of shelf space.`]],
    ['Always the bridesmaid', '💐', all.length > 2 && second ? others.filter((p) => score(p) === second) : [], [() => 'Second place. So much closer than third.', () => 'Second. The first of the losers, but with style.']],
    ['Robbed', '😭', group && winner ? others.filter((p) => score(p) && score(winner) - score(p) <= 2) : [], [(p) => `Lost by ${score(winner) - score(p) || 'nothing'}. Will be bringing this up all night.`, (p) => `Only ${score(winner) - score(p) || 'nothing'} behind. Demands a recount.`]],
  ];
};

const blind = (all, info) => {
  const right = all.filter((p) => s(p).right);
  const pace = (p) => s(p).total / s(p).right;
  const half = (p) => s(p).titles + s(p).singers;
  return [...shared(all, info).filter(([title]) => title !== 'On a roll'),
    ['Fastest finger', '⚡', least(right, (p) => s(p).fastest, 99), [(p) => `Buzzed after ${secs(s(p).fastest)} and got it right. Suspicious.`, (p) => `${secs(s(p).fastest)}. The song had barely cleared its throat.`, (p) => `Needed ${secs(s(p).fastest)} of music. That’s one drum hit.`]],
    ['The slow cooker', '🐌', most(right, (p) => s(p).slowest, 12), [(p) => `Took ${secs(s(p).slowest)} to buzz, and still got it. Low and slow.`, (p) => `Waited ${secs(s(p).slowest)}, just to be polite.`]],
    ['Butterfingers', '🧈', most(right, (p) => s(p).typing, 13), [(p) => `Spent ${Math.round(s(p).typing)} seconds typing one answer. The phone is fine, right?`, (p) => `${Math.round(s(p).typing)} seconds to type one answer. Was that with your nose?`]],
    ['Lightning thumbs', '👍', right.filter((p) => s(p).right >= 3 && s(p).typing < 8), [() => 'Never took more than eight seconds to type an answer.', () => 'Those thumbs have written a lot of messages.']],
    ['Caffeinated', '☕', least(right.filter((p) => s(p).right >= 3), pace, 5), [(p) => `${secs(pace(p))} to buzz, on average. Maybe switch to water.`, (p) => `Buzzes in ${secs(pace(p))} on average. Sit down for a bit.`]],
    ['Fashionably late', '🎩', most(right.filter((p) => s(p).right >= 2), pace, 10), [(p) => `${secs(pace(p))} to buzz, on average. Likes to hear the whole story first.`, () => 'Never in a hurry. The chorus is the best bit anyway.']],
    ['Itchy trigger finger', '🤠', most(all, (p) => s(p).wrong, 2), [(p) => `${s(p).wrong} wrong answers. Zero regrets.`, (p) => `Buzzed first and thought later, ${times(s(p).wrong)}.`]],
    ['Stage fright', '😱', most(all, (p) => s(p).blank), [(p) => `Won the buzz ${times(s(p).blank)}, then typed nothing at all.`, () => 'Hit the buzzer. Forgot why.']],
    ['Buzzer bully', '🔨', most(all, (p) => s(p).buzzes, 6), [(p) => `Got to the buzzer first ${s(p).buzzes} times. That phone needs a rest.`, (p) => `${s(p).buzzes} buzzes. Leave some for the rest of us.`]],
    ['Double trouble', '✌️', most(all, (p) => s(p).both, 3), [(p) => `Song and artist together, ${s(p).both} times.`, (p) => `Took both points ${s(p).both} times. Greedy.`]],
    ['Half marks', '🌗', all.filter((p) => half(p) >= 3 && !s(p).both), [(p) => `${half(p)} half answers. Never the whole thing.`, () => 'Always knew half of it.']],
    ['Pyromaniac', '🔥', most(all, (p) => s(p).best, 3), [(p) => `${s(p).best} right in a row. Someone open a window.`, (p) => `${s(p).best} in a row. The smoke alarm has been informed.`]],
    ['Sniper', '🎯', all.filter((p) => s(p).right >= 3 && !s(p).wrong && !s(p).blank), [(p) => `${s(p).right} answers, ${s(p).right} right. Slightly scary.`, () => 'Didn’t miss. Not once. Who are you?']],
    ...(info.group ? [
      ['So close', '🤏', most(all, (p) => s(p).late), [(p) => `Beaten to the buzzer ${times(s(p).late)}. Closest was ${s(p).closest < 0.1 ? 'under a tenth of a second' : secs(s(p).closest)}.`, (p) => `Second to the buzzer ${times(s(p).late)}. Try blaming the Wi-Fi.`]],
      ['Photo finish', '📸', least(all.filter((p) => s(p).late), (p) => s(p).closest, 0.4), [(p) => `Lost a buzz by ${s(p).closest < 0.1 ? 'less than a tenth of a second' : secs(s(p).closest)}. Ouch.`, () => 'Missed one by the width of a thumb.']],
      ['The thief', '🦝', most(all, (p) => s(p).steals), [(p) => `Stole ${s(p).steals === 1 ? 'a song' : `${s(p).steals} songs`} after someone else got it wrong.`, () => 'Waits for others to fail, then strikes.']],
      ['Strong silent type', '🗿', least(all.filter((p) => s(p).buzzes), (p) => s(p).buzzes, 2), [(p) => `Won the buzzer ${times(s(p).buzzes)} all game. A listener.`, () => 'Barely buzzed. Knew them all, probably.']],
      ['Here for the snacks', '🍕', all.filter((p) => !s(p).buzzes), [() => 'Never won the buzzer. Excellent company, though.', () => 'Zero buzzes. The crisps are nearly gone.']],
    ] : []),
  ];
};

const timeline = (all, info) => {
  const { group, winner } = info;
  const right = all.filter((p) => s(p).right);
  const turns = (p) => s(p).right + s(p).wrong;
  const years = (p) => p.cards.map((c) => c.year);
  const span = (p) => Math.max(...years(p)) - Math.min(...years(p));
  const mean = (p) => Math.round(years(p).reduce((a, b) => a + b, 0) / years(p).length);
  const twin = (p) => years(p).find((y, i, a) => a.indexOf(y) !== i);
  const long = all.filter((p) => p.cards.length >= 4);
  return [...shared(all, info),
    ['Time traveller', '⏳', most(all, (p) => s(p).miss, 5), [(p) => `Put ${s(p).missSong} ${count(s(p).miss, 'year')} away from where it belongs.`, (p) => `Missed ${s(p).missSong} by ${count(s(p).miss, 'year')}. So sure, and so wrong.`]],
    ['Off by a whisker', '🐱', least(all, (p) => s(p).near, 2), [(p) => `Missed ${s(p).nearSong} by ${count(s(p).near, 'year')}. ${s(p).near === 1 ? 'One' : 'Two'}.`, (p) => `${s(p).nearSong}, wrong by ${count(s(p).near, 'year')}. That one hurts.`]],
    ['Human calendar', '📅', all.filter((p) => s(p).right >= 3 && !s(p).wrong), [(p) => `${s(p).right} songs, ${s(p).right} in the right place. Do you sleep?`, () => 'Not a single mistake. Please explain yourself.']],
    ['Tight squeeze', '🧵', least(all, (p) => s(p).squeeze, 4), [(p) => `Slotted ${s(p).squeezeSong} into a gap of ${s(p).squeeze ? count(s(p).squeeze, 'year') : 'no years at all'}.`, (p) => `Parked ${s(p).squeezeSong} in a space of ${s(p).squeeze ? count(s(p).squeeze, 'year') : 'no years at all'}. No scratches.`]],
    ['Show-off', '🎓', most(all, (p) => s(p).named), [(p) => `Named the song and the artist ${times(s(p).named)}. We get it, you know music.`, (p) => `Song and artist, ${times(s(p).named)}. Nobody asked, but well done.`]],
    ['Microphone hog', '🎙️', most(all, (p) => s(p).sung), [(p) => `Grabbed the mic ${times(s(p).sung)}.`, (p) => `Sang ${times(s(p).sung)}. The neighbours have opinions.`]],
    ['Karaoke dodger', '🏃', all.filter((p) => s(p).named >= 2 && !s(p).sung), [(p) => `Won the mic ${times(s(p).named)}, sang zero times. We noticed.`, () => 'Knows the song, won’t sing the song. Coward.']],
    ['Deep thinker', '🤔', most(all, (p) => Math.round(s(p).slowest), 35), [(p) => `Took ${Math.round(s(p).slowest)} seconds over one song. We all aged a little.`, (p) => `${Math.round(s(p).slowest)} seconds on one card. The kettle boiled twice.`]],
    ['No hesitation', '💨', least(right, (p) => s(p).fastest, 15), [(p) => `Placed one right after ${secs(s(p).fastest)}.`, (p) => `${secs(s(p).fastest)} and it was in the right place. Show some respect for the intro.`]],
    ['Speed dater', '💘', least(all.filter((p) => turns(p) >= 4), average, 12), [(p) => `${secs(average(p))} per song on average. Didn’t even ask its name.`, () => 'In, out, next song please.']],
    ['Scenic route', '🚶', most(all.filter((p) => turns(p) >= 3), average, 25), [(p) => `${Math.round(average(p))} seconds per song on average. Enjoyed the view.`, () => 'Always got there. Eventually.']],
    ['Lost in time', '🌀', most(all, (p) => s(p).wrong, 3), [(p) => `${s(p).wrong} songs in the wrong place. Time is a concept.`, (p) => `${s(p).wrong} wrong turns. Someone hand over a map.`]],
    ['Cold spell', '🥶', most(all, (p) => s(p).coldest, 3), [(p) => `${s(p).coldest} wrong in a row. Somebody get a blanket.`, (p) => `Went ${s(p).coldest} songs without a hit. Character building.`]],
    ['Bold guess', '🎲', all.filter((p) => s(p).guesses >= 3 && !s(p).named), [(p) => `Tried to name ${s(p).guesses} songs, got none completely right. Respect.`, () => 'Kept guessing. Kept being wrong. Kept guessing.']],
    ['Lips sealed', '🤐', all.filter((p) => turns(p) >= 3 && !s(p).guesses), [() => 'Never once tried to name a song. Took the mystery home.', () => 'Named nothing. Admitted nothing.']],
    ['Old soul', '🕰️', group ? least(long, mean, 1986) : [], [(p) => `The average song on that timeline is from ${mean(p)}.`, (p) => `Average year ${mean(p)}. Probably still has a landline.`]],
    ['Fresh out of the oven', '🥐', group ? most(long, mean, 1998) : [], [(p) => `The average song on that timeline is from ${mean(p)}.`, (p) => `Average year ${mean(p)}. Thinks a cassette is a kind of pasta.`]],
    ['World tour', '🌍', most(long, span, 45), [(p) => `One timeline, ${span(p)} years, from ${Math.min(...years(p))} to ${Math.max(...years(p))}.`, (p) => `Covered ${span(p)} years without leaving the sofa.`]],
    ['Comfort zone', '🛋️', least(long, span, 30), [(p) => `Every song fits inside ${count(span(p), 'year')}.`, (p) => `Found ${count(span(p), 'year')} they liked and moved in.`]],
    ['Seeing double', '👯', long.filter(twin), [(p) => `Has two songs from ${twin(p)}. Good year.`, (p) => `${twin(p)}, twice. Must have been some party.`]],
    ...all.filter((p) => best(s(p).lost)[1] >= 2).map((p) => ['Blind spot', '🙈', [p], [() => `Got the ${best(s(p).lost)[0]}s wrong ${times(best(s(p).lost)[1])}. Were you there?`, () => `The ${short(best(s(p).lost)[0])} happened. We can send photos.`]]),
    ...(group ? [
      ['Here for the snacks', '🍕', all.filter((p) => s(p).wrong && !s(p).right), [() => 'Not one song in the right place. Excellent company, though.', () => 'Nothing right, nothing left in the crisp bowl.']],
      ['Silent assassin', '🥷', winner && turns(winner) >= 3 && !s(winner).guesses ? [winner] : [], [() => 'Won without naming a single song.', () => 'Said nothing. Took everything.']],
    ] : []),
  ];
};

const list = (rules, all, winner, score, rand) => {
  const out = [];
  const add = (p, title, emoji, ways) => out.push({ p, title, emoji, text: ways[Math.floor(rand() * ways.length)](p) });
  for (const [title, emoji, who, ways] of rules(all, { winner, score, group: all.length > 1 })) who.forEach((p) => add(p, title, emoji, ways));
  for (const p of all) {
    const [d, n] = best(s(p).decades);
    if (n >= 2) add(p, `Stuck in the ${short(d)}`, DECADES[d] || '📻', [() => `${n} right answers from the ${d}s. It’s okay to move on.`, () => `${n} from the ${d}s. We know what’s on your playlist.`, () => `Peaked in the ${d}s, and has ${n} right answers to prove it.`]);
  }
  return out;
};
// Every award someone has earned: { p, title, emoji, text }
export const earned = (players, winner, rand = Math.random) => list(blind, players, winner, (p) => p.score || 0, rand);
export const earnedTimeline = (players, winner, rand = Math.random) => list(timeline, players, winner, (p) => Math.max(0, p.cards.length - 1), rand);

const SPARE = [
  ['Moral support', '📣', 'Kept the energy up. Somebody has to.'], ['Participation trophy', '🏅', 'Was in the room. That counts.'], ['Background vocals', '🎶', 'Mostly hummed along. Beautifully.'],
  ['Mystery guest', '👻', 'Nobody is sure what happened here, including the app.'], ['Best audience', '👏', 'Clapped at all the right moments.'], ['Head of catering', '🥂', 'Kept the glasses full. The real winner.'],
  ['Undercover expert', '🕵️', 'Knew every answer, told nobody.'], ['Designated dancer', '💃', 'The points were elsewhere, the moves were here.'],
];
// Pick a different mix each game: one for everybody first, then extras, never the same award twice.
// `recent` are titles from the last few games. They only come back when there is nothing newer to give.
export function awards(players, winner, rand = Math.random, limit = 8, from = earned, recent = []) {
  const mix = (items, title) => items.map((a) => [rand() + (recent.includes(title(a)) ? 1 : 0), a]).sort((a, b) => a[0] - b[0]).map(([, a]) => a);
  const pool = mix(from(players, winner, rand), (a) => a.title);
  const spare = mix(SPARE, (a) => a[0]);
  const used = new Set();
  const picks = [];
  const take = (a) => { used.add(a.title); picks.push(a); };
  // Whoever has the least choice picks first.
  const order = [...players].sort((a, b) => pool.filter((x) => x.p === a).length - pool.filter((x) => x.p === b).length);
  for (const p of order) {
    const a = pool.find((x) => x.p === p && !used.has(x.title));
    if (a) take(a); else { const [title, emoji, text] = spare.shift() || ['Good sport', '🤝', 'Played along and smiled.']; take({ p, title, emoji, text }); }
  }
  for (const a of pool) if (picks.length < limit && !used.has(a.title) && picks.filter((x) => x.p === a.p).length < 4) take(a);
  return picks;
}
