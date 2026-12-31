import { readFileSync } from 'node:fs';
import { STYLES, cleanLook, randomLook, another } from '../js/face.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, fits, named } from '../js/game.js';

const songs = Array.from({ length: 201 }, (_, i) => ({ id: `id${i}`, title: `Song ${i}`, artist: `Artist ${i}`, year: 1960 + (i % 67) }));
const seeded = (n) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };

test('placing a song', () => {
  const c = [{ year: 1970 }, { year: 1985 }, { year: 1985 }, { year: 2001 }];
  assert.ok(fits(c, 0, 1965) && fits(c, 1, 1980) && fits(c, 4, 2020));
  assert.ok(fits(c, 1, 1985) && fits(c, 2, 1985) && fits(c, 3, 1985), 'same year goes on either side');
  assert.ok(!fits(c, 0, 1971) && !fits(c, 4, 2000) && !fits(c, 2, 1986));
  for (const bad of [-1, 5, 1.5, '1', null, undefined, NaN]) assert.ok(!fits(c, bad, 1985));
});
test('naming the song forgives small slips, not wrong answers', () => {
  const s = (artist, title) => ({ artist, title });
  const yes = [
    [['queen', 'bohemian rapsody'], ['Queen', 'Bohemian Rhapsody']], [['beatles', 'hey jude'], ['The Beatles', 'Hey Jude']],
    [['hey jude', 'the beatles'], ['The Beatles', 'Hey Jude']], [['Beyonce', 'crazy in love'], ['Beyoncé', 'Crazy in Love']],
    [['rolling stones', 'satisfaction'], ['The Rolling Stones', "(I Can't Get No) Satisfaction"]], [['simon and garfunkel', 'mrs robinson'], ['Simon & Garfunkel', 'Mrs. Robinson']],
    [['Marvin Gaye', 'aint no mountain high enough'], ['Marvin Gaye & Tammi Terrell', "Ain't No Mountain High Enough"]], [['jackson', 'beat it'], ['Michael Jackson', 'Beat It']],
    [['a-ha', 'take on me'], ['a-ha', 'Take On Me']], [['outkast', 'hey ya'], ['OutKast', 'Hey Ya!']], [['britney spears', 'baby one more time'], ['Britney Spears', '...Baby One More Time']],
    [['TLC', 'no scrubs'], ['TLC', 'No Scrubs']], [['fun', 'we are young'], ['fun.', 'We Are Young']], [['earth wind and fire', 'september'], ['Earth, Wind & Fire', 'September']],
  ];
  const no = [[['', ''], ['Queen', 'Bohemian Rhapsody']], [['queen', ''], ['Queen', 'Bohemian Rhapsody']], [['abba', 'waterloo'], ['ABBA', 'Mamma Mia']], [['madonna', 'dancing queen'], ['ABBA', 'Dancing Queen']], [['a', 'a'], ['ABBA', 'Waterloo']], [['the', 'the'], ['The Beatles', 'Help!']]];
  for (const [g, t] of yes) assert.ok(named(s(...g), s(...t)), `${g} should match ${t}`);
  for (const [g, t] of no) assert.ok(!named(s(...g), s(...t)), `${g} should not match ${t}`);
});
test('a whole game: right answers stay, wrong ones don’t, first to ten wins', () => {
  const g = new Game(songs, { rand: seeded(7) });
  const a = g.join('a', 'Marco'); const b = g.join('b', 'marco');
  assert.equal(b.name, 'marco 2');
  assert.equal(g.join('a', 'x'), a, 'same phone, same player');
  g.start();
  assert.ok(a.cards.length === 1 && b.cards.length === 1);
  let guard = 0; const seen = new Set();
  while (g.phase !== 'won' && (guard += 1) < 100) {
    const p = g.current; const { year } = g.song;
    assert.ok(!seen.has(g.song.id), 'no repeats'); seen.add(g.song.id);
    const before = p.cards.length;
    const right = p.cards.filter((c) => c.year < year).length;
    const aim = p === a || before < 3 ? right : (right + 1) % (before + 1);
    const good = fits(p.cards, aim, year);
    const r = g.answer(p.pid, { slot: aim, round: g.round });
    assert.equal(r.ok, good); assert.equal(p.cards.length, before + (good ? 1 : 0));
    assert.deepEqual(p.cards.map((c) => c.year), p.cards.map((c) => c.year).sort((x, y) => x - y));
    if (g.phase !== 'won') { assert.equal(g.next(), g.song); assert.notEqual(g.current, p); }
  }
  assert.equal(g.current, a); assert.equal(a.cards.length, 11); assert.equal(g.view('a').players.find((p) => p.me).count, 10);
});
test('phones can’t cheat or act out of turn', () => {
  const g = new Game(songs, { rand: seeded(3) });
  g.join('a', 'A'); g.join('b', 'B'); g.start();
  const other = g.players.find((p) => p !== g.current);
  for (const p of g.players) { const v = JSON.stringify(g.view(p.pid)); assert.equal(g.view(p.pid).song, null); assert.ok(!v.includes(`"${g.song.title}"`) && !v.includes('pid') && !v.includes('id1')); }
  assert.equal(g.answer(other.pid, { slot: 0, round: g.round }), null);
  assert.equal(g.answer(g.current.pid, { slot: 0, round: g.round - 1 }), null);
  assert.equal(g.answer(g.current.pid, { slot: 99, round: g.round }), null);
  assert.equal(g.answer(g.current.pid, { slot: '0', round: g.round }), null);
  assert.ok(g.answer(g.current.pid, { slot: 0, round: g.round, title: { a: 1 }, artist: 'x'.repeat(999) }));
  assert.equal(g.answer(g.current.pid, { slot: 0, round: g.round }), null, 'only one answer');
});
test('leaving, joining late, saving and long games', () => {
  const g = new Game(songs, { rand: seeded(11) });
  ['a', 'b', 'c'].forEach((x) => g.join(x, x)); g.start();
  assert.equal(g.join('late', 'Late').cards.length, 1);
  const cur = g.current; g.remove(g.players.find((p) => p !== cur)); assert.equal(g.current, cur);
  g.remove(g.current); assert.ok(g.current);
  const back = Game.restore(songs, JSON.parse(JSON.stringify(g.save()))); assert.equal(back.players.length, 2); assert.equal(back.players[0].cards.length, 1);
  for (let i = 0; i < 1000; i += 1) assert.ok(g.draw().id);
  for (let i = 0; i < 30; i += 1) g.join(`p${i}`, 'x'); assert.equal(g.players.length, 12);
});
test('every picture exists, old faces map to one, bad looks are refused', () => {
  for (const [dir] of STYLES) for (let n = 0; n < 24; n += 1) { const f = readFileSync(new URL(`../avatars/${dir}/${n}.svg`, import.meta.url), 'utf8'); assert.ok(f.startsWith('<svg') && !f.includes('<script')); }
  const old = { e: 7, m: 7, x: 8, c: 2 }; assert.deepEqual(cleanLook(old), cleanLook(old)); assert.equal(cleanLook(old).c, 2);
  for (const bad of [{ s: '../x', n: 1, c: 1 }, { s: 7, n: 0, c: 0 }, { s: 0, n: 24, c: 0 }, { s: 0, n: 1.5, c: 0 }, null]) { const l = cleanLook(bad); assert.ok(STYLES[l.s] && l.n < 24 && Number.isInteger(l.n)); }
  for (let i = 0; i < 200; i += 1) { const l = randomLook(); const m = another(l); assert.ok(m.n !== l.n && m.n < 24 && m.s === l.s && m.c === l.c); }
});
test('a player keeps the same face through reconnecting, new games and old saves', () => {
  const look = { s: 3, n: 20, c: 4 };
  const g = new Game(songs); const p = g.join('a', 'A', look); g.start();
  g.join('a', 'A'); assert.deepEqual(p.look, look, 'a rejoin without a face keeps the first one');
  const old = JSON.parse(JSON.stringify(g.save())); delete old.players[0].look;
  const back = Game.restore(songs, old); const first = JSON.stringify(back.players[0].look); assert.ok(first);
  for (let i = 0; i < 5; i += 1) { back.join('a', 'A'); assert.equal(JSON.stringify(back.view('a').players[0].look), first); }
});
const turn = (g, good, extra = {}, seconds = 10) => {
  if (g.phase === 'reveal') g.next();
  const p = g.current; const slot = p.cards.filter((c) => c.year < g.song.year).length;
  let at = slot;
  if (!good) { at = [...Array(p.cards.length + 1).keys()].find((i) => !fits(p.cards, i, g.song.year)); if (at === undefined) return null; }
  return g.answer(p.pid, { slot: at, round: g.round, ...extra }, seconds);
};
test('away players keep their place for a few minutes before a game, and all through one', () => {
  const g = new Game(songs, { rand: seeded(5) }); g.join('a', 'A'); const b = g.join('b', 'B'); b.on = false;
  assert.equal(g.prune(1e6), false); assert.equal(g.prune(1e6 + 170000), false); g.join('b', 'B'); g.prune(1e6 + 175000); b.on = false; g.prune(1e6 + 176000);
  assert.equal(g.prune(1e6 + 300000), false); assert.equal(g.prune(1e6 + 400000), true); assert.equal(g.players.length, 1);
  const c = g.join('c', 'C'); g.start(); c.on = false; g.prune(1); g.prune(9e9); assert.equal(g.players.length, 2);
});
test('pausing: no answers until someone carries on', () => {
  const g = new Game(songs, { rand: seeded(5) }); g.join('a', 'A'); g.start();
  assert.ok(g.hold(true)); assert.equal(g.view('a').held, true); assert.equal(turn(g, true), null);
  g.hold(false); assert.ok(turn(g, true).ok); assert.ok(g.hold(true)); g.next(); assert.equal(g.held, false);
});
test('stats: years off, tight gaps, streaks and names', () => {
  const g = new Game(songs, { rand: seeded(5) }); const p = g.join('a', 'A'); g.start();
  const c = (year, i) => ({ id: `x${i}`, title: `T${i}`, artist: `B${i}`, year });
  p.cards = [c(1970, 1), c(1973, 2), c(1990, 3)]; g.song = c(1972, 4);
  g.answer('a', { slot: 1, round: g.round, title: 'T4 T4', artist: 'x' }, 7);
  assert.deepEqual([p.stats.right, p.stats.squeeze, p.stats.squeezeSong, p.stats.fastest, p.stats.guesses, p.stats.quotes.length], [1, 3, 'T4', 7, 1, 1]);
  g.next(); g.song = { ...c(2010, 5), title: 'Purple Rain', artist: 'Prince' }; p.cards = [c(1970, 1), c(1990, 3)];
  g.answer('a', { slot: 0, round: g.round, title: 'purple rain', artist: 'prince' }, 50);
  assert.deepEqual([p.stats.wrong, p.stats.miss, p.stats.missSong, p.stats.named, p.stats.streak, p.stats.slowest], [1, 40, 'Purple Rain', 1, 0, 50]);
});
test('timeline awards: one each, no repeats, sensible text, a new mix each time', () => {
  const mixes = new Set(); let games = 0;
  for (let n = 1; n <= 12; n += 1) for (let k = 0; k < 8; k += 1) {
    const g = new Game(songs); for (let i = 0; i < n; i += 1) g.join(`p${i}`, `P${i}`); g.start();
    for (let i = 0; g.phase !== 'won' && i < 900; i += 1) { const x = Math.random(); turn(g, x < 0.65, x < 0.15 ? { title: g.song.title, artist: g.song.artist } : x < 0.3 ? { title: 'la la la' } : x < 0.4 ? { artist: g.song.artist } : {}, 3 + Math.random() * 60) || g.next(); if (g.phase === 'listen') g.next(); }
    if (g.phase !== 'won') continue;
    games += 1;
    assert.equal(new Set(g.awards.map((a) => a.p)).size, n);
    const t = g.awards.map((a) => a.title).filter((x) => x !== 'Good sport'); assert.equal(new Set(t).size, t.length);
    for (const a of g.awards) { assert.ok(a.emoji && a.emoji !== '🏆', a.title); assert.ok(!/undefined|NaN|null|Infinity|\b99\b|999/.test(a.text.replace(/(Song|Artist) \d+|(19|20)\d\d/g, '')), a.text); }
    assert.deepEqual(g.view('p0').awards, [], 'secret until shown'); g.shown = 99; assert.ok(g.view('p0').awards.length);
    assert.doesNotThrow(() => JSON.stringify(g.save()));
    mixes.add(t.join());
  }
  // Over an evening of games between the same three people, new awards keep turning up.
  const seen = new Set(); let recent = []; let back = 0; let given = 0;
  for (let k = 0; k < 12; k += 1) {
    const g = new Game(songs, { recent }); ['a', 'b', 'c'].forEach((x) => g.join(x, x)); g.start();
    for (let i = 0; g.phase !== 'won' && i < 900; i += 1) { const x = Math.random(); turn(g, x < 0.7, x < 0.2 ? { title: g.song.title, artist: g.song.artist } : x < 0.3 ? { title: 'la la la' } : {}, 3 + Math.random() * 40) || g.next(); if (g.phase === 'listen') g.next(); }
    for (const a of g.awards) { seen.add(a.title); given += 1; if (recent.slice(-8).includes(a.title)) back += 1; }
    recent = [...recent, ...g.awards.map((a) => a.title)].slice(-24);
  }
  assert.ok(seen.size >= 20 && back < given * 0.25, `${seen.size} different, ${back} of ${given} straight back`);
  assert.ok(games > 60 && mixes.size > 40, `${games} ${mixes.size}`);
});
