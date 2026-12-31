// The rules of the buzzer blind test. No DOM and no network, so it can be tested in Node.
import { Game, parts, text } from './game.js?v=myc7y4lh';
import { cleanLook } from './face.js?v=myc7y4lh';
import { awards } from './awards.js?v=myc7y4lh';

export const FIRE = 3; // right answers in a row to catch fire
const blankStats = () => ({
  buzzes: 0, right: 0, both: 0, wrong: 0, blank: 0, late: 0, closest: 99, steals: 0, singers: 0, titles: 0,
  fastest: 99, slowest: 0, total: 0, typing: 0, streak: 0, best: 0, decades: {}, quotes: [],
});

export class Blind extends Game {
  constructor(songs, options = {}) { super(songs, options); this.held = false; this.awards = []; this.shown = 0; this.clear(); }

  clear() { this.buzzer = null; this.locked = new Set(); this.misses = []; this.result = null; this.lead = false; this.order = []; this.fire = ''; }

  join(pid, name, look) {
    const known = !!this.find(pid);
    const p = super.join(pid, name, look);
    if (p && !known) { p.cards = []; p.score = 0; p.wins = 0; p.stats = blankStats(); }
    return p;
  }

  remove(p) {
    super.remove(p);
    this.locked.delete(p.pid);
    this.misses = this.misses.filter((m) => m.p !== p);
    this.order = this.order.filter((o) => o.p !== p);
    this.awards = this.awards.filter((a) => a.p !== p);
    if (this.buzzer === p && this.phase === 'answer') { this.buzzer = null; this.phase = 'listen'; this.order = []; }
  }

  // Best first. On equal points whoever got there first stays ahead, so a swap is always earned.
  ranking() {
    const was = this.places || [];
    const at = (p) => { const i = was.indexOf(p.pid); return i < 0 ? 99 : i; };
    const list = this.players.map((p, i) => [p, i]).sort(([a, i], [b, j]) => (b.score || 0) - (a.score || 0) || at(a) - at(b) || i - j).map(([p]) => p);
    this.places = list.map((p) => p.pid);
    return list;
  }

  start() {
    if (!this.players.length) return false;
    this.players.forEach((p) => { p.score = 0; p.stats = blankStats(); });
    this.round = 0;
    this.held = false;
    this.awards = [];
    this.shown = 0;
    this.deal();
    return true;
  }

  deal() {
    this.clear();
    this.round += 1;
    this.phase = 'listen';
    this.song = this.draw();
    return this.song;
  }

  canBuzz(pid, round) { return this.phase === 'listen' && !this.held && round === this.round && !this.locked.has(pid) && !!this.find(pid); }

  // time: seconds of music heard when they pressed
  buzz(pid, round, time = 0) {
    if (!this.canBuzz(pid, round)) return false;
    this.buzzer = this.find(pid);
    this.phase = 'answer';
    this.order = [{ p: this.buzzer, time }];
    this.buzzer.stats.buzzes += 1;
    return true;
  }

  // Pressed, but someone else was quicker. Only for the record.
  late(pid, round, time) {
    const p = this.find(pid);
    if (!p || this.phase !== 'answer' || round !== this.round || this.locked.has(pid) || this.order.some((o) => o.p === p)) return false;
    this.order.push({ p, time: Math.max(time, this.order[0].time) });
    this.order.sort((a, b) => (a.p === this.buzzer ? -1 : b.p === this.buzzer ? 1 : a.time - b.time));
    p.stats.late += 1;
    p.stats.closest = Math.min(p.stats.closest, Math.max(time, this.order[0].time) - this.order[0].time);
    return true;
  }

  answer(pid, { artist, title, round }, typing = 0) {
    if (this.phase !== 'answer' || this.buzzer?.pid !== pid || round !== this.round) return null;
    const p = this.buzzer;
    const guess = { artist: text(artist, 60), title: text(title, 80) };
    const got = parts(guess, this.song);
    const points = Number(got.title) + Number(got.artist);
    const time = this.order[0]?.time || 0;
    if (points) this.score(p, points, got, { time, typing }); else {
      const s = p.stats;
      const miss = { p, guess, streak: s.streak, time, typing };
      if (guess.title || guess.artist) { s.wrong += 1; s.quotes.push({ guess, song: this.song.title }); } else s.blank += 1;
      this.fire = s.streak >= FIRE ? 'out' : '';
      s.streak = 0;
      this.locked.add(pid);
      this.misses.push(miss);
      this.buzzer = null;
      if (this.players.some((x) => x.on && !this.locked.has(x.pid))) this.phase = 'listen'; else this.giveUp();
    }
    return { points };
  }

