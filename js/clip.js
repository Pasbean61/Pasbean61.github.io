// Films inside the page: the drive, and MultiSight being opened. Each exists in three codings; the browser gets the smallest it can play.
const BASE = 'assets/film/', probe = document.createElement('video'), can = (c) => probe.canPlayType(`video/mp4; codecs="${c}"`) === 'probably';
let coding = can('hvc1.1.6.L150.B0') ? 'hevc' : can('av01.0.12M.08') ? 'av1' : 'h264';
const src = (n) => `${BASE}${n}.${coding}.mp4`;

/** A film behind the words, faded and enlarged by the scroll. It plays by itself while it can be seen. */
export class Clip {
  constructor(el, name, from = 0) {
    addEventListener('click', () => { if (this.held) { this.held = false; if (this.a > 0) this.play(); } });
    this.el = el; this.name = name; this.from = from; this.a = 0; el.muted = true; el.loop = !from;
    if (from) el.addEventListener('ended', () => { el.currentTime = from; this.play(); });
    el.addEventListener('error', () => { if (el.src && coding !== 'h264') { coding = 'h264'; this.stream(); if (this.a > 0) this.play(); } });
  }
  shape(k) { if (this.k === k) return; this.k = k; this.stop?.abort(); this.asked = this.full = false; this.el.removeAttribute('src'); this.el.poster = `${BASE}${this.name}-${k}.webp`; if (this.a > 0) { this.stream(); this.play(); } }
  /** Fetch it whole, ahead of time, so that it starts at once and never waits. */
  async load(first) {
    if (this.asked) return; this.asked = true; const c = this.stop = new AbortController(); await first; if (c.signal.aborted || this.el.src) return;
    try { const b = await (await fetch(src(`${this.name}-${this.k}`), { signal: c.signal })).blob(); if (c.signal.aborted) return; this.el.src = URL.createObjectURL(b.type ? b : new Blob([b], { type: 'video/mp4' })); this.el.load(); this.full = true; } catch (e) { if (!c.signal.aborted) this.asked = false; }
  }
  /** Not here yet when it is needed: play it as it comes in. */
  stream() { this.stop?.abort(); this.asked = true; this.el.src = src(`${this.name}-${this.k}`); }
  /** An iPhone that is saving power plays no film until it is touched. Until then the scroll turns the pictures (see show). */
  play() { const p = this.el.play(); if (p) p.then(() => { this.held = false; }, (e) => { if (e.name !== 'NotAllowedError' || this.held) return; this.held = true; this.el.preload = 'auto'; if (this.el.readyState < 1) this.el.load(); }); }
  pause() { if (!this.el.paused) this.el.pause(); }
  /** Only this stretch of it will do now; from anywhere else it goes to the given moment. */
  within(a, b, to) { const el = this.el; if (!this.held && this.a > 0 && el.readyState > 1 && !el.seeking && (el.currentTime < a || el.currentTime > b)) el.currentTime = to; }
  /** a: how much of it shows, z: how large, fresh: whether it begins at its beginning, u: how far you are through the part that shows it. */
  show(a, z, fresh, u = 0) {
    const el = this.el; if (a < .004) { if (this.a > 0) { this.a = 0; el.style.visibility = 'hidden'; this.pause(); } return; }
    if (this.a === 0) { el.style.visibility = 'visible'; if (!el.src) this.stream(); try { el.currentTime = fresh ? 0 : this.from; } catch {} this.play(); } else if (this.held) { const t = Math.min(.999, Math.max(0, u)) * (el.duration || 0); if (t && !el.seeking && Math.abs(el.currentTime - t) > .03) el.currentTime = t; } else if (el.paused && !el.ended && !document.hidden) this.play();
    const o = a.toFixed(3), t = `scale(${z.toFixed(4)})`; if (this.o !== o) el.style.opacity = this.o = o; if (this.t !== t) el.style.transform = this.t = t; this.a = a;
  }
}

/** The films among the works: fetched when they come near, playing only while they are in sight. */
export function gallery(calm) {
  const file = (v) => src(v.dataset.film + (innerWidth < 821 ? '-s' : '')), play = (v) => { if (!calm) v.play().catch((e) => { if (e.name === 'NotAllowedError') v.controls = true; }); };      // saving power: it waits for a finger
  const io = new IntersectionObserver((es) => { for (const { target: v, isIntersecting: seen } of es) { if (!seen) { v.pause(); continue; } if (!v.src) { v.src = file(v); v.onerror = () => { v.onerror = null; coding = 'h264'; v.src = file(v); play(v); }; } play(v); } }, { rootMargin: '12% 0px' });
  for (const v of document.querySelectorAll('video[data-film]')) { v.muted = true; if (calm) v.controls = true; io.observe(v); }
}
