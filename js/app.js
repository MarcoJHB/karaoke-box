import { update } from './fresh.js?v=mycaldzc';
import { lyricsFromRecord, lyricsFromText, screenAt, progress } from './lyrics.js?v=mycaldzc';
import { parseTitle, rankMatches, GOOD_ENOUGH } from './match.js?v=mycaldzc';
import { findLyrics, searchText, getRecord } from './lrclib.js?v=mycaldzc';
import { videoIdFrom, lookup, search, thumb } from './youtube.js?v=mycaldzc';
import { searchSongs } from './catalog.js?v=mycaldzc';
import { findVideo, rememberVideo } from './findvideo.js?v=mycaldzc';
import { nonMusic, cleanSegments, musicLength, toSong, toVideo, unexplained, trueLengths, couldBe } from './timing.js?v=mycaldzc';
import { KNOWN } from './known.js?v=mycaldzc';
import { setupBlind } from './blind.js?v=mycaldzc';
import { setupHitster } from './hitster.js?v=mycaldzc';
import { Player, errorText } from './player.js?v=mycaldzc';
import { stock, scout, heardLately, heardNow, heardByName } from './stock.js?v=mycaldzc';
import { read, write } from './store.js?v=mycaldzc';

const $ = (id) => document.getElementById(id);
const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el) el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.filter((x) => x !== null && x !== undefined && x !== false));
  return el;
};
const icon = (d, solid) => {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  if (solid) svg.setAttribute('class', 'solid');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d);
  svg.append(p);
  return svg;
};
const PLAY = 'M8 5v14l11-7z';
const PAUSE = 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z';
const clock = (s) => {
  const n = Math.max(0, Math.floor(s || 0));
  const m = Math.floor(n / 60);
  return `${m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` : m}:${String(n % 60).padStart(2, '0')}`;
};
const round2 = (n) => Math.round(n * 100) / 100;

const settings = { key: '', autoNext: true, volume: 100, singer: '', under: false, shuffle: false, ...read('settings', {}) };
const saved = read('songs', {});            // per video: { offset, lyricsId, own }
if (saved.br2IbQW1BRo?.offset === 10.89) delete saved.br2IbQW1BRo.offset; // an early version saved this one wrong
let queue = read('queue', []);
let book = read('book', []);
let current = null;
let phase = 'idle';                         // idle | finding | playing | between | failed
let lyrics = null;                          // { lines, sync, id, length }
let lyricState = 'none';                    // none | loading | ready | missing | failed
let showLyrics = true;
let timing = { segments: [], raw: [], duration: 0, extra: 0 };
let results = { state: 'start', items: [], q: '' };
let tab = queue.length ? 'queue' : 'find';
let moved = { raw: -1, at: 0 };             // when the video last moved forward
let turn = 0;                               // goes up with each song, so late answers get dropped
let countdown = null;
let misfires = 0;                           // shuffled songs in a row that wouldn't play
let guest = null;                           // set while a game borrows the player: { playing, ended, failed, hidden, from }

const persist = () => write('queue', current && !guest && phase !== 'idle' && phase !== 'between' ? [current, ...queue] : queue);
const saveSettings = () => write('settings', settings);
const songPrefs = (id = current?.videoId) => saved[id] || {};
function setSongPrefs(change) {
  if (!current?.videoId) return;
  const next = { ...songPrefs(), ...change };
  delete saved[current.videoId];
  saved[current.videoId] = next;
  for (const k of Object.keys(saved).slice(0, -300)) delete saved[k];
  write('songs', saved);
}

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 4000);
}

/* Player */
const setPlayIcon = (on) => {
  $('playIcon').setAttribute('d', on ? PAUSE : PLAY);
  $('play').setAttribute('aria-label', on ? 'Pause' : 'Play');
};
const player = new Player($('video'), {
  state(s) {
    if (phase !== 'playing') return;
    if (s === 0) { if (guest) guest.ended(); else finishSong(); return; }
    setPlayIcon(s === 1 || s === 3);
    if (s === 1 || s === 2) $('frame').classList.toggle('halted', s === 2);
    if (s === 1) { misfires = 0; if (guest) { guest.began ||= performance.now(); guest.playing(); } }
    if (s === 1) stayAwake();
  },
  error(code) { if (phase === 'playing') fail('This video won’t play', errorText(code)); },
  blocked() { toast('Your browser paused the video. Press play to start.'); },
});

let wake = null;
async function stayAwake() {
  if (wake || !navigator.wakeLock || document.hidden) return;
  try { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } catch { wake = null; }
}
const letSleep = () => { wake?.release().catch(() => {}); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && player.playing) stayAwake(); });

/* Queue */
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const kind = () => document.querySelector('[name=kind]:checked').value;
function makeItem(song) {
  const named = song.track ? song : { ...parseTitle(song.title, song.channel) };
  return {
    uid: uid(), videoId: song.videoId || '', title: song.title, artist: named.artist, track: named.track,
    thumb: song.thumb || '', duration: song.videoId ? 0 : song.duration || 0,
    kind: song.kind || (song.videoId ? 'video' : kind()), singer: $('singer').value.trim(),
  };
}
function rememberSinger(name) {
  const names = [name, ...read('singers', []).filter((n) => n !== name)].filter(Boolean).slice(0, 20);
  write('singers', names);
  $('singers').replaceChildren(...names.map((n) => h('option', { value: n })));
}
const needsKey = (song) => !song.videoId && song.kind === 'backing' && !settings.key;
function add(song, where) {
  const item = makeItem(song);
  if (needsKey(item)) { toast('No vocals versions need YouTube search connected first.'); openSettings(); return; }
  rememberSinger(item.singer);
  if (where === 'now') { play(item); return; }
  queue.push(item);
  if (phase === 'idle') phase = 'between';
  persist();
  if (phase === 'between') showNext();
  drawTabs(); drawControls();
  if (tab === 'queue') drawList();
  toast(`Added ${item.track}${item.singer ? ` for ${item.singer}` : ''}`);
  // Look the video up now, so there is no wait when it's their turn.
  if (!item.videoId) findVideo(item, settings.key).then((v) => { if (v && !item.videoId) { item.videoId = v.videoId; persist(); } }).catch(() => {});
}

function card(...kids) {
  $('frame').hidden = true;
  $('card').hidden = false;
  $('card').replaceChildren(...kids.filter(Boolean));
}
const big = (textContent) => h('p', { className: 'big', textContent });
const sub = (textContent) => h('p', { className: 'sub', textContent });

async function play(item, forGame = false) {
  if (guest && !forGame) { toast('Finish or end the game first. You can still add songs to the queue.'); return; }
  clearInterval(countdown);
  turn += 1;
  const mine = turn;
  if (phase === 'playing') player.stop();
  current = item;
  phase = 'finding';
  lyrics = null;
  lyricState = 'loading';
  timing = { segments: [], raw: [], duration: 0, extra: 0 };
  showLyrics = item.kind !== 'backing' && !guest?.hidden;     // karaoke videos already have the words in them
  queue = queue.filter((q) => q.uid !== item.uid);
  persist();
  if ($('lyricsDlg').open) $('lyricsDlg').close();
  if (!item.videoId) {
    card(item.thumb && h('img', { src: item.thumb, alt: '' }), big(item.track), sub('Finding the video'));
    drawAll();
    let found = null;
    try { found = await findVideo(item, settings.key); } catch (e) { if (mine === turn) toast(e.message); }
    if (mine !== turn) return;
    if (!found) { if (guest) guest.failed(); else noVideo(); return; }
    item.videoId = found.videoId;
  }
  phase = 'playing';
  if (!guest) heardByName(item.artist, item.track);
  persist();
  $('card').hidden = true;
  $('frame').hidden = false;
  $('frame').classList.remove('halted', 'clean');
  $('still').src = thumb(item.videoId);
  moved = { raw: -1, at: 0 };
  setPlayIcon(true);
  drawAll();
  const words = loadLyrics(item, mine);
  try {
    await player.ready();
    let from = 0;
    if (guest) { from = toVideo(cleanSegments(await nonMusic(item.videoId), 0), 60); guest.from = from; }
    if (mine === turn) player.load(item.videoId, from);
  } catch (e) { if (mine === turn) fail('YouTube didn’t load', e.message); }
  await words;
}

function linkForm() {
  const input = h('input', { type: 'text', placeholder: 'Paste a YouTube link', 'aria-label': 'YouTube link' });
  return h('form', { onsubmit: (e) => { e.preventDefault(); useLink(input.value); } }, input, h('button', { textContent: 'Use link' }));
}
async function useLink(text) {
  const id = videoIdFrom(text);
  if (!id) { toast('That isn’t a YouTube video link.'); return; }
  const item = current;
  const mine = turn;
  try {
    const v = await lookup(id);
    if (mine === turn) changeVideo(item, v);
  } catch (e) { toast(e.message); }
}
function changeVideo(item, v) {
  rememberVideo(item, { videoId: v.videoId, title: v.title, channel: v.channel });
  play({ ...item, videoId: v.videoId });
}
const failActions = () => [
  h('div', { className: 'actions' },
    settings.key ? h('button', { className: 'go', textContent: 'Choose another video', onclick: openFix })
      : h('button', { className: 'go', textContent: 'Connect YouTube search', onclick: openSettings }),
    queue.length ? h('button', { textContent: 'Next song', onclick: () => play(queue[0]) }) : null),
  linkForm()];
function noVideo() {
  phase = 'failed';
  persist();
  card(big('No video found'), sub(`The free databases don’t list one for ${current.track}. Paste its YouTube link, or connect YouTube search to find any song.`), ...failActions());
  drawAll();
}
function fail(title, text) {
  if (guest) { turn += 1; player.stop(); guest.failed(); return; }
  if (current.shuffled && settings.shuffle && !queue.length && (misfires += 1) < 4) { playRandom(); return; }
  phase = 'failed';
  player.stop();
  letSleep();
  persist();
  card(big(title), sub(text), ...failActions());
  drawAll();
}

function finishSong() {
  const was = book.find((b) => b.track === current.track && b.artist === current.artist);
  book = [{ ...current, times: (was?.times || 0) + 1 }, ...book.filter((b) => b !== was)].slice(0, 300);
  write('book', book);
  endSong();
  if (!queue.length && settings.shuffle) playRandom();
}
// A random hit, not one that came up recently.
function playRandom() {
  const recent = heardLately();
  const pool = stock().filter((x) => !recent.includes(x.id));
  const pick = pool[Math.floor(Math.random() * pool.length)];
  heardNow(pick);
  play({ uid: uid(), videoId: pick.id, title: pick.title, artist: pick.artist, track: pick.title, thumb: thumb(pick.id), duration: 0, kind: 'video', singer: '', shuffled: true });
}
function endSong() {
  turn += 1;
  phase = queue.length ? 'between' : 'idle';
  player.stop();
  letSleep();
  current = null;
  lyrics = null;
  lyricState = 'none';
  if ($('lyricsDlg').open) $('lyricsDlg').close();
  persist();
  showNext();
  drawAll();
  if (queue.length && settings.autoNext) startCountdown();
}
function startCountdown() {
  clearInterval(countdown);
  let left = 10;
  const tick = () => {
    const el = $('left');
    if (!el || phase !== 'between' || !queue.length) { clearInterval(countdown); return; }
    if (document.querySelector('dialog[open]')) return; // don't start a song behind an open window
    el.textContent = `Starts in ${left}`;
    if (left <= 0) { clearInterval(countdown); play(queue[0]); return; }
    left -= 1;
  };
  tick();
  countdown = setInterval(tick, 1000);
}
function showNext() {
  const next = queue[0];
  if (!next) { card(big('Who’s up first?'), sub('Search for a song to start.')); return; }
  const counting = $('left')?.textContent || '';
  card(next.thumb && h('img', { src: next.thumb, alt: '' }),
    h('p', { className: 'sub' }, next.singer ? h('strong', { textContent: next.singer }) : 'Up next', next.singer ? ', you’re up' : ''),
    big(next.track), sub(next.artist),
    h('div', { className: 'actions' }, h('button', { className: 'go', textContent: 'Start singing', onclick: () => play(queue[0]) })),
    h('p', { className: 'small', id: 'left', textContent: counting }));
}

/* Lyrics */
function useLyrics(found, id, length) {
  lyrics = found ? { ...found, id, length } : null;
  lyricState = found ? 'ready' : 'missing';
  retime();
  drawnKey = '';
  drawLineList();
}
// Line the recording up with this video.
function retime() {
  const duration = timing.duration;
  timing.segments = cleanSegments(timing.raw, duration);
  timing.extra = lyrics && lyrics.sync !== 'none' && lyrics.id !== 'own' ? unexplained(timing.segments, duration, lyrics.length) : 0;
}
async function loadLyrics(item, mine) {
  const prefs = songPrefs(item.videoId);
  try {
    const wanted = prefs.own ? null : prefs.lyricsId ? getRecord(prefs.lyricsId) : findLyrics(item);
    const [got, duration, raw] = await Promise.all([wanted, videoLength(mine), nonMusic(item.videoId)]);
    if (mine !== turn) return;
    timing.raw = raw;
    timing.duration = duration;
    if (prefs.own) { useLyrics(lyricsFromText(prefs.own), 'own', 0); return; }
    if (prefs.lyricsId && got) { useLyrics(lyricsFromRecord(got), got.id, got.duration); return; }
    const records = prefs.lyricsId ? await findLyrics(item) : got;
    if (mine !== turn) return;
    // Prefer the recording that is as long as the music in this video.
    const length = musicLength(cleanSegments(raw, duration), duration);
    const best = rankMatches(trueLengths(records), { ...item, duration: length || item.duration })[0];
    if (best && best.score >= GOOD_ENOUGH) useLyrics(lyricsFromRecord(best.rec), best.rec.id, best.rec.duration);
    else useLyrics(null);
  } catch {
    if (mine !== turn) return;
    lyrics = null; lyricState = 'failed'; drawnKey = '';
  }
}
// Known only once the video itself is running, which can be a while if YouTube shows an ad.
async function videoLength(mine) {
  for (let i = 0; i < 300 && mine === turn; i += 1) {
    if (player.playing && player.duration && player.time > 0.05) return player.duration;
    await new Promise((r) => { setTimeout(r, 150); });
  }
  return 0;
}

// Checked against the lyrics from LRCLIB only, so it can't apply to words someone pasted in.
const knownOffset = () => (lyrics?.id === 'own' ? undefined : KNOWN[current?.videoId]);
const pinned = () => songPrefs().offset !== undefined;
const offset = () => songPrefs().offset ?? knownOffset() ?? 0;
const songTime = (v) => toSong(timing.segments, v) - offset();
// The video isn't the version the lyrics were timed to: ask which line is being sung.
const asking = () => timing.extra !== 0 && !pinned() && knownOffset() === undefined;

function pin(lineStart, lag = 0) {
  setSongPrefs({ offset: round2(toSong(timing.segments, player.time - lag) - lineStart) });
  drawnKey = '';
  drawOffset();
}
// "The next line starts now."
function markNow() {
  if (phase !== 'playing' || !lyrics || lyrics.sync === 'none') return;
  const v = player.time;
  const t = songTime(v);
  // Whichever line starts closest to now is the one they mean.
  const line = asking() ? couldBe(lyrics.lines, v, timing.extra)[0]
    : lyrics.lines.reduce((x, y) => (Math.abs(y.start - t) < Math.abs(x.start - t) ? y : x));
  pin(line.start, 0.2);
  toast('Lyrics lined up');
}

let drawnKey = '';
let words = [];
const box = $('lyrics');
function fit() {
  box.style.fontSize = '';
  const rows = [...box.querySelectorAll('.line')];
  if (!rows.length) return;
  const wide = box.clientWidth * 0.94;
  const widest = Math.max(...rows.map((r) => r.scrollWidth));
  if (widest > wide) box.style.fontSize = `${Math.max(9, (parseFloat(getComputedStyle(box).fontSize) * wide) / widest)}px`;
}
const lineEl = (line) => h('div', { className: 'line' }, ...line.words.map((word) => {
  const el = h('span', { className: 'w', textContent: word.text });
  words.push({ el, word, p: -1 });
  return el;
}));
function drawRows(row, counting) {
  words = [];
  const line = lyrics.lines[row];
  const next = lyrics.lines[row + 1];
  box.replaceChildren(...[
    counting && h('div', { className: 'dots' }, h('i'), h('i'), h('i')),
    lineEl(line),
    next && next.start - line.end < 6 && h('div', { className: 'line next', textContent: next.text }),
  ].filter(Boolean));
  fit();
}
const hint = (...kids) => box.replaceChildren(h('div', { className: 'hint' }, ...kids));

function drawLyrics(v) {
  let key = '';
  let view = null;
  if (phase !== 'playing' || !showLyrics) key = 'off';
  else if (lyricState !== 'ready') key = v > 0.05 || lyricState === 'failed' ? lyricState : 'off';
  else if (lyrics.sync === 'none') key = 'plain';
  else if (asking()) key = v > 0.3 ? `ask${couldBe(lyrics.lines, v, timing.extra)[0].start}` : 'off';
  else {
    view = screenAt(lyrics.lines, songTime(v));
    if (view.row < 0) {
      // Real seconds left, counting any talking in the video on the way.
      const next = lyrics.lines.find((l) => l.start > songTime(v));
      view.at = next ? toVideo(timing.segments, next.start + offset()) : 0;
      key = view.over ? 'off' : view.at - v > 12 ? 'break-long' : 'break';
    } else key = `row${view.row}${view.countIn ? 'c' : ''}`;
  }
  if (key !== drawnKey) {
    const wasBreak = drawnKey.startsWith('break');
    drawnKey = key;
    words = [];
    box.style.fontSize = '';
    box.classList.toggle('plain', key === 'plain');
    const btn = (textContent, onclick) => h('button', { textContent, onclick });
    if (key === 'off' || key === 'loading') box.replaceChildren();
    else if (key === 'missing') hint('No lyrics found', btn('Find or paste them', openFix));
    else if (key === 'failed') hint('The lyrics site didn’t answer', btn('Try again', () => { lyricState = 'loading'; loadLyrics(current, turn); }));
    else if (key === 'plain') { box.replaceChildren(h('p', { className: 'small', textContent: 'No timing for these. Scroll as you sing.' }), ...lyrics.lines.map((l) => h('p', { textContent: l.text }))); box.scrollTop = 0; }
    else if (key.startsWith('ask')) {
      hint('This video is a different cut of the song. Click the line as you hear it.');
      box.append(...couldBe(lyrics.lines, v, timing.extra).map((l) => h('button', { className: 'choice', textContent: l.text, onclick: () => { pin(l.start, 0.2); toast('Lyrics lined up'); } })));
    } else if (key.startsWith('break') && guest) {
      if (!wasBreak) waitFrom = v;
      hint(h('div', { className: 'waitbar' }, h('i')), key === 'break-long' ? btn('Skip ahead', () => { const at = skipTo; if (at) player.seek(at - 5); }) : null);
    } else if (key === 'break') hint(h('span', {}, 'Singing starts in ', h('b')));
    else if (key === 'break-long') hint(h('span', {}, 'Singing starts in ', h('b')), btn('Skip ahead', () => { const at = skipTo; if (at) player.seek(at - 5); }));
    else drawRows(view.row, view.countIn);
  }
  if (!view) return;
  if (view.row < 0) {
    skipTo = view.at;
    const bar = box.querySelector('.waitbar i');
    if (bar) { bar.style.width = `${Math.min(100, Math.max(0, ((v - waitFrom) / Math.max(0.1, view.at - waitFrom)) * 100))}%`; return; }
    const b = box.querySelector('b');
    if (b) b.textContent = clock(Math.ceil(view.at - v)).replace(/^0:0?/, '');
    return;
  }
  const t = songTime(v);
  for (const w of words) {
    const p = Math.round(progress(w.word, t) * 1000) / 10;
    if (p !== w.p) { w.p = p; w.el.style.setProperty('--p', `${p}%`); }
  }
  const dots = box.querySelector('.dots');
  if (dots) [...dots.children].forEach((d, i) => d.classList.toggle('on', i < view.countIn));
}
let skipTo = 0; let waitFrom = 0;

/* Fix window */
function openFix() {
  if (!current || guest?.hidden) return;
  $('lq').value = `${current.artist} ${current.track}`.trim();
  $('ownText').value = songPrefs().own || '';
  $('vlink').value = '';
  $('videos').replaceChildren();
  drawLineList();
  $('lyricsDlg').showModal();
  findVersions();
  if (settings.key) listVideos();
}
function drawOffset() {
  const o = offset();
  $('offset').textContent = !pinned() ? 'Automatic' : o === 0 ? 'No shift' : `${Math.abs(o).toFixed(2)}s ${o > 0 ? 'later' : 'sooner'}`;
}
function drawLineList() {
  const timed = !!lyrics && lyrics.sync !== 'none';
  drawOffset();
  $('lineList').hidden = !timed;
  document.querySelectorAll('[data-nudge],#resetOffset').forEach((b) => { b.disabled = !timed; });
  $('lineList').replaceChildren(...(timed ? lyrics.lines : []).map((l) => h('li', {}, h('button', { textContent: l.text, onclick: () => pin(l.start) }))));
}
let markedLine = -1;
function markLine(t) {
  if (!$('lyricsDlg').open || !lyrics || lyrics.sync === 'none') { markedLine = -1; return; }
  let i = -1;
  while (i + 1 < lyrics.lines.length && t >= lyrics.lines[i + 1].start) i += 1;
  const rows = $('lineList').querySelectorAll('button');
  if (i === markedLine && (i < 0 || rows[i]?.classList.contains('on'))) return;
  rows.forEach((r, k) => r.classList.toggle('on', k === i));
  markedLine = i;
  if (i >= 0 && !$('lineList').matches(':hover')) $('lineList').scrollTop = rows[i].offsetTop - $('lineList').offsetTop - 60;
}
async function findVersions() {
  const item = current;
  const mine = turn;
  const typed = $('lq').value.trim();
  if (!typed) return;
  const say = (textContent) => $('versions').replaceChildren(h('li', { textContent }));
  say('Looking for lyrics');
  let found;
  try { found = typed === `${item.artist} ${item.track}`.trim() ? await findLyrics(item) : await searchText(typed); }
  catch { if (mine === turn) say('The lyrics site didn’t answer. Try again.'); return; }
  if (mine !== turn || typed !== $('lq').value.trim()) return;
  const usable = rankMatches(found, { ...item, duration: musicLength(timing.segments, timing.duration) || item.duration })
    .map((x) => x.rec).filter((r) => r.syncedLyrics || r.hasWordSync || r.plainLyrics);
  if (!usable.length) { say('Nothing found. Try just the song name.'); return; }
  $('versions').replaceChildren(...usable.map((r) => {
    const b = h('button', { onclick: () => {
      const got = lyricsFromRecord(r);
      if (!got) { toast('That version is empty. Pick another.'); return; }
      setSongPrefs({ lyricsId: r.id, own: undefined, offset: undefined });
      useLyrics(got, r.id, r.duration);
      $('versions').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    } }, h('span', { textContent: `${r.trackName}, ${r.artistName}` }),
    h('small', { textContent: `${clock(r.duration)}, ${r.hasWordSync ? 'timed word by word' : r.syncedLyrics ? 'timed line by line' : 'no timing'}` }));
    b.setAttribute('aria-pressed', lyrics?.id === r.id);
    return h('li', {}, b);
  }));
}
async function listVideos() {
  const item = current;
  const mine = turn;
  try {
    const items = await search(`${item.artist} ${item.track}${item.kind === 'backing' ? ' karaoke' : ''}`, settings.key);
    if (mine !== turn) return;
    $('videos').replaceChildren(...items.slice(0, 12).map((v) => h('li', {}, h('button', { onclick: () => changeVideo(item, v) },
      h('span', { textContent: v.title }), h('small', { textContent: [v.channel, v.duration && clock(v.duration)].filter(Boolean).join(', ') })))));
  } catch (e) { if (mine === turn) $('videos').replaceChildren(h('li', { textContent: e.message })); }
}

/* Lists */
const start = (s) => (phase === 'idle' ? add(s, 'now') : add(s));
function row(s, { onplay, who, acts, name = s.track || s.title }) {
  const art = h('button', { className: 'art', 'aria-label': `Play ${name} now`, title: 'Play now', onclick: onplay },
    s.thumb ? h('img', { src: s.thumb, alt: '', loading: 'lazy' }) : null, icon(PLAY, true));
  return h('article', { className: 'song' }, art, h('div', { className: 'meta' }, h('div', { className: 'name', textContent: name, title: name }), who), h('div', { className: 'acts' }, ...acts));
}
const iconBtn = (label, d, onclick, disabled = false) => {
  const b = h('button', { className: 'icon', 'aria-label': label, title: label.split(':')[0], onclick, disabled }, icon(d));
  return b;
};
const songRow = (s, text) => {
  const el = row(s, {
    onplay: () => add(s, 'now'), who: h('div', { className: 'who', textContent: text }), name: s.videoId && !s.track ? s.title : undefined,
    acts: [s.duration ? h('span', { className: 'time', textContent: clock(s.duration) }) : null, iconBtn(`Add to queue: ${s.track || s.title}`, 'M12 5v14M5 12h14', () => add(s))],
  });
  el.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) start(s); });
  return el;
};
const message = (text, ...kids) => h('div', { className: 'msg' }, h('span', { textContent: text }), ...kids);

function drawTabs() {
  $('queueCount').textContent = queue.length || '';
  tabs.forEach((b) => {
    const on = b.dataset.tab === tab;
    b.setAttribute('aria-selected', on);
    b.tabIndex = on ? 0 : -1;
  });
  $('list').setAttribute('aria-labelledby', `tab-${tab}`);
}
function drawList() {
  let kids;
  if (tab === 'find') {
    if (results.state === 'start') kids = [message('Start typing a song or an artist. You can also paste a YouTube link.')];
    else if (results.state === 'loading') kids = [message('Searching')];
    else if (results.state === 'error') kids = [message(results.text)];
    else if (!results.items.length) kids = [message('Nothing found. Try fewer words, or paste a YouTube link.')];
    else kids = results.items.map((s) => songRow(s, s.artist || s.channel));
  } else if (tab === 'queue') {
    kids = queue.length ? queue.map((s, i) => row(s, {
      onplay: () => play(s),
      who: h('div', { className: 'who' }, h('input', { value: s.singer, placeholder: 'Singer', maxLength: 30, 'aria-label': `Singer for ${s.track}`, onchange: (e) => { s.singer = e.target.value.trim(); rememberSinger(s.singer); changedQueue(); } })),
      acts: [
        iconBtn(`Move up: ${s.track}`, 'm6 14 6-6 6 6', () => move(i, -1), i === 0),
        iconBtn(`Move down: ${s.track}`, 'm6 10 6 6 6-6', () => move(i, 1), i === queue.length - 1),
        iconBtn(`Remove: ${s.track}`, 'M6 6l12 12M18 6 6 18', () => { queue = queue.filter((q) => q !== s); changedQueue(); })],
    })) : [message('The queue is empty. Add songs with the + button.')];
  } else {
    kids = book.length ? book.map((s) => songRow(s, `${s.artist ? `${s.artist}, sung` : 'Sung'} ${s.times === 1 ? 'once' : `${s.times} times`}`))
      : [message('Songs you finish show up here, so they’re easy to sing again.')];
  }
  $('list').replaceChildren(...kids);
}
function changedQueue() {
  if (phase === 'between' && !queue.length) phase = 'idle';
  persist(); drawTabs(); drawList(); drawControls();
  if (phase === 'idle' || phase === 'between') showNext();
}
function move(i, by) {
  const [s] = queue.splice(i, 1);
  queue.splice(i + by, 0, s);
  changedQueue();
}
const fill = (el) => el.style.setProperty('--v', `${((el.value - el.min) / (el.max - el.min)) * 100}%`);
function drawControls() {
  const on = phase === 'playing';
  for (const id of ['restart', 'seek', 'lyricsOn', 'sooner', 'later']) $(id).disabled = !on;
  $('shuffle').disabled = !!guest;
  $('shuffle').setAttribute('aria-pressed', settings.shuffle);
  $('play').disabled = !on && !queue.length && !settings.shuffle;
  $('openLyrics').disabled = !current;
  $('skip').disabled = !on && !queue.length && !settings.shuffle;
  $('vocals').disabled = !on || !!guest;
  $('vocals').setAttribute('aria-pressed', on && current.kind !== 'backing');
  $('lyricsOn').setAttribute('aria-pressed', on && showLyrics);
  const secret = !!guest?.hidden && !guest.open;
  if (secret) for (const id of ['restart', 'seek', 'lyricsOn', 'sooner', 'later', 'openLyrics']) $(id).disabled = true;
  if (guest) $('skip').disabled = true;
  $('title').textContent = secret ? 'Mystery song' : current ? current.track : '';
  $('artist').textContent = secret ? '' : current ? [current.artist, current.singer && `sung by ${current.singer}`].filter(Boolean).join(', ') : '';
  $('art').hidden = secret || !current?.thumb;
  if (current?.thumb && !secret) $('art').src = current.thumb;
  document.title = secret ? 'Mystery song, Karaoke Box' : current ? `${current.track}, Karaoke Box` : 'Karaoke Box';
  if (!on) { setPlayIcon(false); $('now').textContent = '0:00'; $('total').textContent = '0:00'; $('seek').value = 0; fill($('seek')); }
}
function drawAll() { drawTabs(); drawList(); drawControls(); drawnKey = ''; }
function showTab(name) { tab = name; drawTabs(); drawList(); $('list').scrollTop = 0; }

/* Live search */
let searchTimer;
let searching = null;
async function runSearch() {
  clearTimeout(searchTimer);
  searching?.abort();
  const typed = $('q').value.trim();
  const id = videoIdFrom(typed);
  if (!id && typed.length < 2) { results = { state: 'start', items: [] }; if (tab === 'find') drawList(); return; }
  const mine = new AbortController();
  searching = mine;
  if (results.state !== 'done') results = { state: 'loading', items: [] };
  if (tab !== 'find' || results.state === 'loading') showTab('find');
  let next;
  try {
    next = { state: 'done', items: id ? [await lookup(id)] : await searchSongs(typed, mine.signal) };
  } catch (e) {
    const off = ['TimeoutError', 'TypeError'].includes(e.name) || !id;
    next = { state: 'error', text: off ? 'Couldn’t reach the song search. Check your internet connection.' : e.message, items: [] };
  }
  if (mine.signal.aborted || searching !== mine) return;
  results = next;
  if (tab === 'find') { drawList(); $('list').scrollTop = 0; }
}

function openSettingsFields() {
  $('key').value = '';
  $('key').placeholder = settings.key ? 'Connected. Paste a new key to replace it' : 'Paste it here';
  $('forget').hidden = !settings.key;
  $('autoNext').checked = settings.autoNext;
  $('under').checked = settings.under;
  $('siteOrigin').textContent = `${location.origin}/*`;
}
function openSettings() { openSettingsFields(); $('settingsDlg').showModal(); }

/* Wiring */
const tabs = [...document.querySelectorAll('[data-tab]')];
$('q').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, videoIdFrom($('q').value) ? 0 : 350); });
$('q').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') runSearch();
  if (e.key === 'ArrowDown') { e.preventDefault(); $('list').querySelector('button')?.focus(); }
});
$('q').addEventListener('focus', () => { if (tab !== 'find' && $('q').value) showTab('find'); });
document.querySelectorAll('[name=kind]').forEach((r) => r.addEventListener('change', () => {
  if (kind() === 'backing' && !settings.key) {
    document.querySelector('[name=kind][value=video]').checked = true;
    toast('No vocals versions need YouTube search connected first.');
    openSettings();
  }
}));
$('singer').value = settings.singer;
$('singer').addEventListener('change', () => { settings.singer = $('singer').value.trim(); saveSettings(); });
tabs.forEach((b, i) => {
  b.addEventListener('click', () => showTab(b.dataset.tab));
  b.addEventListener('keydown', (e) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!by) return;
    e.stopPropagation();
    const to = tabs[(i + by + tabs.length) % tabs.length];
    showTab(to.dataset.tab); to.focus();
  });
});

