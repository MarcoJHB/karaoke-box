import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLrc, parseLyricsFile, lyricsFromRecord, lyricsFromText, buildPages, screenAt, progress } from '../js/lyrics.js';
import { parseTitle, rankMatches, similarity } from '../js/match.js';
import { videoIdFrom, parseDuration, unescapeHtml } from '../js/youtube.js';
import { makeClock } from '../js/player.js';

test('line-timed LRC', () => {
  const { lines, sync } = parseLrc('[ti:x]\n[00:10.50]Hello there friend\n[00:13.00]\n[00:20.5]Second line\n[00:22]Third');
  assert.equal(sync, 'line');
  assert.deepEqual(lines.map((l) => l.start), [10.5, 20.5, 22]);
  assert.ok(lines[0].end <= 13);
  assert.equal(lines[1].end <= 22, true);
  assert.equal(lines[0].words.map((w) => w.text).join(''), 'Hello there friend');
  assert.ok(Math.abs(lines[0].words.at(-1).end - lines[0].end) < 1e-9);
});
test('repeated stamps, offset and Windows line ends', () => {
  const { lines } = parseLrc('[offset:500]\r\n[00:10.00][00:30.00]Chorus\r\n[00:20.00]Verse\r\n');
  assert.deepEqual(lines.map((l) => [l.start, l.text]), [[9.5, 'Chorus'], [19.5, 'Verse'], [29.5, 'Chorus']]);
});
test('word-timed LRC', () => {
  const { lines, sync } = parseLrc('[00:01.00]<00:01.00>One <00:01.50>two <00:02.00>three<00:03.00>');
  assert.equal(sync, 'word');
  assert.equal(lines[0].end, 3);
  assert.deepEqual(lines[0].words.map((w) => w.start), [1, 1.5, 2]);
  assert.equal(lines[0].words.map((w) => w.text).join(''), 'One two three');
});
test('lyricsfile with quotes, colons and accents', () => {
  const y = "version: '1.0'\nlines:\n- text: 'It''s: été, yes'\n  start_ms: 1000\n  end_ms: 3000\n  words:\n  - text: 'It''s: '\n    start_ms: 1000\n  - text: 'été, '\n    start_ms: 1500\n  - text: yes\n    start_ms: 2000\n";
  const { lines, sync } = parseLyricsFile(y);
  assert.equal(sync, 'word');
  assert.equal(lines[0].words.map((w) => w.text).join(''), "It's: été, yes");
  assert.equal(lines[0].words[2].end, 3);
});
test('broken lyricsfile falls back to LRC, then plain', () => {
  assert.equal(lyricsFromRecord({ hasWordSync: true, lyricsfile: '{{{', syncedLyrics: '[00:01.00]Hi' }).sync, 'line');
  assert.equal(lyricsFromRecord({ plainLyrics: 'a\n\nb' }).lines.length, 2);
  assert.equal(lyricsFromRecord({ instrumental: true }), null);
  assert.equal(lyricsFromText('   '), null);
});
test('pages: four lines each, split at long breaks, never skipping a line', () => {
  const src = Array.from({ length: 10 }, (_, i) => `[00:${String(10 + i * 3).padStart(2, '0')}.00]line number ${i}`).join('\n');
  const { lines } = parseLrc(`${src}\n[01:20.00]after the solo`);
  const pages = buildPages(lines);
  assert.deepEqual(pages.map((p) => p.lines.length), [4, 4, 2, 1]);
  for (const line of lines) {
    const v = screenAt(pages, line.start + 0.01);
    assert.ok(pages[v.page].lines.includes(line), line.text);
  }
});
test('breaks and count-in', () => {
  const pages = buildPages(parseLrc('[00:20.00]first\n[01:00.00]second').lines);
  assert.equal(screenAt(pages, 2).page, -1);
  assert.equal(screenAt(pages, 2).wait, 18);
  assert.equal(screenAt(pages, 17.5).countIn, 3);
  assert.equal(screenAt(pages, 19.5).countIn, 1);
  assert.equal(screenAt(pages, 20.1).countIn, 0);
  assert.equal(screenAt(pages, 40).page, -1);
  assert.equal(screenAt(pages, 200).over, true);
});
test('word progress', () => {
  const w = { start: 1, end: 2 };
  assert.deepEqual([0, 1.5, 3].map((t) => progress(w, t)), [0, 0.5, 1]);
  assert.equal(progress({ start: 1, end: 1 }, 1.01), 1);
});
test('titles', () => {
  const cases = [
    ['ABBA - Dancing Queen (Official Music Video)', 'AbbaVEVO', 'ABBA', 'Dancing Queen'],
    ['Queen – Bohemian Rhapsody (Official Video Remastered)', 'Queen Official', 'Queen', 'Bohemian Rhapsody'],
    ['Dancing Queen', 'ABBA - Topic', 'ABBA', 'Dancing Queen'],
    ['Mr. Brightside - The Killers | Karaoke Version | KaraFun', 'KaraFun Karaoke', 'Mr. Brightside', 'The Killers'],
    ['Adele - Someone Like You (Karaoke Version)', 'Sing King', 'Adele', 'Someone Like You'],
    ['Someone Like You (In the Style of Adele) [Karaoke Version]', 'Some Karaoke', 'Adele', 'Someone Like You'],
    ['Mark Ronson - Uptown Funk (Official Video) ft. Bruno Mars', 'MarkRonsonVEVO', 'Mark Ronson', 'Uptown Funk'],
    ['Stromae - Alors On Danse (Clip Officiel)', 'Stromae', 'Stromae', 'Alors On Danse'],
    ['Dancing Queen - ABBA', 'ABBA', 'ABBA', 'Dancing Queen'],
    ['a-ha - Take On Me (Official Video) [4K]', 'a-ha', 'a-ha', 'Take On Me'],
    ['Bonnie Tyler - Total Eclipse of the Heart (Turn Around) (Official HD Video)', 'bonnietylerVEVO', 'Bonnie Tyler', 'Total Eclipse of the Heart (Turn Around)'],
    ['Sweet Caroline', '', '', 'Sweet Caroline'],
  ];
  for (const [title, ch, artist, track] of cases) assert.deepEqual(parseTitle(title, ch), { artist, track }, title);
});
test('ranking picks the right song, even with the title backwards', () => {
  const recs = [
    { id: 1, trackName: 'Mr. Brightside (Live)', artistName: 'The Killers', duration: 260, syncedLyrics: 'x' },
    { id: 2, trackName: 'Mr. Brightside', artistName: 'The Killers', duration: 222, syncedLyrics: 'x' },
    { id: 3, trackName: 'Somebody Told Me', artistName: 'The Killers', duration: 222, hasWordSync: true, syncedLyrics: 'x' },
  ];
  assert.equal(rankMatches(recs, { artist: 'The Killers', track: 'Mr Brightside', duration: 228 })[0].rec.id, 2);
  assert.equal(rankMatches(recs, { artist: 'Mr. Brightside', track: 'The Killers' })[0].rec.id, 2);
  assert.equal(similarity('Beyoncé', 'beyonce'), 1);
});
test('YouTube links', () => {
  const id = 'xFrGuyw1V8s';
  for (const u of [`https://www.youtube.com/watch?v=${id}&t=10s`, `https://youtu.be/${id}?si=abc`, `youtube.com/shorts/${id}`, `https://music.youtube.com/watch?v=${id}&list=RD`, `https://m.youtube.com/watch?app=desktop&v=${id}`, ` https://www.youtube.com/live/${id} `]) assert.equal(videoIdFrom(u), id, u);
  for (const u of ['dancing queen', 'hello world', 'https://evil.com/watch?v=xFrGuyw1V8s', 'https://notyoutube.com/watch?v=xFrGuyw1V8s', 'https://youtube.com/@abba', '']) assert.equal(videoIdFrom(u), null, u);
});
test('durations and escaped titles', () => {
  assert.deepEqual(['PT3M51S', 'PT1H2M3S', 'PT45S', 'P0D', null].map(parseDuration), [231, 3723, 45, 0, 0]);
  assert.equal(unescapeHtml('Guns N&#39; Roses &amp; &quot;more&quot;'), 'Guns N\' Roses & "more"');
});
test('clock runs smoothly between reports and follows seeks', () => {
  let n = 0;
  const c = makeClock(() => n);
  c.read(10, true); n = 200;
  assert.ok(Math.abs(c.read(10, true) - 10.2) < 1e-9);
  n = 210;
  assert.ok(c.read(10.15, true) >= 10.2);
  n = 5000;
  assert.ok(c.read(10.15, true) <= 11.15);
  assert.equal(c.read(3, true), 3);
  assert.equal(c.read(3, false), 3);
});
