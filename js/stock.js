// The songs the games and Shuffle can use: the checked list, plus every extra hit whose video has been found so far.
// The search runs quietly in the background, one song at a time, using free music databases only. It never spends the YouTube key.
import { SONGS } from './songs.js?v=myc7y4lh';
import { MORE } from './moresongs.js?v=myc7y4lh';
import { findVideo } from './findvideo.js?v=myc7y4lh';
import { fold } from './match.js?v=myc7y4lh';
import { read, write } from './store.js?v=myc7y4lh';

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

// Songs heard lately, so they stay away until most of the others have had a turn. That includes the cards everyone starts with.
export const heardLately = () => read('played', []);
export function heardNow(...songs) {
  const ids = songs.map((s) => s.id);
  write('played', [...heardLately().filter((x) => !ids.includes(x)), ...ids].slice(-Math.floor(stock().length * 0.6)));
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
