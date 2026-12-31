// Lyrics are timed to the album recording. Music videos add intros, skits and credits.
// SponsorBlock's volunteers mark those non-music parts, which tells us how the two line up.

export async function nonMusic(videoId) {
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

// How much unexplained extra footage there is. Above zero, we can't know where the singing starts.
export function unexplained(segments, duration, recordLength) {
  if (!duration || !recordLength) return 0;
  const extra = musicLength(segments, duration) - recordLength;
  return segments.some((s) => s.from < 1) || extra < 3.5 ? 0 : extra;
}
