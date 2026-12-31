// Backup route between phone and laptop for networks that block direct links.
// A tiny MQTT client over a normal secure web connection. Everything is encrypted with a key made
// from the game code, so the public relay only sees scrambled messages on an unguessable topic.
const enc = new TextEncoder();
const dec = new TextDecoder();
const str = (s) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };

export async function secrets(code) {
  const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('karaoke-box'), iterations: 200000 }, base, 512));
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { key, topic: `kbx/${Array.from(bits.slice(32, 48), (x) => x.toString(16).padStart(2, '0')).join('')}` };
}
async function seal(key, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value))));
  const out = new Uint8Array(12 + body.length);
  out.set(iv); out.set(body, 12);
  return out;
}
async function unseal(key, bytes) {
  try { return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12)))); } catch { return null; }
}

// on: { up, down, message(value) }. Listens on `listen`, sends to whatever topic is given.
export function relay(url, { key }, listen, on) {
  let ws; let up = false; let closed = false; let buffer = new Uint8Array(0); let line = Promise.resolve();
  const packet = (head, body) => {
    const size = [];
    let n = body.length;
    do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; size.push(b); } while (n);
    const out = new Uint8Array(1 + size.length + body.length);
    out[0] = head; out.set(size, 1); out.set(body, 1 + size.length);
    if (ws.readyState === 1) ws.send(out);
  };
  const down = () => { if (closed) return; closed = true; clearInterval(beat); clearTimeout(limit); try { ws.close(); } catch { /* already closed */ } on.down(); };
  // A line can die without anyone being told, after a Wi-Fi hiccup for example. No reply since the last check means it's dead.
  let asked = 0; let heard = 0;
  const beat = setInterval(() => { if (!up) return; if (asked && heard < asked) { down(); return; } asked = performance.now(); packet(0xc0, []); }, 10000);
  const limit = setTimeout(() => { if (!up) down(); }, 9000);
  try { ws = new WebSocket(url, 'mqtt'); } catch { setTimeout(down); return { send() {}, close() {} }; }
  ws.binaryType = 'arraybuffer';
  ws.onopen = () => packet(0x10, [...str('MQTT'), 4, 2, 0, 45, ...str(`kbx${Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => x.toString(16)).join('')}`)]);
  ws.onclose = down;
  ws.onerror = down;
  const handle = (type, body) => {
    if (type === 2) { if (body[1] !== 0) { down(); return; } packet(0x82, [0, 1, ...str(listen), 0]); }
    else if (type === 9) { up = true; clearTimeout(limit); on.up(); }
    else if (type === 3) {
      const skip = 2 + (body[0] << 8) + body[1];
      const data = body.slice(skip);
      if (data.length > 28 && data.length < 60000) line = line.then(async () => { const v = await unseal(key, data); if (v && !closed) on.message(v); });
    }
  };
  ws.onmessage = (e) => {
    heard = performance.now();
    const more = new Uint8Array(e.data);
    const all = new Uint8Array(buffer.length + more.length);
    all.set(buffer); all.set(more, buffer.length);
    buffer = all;
    while (buffer.length >= 2) {
      let size = 0; let i = 1; let b; let shift = 1;
      do { if (i >= buffer.length) return; b = buffer[i]; size += (b & 127) * shift; shift *= 128; i += 1; } while (b & 128 && i < 5);
      if (buffer.length < i + size) return;
      const type = buffer[0] >> 4;
      const body = buffer.slice(i, i + size);
      buffer = buffer.slice(i + size);
      handle(type, body);
    }
  };
  let out = Promise.resolve();
  return {
    send(topic, value) { out = out.then(async () => { const data = await seal(key, value); if (up && !closed) packet(0x30, [...str(topic), ...data]); }).catch(() => {}); },
    close() { closed = true; clearInterval(beat); clearTimeout(limit); setTimeout(() => { try { ws.close(); } catch { /* already closed */ } }, 150); },
  };
}
