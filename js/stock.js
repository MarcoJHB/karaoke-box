// The songs the games and Shuffle can use: the checked list, plus every extra hit whose video has been found so far.
// The search runs quietly in the background, one song at a time, using free music databases only. It never spends the YouTube key.
import { SONGS } from './songs.js?v=mycaldzc';
import { MORE } from './moresongs.js?v=mycaldzc';
import { findVideo } from './findvideo.js?v=mycaldzc';
import { fold } from './match.js?v=mycaldzc';
import { read, write } from './store.js?v=mycaldzc';

const OFF = 0; // looked, but nothing usable
const key = (s) => `${fold(s.artist)}|${fold(s.title)}`;
const taken = new Set(SONGS.map(key));
const extras = MORE.filter((s) => !taken.has(key(s)));
let list = null;

export function stock() {
  if (list) return list;
  const found = read('found', {});
  const ids = new Set(SONGS.map((s) => s.id));
  list = [...SONGS];
  for (const s of extras) { const id = found[key(s)]; if (typeof id === 'string' && /^[\w-]{11}$/.test(id) && !ids.has(id)) { ids.add(id); list.push({ ...s, id }); } }
  return list;
}
const note = (s, id) => { write('found', { ...read('found', {}), [key(s)]: id }); list = null; };

// A video that won't play here is not offered again.
export const dropSong = (s) => { if (extras.some((x) => key(x) === key(s))) note(s, OFF); };

// One memory for everything: Hitster (starting cards too), Blind Test, Shuffle and songs picked by hand in karaoke.
// A song stays away until nearly all the others have had a turn. Oldest first.
const SPARE = 40; // always keep some to choose from
export function heardLately() {
  const old = read('shuffled', null); // Shuffle used to keep its own list
  if (old) { write('played', [...new Set([...old, ...read('played', [])])]); write('shuffled', null); }
  return read('played', []);
}
export function heardNow(...songs) {
  const ids = songs.map((s) => s.id);
  write('played', [...heardLately().filter((x) => !ids.includes(x)), ...ids].slice(-Math.max(SPARE, stock().length - SPARE)));
}
// A karaoke song chosen by hand counts too when it's one of ours, whichever video of it was picked.
const plain = (t) => fold(String(t || '').replace(/[([].*?[)\]]/g, ' ')) || fold(t);
export function heardByName(artist, title) {
  const who = fold(artist);
  const hit = stock().filter((s) => plain(s.title) === plain(title) && who && (who.includes(fold(s.artist)) || fold(s.artist).includes(who)));
  if (hit.length) heardNow(...hit);
}

export function scout(when, every = 10000, find = findVideo) {
  let busy = false;
  const misses = new Map();
  return setInterval(async () => {
    if (busy || !when() || navigator.onLine === false) return;
    const found = read('found', {});
    const todo = extras.filter((s) => found[key(s)] === undefined && (misses.get(key(s)) || 0) < 2);
    if (!todo.length) return;
    busy = true;
    const s = todo[Math.floor(Math.random() * todo.length)];
    try {
      const v = await find({ artist: s.artist, track: s.title, kind: 'video' }, '', false);
      if (v) note(s, v.videoId); else misses.set(key(s), (misses.get(key(s)) || 0) + 1);
    } catch { /* another time */ }
    busy = false;
  }, every);
}
