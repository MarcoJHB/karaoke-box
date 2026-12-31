import test from 'node:test';
import assert from 'node:assert/strict';
import { Blind } from '../js/blindgame.js';
import { parts } from '../js/game.js';
import { awards, earned } from '../js/awards.js';
const songs = Array.from({ length: 120 }, (_, i) => ({ id: `id${i}`, title: `Melody ${'abcdefghij'[i % 10]}${i}`, artist: `Singer ${i}`, year: 1960 + (i % 67) }));
const game = (...names) => { const g = new Blind(songs); names.forEach((n) => g.join(n, n)); g.start(); return g; };

test('half answers count, in either box', () => {
  const s = { artist: 'Queen', title: 'Bohemian Rhapsody' };
  assert.deepEqual(parts({ title: 'bohemian rapsody', artist: 'abba' }, s), { title: true, artist: false });
  assert.deepEqual(parts({ title: 'queen', artist: '' }, s), { title: false, artist: true });
  assert.deepEqual(parts({ title: 'queen', artist: 'bohemian rhapsody' }, s), { title: true, artist: true });
  assert.deepEqual(parts({ title: '', artist: '' }, s), { title: false, artist: false });
});
test('buzz, miss, lock out, steal', () => {
  const g = game('a', 'b');
  assert.ok(!g.buzz('a', g.round + 1) && !g.buzz('zz', g.round));
  assert.ok(g.buzz('a', g.round)); assert.ok(!g.buzz('b', g.round), 'only the first');
  assert.equal(g.answer('b', { round: g.round, title: g.song.title }), null);
  assert.equal(g.answer('a', { round: g.round, title: 'no', artist: 'idea' }).points, 0);
  assert.equal(g.phase, 'listen'); assert.ok(!g.buzz('a', g.round), 'locked out');
  assert.ok(g.view('a').locked && !g.view('b').locked);
  assert.ok(g.buzz('b', g.round)); g.answer('b', { round: g.round, title: g.song.title, artist: g.song.artist });
  assert.equal(g.phase, 'reveal'); assert.equal(g.find('b').score, 2);
});
test('everyone misses: revealed, and a near miss can be allowed once', () => {
  const g = game('a', 'b');
  for (const p of ['a', 'b']) { g.buzz(p, g.round); g.answer(p, { round: g.round, title: 'x1' }); }
  assert.equal(g.phase, 'reveal'); assert.equal(g.result.points, 0);
  const [m, n] = g.misses; g.allow(m); g.allow(n); g.allow(m);
  assert.deepEqual(g.players.map((p) => p.score), [2, 0]);
});
test('first to ten, and no secrets before the reveal', () => {
  const g = game('a', 'b');
  for (let i = 0; i < 5; i += 1) {
    const v = JSON.stringify(g.view('b')); assert.ok(!v.includes(g.song.title) && !v.includes(g.song.artist) && !v.includes('pid'));
    g.buzz('a', g.round); g.answer('a', { round: g.round, title: g.song.title, artist: g.song.artist });
    if (i < 4) { assert.equal(g.phase, 'reveal'); g.next(); }
  }
  assert.equal(g.phase, 'won'); assert.equal(g.next(), null); g.start(); assert.deepEqual(g.players.map((p) => p.score), [0, 0]);
});
test('leaving mid-answer, joining late, saving', () => {
  const g = game('a', 'b', 'c'); g.buzz('b', g.round); g.remove(g.find('b')); assert.equal(g.phase, 'listen'); assert.ok(g.buzz('c', g.round));
  assert.equal(g.join('d', 'D').score, 0); g.find('c').score = 4;
  const r = Blind.restore(songs, JSON.parse(JSON.stringify(g.save()))); assert.equal(r.find('c').score, 4); r.deal(); assert.equal(r.phase, 'listen');
});
test('ranking: ties keep their order, overtaking swaps and takes the lead', () => {
  const g = game('a', 'b', 'c');
  const win = (p, title, artist) => { if (g.phase !== 'listen') g.next(); g.buzz(p, g.round); g.answer(p, { round: g.round, title: title ? g.song.title : '', artist: artist ? g.song.artist : '' }); return g.lead; };
  const order = () => g.ranking().map((p) => p.pid).join('');
  assert.equal(order(), 'abc');
  assert.equal(win('b', 1, 1), true); assert.equal(order(), 'bac');
  assert.equal(win('c', 1, 1), false, 'level is not a lead'); assert.equal(order(), 'bca');
  assert.equal(win('b', 0, 1), false, 'already ahead');
  assert.equal(win('c', 1, 1), true); assert.equal(order(), 'cba');
  assert.deepEqual(g.view('a').players.map((p) => p.name), ['c', 'b', 'a']);
});
const right = (g, p, t = 5) => { if (g.phase !== 'listen') g.next(); g.buzz(p, g.round, t); g.answer(p, { round: g.round, title: g.song.title }, 4); };
const wrong = (g, p, words = 'nope nope') => { if (g.phase !== 'listen') g.next(); g.buzz(p, g.round, 3); g.answer(p, { round: g.round, title: words }); };
test('buzz order: who was first, second, and by how much', () => {
  const g = game('a', 'b', 'c');
  assert.ok(!g.late('b', g.round, 2), 'nobody has buzzed yet');
  g.buzz('a', g.round, 2.4);
  assert.ok(g.late('c', g.round, 2.9) && g.late('b', g.round, 2.6) && !g.late('b', g.round, 2.7) && !g.late('a', g.round, 3));
  assert.deepEqual(g.view('b').order.map((o) => [o.name, o.time]), [['a', 2.4], ['b', 2.6], ['c', 2.9]]);
  assert.ok(Math.abs(g.find('b').stats.closest - 0.2) < 1e-9);
});
test('pausing blocks the buzzer, and has to wait for an answer', () => {
  const g = game('a', 'b');
  assert.ok(g.hold(true)); assert.ok(!g.buzz('a', g.round)); g.hold(false);
  assert.ok(g.buzz('a', g.round)); assert.ok(!g.hold(true));
});
test('three right in a row is a fire, one miss puts it out', () => {
  const g = game('a', 'b');
  right(g, 'a'); right(g, 'a'); assert.equal(g.fire, ''); right(g, 'a'); assert.equal(g.fire, 'new'); assert.ok(g.view('b').players.find((p) => p.name === 'a').fire);
  right(g, 'b'); right(g, 'a'); assert.equal(g.fire, 'on', 'someone else scoring doesn’t break it');
  wrong(g, 'a'); assert.equal(g.fire, 'out'); assert.ok(!g.view('a').players[0].fire);
});
test('stats add up, and a counted near miss repairs them', () => {
  const g = game('a', 'b');
  right(g, 'a', 4); right(g, 'a', 8); wrong(g, 'a'); g.buzz('b', g.round, 6); g.answer('b', { round: g.round });
  const y = g.view('a').you; assert.deepEqual([y.right, y.wrong, y.fastest, y.average, y.best], [2, 1, 4, 6, 2]);
  assert.equal(g.find('b').stats.blank, 1);
  g.allow(g.misses[0]); assert.deepEqual([g.find('a').stats.right, g.find('a').stats.wrong, g.find('a').stats.streak], [3, 0, 3]);
});
test('awards: everybody gets one, no repeats, and they change between games', () => {
  const mixes = new Set();
  for (let n = 1; n <= 12; n += 1) for (let k = 0; k < 6; k += 1) {
    const names = Array.from({ length: n }, (_, i) => `p${i}`);
    const g = game(...names);
    for (let i = 0; g.phase !== 'won' && i < 400; i += 1) { const p = names[Math.floor(Math.random() * n * 0.8)]; if (Math.random() < 0.6 || g.phase === 'reveal' && !g.players.length) right(g, p, 1 + Math.random() * 25); else if (g.phase !== 'listen' || !g.locked.has(p)) wrong(g, p); }
    if (g.phase !== 'won') continue;
    assert.equal(new Set(g.awards.map((a) => a.p)).size, n, 'one each');
    assert.ok(g.awards.length >= Math.min(n, 1) && g.awards.length <= Math.max(6, n));
    const titles = g.awards.map((a) => a.title); assert.equal(new Set(titles.filter((t) => t !== 'Good sport')).size, titles.filter((t) => t !== 'Good sport').length);
    for (const a of g.awards) assert.ok(a.emoji && a.text && !/undefined|NaN|null|99\.0|Infinity/.test(a.text), a.text);
    mixes.add(titles.join());
  }
  assert.ok(mixes.size > 20);
});
test('looks: chosen ones are kept, nonsense is replaced', () => {
  const g = new Blind(songs);
  assert.deepEqual(g.join('a', 'A', { e: 1, m: 2, x: 3, c: 4, evil: 1 }).look, { e: 1, m: 2, x: 3, c: 4 });
  for (const bad of [null, 5, 'x', {}, { e: 99, m: 0, x: 0, c: 0 }, { e: '1', m: 0, x: 0, c: 0 }, { e: -1, m: 0, x: 0, c: 0 }]) { const { look } = g.join(`p${JSON.stringify(bad)}`, 'B', bad); assert.ok(['e', 'm', 'x', 'c'].every((k) => Number.isInteger(look[k]))); }
  g.start(); assert.deepEqual(Blind.restore(songs, JSON.parse(JSON.stringify(g.save()))).find('a').look, { e: 1, m: 2, x: 3, c: 4 });
});
