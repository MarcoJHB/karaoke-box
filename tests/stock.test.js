import test from 'node:test';
import assert from 'node:assert/strict';

const box = new Map();
globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
const { stock, scout, dropSong, heardNow, heardLately } = await import('../js/stock.js');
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
  heardNow(...stock()); assert.equal(heardLately().length, Math.floor(stock().length * 0.6));
});