  score(p, points, got, { time, typing }) {
    const before = this.ranking()[0];
    const top = before.score;
    p.score += points;
    this.lead = this.ranking()[0] === p && (before !== p || !top);
    const s = p.stats;
    s.right += 1; s.total += time; s.streak += 1;
    s.best = Math.max(s.best, s.streak);
    s.fastest = Math.min(s.fastest, time); s.slowest = Math.max(s.slowest, time); s.typing = Math.max(s.typing, typing);
    if (points === 2) s.both += 1; else if (got.title) s.titles += 1; else s.singers += 1;
    if (this.misses.some((m) => m.p !== p)) s.steals += 1;
    const d = Math.floor(this.song.year / 10) * 10;
    s.decades[d] = (s.decades[d] || 0) + 1;
    this.fire = s.streak === FIRE ? 'new' : s.streak > FIRE ? 'on' : '';
    this.buzzer = p;
    this.result = { points, title: got.title, artist: got.artist };
    this.phase = p.score >= this.goal ? 'won' : 'reveal';
    if (this.phase === 'won') { p.wins = (p.wins || 0) + 1; this.awards = awards(this.players, p, this.rand, 8, undefined, this.recent); }
  }

  giveUp() { this.buzzer = null; this.result = { points: 0, title: false, artist: false }; this.phase = 'reveal'; }

  // The room disagrees with the app: give a missed answer its points after all.
  allow(miss) {
    if (this.phase !== 'reveal' || this.result.points || !this.misses.includes(miss)) return;
    this.misses = this.misses.filter((m) => m !== miss);
    const s = miss.p.stats;
    s.wrong -= 1;
    s.quotes = s.quotes.filter((q) => q.guess !== miss.guess);
    s.streak = miss.streak;
    this.score(miss.p, 2, { title: true, artist: true }, miss);
  }

  // Pausing mid-answer would hand someone thinking time, so that has to wait.
  hold(on) {
    if (on && !['listen', 'reveal'].includes(this.phase)) return false;
    this.held = on;
    return true;
  }

  next() {
    if (!['listen', 'answer', 'reveal', 'sing'].includes(this.phase)) return null;
    this.held = false;
    return this.deal();
  }

  view(pid) {
    const open = ['reveal', 'sing', 'won'].includes(this.phase);
    const me = this.find(pid);
    const s = me?.stats;
    return {
      game: 'blind', phase: this.phase, round: this.round, goal: this.goal, held: this.held, tries: this.misses.length,
      players: this.ranking().map((p) => ({ name: p.name, look: p.look, count: p.score || 0, on: p.on, me: p === me, turn: p === this.buzzer, fire: p.stats.streak >= FIRE })),
      mine: !!me && me === this.buzzer, who: this.buzzer?.name || '', locked: this.locked.has(pid),
      order: this.order.map((o) => ({ name: o.p.name, me: o.p === me, time: o.time })),
      you: s && this.phase !== 'lobby' ? { right: s.right, wrong: s.wrong + s.blank, fastest: s.right ? s.fastest : null, average: s.right ? s.total / s.right : null, streak: s.streak, best: s.best } : null,
      song: open ? { title: this.song.title, artist: this.song.artist, year: this.song.year } : null,
      result: open ? this.result : null,
      more: this.phase === 'won' && this.shown <= this.awards.length,
      awards: this.phase === 'won' ? this.awards.slice(0, this.shown).filter((a) => a.p === me).map(({ title, text: t, emoji }) => ({ title, text: t, emoji })) : [],
    };
  }

  save() { return { players: this.players.map(({ pid, name, look, score, wins, stats }) => ({ pid, name, look, score, wins, stats })), round: this.round, used: [...this.used] }; }

  static restore(songs, s) {
    const g = new Blind(songs, { avoid: s.used });
    g.players = s.players.map((p) => ({ ...p, look: cleanLook(p.look), stats: { ...blankStats(), ...p.stats }, cards: [], on: false }));
    g.round = s.round;
    return g;
  }
}
