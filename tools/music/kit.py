# instruments and tools for the site's music. Everything lives on a loop of 32 bars at 120 beats a minute (64 s), written round the seam so it repeats without a join.
import numpy as np, subprocess, os, ctypes, glob, re, functools
from scipy import signal
SR = 48000; BEAT = SR // 2; BAR = BEAT * 4; BARS = 32; L = BAR * BARS
H = os.path.dirname(os.path.abspath(__file__)); C = ctypes.CDLL(H + '/lib/libsynth.so'); D = ctypes.c_double; P = ctypes.POINTER
def darr(v): return (D * len(v))(*v)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
NAMES = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
def midi(s): m = re.match(r'([A-G])([#sb]?)(-?\d)', s); return NAMES[m[1]] + (1 if m[2] in ('#', 's') and m[2] else -1 if m[2] == 'b' else 0) + 12 * (int(m[3]) + 1)
def buf(n=L): return np.zeros((n, 2), np.float32)

@functools.lru_cache(None)
def load(p):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True).stdout; x = np.frombuffer(r, '<f4').reshape(-1, 2).copy(); return x
def pitch(x, near):   # the real pitch of a recording, looked for close to the note it should be
    m = x.mean(1); a = int(min(len(m) * .2, SR * .5)); s = m[a:a + SR * 2]; w = s * np.hanning(len(s)); n = 1 << 19; F = np.abs(np.fft.rfft(w, n)); fr = np.fft.rfftfreq(n, 1 / SR); best = 0, 1
    for c in np.arange(-60, 61, 1.0):
        f = near * 2 ** (c / 1200); v = sum(F[int(round(f * h * n / SR))] / h ** .5 for h in (1, 2, 3, 4, 5) if f * h < 8000)
        if v > best[1]: best = c, v
    return best[0]
class Sampler:
    def __init__(s, items, tune=True, trim=.06, keep=None):
        s.z = []
        for m, p in items:
            x = load(p); e = np.abs(x).max(1); on = int(np.argmax(e > e.max() * trim)); x = x[max(0, on - 96):]
            if keep: x = x[:int(keep * SR)]
            c = pitch(x, hz(m)) if tune else 0; s.z.append((m, x, c, float(np.sqrt((x[:SR] ** 2).mean()))))
        s.c = {}
    def get(s, m, k=0):
        zs = sorted(s.z, key=lambda z: (abs(z[0] - m), z[0])); near = [z for z in zs if z[0] == zs[0][0]]; z = near[k % len(near)]; key = (m, z[0], k % len(near))
        if key not in s.c:
            r = 2 ** ((m - z[0] - z[2] / 100) / 12); n = int(len(z[1]) / r)
            s.c[key] = signal.resample(z[1], n, axis=0).astype(np.float32) if abs(r - 1) > 1e-4 else z[1]
            s.c[key] = s.c[key] / (z[3] + 1e-9) * .1
        return s.c[key]
    def play(s, out, t, m, dur, g=1.0, pan=0.0, att=.002, rel=.25, k=0, width=1.0, shape=None, skip=0.0):
        x = s.get(m, k)[int(skip * SR):]; n = min(len(x), int((dur + rel) * SR)); x = x[:n].copy(); e = np.ones(n, np.float32); a = max(1, int(att * SR)); e[:a] *= np.sin(np.linspace(0, np.pi / 2, a, dtype=np.float32)) ** 2; h = int(dur * SR)
        if h < n: e[h:] *= np.cos(np.linspace(0, np.pi / 2, n - h, dtype=np.float32)) ** 2
        tail = min(n, 2400); e[-tail:] *= np.linspace(1, 0, tail, dtype=np.float32)
        if shape is not None: e *= np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(shape)), shape).astype(np.float32)
        x *= e[:, None] * g; mid = x.mean(1, keepdims=True); x = mid + (x - mid) * width; q = (pan + 1) * np.pi / 4; x = x * np.array([np.cos(q), np.sin(q)], np.float32) * 1.414
        i = int(round(t * SR)) % len(out); 
        while len(x): k_ = min(len(x), len(out) - i); out[i:i + k_] += x[:k_]; x = x[k_:]; i = 0

def synth(out, t, m, dur, amp, voices=(-7, 0, 7), spread=.6, A=.005, De=.3, S=.6, R=.08, cut=800, octs=2.0, FD=.15, q=1.4, sub=0.0, drive=0.0, seed=1, pan=0.0):
    nv = len(voices); pans = [pan + spread * (0 if nv == 1 else (2 * i / (nv - 1) - 1)) for i in range(nv)]
    C.note(out.ctypes.data_as(P(ctypes.c_float)), ctypes.c_long(len(out)), ctypes.c_long(int(round(t * SR))), ctypes.c_long(int(dur * SR)), D(hz(m)), nv, darr(voices), darr(pans), D(SR), D(A), D(De), D(S), D(R), D(cut), D(octs), D(FD), D(q), D(amp / nv ** .5), D(sub), D(drive), ctypes.c_uint(seed))
