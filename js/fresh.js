// Browsers can keep an old page while loading new code. If the two don't match, fetch both again once.
export const BUILD = 'myc7y4lh';
// Fetch everything again past the browser's own cache, then start over.
async function renew() {
  await Promise.all([location.pathname, 'js/app.js', 'js/play.js', 'js/fresh.js', 'css/app.css', 'css/play.css'].map((f) => fetch(f, { cache: 'reload' }).catch(() => {})));
  location.reload();
  await new Promise(() => {}); // nothing else may run on the mismatched page
}
// A page can stay open for days. When a newer version is out and `idle()` agrees, move to it. Once per version, so it can't go round in circles.
let looking = false;
export async function update(idle, ready) {
  if (looking || (!ready && !idle())) return;
  looking = true;
  try {
    const r = await fetch('js/fresh.js', { cache: 'no-store' });
    const newest = r.ok && (await r.text()).match(/BUILD = '(\w+)'/)?.[1];
    if (newest && newest !== BUILD) {
      const tried = `karaoke-update:${newest}`;
      if (idle() && !sessionStorage.getItem(tried)) { sessionStorage.setItem(tried, '1'); await renew(); }
      ready?.(renew); // busy right now, so let someone choose the moment
    }
  } catch { /* offline, or private mode: stay as we are */ }
  looking = false;
}
if (typeof document !== 'undefined') {
  // Don't run inside someone else's page, where clicks could be tricked.
  if (window.top !== window.self) { document.body?.replaceChildren(); await new Promise(() => {}); }
  const page = document.querySelector('meta[name=build]')?.content;
  if (page !== BUILD) {
    const tried = `karaoke-refresh:${page}:${BUILD}`;
    let again = false;
    try { again = !sessionStorage.getItem(tried); sessionStorage.setItem(tried, '1'); } catch { /* carry on without refreshing */ }
    if (again) await renew();
  }
}
