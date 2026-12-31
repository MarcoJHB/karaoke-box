// Little cartoon faces for players. A look is { e, m, x, c }: eyes, mouth, extra and colour.
export const COLORS = ['#1fdf64', '#45b0ec', '#ec6bb4', '#f2a541', '#9d8bff', '#f0693c', '#2cc4b1', '#e8d44d', '#ff8fa3', '#7ee0ff', '#c5f06b', '#d3a4ff'];
const K = '#111';
const line = (d, w = 5) => ['path', { d, fill: 'none', stroke: K, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }];
const shape = (d, fill = K) => ['path', { d, fill, stroke: 'none' }];
const dot = (cx, cy, r, fill = K) => ['circle', { cx, cy, r, fill, stroke: 'none' }];

const EYES = [
  [dot(35, 45, 6), dot(65, 45, 6)],
  [line('M27 47q8-11 16 0'), line('M57 47q8-11 16 0')],
  [dot(35, 45, 6), line('M57 46h16')],
  [dot(35, 44, 12, '#fff'), dot(65, 44, 12, '#fff'), dot(37, 46, 5.5), dot(63, 46, 5.5)],
  [dot(35, 44, 12, '#fff'), dot(65, 44, 12, '#fff'), shape('M22 43a13 13 0 0 1 26 0zM52 43a13 13 0 0 1 26 0z', 'rgb(0 0 0/.35)'), dot(35, 48, 4.5), dot(65, 48, 4.5)],
  [line('M28 38l14 7-14 7'), line('M72 38l-14 7 14 7')],
  [shape('M35 54l-10-10a6 6 0 0 1 10-7 6 6 0 0 1 10 7zM65 54l-10-10a6 6 0 0 1 10-7 6 6 0 0 1 10 7z', '#d8123c')],
  [dot(33, 44, 13, '#fff'), dot(66, 45, 8, '#fff'), dot(30, 42, 5), dot(68, 47, 3.5)],
];
const MOUTHS = [
  [line('M35 66q15 13 30 0')],
  [shape('M31 62h38a19 19 0 0 1-38 0z'), shape('M35 62h30v6H35z', '#fff')],
  [shape('M50 60a8 10 0 1 0 .01 0z')],
  [line('M34 65q16 9 32 0'), shape('M47 69h15v7a7.5 7.5 0 0 1-15 0z', '#f0476a')],
  [line('M36 70q16 2 28-8')],
  [line('M35 63q7.500 9 15 0 7.500 9 15 0')],
  [['rect', { x: 32, y: 61, width: 36, height: 14, rx: 6, fill: '#fff', stroke: K, 'stroke-width': 4 }], line('M44 62v12M56 62v12M33 68h34', 2.5)],
  [line('M36 72q14-11 28 0')],
];
const EXTRAS = [
  [],
  [['circle', { cx: 34, cy: 45, r: 15, fill: 'none', stroke: K, 'stroke-width': 4 }], ['circle', { cx: 66, cy: 45, r: 15, fill: 'none', stroke: K, 'stroke-width': 4 }], line('M49 44h2', 4)],
  [shape('M16 36h68l-4 14a12 12 0 0 1-12 8h-4a12 12 0 0 1-11-9l-1-5h-4l-1 5a12 12 0 0 1-11 9h-4a12 12 0 0 1-12-8z')],
  [shape('M50-6l19 32q-19-8-38 0z', '#e4335a'), shape('M44 4l12 4-3-7zM38 15l23 6 3 5-29-6z', '#fff'), dot(50, -5, 6, '#ffd23f')],
  [shape('M50 57q-9-9-18-3-6 4-10 1 4 11 15 10 9-1 13-6 4 5 13 6 11 1 15-10-4 3-10-1-9-6-18 3z')],
  [line('M12 48a38 40 0 0 1 76 0', 6), ['rect', { x: 3, y: 42, width: 15, height: 26, rx: 7, fill: K, stroke: 'none' }], ['rect', { x: 82, y: 42, width: 15, height: 26, rx: 7, fill: K, stroke: 'none' }]],
  [shape('M50 14L30 4v22zM50 14l20-10v22z', '#e4335a'), dot(50, 14, 6, '#a81c3f')],
  [dot(22, 60, 7, 'rgb(255 60 90/.5)'), dot(78, 60, 7, 'rgb(255 60 90/.5)')],
  [shape('M20 26q30-34 60 0l4 6H16z', '#3557d6'), shape('M62 27h32q2 7-8 7H60z', '#24409f')],
];
const SIZES = { e: EYES.length, m: MOUTHS.length, x: EXTRAS.length, c: COLORS.length };

export const randomLook = (rand = Math.random) => Object.fromEntries(Object.entries(SIZES).map(([k, n]) => [k, Math.floor(rand() * n)]));
// Looks arrive from phones, so only accept plain numbers in range.
export const cleanLook = (v, rand) => (v && Object.entries(SIZES).every(([k, n]) => Number.isInteger(v[k]) && v[k] >= 0 && v[k] < n) ? { e: v.e, m: v.m, x: v.x, c: v.c } : randomLook(rand));
export const colorOf = (p) => COLORS[p.look?.c ?? 0];

const NS = 'http://www.w3.org/2000/svg';
export function face(look) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-2 -12 104 114');
  svg.setAttribute('class', 'face');
  svg.setAttribute('aria-hidden', 'true');
  const l = cleanLook(look, () => 0); // never random here, or it would change with every redraw
  for (const [tag, props] of [dot(50, 52, 46, COLORS[l.c]), ...EYES[l.e], ...MOUTHS[l.m], ...EXTRAS[l.x]]) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(props)) el.setAttribute(k, v);
    svg.append(el);
  }
  return svg;
}
