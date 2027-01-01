// The rules of the timeline game. No DOM and no network, so it can be tested in Node.
import { awards, earnedTimeline } from './awards.js?v=mycaldzc';
import { cleanLook } from './face.js?v=mycaldzc';
import { fold } from './match.js?v=mycaldzc';

export const GOAL = 10;
export const MAX_PLAYERS = 12;
export const text = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

// Everyone is given their first card, so that one doesn't count.
export const points = (p) => Math.max(0, p.cards.length - 1);
export const fits = (cards, slot, year) => Number.isInteger(slot) && slot >= 0 && slot <= cards.length
  && (slot === 0 || cards[slot - 1].year <= year) && (slot === cards.length || cards[slot].year >= year);

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
const squash = (s) => fold(s).replace(/\b(the|a|an|and)\b/g, ' ').replace(/ /g, '');
// Forgives typos, accents, missing "the" and the like.
function close(guess, truth) {
  const g = squash(guess);
  const t = squash(truth) || fold(truth);
  if (!g || !t) return false;
  if (g === t) return true;
  if (t.length <= 3) return false;
  return distance(g, t) / Math.max(g.length, t.length) <= 0.25;
}
const titles = (t) => [t, t.replace(/\s*\([^)]*\)\s*/g, ' '), ...(t.match(/\(([^)]{4,})\)/) || []).slice(1)].filter((x) => x.trim());
const artists = (a) => [a, ...a.split(/\s*(?:&|,|\bfeat\.?|\band\b|\bwith\b)\s*/i)].filter((x) => x.trim());
const lastName = (a) => { const w = fold(a).split(' '); return w.length === 2 && w[1].length > 4 ? w[1] : ''; };
const isArtist = (g, song) => artists(song.artist).some((a) => close(g, a) || (!!lastName(a) && fold(g) === lastName(a)));
const isTitle = (g, song) => titles(song.title).some((t) => close(g, t));
// Which parts are right. Either answer may be typed in either box.
export function parts(guess, song) {
  const straight = { title: isTitle(guess.title, song), artist: isArtist(guess.artist, song) };
  const swapped = { title: isTitle(guess.artist, song), artist: isArtist(guess.title, song) };
  return Number(swapped.title) + Number(swapped.artist) > Number(straight.title) + Number(straight.artist) ? swapped : straight;
}
export const named = (guess, song) => { const p = parts(guess, song); return p.title && p.artist; };

const turnStats = () => ({
  right: 0, wrong: 0, streak: 0, best: 0, named: 0, titles: 0, singers: 0, guesses: 0, sung: 0,
  miss: 0, missSong: '', near: 99, nearSong: '', cold: 0, coldest: 0, squeeze: 99, squeezeSong: '', fastest: 999, slowest: 0, total: 0, decades: {}, lost: {}, quotes: [],
});

export class Game {
  constructor(songs, { rand = Math.random, avoid = [], goal = GOAL, recent = [] } = {}) {
    this.artists = new Set();
    this.recent = recent; // awards given in the last few games
    this.songs = songs; this.rand = rand; this.goal = goal;
    this.used = new Set(avoid);
    this.players = []; this.turn = 0; this.round = 0; this.phase = 'lobby'; this.song = null; this.result = null; this.preview = -1;
    this.held = false; this.awards = []; this.shown = 0;
  }

  get current() { return this.players[this.turn]; }
  find(pid) { return this.players.find((p) => p.pid === pid); }

  join(pid, rawName, look) {
    const known = this.find(pid);
    if (known) { known.on = true; if (look || !known.look) known.look = cleanLook(look, this.rand); return known; }
    if (this.players.length >= MAX_PLAYERS || !text(pid, 64)) return null;
    const base = text(rawName, 16) || 'Player';
    let name = base;
    for (let n = 2; this.players.some((p) => fold(p.name) === fold(name)); n += 1) name = `${base} ${n}`;
    const p = { pid, name, look: cleanLook(look, this.rand), cards: [], on: true, wins: 0, stats: turnStats() };
    this.players.push(p);
    if (this.phase !== 'lobby') p.cards = [this.draw()];
    return p;
  }

  // Someone who put their phone away keeps their place. Before a game starts, only for a few minutes.
  prune(now, limit = 180000) {
    const gone = this.players.filter((p) => { if (p.on) p.away = 0; else p.away ||= now; return !p.on && now - p.away > limit; });
    if (this.phase === 'lobby') gone.forEach((p) => this.remove(p));
    return this.phase === 'lobby' && gone.length > 0;
  }

  remove(p) {
    this.awards = this.awards.filter((a) => a.p !== p);
    const i = this.players.indexOf(p);
    if (i < 0) return;
    this.players.splice(i, 1);
    if (i < this.turn) this.turn -= 1;
    if (this.turn >= this.players.length) this.turn = 0;
  }

  fill(songs, avoid) { this.songs = songs; this.used = new Set(avoid); }

  // Every decade is as likely as the next, and years the player already has come up less.
  draw(cards = []) {
    let pool = this.songs.filter((s) => !this.used.has(s.id));
    // Nearly everything has been heard: let the ones from longest ago back in, a few at a time.
    while (pool.length < 10 && this.used.size) {
      const held = new Set(this.players.flatMap((p) => p.cards.map((c) => c.id)));
      const back = [...this.used].filter((id) => !held.has(id)).slice(0, 20);
      if (!back.length) break;
      back.forEach((id) => this.used.delete(id));
      pool = this.songs.filter((s) => !this.used.has(s.id));
    }
    const fresh = pool.filter((s) => !cards.some((c) => c.year === s.year));
    if (fresh.length) pool = fresh;
    const decades = [...new Set(pool.map((s) => Math.floor(s.year / 10)))];
    const d = decades[Math.floor(this.rand() * decades.length)];
    pool = pool.filter((s) => Math.floor(s.year / 10) === d);
    // Someone new before someone we've already heard tonight.
    const other = pool.filter((s) => !this.artists.has(s.artist));
    if (other.length) pool = other;
    const song = pool[Math.floor(this.rand() * pool.length)];
    this.artists.add(song.artist);
    this.used.add(song.id);
    return song;
  }

