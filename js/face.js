// Pictures for players. A look is { s, n, c }: style, number and colour. The images live in avatars/.
export const COLORS = ['#1fdf64', '#45b0ec', '#ec6bb4', '#f2a541', '#9d8bff', '#f0693c', '#2cc4b1', '#e8d44d', '#ff8fa3', '#7ee0ff', '#c5f06b', '#d3a4ff'];
export const STYLES = [['bears', 'Bears'], ['cats', 'Cats'], ['dogs', 'Dogs'], ['critters', 'Critters'], ['pixel-art', 'Pixel people'], ['pixelbot', 'Robots'], ['open-peeps', 'Drawn people']];
const EACH = 24;
// The picture on each style's button, and the one you get by tapping it.
export const sample = (s) => (s === 3 ? 6 : 1);
const SIZES = { s: STYLES.length, n: EACH, c: COLORS.length };

export const randomLook = (rand = Math.random) => Object.fromEntries(Object.entries(SIZES).map(([k, n]) => [k, Math.floor(rand() * n)]));
// A different picture in the same style and colour.
export const another = (look, rand = Math.random) => ({ ...look, n: (look.n + 1 + Math.floor(rand() * (EACH - 1))) % EACH });
// Looks arrive from phones, so only accept plain numbers in range. The older cartoon faces turn into a picture, always the same one.
export function cleanLook(v, rand) {
  const ok = (x, n) => Number.isInteger(x) && x >= 0 && x < n;
  if (v && Object.entries(SIZES).every(([k, n]) => ok(v[k], n))) return { s: v.s, n: v.n, c: v.c };
  if (v && ok(v.e, 8) && ok(v.m, 8) && ok(v.x, 9) && ok(v.c, SIZES.c)) return { s: v.x % SIZES.s, n: (v.e * 8 + v.m) % EACH, c: v.c };
  return randomLook(rand);
}
export const colorOf = (p) => COLORS[cleanLook(p.look, () => 0).c];

export function face(look) {
  const l = cleanLook(look, () => 0); // never random here, or it would change with every redraw
  const img = document.createElement('img');
  img.className = 'face';
  img.alt = '';
  img.decoding = 'sync'; // no blink when the screen is redrawn
  img.draggable = false;
  img.style.borderColor = COLORS[l.c];
  img.style.background = COLORS[l.c];
  img.src = `avatars/${STYLES[l.s][0]}/${l.n}.svg`;
  return img;
}
