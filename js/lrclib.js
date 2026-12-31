const BASE = 'https://lrclib.net/api';
const cache = new Map();

async function get(path) {
  if (cache.has(path)) return cache.get(path);
  let last;
  for (let i = 0; i < 2; i += 1) {
    try {
      const res = await fetch(BASE + path, { signal: AbortSignal.timeout(12000) });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`LRCLIB answered ${res.status}`);
      const data = await res.json();
      if (cache.size > 80) cache.delete(cache.keys().next().value);
      cache.set(path, data);
      return data;
    } catch (e) { last = e; }
  }
  throw last;
}

const list = async (params) => (await get(`/search?${new URLSearchParams(params)}`)) || [];

export const getRecord = (id) => get(`/get/${encodeURIComponent(id)}`);
export const searchText = (q) => list({ q });

export async function findLyrics({ artist, track }) {
  const seen = new Map();
  const tries = [
    artist && { track_name: track, artist_name: artist },
    { q: `${artist} ${track}`.trim() },
    artist && { q: track },
  ].filter(Boolean);
  for (const params of tries) {
    for (const rec of await list(params)) seen.set(rec.id, rec);
    if ([...seen.values()].some((r) => r.syncedLyrics || r.hasWordSync)) break;
  }
  return [...seen.values()];
}
