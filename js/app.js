import { lyricsFromRecord, lyricsFromText, buildPages, screenAt, progress } from './lyrics.js';
import { parseTitle, rankMatches, GOOD_ENOUGH } from './match.js';
import { findLyrics, searchText, getRecord } from './lrclib.js';
import { videoIdFrom, lookup, search, searchPage } from './youtube.js';
import { Player, errorText } from './player.js';
import { read, write } from './store.js';

const $ = (id) => document.getElementById(id);
const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.filter((x) => x !== null && x !== undefined && x !== false));
  return el;
};
const clock = (s) => {
  const n = Math.max(0, Math.floor(s || 0));
  const m = Math.floor(n / 60);
  return `${m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` : m}:${String(n % 60).padStart(2, '0')}`;
};

const settings = { key: '', autoNext: true, volume: 100, singer: '', ...read('settings', {}) };
const saved = read('songs', {});            // per video: { offset, lyricsId, own }
let queue = read('queue', []);
let book = read('book', []);
let current = null;
let phase = 'idle';                         // idle | playing | between | failed
let lyrics = null;                          // { lines, sync, pages, id }
let lyricState = 'none';                    // none | loading | ready | missing | failed
let results = { state: 'start', items: [], q: '' };
let tab = queue.length ? 'queue' : 'find';
let turn = 0;                               // goes up with each song, so late answers get dropped
let countdown = null;
let searchTurn = 0;

const persist = () => write('queue', current && phase === 'playing' ? [current, ...queue] : queue);
const saveSettings = () => write('settings', settings);
const songPrefs = (id = current?.videoId) => saved[id] || {};
function setSongPrefs(change) {
  if (!current) return;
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
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 4500);
}

/* Player */
const player = new Player($('video'), {
  state(s) {
    if (phase !== 'playing') return;
    if (s === 0) finishSong();
    $('play').textContent = s === 1 || s === 3 ? 'Pause' : 'Play';
    if (s === 1) { player.setRate(Number($('tempo').value)); stayAwake(); }
  },
  error(code) { if (phase === 'playing') fail(errorText(code)); },
  blocked() { toast('Your browser paused the video. Press Play to start.'); },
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
function makeItem(song) {
  const { artist, track } = song.track ? song : parseTitle(song.title, song.channel);
  const { videoId, title, channel, thumb, duration } = song;
  return { videoId, title, channel, thumb, duration, artist, track, singer: $('singer').value.trim(), uid: uid() };
}
function rememberSinger(name) {
  if (!name) return;
  const names = [name, ...read('singers', []).filter((n) => n !== name)].slice(0, 20);
  write('singers', names);
  $('singers').replaceChildren(...names.map((n) => h('option', { value: n })));
}
function add(song, where) {
  const item = makeItem(song);
  rememberSinger(item.singer);
  if (where === 'now') { play(item); return; }
  if (where === 'next') queue.unshift(item); else queue.push(item);
  persist();
  if (phase === 'idle' || phase === 'between') showNext();
  drawTabs();
  if (tab === 'queue') drawList();
  toast(`Added “${item.track}”${item.singer ? ` for ${item.singer}` : ''}`);
}

async function play(item) {
  clearInterval(countdown);
  turn += 1;
  const mine = turn;
  current = item;
  phase = 'playing';
  lyrics = null;
  lyricState = 'loading';
  queue = queue.filter((q) => q.uid !== item.uid);
  persist();
  $('tempo').value = '1';
  $('play').textContent = 'Pause';
  $('card').hidden = true;
  $('video').hidden = false;
  if ($('lyricsDlg').open) $('lyricsDlg').close();
  drawAll();
  const words = loadLyrics(item, mine);
  try {
    await player.ready();
    if (mine === turn) player.load(item.videoId);
  } catch (e) { if (mine === turn) fail(e.message); }
  await words;
}

function sung(item) {
  book = [{ ...item, last: Date.now(), times: (book.find((b) => b.videoId === item.videoId)?.times || 0) + 1 },
    ...book.filter((b) => b.videoId !== item.videoId)].slice(0, 300);
  write('book', book);
}

function finishSong() { sung(current); endSong(); }
function endSong() {
  turn += 1;
  phase = queue.length ? 'between' : 'idle';
  player.stop();
  letSleep();
  current = null;
  lyrics = null;
  lyricState = 'none';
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
    // Don't start a song behind an open window.
    if (document.querySelector('dialog[open]')) return;
    el.textContent = `Starts in ${left}`;
    if (left <= 0) { clearInterval(countdown); play(queue[0]); return; }
    left -= 1;
  };
  tick();
  countdown = setInterval(tick, 1000);
}
function fail(text) {
  clearInterval(countdown);
  phase = 'failed';
  player.stop();
  letSleep();
  const item = current;
  persist();
  $('video').hidden = true;
  $('card').hidden = false;
  $('card').replaceChildren(
    h('p', { className: 'big', textContent: 'This one won’t play' }),
    h('p', { className: 'sub', textContent: text }),
    h('div', { className: 'acts' },
      h('button', { className: 'main', textContent: 'Find another version', onclick: () => { $('q').value = `${item.artist} ${item.track}`.trim(); runSearch(); } }),
      queue.length ? h('button', { textContent: 'Next song', onclick: () => play(queue[0]) }) : null),
  );
  drawAll();
}

function showNext() {
  const next = queue[0];
  $('video').hidden = true;
  $('card').hidden = false;
  if (!next) {
    $('card').replaceChildren(
      h('p', { className: 'big', textContent: 'Who’s up first?' }),
      h('p', { className: 'sub', textContent: 'Search for a song or paste a YouTube link.' }));
    return;
  }
  const counting = $('left')?.textContent || '';
  $('card').replaceChildren(
    h('p', { className: 'sub' }, next.singer ? h('strong', { textContent: next.singer }) : 'Up next', next.singer ? ', you’re up' : ''),
    h('p', { className: 'big', textContent: next.track }),
    h('p', { className: 'sub', textContent: next.artist }),
    h('div', { className: 'acts' }, h('button', { className: 'main', textContent: 'Start singing', onclick: () => play(queue[0]) })),
    h('p', { className: 'small', id: 'left', textContent: counting }));
}

/* Lyrics */
function useLyrics(found, id) {
  if (!found) { lyrics = null; lyricState = 'missing'; } else {
    lyrics = { ...found, id, pages: found.sync === 'none' ? [] : buildPages(found.lines) };
    lyricState = 'ready';
  }
  drawnKey = '';
  drawLineList();
}
async function loadLyrics(item, mine) {
  const prefs = songPrefs(item.videoId);
  try {
    if (prefs.own) { useLyrics(lyricsFromText(prefs.own), 'own'); return; }
    if (prefs.lyricsId) {
      const rec = await getRecord(prefs.lyricsId);
      if (mine !== turn) return;
      const got = lyricsFromRecord(rec);
      if (got) { useLyrics(got, rec.id); return; }
    }
    const [records, duration] = await Promise.all([findLyrics(item), item.duration || videoLength(mine)]);
    if (mine !== turn) return;
    const best = rankMatches(records, { ...item, duration })[0];
    if (best && best.score >= GOOD_ENOUGH) useLyrics(lyricsFromRecord(best.rec), best.rec.id);
    else useLyrics(null);
  } catch {
    if (mine !== turn) return;
    lyrics = null; lyricState = 'failed'; drawnKey = '';
  }
}
// The player knows the length shortly after a video loads. It helps pick the right recording.
async function videoLength(mine) {
  for (let i = 0; i < 25 && mine === turn; i += 1) {
    if (player.playing && player.duration) return player.duration;
    await new Promise((r) => { setTimeout(r, 200); });
  }
  return 0;
}

const offset = () => songPrefs().offset || 0;
let drawnKey = '';
let wordEls = [];
const box = $('lyrics');

function fit() {
  const rows = [...box.querySelectorAll('.line')];
  if (!rows.length) return;
  const room = box.clientHeight - 34;
  let size = Math.min(room / (rows.length * 1.24 + 0.9), 72);
  box.style.fontSize = `${size}px`;
  const widest = Math.max(...rows.map((r) => r.scrollWidth), box.querySelector('.soon')?.scrollWidth || 0);
  const wide = box.clientWidth - 48;
  if (widest > wide) { size = Math.max(13, (size * wide) / widest); box.style.fontSize = `${size}px`; }
}
function drawPage(i) {
  const page = lyrics.pages[i];
  const next = lyrics.pages[i + 1];
  wordEls = [];
  const rows = page.lines.map((line) => h('div', { className: 'line' }, ...line.words.map((word) => {
    const el = h('span', { className: 'w', textContent: word.text });
    wordEls.push({ el, word, p: -1 });
    return el;
  })));
  const near = next && next.start - page.end < 6;
  box.replaceChildren(h('div', { className: 'dots', hidden: true }, h('i'), h('i'), h('i')), ...rows,
    h('div', { className: 'soon', textContent: near ? next.lines[0].text : ' ' }));
  fit();
}
const note = (text, button) => box.replaceChildren(h('div', { className: 'note' }, h('span', { textContent: text }), button));

function drawLyrics(t) {
  let key;
  if (phase !== 'playing') key = 'off';
  else if (lyricState !== 'ready') key = lyricState;
  else if (lyrics.sync === 'none') key = 'plain';
  let view = null;
  if (!key) {
    view = screenAt(lyrics.pages, t);
    key = view.page < 0 ? 'break' : `page${view.page}`;
  }
  if (key !== drawnKey) {
    drawnKey = key;
    box.hidden = key === 'off';
    box.classList.toggle('scroll', key === 'plain');
    box.style.fontSize = '';
    const open = (textContent) => h('button', { textContent, onclick: openLyrics });
    if (key === 'off') box.replaceChildren();
    else if (key === 'loading') note('Finding the lyrics');
    else if (key === 'missing') note('No lyrics found for this one.', open('Find or paste lyrics'));
    else if (key === 'failed') note('The lyrics site didn’t answer.', h('button', { textContent: 'Try again', onclick: () => { lyricState = 'loading'; drawnKey = ''; loadLyrics(current, turn); } }));
    else if (key === 'plain') {
      box.replaceChildren(h('p', { className: 'small', textContent: 'These lyrics have no timing, so scroll as you sing.' }), ...lyrics.lines.map((l) => h('p', { textContent: l.text })));
      box.scrollTop = 0;
    } else if (key === 'break') box.replaceChildren(h('div', { className: 'break' }, 'Singing starts in ', h('b')));
    else drawPage(view.page);
  }
  if (!view) return;
  if (view.page < 0) { box.querySelector('b').textContent = Math.ceil(view.wait); return; }
  for (const w of wordEls) {
    const p = Math.round(progress(w.word, t) * 1000) / 10;
    if (p !== w.p) { w.p = p; w.el.style.setProperty('--p', `${p}%`); }
  }
  const dots = box.querySelector('.dots');
  dots.hidden = !view.countIn;
  if (view.countIn) [...dots.children].forEach((d, i) => d.classList.toggle('on', i < view.countIn));
}

/* Lyrics window */
function openLyrics() {
  if (!current) return;
  $('lq').value = `${current.artist} ${current.track}`.trim();
  $('versions').replaceChildren();
  $('ownText').value = songPrefs().own || '';
  drawLineList();
  $('lyricsDlg').showModal();
  findVersions();
}
function drawLineList() {
  const o = offset();
  $('offset').textContent = o === 0 ? 'In sync' : `${Math.abs(o).toFixed(2)}s ${o > 0 ? 'later' : 'sooner'}`;
  const timed = lyrics && lyrics.sync !== 'none';
  $('lineList').hidden = !timed;
  document.querySelectorAll('[data-nudge],#resetOffset').forEach((b) => { b.disabled = !timed; });
  $('lineList').replaceChildren(...(timed ? lyrics.lines : []).map((l) => h('li', {}, h('button', {
    textContent: l.text, onclick: () => { setSongPrefs({ offset: Math.round((player.time - l.start) * 100) / 100 }); refreshOffset(); },
  }))));
}
function refreshOffset() {
  const o = offset();
  $('offset').textContent = o === 0 ? 'In sync' : `${Math.abs(o).toFixed(2)}s ${o > 0 ? 'later' : 'sooner'}`;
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
  if (i >= 0 && !$('lineList').matches(':hover')) $('lineList').scrollTop = rows[i].offsetTop - $('lineList').offsetTop - 70;
}
async function findVersions() {
  const item = current;
  const mine = turn;
  const typed = $('lq').value.trim();
  if (!typed) return;
  $('versions').replaceChildren(h('li', { textContent: 'Looking for lyrics' }));
  let found;
  try {
    const same = typed === `${item.artist} ${item.track}`.trim();
    found = same ? await findLyrics(item) : await searchText(typed);
  } catch {
    if (mine === turn) $('versions').replaceChildren(h('li', { textContent: 'The lyrics site didn’t answer. Try again.' }));
    return;
  }
  if (mine !== turn || typed !== $('lq').value.trim()) return;
  const want = { ...item, duration: item.duration || player.duration };
  const usable = rankMatches(found, want).map((x) => x.rec).filter((r) => r.syncedLyrics || r.hasWordSync || r.plainLyrics);
  if (!usable.length) { $('versions').replaceChildren(h('li', { textContent: 'Nothing found. Try just the song name.' })); return; }
  $('versions').replaceChildren(...usable.map((r) => {
    const b = h('button', { onclick: () => {
      const got = lyricsFromRecord(r);
      if (!got) { toast('That version is empty. Pick another.'); return; }
      setSongPrefs({ lyricsId: r.id, own: undefined, offset: 0 });
      useLyrics(got, r.id);
      $('versions').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    } }, h('span', { textContent: `${r.trackName}, ${r.artistName}` }),
    h('small', { textContent: `${clock(r.duration)}, ${r.hasWordSync ? 'timed word by word' : r.syncedLyrics ? 'timed line by line' : 'no timing'}` }));
    b.setAttribute('aria-pressed', lyrics?.id === r.id);
    return h('li', {}, b);
  }));
}

/* Lists */
function songRow(song, who, ...acts) {
  return h('article', { className: 'song' }, h('img', { src: song.thumb, alt: '', loading: 'lazy' }),
    h('div', { className: 'name', textContent: song.title, title: song.title }), who, h('div', { className: 'acts' }, ...acts));
}
const addButtons = (s) => [
  h('button', { className: 'main', textContent: 'Add to queue', onclick: () => add(s) }),
  h('button', { textContent: 'Sing next', onclick: () => add(s, 'next') }),
  h('button', { textContent: 'Play now', onclick: () => add(s, 'now') }),
];
const byline = (s) => h('div', { className: 'who', textContent: [s.channel, s.duration ? clock(s.duration) : ''].filter(Boolean).join(', ') });
const message = (text, ...kids) => h('div', { className: 'msg' }, h('span', { textContent: text }), ...kids);

function drawTabs() {
  $('queueCount').textContent = queue.length || '';
  document.querySelectorAll('[data-tab]').forEach((b) => {
    const on = b.dataset.tab === tab;
    b.setAttribute('aria-selected', on);
    b.tabIndex = on ? 0 : -1;
  });
  $('list').setAttribute('aria-labelledby', `tab-${tab}`);
}
function drawList() {
  let kids = [];
  if (tab === 'find') {
    if (results.state === 'start') kids = [message('Type a song and press Search, or paste any YouTube link. Songs you add line up in the queue.')];
    else if (results.state === 'loading') kids = [message('Searching YouTube')];
    else if (results.state === 'error') kids = [message(results.text)];
    else if (results.state === 'outside') {
      kids = [message(`YouTube opened in a new tab with “${results.q}”. Copy the link of the video you want, come back and paste it in the box above.`,
        h('button', { textContent: 'Search inside the app instead', onclick: openSettings }))];
    } else if (!results.items.length) kids = [message('No videos found. Try fewer words.')];
    else kids = results.items.map((s) => songRow(s, byline(s), ...addButtons(s)));
  } else if (tab === 'queue') {
    kids = queue.length ? queue.map((s, i) => songRow(s,
      h('div', { className: 'who' }, h('input', { value: s.singer, placeholder: 'Singer', maxLength: 30, 'aria-label': `Singer for ${s.track}`, onchange: (e) => { s.singer = e.target.value.trim(); rememberSinger(s.singer); changedQueue(); } }), i === 0 ? 'Up next' : ''),
      h('button', { textContent: 'Play now', onclick: () => play(s) }),
      h('button', { textContent: 'Up', disabled: i === 0, onclick: () => move(i, -1), 'aria-label': `Move ${s.track} up` }),
      h('button', { textContent: 'Down', disabled: i === queue.length - 1, onclick: () => move(i, 1), 'aria-label': `Move ${s.track} down` }),
      h('button', { textContent: 'Remove', onclick: () => { queue = queue.filter((q) => q !== s); changedQueue(); } })))
      : [message('The queue is empty. Add songs from Search.')];
  } else {
    kids = book.length ? book.map((s) => songRow(s,
      h('div', { className: 'who', textContent: `Sung ${s.times === 1 ? 'once' : `${s.times} times`}` }), ...addButtons(s)))
      : [message('Songs you finish show up here, so they’re easy to sing again.')];
  }
  $('list').replaceChildren(...kids);
}
function changedQueue() {
  persist(); drawTabs(); drawList();
  if (phase === 'between' && !queue.length) phase = 'idle';
  if (phase === 'idle' || phase === 'between') showNext();
}
function move(i, by) {
  const [s] = queue.splice(i, 1);
  queue.splice(i + by, 0, s);
  changedQueue();
}
function drawControls() {
  const on = phase === 'playing';
  for (const id of ['play', 'restart', 'seek', 'openLyrics', 'tempo']) $(id).disabled = !on;
  $('skip').disabled = !on && !queue.length;
  $('title').textContent = current ? [current.singer, current.track, current.artist].filter(Boolean).join(', ') : '';
  document.title = current && on ? `${current.track}, Karaoke Box` : 'Karaoke Box';
  if (!on) { $('play').textContent = 'Play'; $('now').textContent = '0:00'; $('total').textContent = '0:00'; $('seek').value = 0; }
}
function drawAll() { drawTabs(); drawList(); drawControls(); drawnKey = ''; }
function showTab(name) { tab = name; drawTabs(); drawList(); $('list').scrollTop = 0; }

/* Search */
async function runSearch() {
  const typed = $('q').value.trim();
  if (!typed) { $('q').focus(); return; }
  if (document.fullscreenElement) document.exitFullscreen();
  searchTurn += 1;
  const mine = searchTurn;
  const id = videoIdFrom(typed);
  const backing = document.querySelector('[name=kind]:checked').value === 'backing';
  const q = id || !backing || /karaoke|instrumental/i.test(typed) ? typed : `${typed} karaoke`;
  if (!id && !settings.key) {
    window.open(searchPage(q), '_blank', 'noopener');
    results = { state: 'outside', q: typed, items: [] };
    showTab('find');
    return;
  }
  results = { state: 'loading', items: [] };
  showTab('find');
  try {
    const items = id ? [await lookup(id)] : await search(q, settings.key);
    if (mine === searchTurn) results = { state: 'done', items };
  } catch (e) {
    const text = ['TimeoutError', 'TypeError'].includes(e.name) ? 'Couldn’t reach YouTube. Check your internet connection.' : e.message;
    if (mine === searchTurn) results = { state: 'error', text, items: [] };
  }
  if (mine === searchTurn && tab === 'find') drawList();
}

function openSettings() {
  $('key').value = settings.key;
  $('autoNext').checked = settings.autoNext;
  $('siteOrigin').textContent = `${location.origin}/*`;
  $('settingsDlg').showModal();
}

/* Wiring */
$('searchForm').addEventListener('submit', (e) => { e.preventDefault(); runSearch(); });
$('q').addEventListener('paste', () => setTimeout(() => { if (videoIdFrom($('q').value)) runSearch(); }));
document.querySelectorAll('[name=kind]').forEach((r) => r.addEventListener('change', () => {
  if (settings.key && $('q').value.trim() && !videoIdFrom($('q').value)) runSearch();
}));
$('singer').value = settings.singer;
$('singer').addEventListener('change', () => { settings.singer = $('singer').value.trim(); saveSettings(); });
const tabs = [...document.querySelectorAll('[data-tab]')];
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

