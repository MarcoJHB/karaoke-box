// Live song search. Apple's public catalogue first (artwork, exact lengths), LRCLIB if that is busy.
import { fold } from './match.js?v=mybt05js';
import { searchText } from './lrclib.js?v=mybt05js';

const cache = new Map();
const region = () => (navigator.language || '').split('-')[1]?.toUpperCase() || 'FR';

// "Song (feat. X) [Remastered 2011] - Single Version" -> "Song"
export const plainTitle = (s) => String(s || '')
  .replace(/\s*[([][^)\]]*\b(feat|ft|with|remaster(ed)?|version|edit|mono|stereo|mix|deluxe|bonus|from)\b[^)\]]*[)\]]/gi, '')
  .replace(/\s+-\s+[^-]*\b(remaster(ed)?|version|edit|mono|stereo|single)\b.*$/i, '').trim() || String(s || '');

export function tidy(songs) {
  const seen = new Set();
  return songs.filter((s) => {
    if (!s.track || !s.artist || /karaoke|tribute|made famous/i.test(`${s.artist} ${s.title}`)) return false;
    const k = `${fold(s.artist)}|${fold(s.track)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// Remixes and live takes go below the original, unless that's what was typed.
const OTHER = /\b(remix|mix|live|en concert|cover|acoustic|instrumental|sped up|slowed|demo|dub|session|medley|rehearsal|versi[oó]n)\b/i;
export function originalsFirst(songs, q) {
  if (OTHER.test(q)) return songs;
  const other = (s) => OTHER.test(s.track.slice(1)) && !fold(q).includes(fold(s.track));
  return [...songs.filter((s) => !other(s)), ...songs.filter(other)];
}

export async function searchSongs(q, signal) {
  const key = fold(q);
  if (cache.has(key)) return cache.get(key);
  let songs;
  try {
    const params = new URLSearchParams({ media: 'music', entity: 'song', limit: '50', country: /^[A-Z]{2}$/.test(region()) ? region() : 'FR', term: q });
    const res = await fetch(`https://itunes.apple.com/search?${params}`, { signal });
    if (!res.ok) throw new Error(String(res.status));
    songs = (await res.json()).results.map((r) => ({
      title: r.trackName, track: plainTitle(r.trackName), artist: r.artistName,
      duration: Math.round((r.trackTimeMillis || 0) / 1000),
      thumb: String(r.artworkUrl100 || '').replace('100x100', '200x200'),
    }));
  } catch (e) {
    if (signal?.aborted) throw e;
    songs = (await searchText(q)).filter((r) => r.syncedLyrics).map((r) => ({
      title: r.trackName, track: plainTitle(r.trackName), artist: r.artistName, duration: Math.round(r.duration || 0), thumb: '',
    }));
  }
  songs = originalsFirst(tidy(songs), q);
  if (cache.size > 100) cache.clear();
  cache.set(key, songs);
  return songs;
}