  start() {
    if (!this.players.length) return false;
    this.players.forEach((p) => { p.cards = [this.draw()]; p.stats = turnStats(); });
    this.held = false;
    this.awards = [];
    this.shown = 0;
    this.turn = Math.floor(this.rand() * this.players.length);
    this.round = 0;
    this.deal();
    return true;
  }

  deal() {
    this.round += 1;
    this.phase = 'listen';
    this.result = null;
    this.preview = -1;
    this.song = this.draw(this.current.cards);
    return this.song;
  }

  answer(pid, { slot, artist, title, round }, seconds = 0) {
    const p = this.current;
    if (this.phase !== 'listen' || this.held || p?.pid !== pid || round !== this.round) return null;
    if (!Number.isInteger(slot) || slot < 0 || slot > p.cards.length) return null;
    const guess = { artist: text(artist, 60), title: text(title, 80) };
    const ok = fits(p.cards, slot, this.song.year);
    this.record(p, slot, guess, ok, seconds);
    if (ok) p.cards.splice(slot, 0, this.song);
    this.result = { ok, slot, guess, named: named(guess, this.song), won: points(p) >= this.goal };
    this.phase = this.result.won ? 'won' : 'reveal';
    if (this.result.won) { p.wins = (p.wins || 0) + 1; this.awards = awards(this.players, p, this.rand, 8, earnedTimeline, this.recent); }
    return this.result;
  }

  record(p, slot, guess, ok, seconds) {
    const s = p.stats;
    const { year, title } = this.song;
    const older = p.cards[slot - 1]?.year;
    const newer = p.cards[slot]?.year;
    const d = Math.floor(year / 10) * 10;
    if (ok) {
      s.right += 1; s.cold = 0; s.streak += 1; s.best = Math.max(s.best, s.streak);
      s.fastest = Math.min(s.fastest, seconds);
      s.decades[d] = (s.decades[d] || 0) + 1;
      if (older && newer && newer - older < s.squeeze) { s.squeeze = newer - older; s.squeezeSong = title; }
    } else {
      s.wrong += 1; s.streak = 0; s.cold += 1; s.coldest = Math.max(s.coldest, s.cold);
      s.lost[d] = (s.lost[d] || 0) + 1;
      const off = older > year ? older - year : year - newer;
      if (off < s.near) { s.near = off; s.nearSong = title; }
      if (off > s.miss) { s.miss = off; s.missSong = title; }
    }
    s.slowest = Math.max(s.slowest, seconds);
    s.total += seconds;
    if (!guess.title && !guess.artist) return;
    const got = parts(guess, this.song);
    s.guesses += 1;
    if (got.title && got.artist) s.named += 1; else if (got.title) s.titles += 1; else if (got.artist) s.singers += 1;
    else s.quotes.push({ guess, song: title });
  }

  allow() {
    if (!this.result || this.result.named) return;
    this.result.named = true;
    const s = this.current.stats;
    s.named += 1;
    s.quotes = s.quotes.filter((q) => q.guess !== this.result.guess);
  }

  hold(on) {
    if (on && !['listen', 'reveal'].includes(this.phase)) return false;
    this.held = on;
    return true;
  }

  next() {
    if (this.phase === 'lobby' || this.phase === 'won' || !this.players.length) return null;
    this.turn = (this.turn + 1) % this.players.length;
    this.held = false;
    return this.deal();
  }

  // What one phone is allowed to know. The song stays secret until the answer is in.
  view(pid) {
    const me = this.find(pid);
    const open = this.phase !== 'listen' && this.phase !== 'lobby';
    const card = ({ title, artist, year }) => ({ title, artist, year });
    return {
      phase: this.phase, round: this.round, goal: this.goal, held: this.held,
      more: this.phase === 'won' && this.shown <= this.awards.length,
      awards: this.phase === 'won' ? this.awards.slice(0, this.shown).filter((a) => a.p === me).map(({ title, text: t, emoji }) => ({ title, text: t, emoji })) : [],
      players: this.players.map((p) => ({ name: p.name, look: p.look, count: points(p), on: p.on, me: p === me, turn: this.phase !== 'lobby' && p === this.current })),
      mine: !!me && this.phase !== 'lobby' && me === this.current, who: this.current?.name || '', cards: (me?.cards || []).map(card),
      song: open && this.song ? card(this.song) : null,
      result: open && this.result ? { ok: this.result.ok, named: this.result.named, won: this.result.won } : null,
    };
  }

  save() {
    return { players: this.players, turn: this.turn, round: this.round, phase: this.phase, used: [...this.used], goal: this.goal };
  }

  static restore(songs, s) {
    const g = new Game(songs, { avoid: s.used, goal: s.goal });
    g.players = s.players.map((p) => ({ ...p, look: cleanLook(p.look), stats: { ...turnStats(), ...p.stats }, on: false, away: 0 }));
    g.turn = Math.min(s.turn, g.players.length - 1);
    g.round = s.round;
    g.phase = s.phase;
    return g;
  }
}