const togglePlay = () => { if (guest?.toggle?.()) return; if (phase === 'playing' && player.p) player.toggle(); else if (phase === 'playing' || phase === 'finding' || guest) return; else if (queue.length) play(queue[0]); else if (settings.shuffle) playRandom(); };
const next = () => { if (guest) return; if (queue.length) play(queue[0]); else if (settings.shuffle) playRandom(); else if (phase === 'playing') endSong(); };
function toggleShuffle() {
  if (guest) return;
  settings.shuffle = !settings.shuffle;
  saveSettings();
  drawControls();
  if (!settings.shuffle) toast('Shuffle is off');
  else if (phase === 'idle' || (phase === 'failed' && !queue.length)) playRandom();
  else toast(queue.length ? 'Shuffle is on. Popular songs play when the queue runs out.' : 'Shuffle is on. A popular song plays next.');
}
$('shuffle').addEventListener('click', toggleShuffle);
$('play').addEventListener('click', togglePlay);
$('restart').addEventListener('click', () => { if (player.p) player.seek(0); });
$('skip').addEventListener('click', next);
let seeking = false;
$('seek').addEventListener('input', () => { seeking = true; fill($('seek')); $('now').textContent = clock(($('seek').value / 1000) * player.duration); });
$('seek').addEventListener('change', () => { if (player.duration) player.seek(($('seek').value / 1000) * player.duration); seeking = false; });
$('volume').value = settings.volume;
fill($('volume'));
player.volume = settings.volume;
$('volume').addEventListener('input', () => { settings.volume = Number($('volume').value); fill($('volume')); player.setVolume(level()); saveSettings(); });
// YouTube has one volume for the whole song, so turning the singer off means swapping to a karaoke version.
let swapping = false;
async function toggleVocals() {
  if (phase !== 'playing' || guest || swapping) return;
  const item = current;
  const mine = turn;
  const backing = item.kind !== 'backing';
  if (backing && !settings.key) { toast('No vocals versions need YouTube search connected first.'); openSettings(); return; }
  const other = { ...item, kind: backing ? 'backing' : 'video', videoId: backing ? '' : item.original || '', original: backing ? item.videoId : '' };
  swapping = true;
  toast(backing ? 'Looking for a version without vocals' : 'Bringing the singer back');
  try {
    // The song keeps playing until there is something to swap to.
    if (!other.videoId) other.videoId = (await findVideo(other, settings.key))?.videoId || '';
    if (mine !== turn) return;
    if (other.videoId) play(other); else toast('No version without vocals found for this one.');
  } catch (e) { if (mine === turn) toast(e.message); } finally { swapping = false; }
}
$('vocals').addEventListener('click', toggleVocals);
const toggleLyrics = () => { if (phase === 'playing' && !guest?.hidden) { showLyrics = !showLyrics; drawControls(); } };
$('lyricsOn').addEventListener('click', toggleLyrics);

