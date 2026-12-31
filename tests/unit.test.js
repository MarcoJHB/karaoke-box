import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLrc, parseLyricsFile, lyricsFromRecord, lyricsFromText, screenAt, progress } from '../js/lyrics.js';
import { parseTitle, rankMatches, similarity } from '../js/match.js';
import { videoIdFrom, parseDuration, unescapeHtml } from '../js/youtube.js';
import { cleanSegments, musicLength, toSong, toVideo, unexplained, trueLengths, couldBe } from '../js/timing.js';
import { plainTitle, tidy, originalsFirst } from '../js/catalog.js';
import { isSameSong } from '../js/findvideo.js';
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
test('every line is on top from its first moment to its last', () => {
  const src = Array.from({ length: 10 }, (_, i) => `[00:${String(10 + i * 3).padStart(2, '0')}.00]line number ${i}`).join('\n');
  const { lines } = parseLrc(`${src}\n[01:20.00]after the solo`);
  lines.forEach((l, i) => { for (const t of [l.start, l.end - 0.01]) assert.equal(screenAt(lines, t).row, i); });
});
test('breaks and count-in', () => {
  const { lines } = parseLrc('[00:20.00]first\n[01:00.00]second');
  assert.equal(screenAt(lines, 2).row, -1);
  assert.equal(screenAt(lines, 2).wait, 18);
  assert.equal(screenAt(lines, 16).row, 0);
  assert.equal(screenAt(lines, 17.5).countIn, 3);
  assert.equal(screenAt(lines, 19.5).countIn, 1);
  assert.equal(screenAt(lines, 20.1).countIn, 0);
  assert.equal(screenAt(lines, 40).row, -1);
  assert.equal(screenAt(lines, 200).over, true);
});
test('video time and song time around intros and skits', () => {
  const seg = cleanSegments([{ from: 50, to: 60, length: 200 }, { from: 0, to: 20, length: 200 }, { from: 15, to: 22, length: 0 }, { from: 5, to: 90, length: 150 }], 200);
  assert.deepEqual(seg, [{ from: 0, to: 22 }, { from: 50, to: 60 }]);
  assert.deepEqual([0, 10, 22, 30, 55, 70].map((v) => toSong(seg, v)), [0, 0, 0, 8, 28, 38]);
  for (const v of [23, 30, 49, 61, 150]) assert.equal(toVideo(seg, toSong(seg, v)), v);
  assert.equal(musicLength(seg, 200), 168);
});
test('knows when it cannot place the intro', () => {
  assert.equal(unexplained([], 160, 149), 11);
  assert.equal(unexplained([], 151, 149), 0);
  assert.equal(unexplained([{ from: 0, to: 11 }], 175, 149), 0);
  assert.equal(unexplained([], 0, 149), 0);
  assert.equal(unexplained([], 203, 246), -43);
  assert.equal(unexplained([], 145, 149), 0);
});
test('search results: clean names, no repeats, no tribute acts', () => {
  assert.equal(plainTitle('Dancing Queen (Remastered 2011)'), 'Dancing Queen');
  assert.equal(plainTitle('Coyote Summer (feat. Hanni El Khatib)'), 'Coyote Summer');
  assert.equal(plainTitle('Mr. Brightside - Single Version'), 'Mr. Brightside');
  assert.equal(plainTitle('Total Eclipse of the Heart (Turn Around)'), 'Total Eclipse of the Heart (Turn Around)');
  assert.equal(tidy([{ artist: 'A', track: 'X', title: 'X' }, { artist: 'a', track: 'x', title: 'x' }, { artist: 'Karaoke Kings', track: 'X', title: 'X' }]).length, 1);
});
test('a found video must be the same song', () => {
  const want = { artist: 'Stromae', track: 'Alors on danse' };
  assert.ok(isSameSong({ title: 'Stromae - Alors on danse (Official Video)', channel: 'StromaeVEVO' }, want));
  assert.ok(isSameSong({ title: 'Alors On Danse', channel: 'Stromae - Topic' }, want));
  assert.ok(!isSameSong({ title: 'Stromae - Papaoutai', channel: 'Stromae' }, want));
  assert.ok(isSameSong({ title: 'a-ha - Take On Me', channel: 'a-ha' }, { artist: 'a-ha', track: 'Take On Me' }));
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
test('originals rank above remixes and live takes', () => {
  const list = ['Alors On Danse (DubDogz Remix)', 'Alors on danse', 'Live and Let Die', 'Live Forever'].map((track) => ({ track }));
  assert.deepEqual(originalsFirst(list, 'alors').map((s) => s.track), ['Alors on danse', 'Live and Let Die', 'Live Forever', 'Alors On Danse (DubDogz Remix)']);
  assert.equal(originalsFirst(list, 'alors on danse remix')[0].track, list[0].track);
});
test('copied timings are traced back to the version they fit', () => {
  const lrc = (first, last) => `[00:${first}.30]a\n[00:28.60]b\n[00:36.40]c\n[0${last}.00]d\n[04:00.00]`;
  const recs = [203, 203, 246, 246, 246, 136].map((duration) => ({ duration, syncedLyrics: lrc(24, '2:00') }));
  assert.deepEqual(trueLengths(recs).map((r) => r.duration), [246, 246, 246, 246, 246, 246]);
  const own = { duration: 203, syncedLyrics: '[00:12.40]a\n[00:16.70]b\n[00:24.50]c' };
  assert.equal(trueLengths([...recs, own]).at(-1).duration, 203);
  assert.equal(trueLengths([{ duration: 99 }])[0].duration, 99);
});
test('offers the lines you could be hearing', () => {
  const lines = [24, 28, 36, 40, 47, 52, 60].map((start) => ({ start }));
  assert.deepEqual(couldBe(lines, 13, -43).map((l) => l.start), [24, 28, 36, 40]);
  assert.deepEqual(couldBe(lines, 42, 10).map((l) => l.start), [28, 36, 40, 47]);
  assert.equal(couldBe(lines, 500, 10).length, 4);
});
test('hostile lyric files are ignored quickly', () => {
  const bomb = `a: &a [x,x,x,x,x,x,x,x,x]\n${'bcdefghi'.split('').map((c, i) => `${c}: &${c} [${Array(9).fill(`*${'abcdefgh'[i]}`)}]`).join('\n')}\nlines:\n- text: *i\n  start_ms: '1'\n`;
  const t = Date.now();
  assert.equal(parseLyricsFile(bomb).lines.length, 0);
  assert.ok(Date.now() - t < 500);
});
