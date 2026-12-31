import test from 'node:test';
import assert from 'node:assert/strict';
import { Blind } from '../js/blindgame.js';
import { parts } from '../js/game.js';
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
