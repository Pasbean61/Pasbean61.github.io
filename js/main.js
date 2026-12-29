// Zhance Xu's page. Scrolling moves one number, T, along a timeline; everything on screen is a function of T.
import { Stage, CATS, STOPS, FAR, focalFor, pose, rise } from './stage.js';
import { NeuronView } from './neuron.js';
import { Music } from './music.js';
import { Clip, gallery } from './clip.js';
import { tr, language, onLanguage, ready as languageReady } from './lang.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement, BASE = 'assets/';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const smooth = (a, b, x) => ease((x - a) / (b - a));
const logLerp = (a, b, t) => Math.exp(lerp(Math.log(a), Math.log(b), t));
const mix2 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const EARTH_R = 6.371e6, SPACE = (FAR - 1) * EARTH_R, REST = 1000, ROOFS = 352, MAN = 1.7075 * 1.05;

/* ---------- timeline, in screen heights ---------- */
const PARTS = [['hero', .9], ['orbit', 1.6], ['toCity', 2.7], ['city', 2.1], ['toDrive', 1.5], ['drive', 2.6], ['toBody', 1.3], ['body', 2.9], ['toScreen', 1.3], ['screen', 2.3], ['toLine', 1], ['line', 2], ['toNeuron', 1.1], ['neuron', 1.2]];
const at = {}; let LEN = 0;
for (const [k, n] of PARTS) { at[k] = [LEN, LEN + n]; LEN += n; }
const within = (k, T) => clamp((T - at[k][0]) / (at[k][1] - at[k][0]));
const on = (T, a, b, c, d) => smooth(a, b, T) * (1 - smooth(c, d, T));
const mid = (k, f) => at[k][0] + (at[k][1] - at[k][0]) * f;

const ASK = '“Start a podcast”', NAMES = ['Planet', 'City', 'Car', 'Body', 'Screen', 'Sentence', 'Neuron'];
const MOVES = {
  lateralRaise: { part: 'Side deltoid', name: 'Dumbbell lateral raise', cue: 'Stop at shoulder height, no shrugging', at: [.192, 1.385, .06], turn: 0, fit: [.80, .055] },
  barbellCurl: { part: 'Biceps', name: 'Barbell curl', cue: 'Keep the upper arms still against the body', at: [.226, 1.18, .05], turn: 1, fit: [.80, .055] },
  squat: { part: 'Quads', name: 'Barbell squat', cue: 'Brace, and let the knees follow the toes', at: [.105, .66, .09], turn: 2, fit: [.645, -.050] },
};
const STOPSAT = [[12.742e6, mid('orbit', .80)], [2e4, mid('city', .60)], [4.5, mid('drive', .55)], [1.7, mid('body', .55)], [.3, mid('screen', .55)], [.1, mid('line', .86)], [2e-5, mid('neuron', .7)]];

/* ---------- start ---------- */
// pictures inside a drawing cannot be lazy by themselves
{ const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); for (const i of $$('image[data-href]', e.target)) i.setAttribute('href', i.dataset.href); } }, { rootMargin: '250% 0px' }); for (const f of new Set($$('image[data-href]').map((i) => i.closest('figure')))) io.observe(f); }
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
let stage = null, dirty = true;
if (!calm) { try { stage = new Stage($('#gl'), BASE); } catch (e) { console.warn('No WebGL2, showing the plain page.', e.message); } }
gallery(calm);

/* ---------- the music ----------
   It starts when it is asked for: with a button, or with a tap on the planet. A visitor who had it on last time gets it back at the first touch. */
const music = new Music(BASE), switches = $$('[data-sound]'), saved = { get() { try { return localStorage.getItem('sound'); } catch { return null; } }, set(v) { try { localStorage.setItem('sound', v); } catch {} } };
const heard = { where: () => scrollY < innerHeight ? 'space' : $('#about').getBoundingClientRect().top < innerHeight * .6 ? 'about' : 'works' };
const told = () => { root.classList.toggle('sounding', music.on); for (const b of switches) { b.setAttribute('aria-pressed', String(music.on)); const t = $('span', b); if (t) t.textContent = tr(music.on ? b.dataset.on : b.dataset.off); b.setAttribute('aria-label', tr(music.on ? 'Turn the music off' : 'Play the music')); } };
async function sound(v) { if (v === music.on) return; try { if (v) { music.now = ''; music.scene(heard.where()); await music.start(); } else music.stop(); saved.set(v ? 'on' : 'off'); } catch (e) { console.warn(e.message); } told(); }
for (const b of switches) b.addEventListener('click', () => sound(!music.on));
if (saved.get() === 'on') { const again = (e) => { if (e.target.closest?.('[data-sound]')) return; for (const k of ['click', 'keydown']) removeEventListener(k, again, true); sound(true); }; for (const k of ['click', 'keydown']) addEventListener(k, again, true); }
document.addEventListener('visibilitychange', () => music.hide(document.hidden)); addEventListener('scroll', () => { if (!stage) music.scene(heard.where()); }, { passive: true }); onLanguage(told); languageReady.then(told);

if (stage) start(); else root.classList.remove('live');

