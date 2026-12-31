// Phones talk straight to the laptop (WebRTC). PeerJS's free service only introduces them to each other.
const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const testPort = local && Number(new URLSearchParams(location.search).get('peer'));
const options = testPort ? { host: location.hostname, port: testPort, path: '/', secure: false, debug: 0, config: { iceServers: [] } } : { debug: 0 };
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
  const open = () => {
    if (closed) return;
    peer = new window.Peer(PREFIX + code, options);
    peer.on('open', () => on.ready());
    peer.on('connection', (conn) => {
      if (conns.size >= 24) { conn.close(); return; }
      conns.add(conn);
      conn.seen = Date.now();
      let budget = 40;
      const refill = setInterval(() => { budget = 40; }, 2000);
      conn.on('data', (msg) => {
        conn.seen = Date.now();
        // Phones only ever send small, simple messages. Ignore anything else.
        budget -= 1;
        if (budget < 0 || !msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
        if (msg.t === 'ping') { send(conn, { t: 'pong' }); return; }
        on.message(conn, msg);
      });
      const gone = () => { clearInterval(refill); if (conns.delete(conn)) on.left(conn); };
      conn.on('close', gone);
      conn.on('error', gone);
    });
    peer.on('disconnected', () => { if (!closed && !peer.destroyed) retry = setTimeout(() => { try { peer.reconnect(); } catch { /* next event retries */ } }, 1500); });
    peer.on('error', (e) => {
      if (closed) return;
      // After a reload the old room name takes a moment to come free.
      if (['unavailable-id', 'network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type) && !peer.open) {
        on.trouble(e.type);
        try { peer.destroy(); } catch { /* already gone */ }
        clearTimeout(retry);
        retry = setTimeout(open, 2500);
      }
    });
  };
  const send = (conn, msg) => { try { if (conn.open) conn.send(msg); } catch { /* the phone will reconnect */ } };
  const sweep = setInterval(() => { for (const c of conns) if (Date.now() - c.seen > 20000) { c.close(); if (conns.delete(c)) on.left(c); } }, 4000);
  open();
  return { send, close() { closed = true; clearTimeout(retry); clearInterval(sweep); for (const c of conns) c.close(); peer?.destroy(); } };
}

// Phone side. on: { status('joining' | 'joined' | 'lost' | 'missing'), message(msg) }
export function joinRoom(code, hello, on) {
  let peer; let conn; let closed = false; let last = 0; let timer; let started = 0;
  const connect = () => {
    if (closed) return;
    started = Date.now();
    last = 0;
    try { peer?.destroy(); } catch { /* starting over anyway */ }
    peer = new window.Peer(options);
    const mine = peer;
    peer.on('open', () => {
      if (mine !== peer) return;
      conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      conn.on('open', () => { last = Date.now(); conn.send(hello()); on.status('joined'); });
      conn.on('data', (msg) => { last = Date.now(); if (msg && msg.t !== 'pong') on.message(msg); });
      conn.on('close', () => { if (mine === peer) again('lost'); });
    });
    peer.on('error', (e) => { if (mine === peer) again(e.type === 'peer-unavailable' ? 'missing' : 'lost'); });
  };
  const again = (why) => { if (closed) return; on.status(why); clearTimeout(timer); timer = setTimeout(connect, why === 'missing' ? 3000 : 1200); };
  const beat = setInterval(() => {
    if (closed) return;
    if (conn?.open) { try { conn.send({ t: 'ping' }); } catch { /* handled below */ } }
    if (last && Date.now() - last > 12000) { last = 0; again('lost'); } else if (!last && Date.now() - started > 15000) again('lost');
  }, 4000);
  const wake = () => { if (!document.hidden && (!conn?.open || Date.now() - last > 6000)) again('lost'); };
  document.addEventListener('visibilitychange', wake);
  on.status('joining');
  connect();
  return {
    send(msg) { if (!conn?.open) return false; try { conn.send(msg); return true; } catch { return false; } },
    close() { closed = true; clearTimeout(timer); clearInterval(beat); document.removeEventListener('visibilitychange', wake); peer?.destroy(); },
  };
}
