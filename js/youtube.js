const API = 'https://www.googleapis.com/youtube/v3';
const ID = /^[\w-]{11}$/;
const cache = new Map();

export function videoIdFrom(input) {
  const m = String(input || '').trim().match(/(?<![\w.\/-])(?:https?:\/\/)?(?:[\w-]+\.)?(?:youtube(?:-nocookie)?\.com|youtu\.be)\/\S*/i);
  if (!m) return null;
  let url;
  try { url = new URL(m[0].startsWith('http') ? m[0] : `https://${m[0]}`); } catch { return null; }
  const parts = url.pathname.split('/').filter(Boolean);
  const id = /youtu\.be$/i.test(url.hostname) ? parts[0]
    : url.searchParams.get('v') || (/^(embed|shorts|live|v)$/.test(parts[0]) ? parts[1] : '');
  return ID.test(id || '') ? id : null;
}

export function parseDuration(iso) {
  const m = String(iso || '').match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0;
}

export const thumb = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
export const searchPage = (q) => `https://www.youtube.com/results?${new URLSearchParams({ search_query: q })}`;

// The search service sends titles HTML-escaped.
export const unescapeHtml = (s) => String(s || '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export async function lookup(id) {
  const url = `https://www.youtube.com/oembed?${new URLSearchParams({ format: 'json', url: `https://www.youtube.com/watch?v=${id}` })}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if ([400, 404].includes(res.status)) throw new Error('YouTube has no video at that link. Check it and paste it again.');
  if ([401, 403].includes(res.status)) throw new Error('That video is private or can’t play outside YouTube. Try another version of the song.');
  if (!res.ok) throw new Error('YouTube didn’t answer. Try again in a moment.');
  const j = await res.json();
  return { videoId: id, title: j.title, channel: j.author_name, thumb: thumb(id), duration: 0 };
}

function explain(status, body) {
  const reason = body?.error?.errors?.[0]?.reason || '';
  const text = body?.error?.message || '';
  if (/quota|rateLimit/i.test(reason) || status === 429) return 'You’ve used today’s free YouTube searches. Pasting a YouTube link still works.';
  if (/API key not valid/i.test(text) || reason === 'keyInvalid' || status === 400) return 'YouTube didn’t accept your search key. Check it in Settings.';
  if (status === 403) return 'Your search key isn’t allowed to search from this page. Check that “YouTube Data API v3” is on and that this site is allowed.';
  return 'YouTube search didn’t answer. Try again in a moment.';
}

async function call(path, params, key) {
  const res = await fetch(`${API}/${path}?${new URLSearchParams(params)}`, {
    headers: { 'X-Goog-Api-Key': key }, signal: AbortSignal.timeout(12000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(explain(res.status, body));
  return body;
}

export async function search(q, key) {
  if (cache.has(q)) return cache.get(q);
  const found = await call('search', {
    part: 'snippet', type: 'video', videoEmbeddable: 'true', videoSyndicated: 'true', maxResults: '20', q,
  }, key);
  const items = (found.items || []).filter((i) => i.id?.videoId);
  const lengths = new Map();
  if (items.length) {
    try {
      const more = await call('videos', { part: 'contentDetails', id: items.map((i) => i.id.videoId).join(',') }, key);
      for (const v of more.items || []) lengths.set(v.id, parseDuration(v.contentDetails?.duration));
    } catch { /* lengths are a nicety */ }
  }
  const out = items.map((i) => ({
    videoId: i.id.videoId,
    title: unescapeHtml(i.snippet.title),
    channel: unescapeHtml(i.snippet.channelTitle),
    thumb: thumb(i.id.videoId),
    duration: lengths.get(i.id.videoId) || 0,
  }));
  cache.set(q, out);
  return out;
}
