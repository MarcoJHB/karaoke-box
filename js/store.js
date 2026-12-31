const KEY = 'karaoke-box:';
export const read = (name, fallback) => {
  try { const v = JSON.parse(localStorage.getItem(KEY + name)); return v ?? fallback; } catch { return fallback; }
};
export const write = (name, value) => {
  try { localStorage.setItem(KEY + name, JSON.stringify(value)); return true; } catch { return false; }
};