$('openLyrics').addEventListener('click', openFix);
function nudge(by) {
  if (phase !== 'playing' || !lyrics || lyrics.sync === 'none') return;
  setSongPrefs({ offset: round2(offset() + by) });
  drawnKey = '';
  drawOffset();
  toast(by > 0 ? 'Lyrics a bit later' : 'Lyrics a bit sooner');
}
$('sooner').addEventListener('click', () => nudge(-0.25));
$('later').addEventListener('click', () => nudge(0.25));
$('paused').addEventListener('click', () => togglePlay());
let clicks;
$('video').addEventListener('click', () => { clearTimeout(clicks); clicks = setTimeout(togglePlay, 220); });
$('video').addEventListener('dblclick', () => { clearTimeout(clicks); toggleFull(); });
document.querySelectorAll('[data-nudge]').forEach((b) => b.addEventListener('click', () => {
  setSongPrefs({ offset: round2(offset() + Number(b.dataset.nudge)) }); drawOffset();
}));
$('resetOffset').addEventListener('click', () => { setSongPrefs({ offset: undefined }); drawnKey = ''; drawOffset(); });
$('lyricSearch').addEventListener('submit', (e) => { e.preventDefault(); findVersions(); });
$('videoForm').addEventListener('submit', (e) => { e.preventDefault(); useLink($('vlink').value); });
$('useOwn').addEventListener('click', () => {
  const own = $('ownText').value.trim();
  const got = lyricsFromText(own);
  if (!got) { toast('Paste some lyrics first.'); return; }
  setSongPrefs({ own, lyricsId: undefined, offset: undefined });
  useLyrics(got, 'own', 0);
  toast('Using your lyrics');
});