async function start() {
  stage.modest = touch;
  const zoom = $('#zoom'), box = $('.stage'), net = $('#net'), scrim = $('.scrim'), low = $('.scrim.low'), foot = $('.foot'), veil = $('.veil'), shade = $('.shade'), rewrite = $('.rewrite'), paper = $('.paper'), spots = $('.spots'), sun = $('.sun'), flesh = $('#body'), back = $('.phone.back'), face = $('.phone.face');
  const beats = Object.fromEntries($$('.beat').map((b) => [b.dataset.beat, b])), narrow = matchMedia('(max-width: 820px), (max-aspect-ratio: 4/5)'), view = new NeuronView(net);
  let W = 0, H = 0, SH = 0, wide = true, goal = 0, T = 0, time = 0, last = performance.now(), near = true, A = {}, dpr = 1;
  const film = new Clip($('.film'), 'drive', 5), mac = new Clip($('.mac'), 'multisight');      // the drive comes down once, then goes round from its second shot

  /* names beside the lights of the globe */
  const names = $('.names3'), orbitNames = CATS.map(([n]) => { const s = document.createElement('span'); s.textContent = tr(n); names.append(s); return s; });
  const stopNames = STOPS.map(([n, k, c], i) => { const s = document.createElement('span'); s.className = 'stop'; s.innerHTML = `<i style="color:${c}">${i + 1}</i><b>${n}</b><small>${tr(k)}</small>`; names.append(s); return s; });

  /* the app's dial: five parts of the body, the one being shown under the red mark */
  const PARTSOF = ['Shoulders', 'Arms', 'Legs', 'Back', 'Chest'], turns = $('.turns', face), polar = (a, r) => [Math.sin(a) * r, -Math.cos(a) * r].map((v) => v.toFixed(2)).join(' ');
  $('.ticks', face).innerHTML = [[120, 4], [12, 8]].map(([n, l]) => `<path d="${Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return `M${polar(a, 121)}L${polar(a, 121 - l)}`; }).join('')}"/>`).join('');
  const dialText = () => { turns.innerHTML = PARTSOF.map((n, i) => `<text transform="rotate(${i * 72}) translate(0 -85.500)">${tr(n)}</text>`).join(''); }; dialText(); turns.style.transform = 'rotate(36deg)';

  /* sizes that depend on the screen */
  const layout = () => {
    W = box.clientWidth; H = box.clientHeight; SH = $('.hud').clientHeight; wide = !narrow.matches; zoom.style.height = (LEN + 1) * H + 'px';
    dpr = Math.min(devicePixelRatio || 1, 3); dpr = Math.min(dpr, Math.sqrt(1.15e7 / (W * H))); stage.resize(W, H, dpr); view.resize(W, H, Math.min(devicePixelRatio || 1, 2, Math.sqrt(8e6 / (W * H)))); flesh3?.resize(W, H, bodyDpr());
    const s = SH / H, C = stage.at;                               // C: where the body stands
    // on a narrow screen the picture gets what the words leave free above them
    const free = (k) => SH - 96 - beats[k].offsetHeight - 62;
    if (wide) { A = { hero: [.662 * W, .455 * H], orbit: [.665 * W, .455 * H], rHero: Math.min(.275 * H, .192 * W), rOrbit: Math.min(.40 * H, .28 * W) }; }
    else { const h = free('hero'), o = free('orbit'), rh = Math.min(.285 * W, h * .36), ro = Math.min(.42 * W, (o - 42) / 2.16); A = { hero: [.5 * W, 62 + h * .5], orbit: [.5 * W, 62 + (o - 42 - 2.16 * ro) / 2 + ro], rHero: rh, rOrbit: ro }; }
    { const k = W / H < .8 ? 'tall' : 'wide'; film.shape(k); mac.shape(k); const [vw, vh, x, y, z] = k === 'tall' ? [540, 1080, 485.3, 471.3, 16.3] : [1280, 800, 1190.4, 559.9, 10.5], q = Math.max(W / vw, H / vh); A.send = [(W - vw * q) * (k === 'tall' ? .5 : 1) + x * q, (H - vh * q) * (k === 'tall' ? 0 : .5) + y * q, z * q]; }      // where the send button is in the picture of MultiSight
    A.at = C; A.F = stage.focal; const tall = (wide ? .70 : .475) * SH; A.d = A.F * MAN / tall;
    // the phone: as tall as the app needs for a body of that size
    const words = beats.body.offsetHeight, ph = wide ? Math.min(.80 * SH, SH - 176) : clamp(SH - 96 - words - 62 - 16, 250, .56 * SH), pw = ph * .4813, py = wide ? 84 + (SH - 104 - 84) / 2 : 62 + ph / 2; A.phone = { h: ph, w: pw, x: wide ? C[0] : Math.max(pw / 2 + 26, W * .5 - 44), y: py, tall }; A.net = wide ? { x: W * .47, y: H * .13, w: W * .53 - Math.max(20, W * .05), h: SH - 92 - H * .19 } : { x: 20, y: 74, w: W - 40, h: SH - 96 - beats.neuron.offsetHeight - 74 - 16 };
    buildRule(); dirty = true; measure(); wake();
  };
  const measure = () => { goal = clamp(-zoom.getBoundingClientRect().top / H, 0, LEN); wake(); };
  addEventListener('scroll', measure, { passive: true });
  let width = 0; addEventListener('resize', () => { if (innerWidth !== width || wide) { width = innerWidth; layout(); } }); narrow.addEventListener('change', () => layout());
  new IntersectionObserver((e) => { near = e[0].isIntersecting; stage.reel?.pause(!near); if (!near) { film.pause(); mac.pause(); } wake(); }).observe(box);

  /* ---------- what size are we looking at? ---------- */
  const distance = (T) => {                                       // metres from the subject, globe to roofs
    if (T < at.toCity[1]) return logLerp(SPACE, REST, ease(within('toCity', T)) ** .94);
    if (T < at.city[1]) return lerp(REST, REST * .93, within('city', T));
    return logLerp(REST * .93, ROOFS, ease(within('toDrive', T) / .80));
  };
  const L = Math.log10;
  const size = (T) => {                                           // its logarithm, for the slide rule
    if (T <= at.toCity[0]) return L(12.742e6);
    if (T < at.city[1]) return Math.min(L(12.742e6), L(distance(T) * 1.1)); if (T < at.toDrive[1]) return lerp(L(REST * .93 * 1.1), L(4.5), ease(within('toDrive', T))); if (T < at.drive[1]) return L(4.5);
    if (T < at.toBody[1]) return lerp(L(4.5), L(1.7), ease(within('toBody', T))); if (T < at.body[1]) return L(1.7); if (T < at.toScreen[1]) return lerp(L(1.7), L(.3), ease(within('toScreen', T))); if (T < at.screen[1]) return L(.3);
    if (T < at.toLine[1]) return lerp(L(.3), -1, ease(within('toLine', T))); if (T < at.line[1]) return -1; return lerp(-1, L(2e-5), ease(within('toNeuron', T)));
  };
  const say = (lg) => {
    const m = 10 ** lg, f = (x, d) => x.toLocaleString('en', { maximumFractionDigits: d, minimumFractionDigits: d });
    if (m >= 1e4) return f(m / 1e3, 0) + ' km'; if (m >= 1e3) return f(m / 1e3, 1) + ' km'; if (m >= 10) return f(m, 0) + ' m'; if (m >= .995) return f(m, m < 1.05 ? 0 : 1) + ' m';
    if (m >= .0095) return f(m * 100, m < .0995 ? 1 : 0) + ' cm'; if (m >= .00095) return f(m * 1e3, 1) + ' mm'; return f(m * 1e3, 2) + ' mm';
  };

  /* ---------- slide rule ---------- */
  const DEC = 188, TOP = 7.9, dial = $('#dial'), rule = $('.rule'), read = $('.read'), marks = $('.rule ol'), xOf = (lg) => (TOP - lg) * DEC; let samples = [];
  function buildRule() {
    let d = '', D = ''; for (let e = 7; e >= -6; e--) for (let k = 1; k < 10; k++) { const x = xOf(e + Math.log10(k)).toFixed(1); if (k === 1) D += `M${x} 0V16`; else d += `M${x} 0V${k === 5 ? 10 : 6}`; }
    $('.rule svg').innerHTML = `<path d="${d}" stroke-width="1" opacity=".6"/><path d="${D}" stroke-width="1.5"/>`; marks.innerHTML = STOPSAT.map(([m], i) => `<li style="left:${xOf(L(m)).toFixed(1)}px"><button type="button" data-i="${i}" aria-label="${tr('Go to')} ${tr(NAMES[i])}">${tr(NAMES[i])}</button></li>`).join('');
    stopNow = -1; samples = Array.from({ length: 1600 }, (_, i) => { const t = (i / 1599) * LEN; return [t, size(t)]; });
  }
  const toT = (lg, dir) => { if (dir < 0) { const s = samples.find((s) => s[1] <= lg); return s ? s[0] : at.neuron[0]; } for (let i = samples.length - 1; i >= 0; i--) if (samples[i][1] >= lg) return samples[i][0]; return at.orbit[0]; };
  const pageY = (t) => zoom.offsetTop + t * H; let flight = 0; const stopFlight = () => { cancelAnimationFrame(flight); flight = 0; };
  function fly(t) { stopFlight(); const y0 = scrollY, y1 = pageY(t), t0 = performance.now(), ms = clamp(900 + 620 * Math.abs(y1 - y0) / H, 1000, 6500), go = (n) => { const u = clamp((n - t0) / ms); scrollTo({ top: lerp(y0, y1, ease(u)), behavior: 'instant' }); flight = u < 1 ? requestAnimationFrame(go) : 0; }; flight = requestAnimationFrame(go); }
  for (const e of ['wheel', 'touchstart', 'keydown']) addEventListener(e, stopFlight, { passive: true });
  let drag = null, dragged = false;
  dial.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, lg: size(goal), prev: e.clientX, id: e.pointerId }; dragged = false; stopFlight(); });
  dial.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x; if (!dragged && Math.abs(dx) < 5) return; if (!dragged) { dragged = true; try { dial.setPointerCapture(drag.id); } catch {} } const dir = e.clientX - drag.prev; drag.prev = e.clientX; if (!dir) return; scrollTo({ top: pageY(toT(clamp(drag.lg + dx / DEC, L(2e-5), L(12.742e6)), dir)), behavior: 'instant' }); });
  for (const e of ['pointerup', 'pointercancel']) dial.addEventListener(e, () => { drag = null; setTimeout(() => { dragged = false; }, 0); });
  marks.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !dragged) fly(STOPSAT[+b.dataset.i][1]); });
  $('.mark').addEventListener('click', (e) => { e.preventDefault(); if (under === null && scrollY > H) fly(0); else scrollTo({ top: 0, behavior: 'instant' }); });

  /* ---------- turning the globe and the body by hand, leaning over the city ---------- */
  let push = 0, turnBy = 0, turnV = 0, grab = null, lean = [0, 0], leanTo = [0, 0];
  box.addEventListener('pointerdown', (e) => { if (e.target.closest('.dial,a,button,input,label')) return; grab = { x: e.clientX }; });
  addEventListener('pointermove', (e) => {
    if (!touch) leanTo = [(e.clientX / innerWidth - .5) * 2, (e.clientY / innerHeight - .5) * 2]; if (!grab) return wake(); const dx = e.clientX - grab.x; grab.x = e.clientX;
    if (T < at.toCity[0] + .2) { stage.spin += dx * .0042; push = dx * .16; } else if (T > at.body[0] - .2 && T < at.body[1]) { turnBy += dx * .0085; turnV = dx * .4; }
  }, { passive: true });
  for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { grab = null; });

  /* ---------- the body, live ---------- */
  let flesh3 = null, bodyAsked = false, bodyScale = 1, come = 1; const still = $('.still'); const bodyDpr = () => Math.min(devicePixelRatio || 1, touch ? 2.5 : 2, Math.sqrt(8.5e6 / (W * H))) * bodyScale;
  /** Its files are fetched early, so that they are at hand when it is built; only then come the big city pictures. */
  let bodyFiles = 0; async function fetchBody(first) { if (bodyFiles) return; bodyFiles = 1; await first; await Promise.all(['assets/works/body.webp', 'js/body.js', ...['draco/draco_wasm_wrapper.js', 'draco/draco_decoder.wasm', 'body.glb', 'rig.bin', 'shadow.bin'].map((f) => BASE + 'body/' + f)].map((f) => fetch(f).then((r) => r.arrayBuffer()).catch(() => {}))); bodyFiles = 2; }
  async function loadBody() { if (bodyAsked) return; bodyAsked = true; try { const m = await import('./body.js'), b = new m.Body(flesh, BASE + 'body/'); b.resize(W, H, bodyDpr()); flesh3 = b; await b.load(); for (const k of Object.keys(MOVES)) b.fetchMove(k).catch(() => {}); wake(); } catch (e) { console.warn('The 3D body did not load.', e); flesh3 = null; } }
  let move = null, chosen = false, idle = 0, doing = 0, fit = [.80, .055];
  function choose(k, byHand) {
    if (byHand) chosen = true; move = move === k ? null : k; flesh3?.play(move); idle = 0; face.classList.toggle('doing', !!move); for (const b of $$('[data-move]', box)) b.setAttribute('aria-pressed', String(b.dataset.move === move));
    if (move) { const m = MOVES[move]; $('.part', face).textContent = tr(m.part); $('.what', face).textContent = tr(m.name); $('.cue', face).textContent = tr(m.cue); face._bars = null; }
    const i = move ? MOVES[move].turn : -1; turns.style.transform = `rotate(${i < 0 ? 36 : -72 * i}deg)`; $$('text', turns).forEach((t, k) => t.classList.toggle('on', k === i)); $('.hub', face).textContent = tr(i < 0 ? 'Full body' : PARTSOF[i]); $('.doing-now').textContent = move ? tr(MOVES[move].name) : ''; wake();
  }
  /** The tempo bar: one length for each stretch of lifting, holding and lowering. */
  function bars(m) { const run = []; for (const p of m.phase) { if (run.length && run[run.length - 1][0] === p) run[run.length - 1][1]++; else run.push([p, 1]); } $('.tempo', face).innerHTML = run.map(([p, n]) => `<s data-p="${p}" style="flex-grow:${n}"></s>`).join('') + '<u></u>'; return true; }
  for (const b of $$('[data-move]', box)) b.addEventListener('click', () => choose(b.dataset.move, true));

  /* ---------- the hour ---------- */
  const hour = $('#hour'); let byHand = false, tod = 1; hour.addEventListener('input', () => { byHand = true; tod = hour.value / 100; wake(); });
  $('#forget').onclick = () => view.reset();

  /* ---------- pieces of page that follow the picture ---------- */
  const show = (el, a) => { const v = a > .004 ? 'visible' : 'hidden'; if (el._v !== v) el.style.visibility = el._v = v; const o = a.toFixed(3); if (el._o !== o) el.style.opacity = el._o = o; };
  const place = (el, x, y, extra = '') => { const t = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)${extra}`; if (el._t !== t) el.style.transform = el._t = t; };
  const times = {
    hero: [-2, -1, at.hero[1] - .5, at.hero[1] - .08], orbit: [at.orbit[0] - .08, at.orbit[0] + .28, at.toCity[0], at.toCity[0] + .3], city: [at.city[0] - .5, at.city[0] - .1, at.toDrive[0], at.toDrive[0] + .26],
    drive: [at.drive[0] + .10, at.drive[0] + .45, at.toBody[0], at.toBody[0] + .22], body: [at.body[0] - .1, at.body[0] + .28, at.toScreen[0] - .1, at.toScreen[0] + .16],
    screen: [at.screen[0] - .2, at.screen[0] + .12, at.toLine[0] - .06, at.toLine[0] + .16], line: [at.line[0] - .08, at.line[0] + .22, at.toNeuron[0], at.toNeuron[0] + .2], neuron: [at.neuron[0] - .2, at.neuron[0] + .12, 99, 100],
  };
  const askEl = $('.ask i');

  let dot = { x: 0, y: 0, r: 4, ring: 0 };
  function sentence(T) {
    const u = within('line', T), a = on(T, at.line[0] - .12, at.line[0] + .16, 99, 100), z = within('toNeuron', T); show(rewrite, T < at.line[0] - .2 ? 0 : a * (1 - smooth(.30, .52, z))); if (T < at.line[0] - .25 || T > at.neuron[0]) return;
    const set = (k, v) => { const s = v.toFixed(3); if (rewrite['_' + k] !== s) { rewrite.style.setProperty('--' + k, s); rewrite['_' + k] = s; dirty = true; } }; set('hit', smooth(.10, .32, u)); set('gone', smooth(.36, .60, u)); set('come', smooth(.42, .64, u)); set('dry', smooth(.68, .84, u));
    const p = $('p', rewrite), st = $('.stop', p);
    if (dirty) { p.style.transform = 'none'; const r = st.getBoundingClientRect(), b = box.getBoundingClientRect(), q = p.getBoundingClientRect(); dot = { x: r.left - b.left + r.width / 2, y: r.top - b.top + r.height / 2, r: Math.max(1.5, r.width / 2), ring: 0, ox: r.left - q.left + r.width / 2, oy: r.top - q.top + r.height / 2 }; dirty = false; }
    const k = z > 0 ? stopR(z) / dot.r : 1; p.style.transformOrigin = `${dot.ox}px ${dot.oy}px`; p.style.transform = k > 1.0005 ? `scale(${Math.min(k, 40).toFixed(4)})` : 'none'; st.style.visibility = z > .001 ? 'hidden' : '';
  }
  const far = () => 1.03 * Math.hypot(Math.max(dot.x, W - dot.x), Math.max(dot.y, H - dot.y)), stopR = (z) => logLerp(dot.r, far(), ease(z / .88));

  let inkNow = '', stopNow = -1, sizeNow = '', under = null, kept = false, warm = 0;
  const ink = (dark) => { const k = dark ? 'd' : 'l'; if (k === inkNow) return; inkNow = k; root.style.setProperty('--ink', dark ? '#0b0b0c' : '#fff'); root.style.setProperty('--off', dark ? '#fff' : '#000'); };

  /* ---------- one picture ---------- */
  function draw(T, dt) {
    const S = stage, R = S.reel; S.begin(); const toCity = within('toCity', T), toDrive = within('toDrive', T), toBody = within('toBody', T), toScreen = within('toScreen', T), d = T < at.drive[0] ? distance(T) : ROOFS;

    /* the globe */
    const o = within('orbit', T), hero = smooth(.12, at.orbit[0] + .55, T), t = smooth(0, .42, toCity), planetOn = T < at.city[0] && !(d < 8300 && R.best(0) && R.z[0]);
    if (planetOn) {
      const r = lerp(A.rHero, A.rOrbit, hero), F0 = focalFor(r), k = smooth(.12, .80, toCity), F = lerp(F0, A.F, k), at0 = mix2(A.hero, A.orbit, hero), P = mix2(at0, A.at, smooth(0, .5, toCity)), home = -S.goal.lon * Math.PI / 180, two = Math.PI * 2;
      if (toCity < .02) { S.turn(dt * (1 - .8 * smooth(.35, .5, o))); S.spin += push * dt; push *= Math.exp(-dt * 2.6); }
      const cam = S.globe(t, d), goal0 = home + two * Math.round((S.spin - home) / two), spin = t >= 1 ? goal0 : lerp(S.spin, goal0, t), zoomed = (F / (d / EARTH_R)) / (F0 / (FAR - 1)), fade = 1 - smooth(.02, .24, toCity), route = smooth(.40, .56, o), level = lerp(1, .16, route), draw = 1 - (1 - smooth(0, 1, clamp((o - .42) / .36))) ** 1.6, shown = on(T, mid('orbit', .40), mid('orbit', .47), at.toCity[0], at.toCity[0] + .3);
      S.planet({ cam, F, at: P, time, spin, home: goal0, d: d / EARTH_R, zoom: zoomed, cloud: 1 - smooth(1.5, 2.8, zoomed), quirk: 1 - t, sky: 1 - smooth(.2, .6, toCity), orbits: fade, level, lights: smooth(8.5e3, 2.6e4, d), draw, show: shown });
      names3(cam, F, P, fade * (1 - route), draw, shown);
      const q = tr(ASK), n = Math.round(q.length * clamp((o - .10) / .24)); if (askEl._n !== n) { askEl.textContent = q.slice(0, n); askEl._n = n; }
    } else show(names, 0);

    /* Edinburgh, from its street lamps down to its roofs */
    if (T > .2 && Math.max(T, goal) < at.neuron[0]) {   // nothing for someone who jumps straight to the works; and coming back up from there, the body is met first
      S.wantLamps(); if (T > at.body[0]) fetchBody(); else { R.open(); if (T > at.orbit[0]) { film.load(R.small); fetchBody(R.small); } } if (bodyFiles === 2) { R.open(); R.ahead(); } if (T > at.toCity[0] + .5) loadBody(); if (T > at.toBody[0]) mac.load(); if (T > at.drive[1] && T < at.body[1]) film.load();
    } R.work(T > at.toCity[0] ? 1 : 2);
    if (T > at.toCity[0] && toDrive < .90) {
      kept = true; const u = within('city', T), auto = 1 + .96 * Math.sin(Math.PI * clamp((u - .56) / .42)); if (T >= at.toDrive[0] || u < .42) byHand = false; const want = byHand ? hour.value / 100 : T < at.toDrive[0] ? auto : 1; tod += (want - tod) * Math.min(1, dt * (byHand ? 20 : 7)); if (!byHand) hour.value = Math.round(tod * 100);
      const q = 1 - Math.exp(-dt * 3); lean = mix2(lean, leanTo, q); const sw = smooth(2500, 1000, d) * smooth(30, 400, d), cam = pose(d, rise(d), [lean[0] * .013 * sw, -lean[1] * .008 * sw]);
      if (d < 3.5e5 && d > 9000) S.lamps(cam, 50732 * clamp(9000 / d + .02, .03, 1) ** .8, smooth(3.4e5, 1.2e5, d), lerp(1.7, 2.9, smooth(1.2e5, 1.4e4, d)), time);
      if (d < 2.6e4) S.city({ d, cam, time: tod, gain: 1 - .62 * smooth(.22, .72, toDrive) }); if (d <= 9000 && d > 1500) S.lamps(cam, 50732, .75 * smooth(2200, 6500, d), 2.6, time);
      const night = clamp(tod - 1); if (night > .02 && d < 1300 && d > 600) S.lamps(cam, 50732, night ** 1.6, 5.2, time, true); busy(night > .02 || Math.hypot(lean[0] - leanTo[0], lean[1] - leanTo[1]) > .004);
    } else if (kept && (T > at.drive[0] + .5 || T < at.orbit[0])) { kept = false; R.rest(); }

    /* the drive: evening falls on the roofs, and the film goes on from there */
    film.show(smooth(.46, .86, toDrive) * (1 - smooth(.18, .62, toBody)), lerp(1.12, 1, smooth(.46, 1, toDrive)) * Math.exp(.62 * toBody ** 1.4), T < mid('drive', .5), (T - mid('toDrive', .46)) / (mid('toBody', .62) - mid('toDrive', .46)));

    /* the body, and the phone it lives in */
    const b = within('body', T), skin = smooth(.46, .94, toBody) * (1 - smooth(.06, .44, toScreen)), live = skin > .003 && T < at.toScreen[1]; let ph = 0; if (!live) come = 1; else if (!flesh3?.ready) { come = 0; if (!still.src) still.src = BASE + 'works/body.webp'; } else come = Math.min(1, come + dt / .6);
    if (live && flesh3?.ready) {
      ph = on(b, .13, .28, .87, .985); if (!grab) { turnBy += turnV * dt; turnV *= Math.exp(-dt * 3); if (b < .12 || b > .88 || move) turnBy *= Math.exp(-dt * 4); } const P = A.phone, q4 = Math.min(1, dt * 4.5); doing += ((move ? 1 : 0) - doing) * q4; if (move) fit = doing < .05 ? MOVES[move].fit : mix2(fit, MOVES[move].fit, q4);
      // at rest it stands to the left of the dial, as in the app; an exercise takes the middle
      const z = lerp(1, A.phone.tall / (P.h * lerp(.63, fit[0], doing)), ph), dd = A.d * z * lerp(1.9, 1, ease((toBody - .3) / .7)) * lerp(1, .52, ease(toScreen / .5));
      const c = [lerp(A.at[0], P.x - P.w * .185 * (1 - doing), ph), lerp(A.at[1], P.y + P.h * lerp(.034, fit[1], doing), ph)], F = A.F, ty = lerp(.95, 1.25, smooth(.02, .5, toScreen));
      flesh3.draw({ d: dd, el: 4, ty, F, c, turn: Math.PI * (1.34 + .66 * ease((toBody - .4) * .45 + b / .26)) + turnBy, floor: smooth(.7, 1, toBody) * (1 - smooth(0, .3, toScreen)), scale: 1.05, clip: ph > .003 ? [P.x - P.w / 2, P.y - P.h / 2, P.w, P.h, ph] : null }, dt); busy(true);
      const use = b > .32 && b < .84; if (!use) { if (move) choose(move); idle = 0; if (b < .1 || b > .95) chosen = false; } else { idle += dt; if (!chosen && !move && idle > 1.1) choose('lateralRaise'); else if (!chosen && move && idle > 8.6) { const k = Object.keys(MOVES); choose(k[(k.indexOf(move) + 1) % 3]); } }
      if (move && flesh3.key === move) { if (!face._bars) face._bars = bars(flesh3.moves[move]); const n = $('.tempo u', face); n.style.left = (flesh3.u * 100).toFixed(1) + '%'; const p = flesh3.phase, w = tr(p === 'c' ? 'Lift, breathe out' : p === 'e' ? 'Lower, breathe in' : 'Hold'); if (face._w !== w) { face._w = w; $('.now', face).textContent = w; $('.now', face).dataset.p = p; } }
    }
    show(flesh, live && flesh3?.ready ? skin * come : 0); { const P = A.phone, y = P.y - P.h / 2, k = doing * ph, m = k < .01 ? 'none' : `linear-gradient(#000 ${(y + P.h * lerp(1.25, .725, k)).toFixed(0)}px,transparent ${(y + P.h * lerp(1.4, .865, k)).toFixed(0)}px)`; if (flesh._m !== m) flesh.style.maskImage = flesh.style.webkitMaskImage = flesh._m = m; } show(back, ph * come); show(face, ph * come); if (ph > .003) { const P = A.phone, s = P.h / 852 * lerp(1.10, 1, ph), x = P.x - 205 * s, y = P.y - 426 * s; for (const p of [back, face]) place(p, x, y, ` scale(${s.toFixed(4)})`); } { const a = live && come < 1 ? skin * (1 - smooth(0, .2, toScreen)) * (1 - come) : 0; show(still, a); if (a > .004) { const P = A.phone, g = on(b, .13, .28, .87, .985), h = lerp(A.phone.tall / .86, P.h, g); still.style.height = h + 'px'; place(still, lerp(A.at[0], P.x, g) - h * .35, lerp(A.at[1], P.y, g) - h * .5); } } if (live) placeSpots(b); else { show(spots, 0); if (move) choose(move); }

    /* the Mac, where MultiSight is opened; then its white send button grows until it is a sheet of paper */
    const toLine = within('toLine', T); const mz = lerp(1.10, 1, ease((toScreen - .36) / .64)) * Math.exp(.35 * toLine ** 2); mac.show(T < at.line[0] ? smooth(.36, .74, toScreen) : 0, mz, true, .72 * (T - mid('toScreen', .36)) / (at.line[0] - mid('toScreen', .36))); if (toLine > 0 && T < at.line[0]) mac.within(4.5, 13.5, 6);      // the button has to be there
    if (toLine > .02 && T < at.line[0]) { const [ox, oy] = wide ? [.7 * W, .45 * H] : [.5 * W, .3 * H], x = ox + (A.send[0] - ox) * mz, y = oy + (A.send[1] - oy) * mz, r0 = A.send[2], r = logLerp(r0 * .4, 1.03 * Math.hypot(Math.max(x, W - x), Math.max(y, H - y)), ease(toLine / .90)); paper.style.clipPath = `circle(${r.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`; show(paper, smooth(.02, .10, toLine)); } else show(paper, 0);

    /* the sentence, and its full stop */
    sentence(T); const z = within('toNeuron', T); if (T >= at.line[0] && z < .999) S.page({ alpha: 1, dot: [dot.x, dot.y], r: z > .001 ? stopR(z) : 0, hole: 0 });

    /* the network inside it */
    if (z > .12) {
      const r = stopR(z), k = lerp(.3, 1, ease((z - .1) / .9)); show(net, smooth(.12, .5, z)); net.style.clipPath = z < .9 ? `circle(${r.toFixed(1)}px at ${dot.x.toFixed(1)}px ${dot.y.toFixed(1)}px)` : 'none'; net.style.transformOrigin = `${dot.x}px ${dot.y}px`; net.style.transform = k < .999 ? `scale(${k.toFixed(4)})` : 'none';
      view.draw(dt, z > .6, A.net); busy(true); if (z > .9) { $('#step').textContent = view.net.step.toLocaleString('en'); $('#err').textContent = view.net.err.toFixed(3); }
    } else show(net, 0);

    /* words */
    for (const [k, el] of Object.entries(beats)) { const [a, b, c, d] = times[k], e = k === 'body' && !wide ? .26 : 0, i = smooth(a, b, T), q = smooth(c - e, d - e, T), v = i * (1 - q); show(el, v); if (v > .004) { const s = (1 - .05 * (1 - i) + .13 * q).toFixed(4); if (el._s !== s) el.style.transform = `scale(${el._s = s})`; const p = v > .6 ? 'auto' : 'none'; if (el._p !== p) el.style.pointerEvents = el._p = p; } }
    const su = smooth(.32, .44, within('city', T)).toFixed(3); if (sun._s !== su) { sun._s = su; sun.style.opacity = smooth(.55, 1, su).toFixed(3); sun.style.height = (su * 66).toFixed(1) + 'px'; sun.style.marginTop = (su * 1.1).toFixed(3) + 'em'; sun.style.visibility = su > .02 ? '' : 'hidden'; }
    const lo = Math.max(on(T, at.drive[0] + .05, at.drive[0] + .5, at.toBody[0], at.toBody[0] + .5), on(T, at.screen[0] - .5, at.screen[0], at.toLine[0], at.toLine[0] + .3)).toFixed(3); if (low._o !== lo) low.style.opacity = low._o = lo; const fo = Math.max(on(T, mid('toDrive', .5), mid('toDrive', .8), mid('toBody', .35), mid('toBody', .65)), on(T, mid('toScreen', .38), mid('toScreen', .62), mid('toLine', .55), mid('toLine', .8))).toFixed(3); if (foot._o !== fo) foot.style.opacity = foot._o = fo; const sc = on(T, at.toCity[1] - .75, at.city[0], at.toDrive[0], at.toDrive[0] + .5).toFixed(3); if (scrim._o !== sc) scrim.style.opacity = scrim._o = sc; const ve = (1 - smooth(at.toCity[0], at.toCity[0] + .4, T)).toFixed(3); if (veil._o !== ve) veil.style.opacity = veil._o = ve; const sh = on(T, at.toCity[0] + 1.75, at.toCity[0] + 2.1, mid('toBody', .30), mid('toBody', .60)).toFixed(3); if (shade._o !== sh) shade.style.opacity = shade._o = sh; if (under === null) ink(toLine > .79 && z < .42);

    /* slide rule */
    const lg = size(T), text = T <= at.toCity[0] ? '12,742 km' : say(lg); if (text !== sizeNow) read.textContent = sizeNow = text; rule.style.transform = `translateX(${(-xOf(lg)).toFixed(2)}px)`;
    const s = T < at.toCity[0] + 1.6 ? 0 : toDrive < .55 ? 1 : toBody < .5 ? 2 : toScreen < .5 ? 3 : toLine < .5 ? 4 : z < .5 ? 5 : 6; if (s !== stopNow) { stopNow = s; $$('button', marks).forEach((b, i) => b.setAttribute('aria-current', String(i === s))); }
    if (planetOn) busy(true);
  }

  /** The names on the globe, set beside their lights as the original does. */
  function names3(cam, F, P, a, draw, shown) {
    show(names, Math.max(a, shown)); if (Math.max(a, shown) < .004) return; const used = [];
    orbitNames.forEach((el, i) => { const p = stage.head(i), [x, y] = stage.see(cam, F, P, p), w = el._w || (el._w = el.offsetWidth), hid = stage.hidden(cam, p) || used.some(([a, b, c]) => Math.abs(b - y) < 15 && x < a + c + 10 && a < x + w + 10) || x < 4 || x > W - w - 14 || y > SH - 110 || (wide ? x < W * .43 && y > H * .52 : y > SH * .56); el._f = (el._f ?? 0) + ((hid ? 0 : 1) - (el._f ?? 0)) * .12; el.style.opacity = (el._f * a).toFixed(3); place(el, x + 10, y - 10); if (!hid) used.push([x, y, w]); });
    stopNames.forEach((el, i) => { const [x, y] = stage.see(cam, F, P, stage.stops[i]), q = smooth(-.01, .04, draw - i / (STOPS.length - 1)) * shown; el.style.opacity = q.toFixed(3); place(el, Math.min(x + 6, W - (el._w || (el._w = el.offsetWidth)) - 8), y + 9); });
  }

  const calls = $$('button', spots), wires = $$('path', spots), rings = $$('circle', spots), plate = $('svg', spots);
  function placeSpots(b) {
    if (!flesh3?.ready) return show(spots, 0); const a = on(b, .27, .34, .82, .87); show(spots, a); spots.style.pointerEvents = 'none'; for (const el of calls) el.style.pointerEvents = a > .5 ? 'auto' : 'none'; if (a < .004) return;
    const P = A.phone, x0 = wide ? P.x + P.w * .98 : P.x + P.w / 2 + 26, lines = (1 - smooth(.02, .35, doing)) * (1 - smooth(.35, .9, Math.abs(turnBy))); if (plate._o !== lines) plate.style.opacity = plate._o = lines;
    calls.forEach((el, i) => { const m = MOVES[el.dataset.move], [px, py] = flesh3.spot(...m.at), y = P.y + P.h * (wide ? [-.02, .085, .20] : [-.37, -.265, -.16])[i]; place(el, x0 + (wide ? 4 : 0), y); if (lines > .01) { wires[i].setAttribute('d', `M${(px + 6).toFixed(1)} ${py.toFixed(1)}L${(x0 + (wide ? -34 : -12)).toFixed(1)} ${y.toFixed(1)}h${wide ? 42 : 14}`); rings[i].setAttribute('cx', px.toFixed(1)); rings[i].setAttribute('cy', py.toFixed(1)); } });
  }

  /* ---------- run ----------
     Drawn only while something moves. Smoothness comes first: a machine that cannot keep up is given fewer pixels, and gets
     them back once it runs freely; and whenever the picture comes to rest it is drawn once more at full sharpness. */
  let until = 0, settled = false, slow = 0, quick = 0, wait = 3; const wake = (ms = 500) => { until = Math.max(until, performance.now() + ms); settled = false; }; const busy = (y) => { if (y) wake(120); };
  function pixels(k) { stage.scale = k; stage.resize(W, H, dpr); }
  function frame(now) {
    requestAnimationFrame(frame); const gap = now - last; last = now; if (!near || document.hidden || stage.lost) return; const jobs = stage.reel?.jobs.length;
    if (now > until && !jobs && Math.abs(goal - T) < .0005) { if (!settled) { settled = true; if (stage.scale < 1) { const k = stage.scale; pixels(1); draw(T, 0); stage.scale = k; settled = true; stage._late = true; } } return; }
    if (stage._late) { stage._late = false; stage.resize(W, H, dpr); }
    const dt = Math.min(.05, gap / 1000); time += dt; const T0 = T; T += (goal - T) * (1 - Math.exp(-dt * 10)); if (Math.abs(goal - T) < .0005) T = goal; else wake(200); draw(T, dt); music.move(dt ? (T - T0) / dt : 0); if (under === null) music.scene(place_());
    if (gap < 200) { slow = gap > 21.5 ? slow + 1 : Math.max(0, slow - .34); quick = gap < 18.2 ? quick + dt : 0; const body = T > at.toBody[1] - .5 && T < at.toScreen[1] && flesh3;
      if (slow > 22) { slow = 0; quick = 0; wait = Math.min(30, wait * 1.7); if (body && bodyScale > .56) { bodyScale *= .86; flesh3.resize(W, H, bodyDpr()); } else if (!body && stage.scale > .56) pixels(stage.scale * .86); }
      else if (quick > wait) { quick = 0; if (body && bodyScale < 1) { bodyScale = Math.min(1, bodyScale / .86); flesh3.resize(W, H, bodyDpr()); } else if (!body && stage.scale < 1) pixels(Math.min(1, stage.scale / .86)); } }
  }
  stage.onlost = () => { root.classList.remove('live'); zoom.style.height = ''; };

  /* ---------- the music ----------
     Where you are decides what is heard; a tap on the planet starts it, like the button does. */
  const place_ = () => T < at.toCity[0] + .3 ? 'space' : T < at.toCity[1] - .5 ? 'fall' : T < at.toDrive[0] + .45 ? 'city' : T < at.toBody[0] + .35 ? 'drive' : T < at.toScreen[0] + .5 ? 'body' : T < at.toLine[0] + .5 ? 'screen' : T < at.toNeuron[0] + .35 ? 'line' : 'neuron';
  heard.where = () => under === null ? place_() : under_();
  let tap = null; box.addEventListener('pointerdown', (e) => { tap = e.target.closest('.dial,a,button,input,label') || T > at.orbit[1] ? null : [e.clientX, e.clientY]; }); box.addEventListener('click', (e) => { if (!tap || music.on || e.target.closest('.dial,a,button,input,label')) return; const o = within('orbit', T), P = mix2(A.hero, A.orbit, smooth(.12, at.orbit[0] + .55, T)), R = lerp(A.rHero, A.rOrbit, smooth(.12, at.orbit[0] + .55, T)), q = box.getBoundingClientRect(); if (Math.hypot(tap[0] - e.clientX, tap[1] - e.clientY) < 9 && Math.hypot(e.clientX - q.left - P[0], e.clientY - q.top - P[1]) < R * 1.08) sound(true); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });      // the films go on when you come back

  /* past the zoom, the bar takes its colour from the section under it */
  const works = $('#works'), about = $('#about'), dark = $('.work.app'), bar = $('.bar'), under_ = () => about.getBoundingClientRect().top < innerHeight * .6 ? 'about' : 'works', past = () => { const w = works.getBoundingClientRect().top, a = about.getBoundingClientRect().top, r = dark.getBoundingClientRect(); under = w > 36 ? null : a > 36 && !(r.top <= 36 && r.bottom > 36); if (under !== null) { ink(under); music.scene(under_()); } bar.classList.toggle('solid', w <= 0 && a > 36); }; addEventListener('scroll', past, { passive: true }); past();

  /* another language: the names that are written from here, and everything that depends on how long the words are */
  const reword = () => { orbitNames.forEach((el, i) => { el.textContent = tr(CATS[i][0]); el._w = 0; }); stopNames.forEach((el, i) => { $('small', el).textContent = tr(STOPS[i][1]); el._w = 0; }); dialText(); const m = move; if (m) { choose(m); choose(m); } else $('.hub', face).textContent = tr('Full body'); face._w = askEl._n = null; layout(); };
  onLanguage(reword); await languageReady; reword();

  T = goal; requestAnimationFrame(frame);
  // lets a still be taken of any moment, for checking and for the preview picture
  globalThis.pasbean = { at, LEN, mid, still(t, secs = 6, n = 3, dt = .016) { near = false; time = secs; T = goal = t; for (let i = 0; i < n; i++) draw(t, dt); }, stage, view, film, mac, music, sound, loadBody, choose, get flesh() { return flesh3; }, get info() { return { T, scale: stage.scale, bodyScale, dpr, W, H, jobs: stage.reel.jobs.length, hi: Object.entries(stage.reel.hi).map(([k, v]) => k + (v.ok ? '+' : '-')).join(' ') }; }, resume() { near = true; } };
}
