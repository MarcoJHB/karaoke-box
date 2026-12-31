// Turns lyric files into timed lines, and answers "what should be on screen at time t?"
// All times are in seconds. No DOM in here, so it can be tested in Node.
import { load as loadYaml, FAILSAFE_SCHEMA } from '../vendor/js-yaml.mjs';

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ');
const STAMP = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const secs = (m, s, f) => Number(m) * 60 + Number(s) + (f ? Number(`0.${f}`) : 0);

// Spread a line's time over its words, longer words getting more of it.
export function estimateWords(text, start, end) {
  const parts = text.match(/\S+\s*/g) || [];
  const weight = (w) => w.trim().length + 1.5;
  const total = parts.reduce((n, w) => n + weight(w), 0) || 1;
  let t = start;
  return parts.map((w) => {
    const from = t;
    t += ((end - start) * weight(w)) / total;
    return { text: w, start: from, end: t };
  });
}

const guessLength = (text) => Math.max(1.2, 0.5 + text.length * 0.085);

function finish(raw) {
  const lines = raw
    .filter((l) => l.text.trim() && Number.isFinite(l.start))
    .sort((a, b) => a.start - b.start);
  return lines.map((l, i) => {
    const limit = lines[i + 1]?.start ?? Infinity;
    let end = l.end;
    if (!(end > l.start)) end = Math.min(l.stop ?? Infinity, l.start + guessLength(l.text));
    // Overlapping lines (backing vocals) would fight for the highlight.
    if (limit > l.start) end = Math.min(end, limit);
    const text = clean(l.text).trim();
    let words;
    if (l.words?.length) {
      words = l.words.map((w, k) => {
        const stop = Math.max(w.start, l.words[k + 1]?.start ?? (w.end > w.start ? w.end : end));
        return { text: clean(w.text), start: w.start, end: stop };
      });
    } else words = estimateWords(text, l.start, end);
    return { start: l.start, end, text, words };
  });
}

export function parseLrc(source) {
  const raw = [];
  const stops = [];
  let shift = 0;
  let wordSync = false;
  for (const row of String(source || '').split(/\r?\n/)) {
    const off = row.match(/^\s*\[offset:\s*([+-]?\d+)\s*\]/i);
    if (off) { shift = Number(off[1]) / 1000; continue; }
    const stamps = [...row.matchAll(STAMP)].map((m) => secs(m[1], m[2], m[3]));
    if (!stamps.length) continue;
    const body = row.replace(STAMP, '');
    const chunks = [...body.matchAll(/<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>([^<]*)/g)];
    const words = chunks.map((m) => ({ text: m[4].trimStart(), start: secs(m[1], m[2], m[3]) }));
    const text = body.replace(/<[\d:.]+>/g, '').trim();
    for (const start of stamps) {
      if (!text) { stops.push(start); continue; }
      const line = { start, text };
      const spoken = words.filter((w) => w.text.trim());
      if (spoken.length && stamps.length === 1) {
        wordSync = true;
        const lastMark = words[words.length - 1];
        if (!lastMark.text.trim()) line.end = lastMark.start;
        line.words = spoken.map((w, i) => ({
          ...w, text: i < spoken.length - 1 && !/\s$/.test(w.text) && /\s</.test(body) ? `${w.text} ` : w.text,
        }));
      }
      raw.push(line);
    }
  }
  for (const l of raw) {
    const stop = stops.filter((s) => s > l.start).sort((a, b) => a - b)[0];
    if (stop !== undefined) l.stop = stop;
  }
  // A positive LRC offset means "show the lyrics sooner".
  if (shift) {
    for (const l of raw) {
      l.start -= shift;
      for (const k of ['end', 'stop']) if (l[k] !== undefined) l[k] -= shift;
      l.words?.forEach((w) => { w.start -= shift; });
    }
  }
  return { lines: finish(raw), sync: wordSync ? 'word' : 'line' };
}

export function parseLyricsFile(source) {
  const doc = loadYaml(source, { schema: FAILSAFE_SCHEMA });
  const ms = (v) => (v === undefined || v === '' || v === null ? undefined : Number(v) / 1000);
  let wordSync = false;
  const raw = (Array.isArray(doc?.lines) ? doc.lines : []).map((l) => {
    const words = (Array.isArray(l.words) ? l.words : [])
      .map((w) => ({ text: String(w.text ?? ''), start: ms(w.start_ms), end: ms(w.end_ms) }))
      .filter((w) => w.text.trim() && Number.isFinite(w.start));
    if (words.length) wordSync = true;
    return { text: String(l.text ?? ''), start: ms(l.start_ms), end: ms(l.end_ms), words };
  });
  return { lines: finish(raw), sync: wordSync ? 'word' : 'line' };
}

const plain = (text) => ({
  lines: String(text).split(/\r?\n/).map((t) => t.trim()).filter(Boolean).map((t) => ({ text: t })),
  sync: 'none',
});

// Best available lyrics from one LRCLIB record.
export function lyricsFromRecord(rec) {
  if (!rec) return null;
  if (rec.hasWordSync && rec.lyricsfile) {
    try {
      const got = parseLyricsFile(rec.lyricsfile);
      if (got.lines.length) return got;
    } catch { /* fall through to the line-timed version */ }
  }
  if (rec.syncedLyrics) {
    const got = parseLrc(rec.syncedLyrics);
    if (got.lines.length) return got;
  }
  return rec.plainLyrics ? plain(rec.plainLyrics) : null;
}

// Whatever someone pastes: timed LRC if it has timestamps, otherwise plain words.
export function lyricsFromText(text) {
  const got = parseLrc(text);
  if (got.lines.length) return got;
  const p = plain(text);
  return p.lines.length ? p : null;
}

export const BREAK = 6; // a silence this long counts as an instrumental break

export function buildPages(lines, size = 4) {
  const pages = [];
  for (const line of lines) {
    const page = pages[pages.length - 1];
    if (!page || page.lines.length >= size || line.start - page.end >= BREAK) {
      pages.push({ lines: [line], start: line.start, end: line.end });
    } else {
      page.lines.push(line);
      page.end = Math.max(page.end, line.end);
    }
  }
  pages.forEach((p, i) => {
    const prev = pages[i - 1];
    if (!prev) p.showAt = Math.max(0, p.start - BREAK);
    else if (p.start - prev.end < 0.8) p.showAt = Math.min(prev.end, p.start - 0.3);
    else p.showAt = Math.max(prev.end + 0.2, p.start - BREAK);
  });
  return pages;
}

// { page, countIn, wait, over }
// countIn: 3, 2, 1 before a line that follows a silence. wait: seconds until the singing starts.
export function screenAt(pages, t) {
  let page = -1;
  while (page + 1 < pages.length && t >= pages[page + 1].showAt) page += 1;
  const cur = pages[page];
  const next = pages[page + 1];
  if (cur && t < cur.start) {
    const gap = cur.start - (pages[page - 1]?.end ?? -Infinity);
    const left = cur.start - t;
    return { page, countIn: gap >= 3 && left <= 3 ? Math.ceil(left) : 0, wait: 0, over: false };
  }
  if (next && (!cur || (t > cur.end + 0.2 && next.start - cur.end >= BREAK))) {
    return { page: -1, countIn: 0, wait: next.start - t, over: false };
  }
  return { page, countIn: 0, wait: 0, over: !next && (!cur || t > cur.end + 2) };
}

export const progress = (word, t) => {
  if (t <= word.start) return 0;
  if (t >= word.end) return 1;
  return (t - word.start) / (word.end - word.start);
};
