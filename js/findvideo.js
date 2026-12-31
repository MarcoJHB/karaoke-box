// Finds a song's YouTube video without a key, from open music databases, then checks it really is that song.
import { fold, similarity } from './match.js?v=myc7y4lh';
import { videoIdFrom, lookup, search } from './youtube.js?v=myc7y4lh';
import { read, write } from './store.js?v=myc7y4lh';

const json = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
};

async function fromAudioDb({ artist, track }) {
  const j = await json(`https://www.theaudiodb.com/api/v1/json/123/searchtrack.php?${new URLSearchParams({ s: artist, t: track })}`);
  return (j.track || []).filter((t) => similarity(t.strTrack, track) >= 0.6).map((t) => videoIdFrom(t.strMusicVid));
}

async function fromWikidata({ artist, track }) {
  const api = 'https://www.wikidata.org/w/api.php?';
  const base = { origin: '*', format: 'json' };
  const found = await json(api + new URLSearchParams({ ...base, action: 'query', list: 'search', srlimit: '4', srsearch: `${track} ${artist} haswbstatement:P1651` }));
  const ids = (found.query?.search || []).map((x) => x.title);
  if (!ids.length) return [];
  const got = await json(api + new URLSearchParams({ ...base, action: 'wbgetentities', props: 'claims', ids: ids.join('|') }));
  return ids.flatMap((id) => (got.entities?.[id]?.claims?.P1651 || []).map((c) => c.mainsnak?.datavalue?.value));
}

const flat = (s) => fold(s).replace(/ /g, '');
const share = (part, whole) => {
  const words = fold(part).split(' ').filter(Boolean);
  const hay = flat(whole);
  return words.length ? words.filter((w) => hay.includes(w)).length / words.length : 0;
};
export function isSameSong(video, { artist, track }) {
  const main = artist.split(/\s*(?:,|&| feat\.? | x )\s*/i)[0];
  return share(track, video.title) >= 0.7 && share(main, `${video.title} ${video.channel}`) >= 0.6;
}
const meh = (v) => (/\b(live|cover|lyrics?|reaction|remix|karaoke|teaser)\b/i.test(v.title) ? 1 : 0);

const keyOf = (s) => `${s.kind || 'video'}|${fold(s.artist)}|${fold(s.track)}`;
export function rememberVideo(song, video) {
  const all = read('videos', {});
  delete all[keyOf(song)];
  all[keyOf(song)] = video;
  for (const k of Object.keys(all).slice(0, -500)) delete all[k];
  write('videos', all);
}

export async function findVideo(song, apiKey, keep = true) {
  const known = read('videos', {})[keyOf(song)];
  if (known) return known;
  let pick = null;
  if (song.kind !== 'backing') {
    const lists = await Promise.all([fromAudioDb(song), fromWikidata(song)].map((p) => p.catch(() => [])));
    const ids = [...new Set(lists.flat().filter((id) => /^[\w-]{11}$/.test(id || '')))].slice(0, 6);
    const checked = (await Promise.all(ids.map((id) => lookup(id).catch(() => null)))).filter((v) => v && isSameSong(v, song));
    pick = checked.sort((a, b) => meh(a) - meh(b))[0] || null;
  }
  if (!pick && apiKey) {
    const items = await search(`${song.artist} ${song.track}${song.kind === 'backing' ? ' karaoke' : ' official video'}`, apiKey);
    pick = items.find((v) => isSameSong(v, song)) || items[0] || null;
  }
  if (!pick) return null;
  const video = { videoId: pick.videoId, title: pick.title, channel: pick.channel };
  if (keep) rememberVideo(song, video);
  return video;
}
