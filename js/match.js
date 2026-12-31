// Works out artist + song from a YouTube title, and ranks lyric results against it.
const NOISE = /\b(official|officiel|oficial|video|vid[ée]o|clip|audio|lyrics?|paroles|letra|visuali[sz]er|remaster(ed)?|hd|hq|4k|uhd|karaoke|karaok[ée]|instrumental|backing track|sing[- ]?along|m\/?v|with vocals?|no vocals?|cc|explicit|clean|version|upgrade|color coded)\b/i;

export const fold = (s) => String(s || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/['’`]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const tokens = (s) => new Set(fold(s).split(' ').filter(Boolean));

export function similarity(a, b) {
  const x = tokens(a);
  const y = tokens(b);
  if (!x.size || !y.size) return 0;
  let same = 0;
  for (const t of x) if (y.has(t)) same += 1;
  return (2 * same) / (x.size + y.size);
}

const trimEdges = (s) => s.replace(/^[\s\-–—|:"“”'‘’]+|[\s\-–—|:"“”]+$/g, '').replace(/\s+/g, ' ').trim();
const dropFeat = (s) => s.replace(/\s*[([]?\b(feat\.?|ft\.?|featuring)\s.*$/i, '');
export const cleanChannel = (s) => trimEdges(String(s || '')
  .replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').replace(/\b(official|music|channel|tv)\b/gi, ''));

export function parseTitle(title, channel = '') {
  let s = String(title || '').replace(/\s+/g, ' ');
  let styleOf = '';
  s = s.replace(/[([]?\s*(?:in the style of|made famous by|originally performed by)\s+([^)\]|]+)[)\]]?/i, (_, who) => {
    styleOf = trimEdges(who.replace(new RegExp(NOISE.source, 'gi'), ''));
    return ' ';
  });
  s = s.replace(/[([{【][^)\]}】]*[)\]}】]/g, (m) => (NOISE.test(m) || /\b(feat|ft)\b/i.test(m) ? ' ' : m));
  s = s.split(/\s*[|｜]\s*/).filter((p, i) => i === 0 || !NOISE.test(p)).slice(0, 2).join(' - ');
  const loose = /\b(official\s+(music\s+|lyrics?\s+)?(video|audio)|(music|lyrics?)\s+video|karaoke(\s+version)?|instrumental(\s+version)?|with lyrics|lyrics)\b/gi;
  s = s.replace(loose, ' ');
  const bits = s.split(/\s+[-–—]\s+|\s*–\s*|\s*—\s*/).map(trimEdges).filter(Boolean);
  const chan = cleanChannel(channel);
  let artist = '';
  let track = '';
  if (bits.length >= 2) {
    [artist, track] = bits;
    const flat = (x) => fold(x).replace(/ /g, '');
    if (flat(track) && flat(track) === flat(chan) && flat(artist) !== flat(chan)) [artist, track] = [track, artist];
  } else {
    const quoted = s.match(/^(.+?)\s*["“‘]([^"”’]+)["”’]/);
    if (quoted) { artist = trimEdges(quoted[1]); track = trimEdges(quoted[2]); }
    else { track = bits[0] || trimEdges(s); artist = /karaoke|sing king|lyrics/i.test(chan) ? '' : chan; }
  }
  if (styleOf) {
    if (artist && similarity(artist, styleOf) > 0.6) artist = styleOf;
    else { if (bits.length < 2 || !track) track = bits[0] || track; else track = similarity(track, styleOf) > 0.6 ? artist : bits[0]; artist = styleOf; }
  }
  return { artist: trimEdges(dropFeat(artist)), track: trimEdges(dropFeat(track)) || trimEdges(String(title || '')) };
}

const VARIANT = /\b(live|remix|acoustic|demo|cover|instrumental|sped up|slowed|nightcore|reverb)\b/i;

export function scoreMatch(rec, want) {
  const title = rec.trackName || rec.name || '';
  let s = 50 * similarity(title, want.track);
  if (want.artist) {
    s += 30 * similarity(rec.artistName, want.artist);
    // Uploads sometimes put the song before the artist.
    s = Math.max(s, 48 * similarity(title, want.artist) + 28 * similarity(rec.artistName, want.track));
  }
  if (rec.hasWordSync) s += 14;
  else if (rec.syncedLyrics) s += 9;
  else if (!rec.plainLyrics) s -= 60;
  if (want.duration && rec.duration) {
    const d = Math.abs(rec.duration - want.duration);
    s += d <= 2.5 ? 18 : d <= 6 ? 7 : d <= 20 ? 3 : d <= 90 ? 0 : -8;
  }
  const v = title.match(VARIANT);
  if (v && !fold(want.title || want.track).includes(fold(v[0]))) s -= 10;
  return s;
}

export function rankMatches(records, want) {
  return records
    .map((rec) => ({ rec, score: scoreMatch(rec, want) }))
    .sort((a, b) => b.score - a.score);
}

// Below this, showing nothing beats showing the wrong song's words.
export const GOOD_ENOUGH = 42;