const setUnder = () => { $('stage').classList.toggle('under', settings.under); drawnKey = ''; };
$('openSettings').addEventListener('click', openSettings);
$('forget').addEventListener('click', () => { settings.key = ''; saveSettings(); openSettingsFields(); toast('Key removed from this browser'); });
$('settingsForm').addEventListener('submit', (e) => {
  e.preventDefault();
  settings.key = $('key').value.trim() || settings.key;
  settings.autoNext = $('autoNext').checked;
  settings.under = $('under').checked;
  saveSettings();
  setUnder();
  $('settingsDlg').close();
  toast('Settings saved');
  if (phase === 'failed' && !current.videoId && settings.key) play(current);
});
document.querySelectorAll('dialog').forEach((d) => {
  d.querySelector('[data-close]').addEventListener('click', () => d.close());
  d.addEventListener('click', (e) => {
    const r = d.getBoundingClientRect();
    if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
  });
});

const app = $('app');
const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : app.requestFullscreen()).catch(() => toast('Your browser didn’t allow full screen.'));
$('full').addEventListener('click', toggleFull);
let idle;
app.addEventListener('mousemove', () => {
  app.classList.add('awake');
  clearTimeout(idle);
  idle = setTimeout(() => app.classList.remove('awake'), 2500);
});
new ResizeObserver(fit).observe($('frame'));
document.fonts?.ready.then(fit);

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (e.target.closest('input:not([type=range],[type=radio]),textarea,select')) return;
  if (e.key === ' ' && e.target.closest('button,a')) return;
  if (e.key.startsWith('Arrow') && e.target.closest('input')) return;
  const live = phase === 'playing' && player.p;
  const act = {
    ' ': togglePlay, f: toggleFull, n: next, s: markNow, c: toggleLyrics, v: toggleVocals, r: toggleShuffle, l: openFix, '/': () => $('q').focus(),
    ArrowUp: () => nudge(-0.25), ArrowDown: () => nudge(0.25),
    ArrowLeft: () => live && player.seek(player.time - 5), ArrowRight: () => live && player.seek(player.time + 5),
  }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (act) { e.preventDefault(); act(); }
});
// Clicking the video moves the keyboard into YouTube's frame. Bring it back so shortcuts keep working.
window.addEventListener('blur', () => setTimeout(() => {
  if (document.activeElement?.tagName === 'IFRAME') { document.activeElement.blur(); window.focus(); }
}));

