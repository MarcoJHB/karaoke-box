// Thin wrapper around YouTube's official embedded player, plus a smooth clock.
let api;
function loadApi() {
  if (api) return api;
  api = new Promise((resolve, reject) => {
    if (window.YT?.Player) { resolve(window.YT); return; }
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { api = null; s.remove(); reject(new Error('Couldn’t reach YouTube. Check your internet connection.')); };
    document.head.append(s);
  });
  return api;
}

// YouTube only reports its time a few times a second. This fills in between reports.
export function makeClock(now = () => performance.now()) {
  let raw = -1; let at = 0; let shown = 0;
  return {
    read(value, playing, rate = 1) {
      const n = now();
      if (value !== raw) { raw = value; at = n; }
      if (!playing) { at = n; shown = raw; return shown; }
      const est = raw + Math.min((n - at) / 1000, 1) * rate;
      // Hold still through tiny backward corrections, follow real seeks at once.
      shown = est < shown && shown - est < 0.25 ? shown : est;
      return shown;
    },
    reset() { raw = -1; shown = 0; },
  };
}

export class Player {
  constructor(mount, on) {
    this.mount = mount; this.on = on; this.clock = makeClock(); this.playing = false; this.volume = 100;
  }

  async ready() {
    if (this.starting) return this.starting;
    this.starting = loadApi().then((YT) => new Promise((resolve) => {
      const el = document.createElement('div');
      this.mount.replaceChildren(el);
      this.p = new YT.Player(el, {
        width: '100%', height: '100%',
        playerVars: { autoplay: 0, controls: 0, disablekb: 1, fs: 0, rel: 0, iv_load_policy: 3, playsinline: 1, origin: location.origin },
        events: {
          onReady: () => resolve(),
          onStateChange: ({ data }) => {
            this.playing = data === 1;
            if (this.playing) this.hideCaptions();
            this.on.state(data);
          },
          onError: ({ data }) => this.on.error(data),
          onApiChange: () => this.hideCaptions(),
          onAutoplayBlocked: () => this.on.blocked(),
        },
      });
    }));
    this.starting.catch(() => { this.starting = null; });
    return this.starting;
  }

  load(id, from = 0) { this.playing = false; this.clock.reset(); if (from) this.p.loadVideoById({ videoId: id, startSeconds: from }); else this.p.loadVideoById(id); this.p.setVolume(this.volume); }
  // YouTube's captions would sit right under the karaoke lyrics.
  hideCaptions() { try { this.p.unloadModule('captions'); } catch { /* not loaded */ } }
  stop() { this.playing = false; this.p?.stopVideo?.(); }
  toggle() { if (this.playing) this.p.pauseVideo(); else this.p.playVideo(); }
  pause() { this.p?.pauseVideo?.(); }
  seek(t) { this.p.seekTo(Math.max(0, t), true); this.clock.reset(); }
  setVolume(v) { this.volume = v; this.p?.unMute?.(); this.p?.setVolume?.(v); }
  setRate(r) { this.p?.setPlaybackRate?.(r); }
  get raw() { return this.p?.getCurrentTime?.() || 0; }
  get duration() { return this.p?.getDuration?.() || 0; }
  get time() { return this.clock.read(this.p?.getCurrentTime?.() || 0, this.playing, this.p?.getPlaybackRate?.() || 1); }
}

export const errorText = (code) => ({
  2: 'That video link isn’t valid.',
  5: 'YouTube couldn’t play this video here.',
  100: 'This video was removed or is private.',
  101: 'The owner doesn’t let this video play outside YouTube.',
  150: 'The owner doesn’t let this video play outside YouTube.',
  153: 'YouTube needs the app to run from a web address, not a file on disk.',
}[code] || 'YouTube couldn’t play this video.');
