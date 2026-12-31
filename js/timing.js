// Lyrics are timed to the album recording. Music videos add intros, skits and credits.
// SponsorBlock's volunteers mark those non-music parts, which tells us how the two line up.

const seen = new Map();
export async function nonMusic(videoId) {
  if (!seen.has(videoId)) { if (seen.size > 100) seen.clear(); seen.set(videoId, askSponsorBlock(videoId)); }
  return seen.get(videoId);
}
async function askSponsorBlock(videoId) {
  try {
    const res = await fetch(`https://sponsor.ajay.app/api/skipSegments?${new URLSearchParams({ videoID: videoId, categories: '["music_offtopic"]' })}`, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return [];
    return (await res.json()).map((s) => ({ from: s.segment[0], to: s.segment[1], length: s.videoDuration || 0 }));
  } catch { return []; }
}

export function cleanSegments(raw, duration) {
  const ok = raw
    // Marks made on a different edit of the video would be wrong for this one.
    .filter((s) => s.to > s.from && (!s.length || !duration || Math.abs(s.length - duration) < 2.5))
    .sort((a, b) => a.from - b.from);
  const out = [];
  for (const { from, to } of ok) {
    const last = out[out.length - 1];
    if (last && from <= last.to) last.to = Math.max(last.to, to); else out.push({ from, to });
  }
  return out;
}

export const musicLength = (segments, duration) => Math.max(0, duration - segments.reduce((n, s) => n + Math.max(0, Math.min(s.to, duration) - s.from), 0));

// Video time <-> recording time. The recording stands still while the video talks.
export const toSong = (segments, v) => v - segments.reduce((n, s) => n + Math.max(0, Math.min(v, s.to) - s.from), 0);
export function toVideo(segments, t) {
  let v = t;
  for (const s of segments) if (s.from <= v) v += s.to - s.from;
  return v;
}

const stamps = (rec) => (String(rec.syncedLyrics || '').match(/\[\d+:\d+(?:\.\d+)?\](?=\s*\S)/g) || [])
  .map((x) => { const [m, sec] = x.slice(1, -1).split(':'); return Number(m) * 60 + Number(sec); });

// People copy one set of timings onto every edit of a song, so a record's stated length can be wrong.
// Records sharing the same timings vote on which length those timings really belong to.
export function trueLengths(records) {
  const all = records.map((rec) => ({ rec, at: stamps(rec) }));
  const same = (a, b) => a.length > 2 && b.length > 2 && [0, 1, 2].every((i) => Math.abs(a[i] - b[i]) < 1.2);
  return all.map(({ rec, at }) => {
    if (at.length < 3) return rec;
    const last = at[at.length - 1];
    const lengths = all.filter((x) => same(at, x.at)).map((x) => x.rec.duration).filter((d) => d > last);
    if (!lengths.length) return rec;
    const votes = (d) => lengths.filter((x) => Math.abs(x - d) < 2).length;
    const best = lengths.reduce((a, b) => (votes(b) > votes(a) || (votes(b) === votes(a) && b > a) ? b : a));
    return { ...rec, duration: best };
  });
}

// How many seconds the video's music differs from the recording the lyrics were timed to.
// Anything but zero means we can't know where the singing starts.
export function unexplained(segments, duration, recordLength) {
  if (!duration || !recordLength) return 0;
  const extra = musicLength(segments, duration) - recordLength;
  if (extra < -6) return extra;
  return segments.some((s) => s.from < 1) || extra < 3.5 ? 0 : extra;
}

// The lines someone could be hearing at video time v, given that uncertainty.
export function couldBe(lines, v, extra, count = 4) {
  const from = v - Math.max(extra, 0) - 4;
  const i = lines.findIndex((l) => l.start >= from);
  return i < 0 ? lines.slice(-count) : lines.slice(Math.min(i, Math.max(0, lines.length - count)), i + count);
}
