// The rules of the buzzer blind test. No DOM and no network, so it can be tested in Node.
import { Game, parts, text } from './game.js?v=mybu2tbv';

export class Blind extends Game {
  constructor(songs, options = {}) { super(songs, options); this.clear(); }

  clear() { this.buzzer = null; this.locked = new Set(); this.misses = []; this.result = null; this.lead = false; }

  join(pid, name) {
    const known = !!this.find(pid);
    const p = super.join(pid, name);
    if (p && !known) { p.cards = []; p.score = 0; }
    return p;
  }

  remove(p) {
    super.remove(p);
    this.locked.delete(p.pid);
    this.misses = this.misses.filter((m) => m.p !== p);
    if (this.buzzer === p && this.phase === 'answer') { this.buzzer = null; this.phase = 'listen'; }
  }

  // Best first. On equal points whoever got there first stays ahead, so a swap is always earned.
  ranking() {
    const was = this.order || [];
    const at = (p) => { const i = was.indexOf(p.pid); return i < 0 ? 99 : i; };
    const list = this.players.map((p, i) => [p, i]).sort(([a, i], [b, j]) => (b.score || 0) - (a.score || 0) || at(a) - at(b) || i - j).map(([p]) => p);
    this.order = list.map((p) => p.pid);
    return list;
  }

  start() {
    if (!this.players.length) return false;
    this.players.forEach((p) => { p.score = 0; });
    this.round = 0;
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

  canBuzz(pid, round) { return this.phase === 'listen' && round === this.round && !this.locked.has(pid) && !!this.find(pid); }

  buzz(pid, round) {
    if (!this.canBuzz(pid, round)) return false;
    this.buzzer = this.find(pid);
    this.phase = 'answer';
    return true;
  }

  answer(pid, { artist, title, round }) {
    if (this.phase !== 'answer' || this.buzzer?.pid !== pid || round !== this.round) return null;
    const p = this.buzzer;
    const guess = { artist: text(artist, 60), title: text(title, 80) };
    const got = parts(guess, this.song);
    const points = Number(got.title) + Number(got.artist);
    if (points) this.score(p, points, got); else {
      this.locked.add(pid);
      this.misses.push({ p, guess });
      this.buzzer = null;
      if (this.players.some((x) => x.on && !this.locked.has(x.pid))) this.phase = 'listen'; else this.giveUp();
    }
    return { points };
  }

  score(p, points, got) {
    const before = this.ranking()[0];
    const top = before.score;
    p.score += points;
    this.lead = this.ranking()[0] === p && (before !== p || !top);
    this.buzzer = p;
    this.result = { points, title: got.title, artist: got.artist };
    this.phase = p.score >= this.goal ? 'won' : 'reveal';
  }

  giveUp() { this.buzzer = null; this.result = { points: 0, title: false, artist: false }; this.phase = 'reveal'; }

  // The room disagrees with the app: give a missed answer its points after all.
  allow(miss) {
    if (this.phase !== 'reveal' || this.result.points || !this.misses.includes(miss)) return;
    this.misses = this.misses.filter((m) => m !== miss);
    this.score(miss.p, 2, { title: true, artist: true });
  }

  next() { return this.phase === 'reveal' || this.phase === 'sing' || this.phase === 'listen' || this.phase === 'answer' ? this.deal() : null; }

  view(pid) {
    const open = ['reveal', 'sing', 'won'].includes(this.phase);
    const me = this.find(pid);
    return {
      game: 'blind', phase: this.phase, round: this.round, goal: this.goal,
      players: this.ranking().map((p) => ({ name: p.name, count: p.score || 0, on: p.on, me: p === me, turn: p === this.buzzer })),
      mine: !!me && me === this.buzzer, who: this.buzzer?.name || '', locked: this.locked.has(pid),
      song: open ? { title: this.song.title, artist: this.song.artist, year: this.song.year } : null,
      result: open ? this.result : null,
    };
  }

  save() { return { players: this.players.map(({ pid, name, score }) => ({ pid, name, score })), round: this.round, used: [...this.used] }; }

  static restore(songs, s) {
    const g = new Blind(songs, { avoid: s.used });
    g.players = s.players.map((p) => ({ ...p, cards: [], on: false }));
    g.round = s.round;
    return g;
  }
}
