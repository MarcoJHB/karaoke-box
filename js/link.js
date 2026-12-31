// Phones talk straight to the laptop (WebRTC). PeerJS's free service only introduces them to each other.
// If a network blocks that, both sides fall back to an encrypted relay (relay.js).
import { relay, secrets } from './relay.js?v=mybt05js';

const query = new URLSearchParams(location.search);
const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const testPort = local && Number(query.get('peer'));
const testRelay = local && Number(query.get('relay'));
const direct = !(local && query.get('direct') === '0');
const options = testPort ? { host: location.hostname, port: testPort, path: '/', secure: false, debug: 0, config: { iceServers: [] } } : { debug: 0 };
const RELAYS = testPort ? (testRelay ? [`ws://${location.hostname}:${testRelay}`] : []) : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const PREFIX = 'karaoke-box-';
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const random = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)));
export const newCode = () => random(6).map((x) => LETTERS[x % LETTERS.length]).join('');
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
export const newId = () => random(16).map((x) => x.toString(16).padStart(2, '0')).join('');

// Laptop side. on: { ready, trouble, message(conn, msg), left(conn) }
export function openRoom(code, on) {
  let peer; let closed = false; let retry;
  const conns = new Set();
  const relays = new Set();
  const send = (conn, msg) => { try { if (conn.open) conn.send(msg); } catch { /* the phone will reconnect */ } };
  const gone = (conn) => { if (conns.delete(conn)) on.left(conn); };
  const admit = (conn) => {
    if (conns.size >= 24) { conn.close(); return false; }
    conn.seen = Date.now();
    conn.budget = 40;
    conns.add(conn);
    return true;
  };
  const receive = (conn, msg) => {
    if (!conns.has(conn)) return;
    conn.seen = Date.now();
    // Phones only ever send small, simple messages. Ignore anything else.
    conn.budget -= 1;
    if (conn.budget < 0 || !msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
    if (msg.t === 'ping') { send(conn, { t: 'pong' }); return; }
    on.message(conn, msg);
  };
  const openDirect = () => {
    if (closed) return;
    peer = new window.Peer(PREFIX + code, options);
    peer.on('open', () => on.ready());
    peer.on('connection', (conn) => {
      if (!admit(conn)) return;
      conn.on('data', (msg) => receive(conn, msg));
      conn.on('close', () => gone(conn));
      conn.on('error', () => gone(conn));
    });
    peer.on('disconnected', () => { if (!closed && !peer.destroyed) retry = setTimeout(() => { try { peer.reconnect(); } catch { /* next event retries */ } }, 1500); });
    peer.on('error', (e) => {
      if (closed) return;
      // After a reload the old room name takes a moment to come free.
      if (['unavailable-id', 'network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type) && !peer.open) {
        on.trouble(e.type);
        try { peer.destroy(); } catch { /* already gone */ }
        clearTimeout(retry);
        retry = setTimeout(openDirect, 2500);
      }
    });
  };
  const openRelay = (url, keys) => {
    if (closed) return;
    const byId = new Map();
    const r = relay(url, keys, `${keys.topic}/laptop`, {
      up() { on.ready(); },
      down() { relays.delete(r); for (const c of byId.values()) gone(c); setTimeout(() => openRelay(url, keys), 4000); },
      message({ c, n, m }) {
        if (typeof c !== 'string' || !/^[0-9a-f]{32}$/.test(c) || !Number.isInteger(n)) return;
        let conn = byId.get(c);
        if (!conn) {
          let count = 0;
          conn = { open: true, last: 0, send: (msg) => { count += 1; r.send(`${keys.topic}/${c}`, { n: count, m: msg }); }, close() { conn.open = false; byId.delete(c); } };
          if (byId.size >= 24 || !admit(conn)) return;
          byId.set(c, conn);
        }
        if (n <= conn.last) return; // an old message played back
        conn.last = n;
        receive(conn, m);
      },
    });
    relays.add(r);
  };
  const tick = setInterval(() => {
    for (const c of [...conns]) { c.budget = 40; if (Date.now() - c.seen > 20000) { c.close(); gone(c); } }
  }, 2000);
  openDirect();
  if (RELAYS.length) secrets(code).then((keys) => RELAYS.forEach((url) => openRelay(url, keys))).catch(() => {});
  return { send, close() { closed = true; clearTimeout(retry); clearInterval(tick); for (const c of conns) c.close(); for (const r of relays) r.close(); peer?.destroy(); } };
}

// Phone side. on: { status('joining' | 'joined' | 'lost' | 'missing'), message(msg) }
export function joinRoom(code, hello, on) {
  let closed = false; let line = null; let attempt = 0; let last = 0; let timers = []; let open = [];
  let pinged = 0; let trip = 0;
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const stop = () => { timers.forEach(clearTimeout); timers = []; open.forEach((c) => { try { c.close(); } catch { /* starting over anyway */ } }); open = []; line = null; };
  const again = (why) => { if (closed) return; stop(); attempt += 1; on.status(why); later(connect, 1200); };
  function connect() {
    if (closed) return;
    stop();
    attempt += 1;
    const mine = attempt;
    let missing = false; let relaying = false;
    const use = (ch) => {
      if (mine !== attempt || line) return;
      line = ch;
      last = Date.now();
      timers.forEach(clearTimeout); timers = [];
      open.filter((c) => c !== ch).forEach((c) => c.close());
      open = [ch];
      ch.send(hello());
      on.status('joined');
      pinged = performance.now();
      ch.send({ t: 'ping' });
    };
    const take = (ch, msg) => { if (line !== ch) return; last = Date.now(); if (msg?.t === 'pong') { if (pinged) trip = performance.now() - pinged; pinged = 0; } else if (msg) on.message(msg); };
    const viaRelay = () => {
      if (relaying || mine !== attempt || line) return;
      relaying = true;
      secrets(code).then((keys) => RELAYS.forEach((url) => {
        if (mine !== attempt || line) return;
        const id = newId();
        let sent = 0; let seen = 0; let knock;
        const ch = { send(m) { sent += 1; r.send(`${keys.topic}/laptop`, { c: id, n: sent, m }); }, close() { clearInterval(knock); r.close(); } };
        const r = relay(url, keys, `${keys.topic}/${id}`, {
          up() { ch.send({ t: 'ping' }); knock = setInterval(() => { if (!line) ch.send({ t: 'ping' }); }, 1500); },
          down() { clearInterval(knock); if (line === ch && mine === attempt) again('lost'); },
          message({ n, m }) { if (!Number.isInteger(n) || n <= seen) return; seen = n; if (!line) use(ch); take(ch, m); },
        });
        open.push(ch);
      })).catch(() => {});
    };
    if (direct) {
      const peer = new window.Peer(options);
      const ch = { send(m) { ch.conn.send(m); }, close() { peer.destroy(); } };
      open.push(ch);
      peer.on('open', () => {
        if (mine !== attempt) return;
        const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
        ch.conn = conn;
        conn.on('open', () => use(ch));
        conn.on('data', (m) => take(ch, m));
        conn.on('close', () => { if (line === ch) again('lost'); });
      });
      peer.on('error', (e) => { if (e.type === 'peer-unavailable') missing = true; if (mine === attempt && line !== ch) viaRelay(); });
      later(viaRelay, 3000);
    } else viaRelay();
    later(() => again(missing || !direct ? 'missing' : 'lost'), 14000);
  }
  const beat = setInterval(() => {
    if (closed || !line) return;
    pinged = performance.now();
    try { line.send({ t: 'ping' }); } catch { /* handled below */ }
    if (Date.now() - last > 12000) again('lost');
  }, 4000);
  const wake = () => { if (!document.hidden && line && Date.now() - last > 6000) again('lost'); };
  document.addEventListener('visibilitychange', wake);
  on.status('joining');
  connect();
  return {
    lag: () => Math.round(trip), // there and back, in milliseconds
    send(msg) { if (!line) return false; try { line.send(msg); return true; } catch { return false; } },
    close() { closed = true; stop(); clearInterval(beat); document.removeEventListener('visibilitychange', wake); },
  };
}