const togglePlay = () => { if (phase === 'playing' && player.p) player.toggle(); else if (queue.length && phase !== 'playing') play(queue[0]); };
const next = () => { if (phase === 'playing') { endSong(); if (queue.length) play(queue[0]); } else if (queue.length) play(queue[0]); };
$('play').addEventListener('click', togglePlay);
$('restart').addEventListener('click', () => { if (player.p) player.seek(0); });
$('skip').addEventListener('click', next);
let seeking = false;
$('seek').addEventListener('input', () => { seeking = true; $('now').textContent = clock(($('seek').value / 1000) * player.duration); });
$('seek').addEventListener('change', () => { if (player.duration) player.seek(($('seek').value / 1000) * player.duration); seeking = false; });
$('volume').value = settings.volume;
player.volume = settings.volume;
$('volume').addEventListener('input', () => { settings.volume = Number($('volume').value); player.setVolume(settings.volume); saveSettings(); });
$('tempo').addEventListener('change', () => player.setRate(Number($('tempo').value)));

$('openLyrics').addEventListener('click', openLyrics);
document.querySelectorAll('[data-nudge]').forEach((b) => b.addEventListener('click', () => {
  setSongPrefs({ offset: Math.round((offset() + Number(b.dataset.nudge)) * 100) / 100 }); refreshOffset();
}));
$('resetOffset').addEventListener('click', () => { setSongPrefs({ offset: 0 }); refreshOffset(); });
$('lyricSearch').addEventListener('submit', (e) => { e.preventDefault(); findVersions(); });
$('useOwn').addEventListener('click', () => {
  const own = $('ownText').value.trim();
  const got = lyricsFromText(own);
  if (!got) { toast('Paste some lyrics first.'); return; }
  setSongPrefs({ own, lyricsId: undefined, offset: 0 });
  useLyrics(got, 'own');
  toast('Using your lyrics');
});

