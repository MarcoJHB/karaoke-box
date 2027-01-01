import test from 'node:test';
import assert from 'node:assert/strict';

const box = new Map();
globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
const { stock, scout, dropSong, heardNow, heardLately, heardByName } = await import('../js/stock.js');
const { SONGS } = await import('../js/songs.js');
const { MORE } = await import('../js/moresongs.js');
const { fold } = await import('../js/match.js');

test('the extra songs are tidy and none are in the list twice', () => {
  const key = (s) => `${fold(s.artist)}|${fold(s.title)}`;
  const all = [...SONGS, ...MORE].map(key);
  assert.equal(new Set(all).size, all.length);
  for (const s of MORE) assert.ok(s.artist && s.title && s.year >= 1960 && s.year <= 2026, JSON.stringify(s));
});
test('extra songs join only once a video is found, and leave if it will not play', async () => {
  assert.equal(stock().length, SONGS.length);
  let n = 0; let go = true; const keys = new Set();
  const timer = scout(() => go, 1, async (s, apiKey, keep) => { assert.equal(apiKey, ''); assert.equal(keep, false); keys.add(s.track + s.artist); n += 1; return n % 3 ? { videoId: `vid${String(n).padStart(8, '0')}` } : null; });
  while (n < 90) await new Promise((r) => setTimeout(r, 2));
  go = false; clearInterval(timer); await new Promise((r) => setTimeout(r, 5));
  const have = stock().length - SONGS.length; assert.ok(have >= 58 && have <= 62, `${have}`);
  const s = stock().at(-1); assert.ok(s.id && s.year); dropSong(s); assert.equal(stock().length - SONGS.length, have - 1);
  dropSong(SONGS[0]); assert.ok(stock().some((x) => x.id === SONGS[0].id), 'the checked list is never touched');
});
test('songs heard stay away until most others have had a turn', () => {
  heardNow(...stock().slice(0, 10)); heardNow(stock()[3]); assert.equal(heardLately().length, 10); assert.equal(heardLately().at(-1), stock()[3].id);
  heardNow(...stock()); assert.equal(heardLately().length, stock().length - 40);
});
test('one memory for every part of the app', async () => {
  box.delete('karaoke-box:played'); box.set('karaoke-box:shuffled', JSON.stringify(['old00000001']));
  assert.deepEqual(heardLately(), ['old00000001']); heardNow(stock()[5]); assert.equal(heardLately().length, 2);
  heardByName('Toto', 'Africa (Official HD Video)'); heardByName('ABBA', 'dancing queen'); heardByName('Nobody', 'Africa'); heardByName('', 'Africa'); heardByName('Pierre', 'Soleil Bleu');
  const names = heardLately().map((id) => stock().find((s) => s.id === id)?.title); assert.deepEqual(names.slice(2), ['Africa', 'Dancing Queen']);
});
test('nine games across Hitster and Blind Test without one repeat', async () => {
  const { Game } = await import('../js/game.js'); const { Blind } = await import('../js/blindgame.js');
  box.delete('karaoke-box:played'); const seen = new Set(); let plays = 0;
  for (let k = 0; k < 9; k += 1) {
    const g = k % 2 ? new Blind(stock(), { avoid: heardLately() }) : new Game(stock(), { avoid: heardLately() });
    ['a', 'b', 'c'].forEach((x) => g.join(x, x)); g.start(); g.players.forEach((p) => (p.cards || []).forEach((c) => { assert.ok(!seen.has(c.id)); seen.add(c.id); heardNow(c); plays += 1; }));
    for (let i = 0; i < 25; i += 1) { assert.ok(!seen.has(g.song.id), `${g.song.title} again after ${plays}`); seen.add(g.song.id); heardNow(g.song); plays += 1; g.next(); }
  }
  assert.ok(plays > 230);
});