function frame() {
  if (phase === 'playing') {
    const v = player.time;
    const d = player.duration;
    // An ad can report its own length first. Line things up again once the real one is known.
    if (lyrics && timing.duration && d && Math.abs(d - timing.duration) > 1.5) { timing.duration = d; retime(); drawnKey = ''; }
    if (!seeking) {
      if ($('now').textContent !== clock(v)) $('now').textContent = clock(v);
      if ($('total').textContent !== clock(d)) $('total').textContent = clock(d);
      const at = d ? Math.round((v / d) * 1000) : 0;
      if (Number($('seek').value) !== at) { $('seek').value = at; fill($('seek')); }
    }
    // The song's clock stands still during an ad. Then the mouse must reach YouTube, or the ad couldn't be skipped.
    const { raw } = player;
    if (raw !== moved.raw) moved = { raw, at: performance.now() };
    $('frame').classList.toggle('clean', player.playing && raw > 0.3 && performance.now() - moved.at < 1000);
    drawLyrics(v);
    if (lyrics) markLine(songTime(v));
  } else if (drawnKey !== 'off') drawLyrics(0);
  requestAnimationFrame(frame);
}

/* Games */
let fading = null;
let soft = 1;                              // background music plays at part of the chosen volume
const level = () => Math.round(settings.volume * soft);
function stopFade() { if (!fading) return; clearInterval(fading); fading = null; player.setVolume(level()); }
const engine = {
  // Turns the music down gently, then pauses it with the volume back where it was.
  fadeOut(ms) {
    stopFade();
    const began = performance.now();
    fading = setInterval(() => {
      const k = Math.min(1, (performance.now() - began) / ms);
      player.p?.setVolume(Math.round(level() * (1 - k) ** 1.5));
      if (k < 1) return;
      player.pause();
      setTimeout(stopFade, 150);
      clearInterval(fading);
    }, 60);
  },
  busy: () => !!guest,
  unmask() { if (guest) { guest.open = true; drawControls(); } }, // the title is no secret any more
  soften(part) { stopFade(); if (soft !== part) { soft = part; player.setVolume(level()); } },
  // Plays from a minute in with everything that gives the song away kept off the screen.
  mystery(song, hooks, part = 1) {
    engine.soften(part);
    if (!guest && current && phase === 'playing') { queue.unshift(current); drawTabs(); }
    guest = { ...hooks, hidden: true, from: 0 };
    persist();
    play({ uid: uid(), kind: 'video', duration: 0, singer: '', thumb: thumb(song.videoId), ...song }, true);
  },
  pause() { stopFade(); if (guest) player.pause(); },
  // YouTube can report the last song's time for a moment after a change, so the first two seconds don't count.
  playing: () => player.playing,
  at: () => (guest && guest.began && performance.now() - guest.began > 2000 ? player.raw - guest.from : 0), // where the clip is, paused or not
  heard: () => (guest && player.playing ? engine.at() : 0), // seconds of the clip so far
  resume() { stopFade(); if (guest) player.p?.playVideo(); },
  replay() { stopFade(); if (guest) { player.seek(guest.from); player.p?.playVideo(); } },
  reveal(singer) { if (!guest) return; guest.hidden = false; current.singer = singer; showLyrics = true; drawnKey = ''; drawControls(); },
  release() { engine.soften(1); guest = null; endSong(); clearInterval(countdown); if ($('left')) $('left').textContent = ''; },
};
const games = { hitster: setupHitster({ h, icon, toast, engine }), blind: setupBlind({ h, icon, toast, engine }) };
function setMode(mode) {
  document.querySelectorAll('[data-mode]').forEach((b) => { if (b.dataset.mode === mode) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('songPanel').hidden = mode !== 'karaoke';
  $('gamePanel').hidden = mode !== 'hitster';
  $('blindPanel').hidden = mode !== 'blind';
  if (mode !== 'karaoke' && !guest) { if (phase === 'playing') player.pause(); clearInterval(countdown); }
  for (const [name, g] of Object.entries(games)) g.show(mode === name);
}
document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

if (queue.length) phase = 'between';
rememberSinger('');
setUnder();
showNext();
drawAll();
const left = Object.keys(games).sort((a, b) => games[b].waiting() - games[a].waiting())[0];
if (games[left].waiting()) setMode(left);
requestAnimationFrame(frame);

// Keep up with new versions, but never in the middle of a song, a game or some typing.
let touched = Date.now();
for (const e of ['pointerdown', 'keydown']) document.addEventListener(e, () => { touched = Date.now(); }, true);
const calm = () => !guest && !['playing', 'finding'].includes(phase) && !Object.values(games).some((g) => g.active() || g.waiting() === 2)
  && document.activeElement?.tagName !== 'INPUT' && Date.now() - touched > ($('blindPanel').hidden === false || $('gamePanel').hidden === false ? 3000 : 300000);
const offer = (renew) => { $('update').hidden = false; $('update').onclick = renew; };
setInterval(() => update(calm, offer), 120000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) update(calm, offer); });
window.addEventListener('karaoke-version', () => update(calm, offer)); // a phone turned up with a different one

// Grow the song list while a game tab is open.
scout(() => $('songPanel').hidden || settings.shuffle);