$('openSettings').addEventListener('click', openSettings);
$('settingsForm').addEventListener('submit', (e) => {
  e.preventDefault();
  settings.key = $('key').value.trim();
  settings.autoNext = $('autoNext').checked;
  saveSettings();
  $('settingsDlg').close();
  toast('Settings saved');
  if (results.state === 'outside') { results = { state: 'start', items: [] }; drawList(); }
});
document.querySelectorAll('dialog').forEach((d) => {
  d.querySelector('[data-close]').addEventListener('click', () => d.close());
  d.addEventListener('click', (e) => {
    const r = d.getBoundingClientRect();
    if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
  });
});

const stage = $('stage');
const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen()).catch(() => toast('Your browser didn’t allow full screen.'));
$('full').addEventListener('click', toggleFull);
let idle;
stage.addEventListener('mousemove', () => {
  stage.classList.add('awake');
  clearTimeout(idle);
  idle = setTimeout(() => stage.classList.remove('awake'), 2500);
});
document.addEventListener('fullscreenchange', () => { $('full').textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen'; });
new ResizeObserver(fit).observe(box);
document.fonts?.ready.then(fit);

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (e.target.closest('input,textarea,select')) return;
  if (e.key === ' ' && e.target.closest('button,a')) return;
  const live = phase === 'playing' && player.p;
  const acts = {
    ' ': togglePlay, f: toggleFull, n: next, '/': () => $('q').focus(),
    ArrowLeft: () => live && player.seek(player.time - 5), ArrowRight: () => live && player.seek(player.time + 5),
    l: () => live && openLyrics(),
  };
  const act = acts[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (act) { e.preventDefault(); act(); }
});
// Clicking the video moves the keyboard into YouTube's frame. Bring it back so shortcuts keep working.
window.addEventListener('blur', () => setTimeout(() => {
  if (document.activeElement?.tagName === 'IFRAME') { document.activeElement.blur(); window.focus(); }
}));

function frame() {
  if (phase === 'playing') {
    const v = player.time;
    if (!seeking) {
      const d = player.duration;
      const now = clock(v);
      if ($('now').textContent !== now) $('now').textContent = now;
      if ($('total').textContent !== clock(d)) $('total').textContent = clock(d);
      $('seek').value = d ? Math.round((v / d) * 1000) : 0;
    }
    const t = v - offset();
    drawLyrics(t);
    markLine(t);
  } else if (drawnKey !== 'off') drawLyrics(0);
  requestAnimationFrame(frame);
}

rememberSinger(read('singers', [])[0]);
showNext();
drawAll();
requestAnimationFrame(frame);
