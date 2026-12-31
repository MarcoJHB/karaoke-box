// Browsers can keep an old page while loading new code. If the two don't match, fetch both again once.
export const BUILD = 'mybrv5ak';
if (typeof document !== 'undefined') {
  // Don't run inside someone else's page, where clicks could be tricked.
  if (window.top !== window.self) { document.body?.replaceChildren(); await new Promise(() => {}); }
  const page = document.querySelector('meta[name=build]')?.content;
  if (page !== BUILD) {
    const tried = `karaoke-refresh:${page}:${BUILD}`;
    let again = false;
    try { again = !sessionStorage.getItem(tried); sessionStorage.setItem(tried, '1'); } catch { /* carry on without refreshing */ }
    if (again) {
      await Promise.all([location.pathname, 'js/app.js', 'js/play.js', 'js/fresh.js', 'css/app.css', 'css/play.css'].map((f) => fetch(f, { cache: 'reload' }).catch(() => {})));
      location.reload();
      await new Promise(() => {}); // nothing else may run on the mismatched page
    }
  }
}
