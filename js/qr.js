import qrcode from '../vendor/qrcode.mjs?v=mybrv5ak';

export const joinUrl = (code) => {
  const u = new URL('play.html', location.href);
  u.search = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? location.search : '';
  u.hash = code;
  return u.href;
};

export function qr(text) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `-3 -3 ${n + 6} ${n + 6}`);
  svg.setAttribute('class', 'qr');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'QR code to join the game');
  svg.setAttribute('shape-rendering', 'crispEdges');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d);
  svg.append(p);
  return svg;
}