def bell(out, t, m, amp, ratio=(1, 2.0, 4.0, 10.0), lev=(1, .10, .28, .07), dec=(1.5, .8, .28, .07), A=.002, pan=0.0):
    C.bell(out.ctypes.data_as(P(ctypes.c_float)), ctypes.c_long(len(out)), ctypes.c_long(int(round(t * SR))), D(hz(m)), len(ratio), darr(ratio), darr(lev), darr(dec), D(SR), D(A), D(pan), D(amp))

# ---- tools that go round the seam
def eq(x, pts):   # gains in dB at given frequencies, straight lines between them on a log scale, no phase shift
    n = len(x); f = np.fft.rfftfreq(n, 1 / SR); fx, g = zip(*pts); G = 10 ** (np.interp(np.log2(np.maximum(f, 1)), np.log2(fx), g) / 20); return np.fft.irfft(np.fft.rfft(x, axis=0) * G[:, None], n, axis=0).astype(np.float32)
@functools.lru_cache(None)
def hall(low=4.2, mid=3.4, high=1.5, pre=.022, seed=3, bright=0.0):
    n = int(SR * 6.5); rng = np.random.default_rng(seed); t = np.arange(n) / SR; out = np.zeros((n, 2)); f = np.fft.rfftfreq(n, 1 / SR); edges = [60, 180, 420, 900, 1900, 4000, 8000, 15000]
    for i in range(len(edges) - 1):
        c = (edges[i] * edges[i + 1]) ** .5; rt = np.interp(np.log2(c), np.log2([120, 1000, 9000]), [low, mid, high]); W = np.exp(-.5 * (np.log2(np.maximum(f, 1) / c) / .42) ** 2); z = np.fft.irfft(np.fft.rfft(rng.standard_normal((n, 2)), axis=0) * W[:, None], n, axis=0); out += z * np.exp(-6.91 * t / rt)[:, None] * (c / 1000) ** (-.18 + bright)
    out *= (1 - np.exp(-t / .018))[:, None]; p = int(pre * SR); h = np.zeros((n, 2)); h[p:] = out[:n - p]
    for k, (d, g) in enumerate([(.011, .5), (.017, .42), (.023, .36), (.031, .30), (.041, .24), (.053, .2)]): h[int((d + pre * .3) * SR) + (7 * k if k % 2 else 0), k % 2] += g * np.abs(out).max() * 6
    return h / np.sqrt((h ** 2).sum() / 2)
def reverb(x, wet, **k):
    h = hall(**k); n = len(x); Hf = np.fft.rfft(np.r_[h, np.zeros((n - len(h), 2))] if n > len(h) else sum(np.r_[h[i:i + n], np.zeros((max(0, n - len(h[i:i + n])), 2))] for i in range(0, len(h), n)), axis=0); m = x.mean(1, keepdims=True) * .35 + x * .65; return (np.fft.irfft(np.fft.rfft(m, axis=0) * Hf, n, axis=0) * wet).astype(np.float32)
def echo(x, step, fb=.45, n=6, wet=.35, lo=300, hi=4500):   # echoes that change sides and lose their edges
    out = np.zeros_like(x); y = x; m = 1.0
    for k in range(1, n + 1): y = eq(y, [(20, -36), (lo * .5, -14), (lo, -1), (hi, -1), (hi * 2, -12), (20000, -40)]); s = np.roll(y, int(round(step * SR)) * k, 0); out += (s if k % 2 else s[:, ::-1]) * m; m *= fb
    return out * wet
def smooth(v, ms): n = len(v); f = np.fft.rfftfreq(n, 1 / SR); s = ms / 1000; return np.fft.irfft(np.fft.rfft(v) * np.exp(-2 * (np.pi * f * s) ** 2), n)
def level(x, thr=-20, ratio=2.5, ms=40, make=0.0):
    e = np.sqrt(np.maximum(smooth((x ** 2).mean(1), ms), 1e-12)); g = 20 * np.log10(e); r = np.minimum(0, (thr - g) * (1 - 1 / ratio)); return (x * (10 ** ((r + make) / 20))[:, None]).astype(np.float32)
def limit(x, top=.89, ms=3):
    p = np.abs(x).max(1); w = int(SR * ms / 1000) * 2 + 1
    from scipy.ndimage import maximum_filter1d
    m = maximum_filter1d(p, w, mode='wrap'); g = np.minimum(1, top / np.maximum(m, 1e-9)); g = np.minimum(g, 1); g = smooth(np.minimum(g, 1), ms / 3); return np.clip(x * g[:, None], -top, top).astype(np.float32)
def lufs(x):
    p = '/tmp/l.f32'; x.astype('<f4').tofile(p); r = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', p, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr; I = re.findall(r'I:\s+(-?[\d.]+) LUFS', r); T = re.findall(r'Peak:\s+(-?[\d.]+) dBFS', r); return float(I[-1]), float(T[-1]) if T else None
def save(name, x, d='out'): os.makedirs(f'{H}/{d}', exist_ok=True); x.astype('<f4').tofile('/tmp/s.f32'); subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '/tmp/s.f32', '-c:a', 'pcm_s24le', f'{H}/{d}/{name}.wav'], check=True)
