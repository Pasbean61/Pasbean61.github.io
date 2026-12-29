# The score. One key (D), one tempo (120), eight layers that all share the same 32 bars, so any of them can come and go while the others play.
import sys, time, glob, os, numpy as np
from kit import *
t0 = time.time(); only = set(sys.argv[1:])
def want(n): return not only or n in only
def note_(s): return midi(s)
M = lambda s: [midi(x) for x in s.split()]
# chord, every two bars: bass, notes in the middle, notes on top
CH = [('D2', 'A3 D4 E4 F#4', 'A4 D5'), ('C#2', 'A3 C#4 E4', 'A4 E5'), ('B1', 'A3 D4 F#4', 'B4 D5'), ('G1', 'B3 D4 F#4', 'A4 D5'),
      ('F#1', 'A3 D4 E4', 'A4 D5'), ('G1', 'B3 D4 F#4', 'A4 D5'), ('E2', 'B3 D4 G4', 'B4 E5'), ('A1', 'A3 D4 E4|A3 C#4 E4', 'G4 D5|A4 C#5'),
      ('B1', 'A3 C#4 F#4', 'D5 F#5'), ('G1', 'B3 D4 F#4', 'B4 D5'), ('F#1', 'A3 D4 F#4', 'A4 D5'), ('A1', 'A3 C#4 E4', 'B4 E5'),
      ('E2', 'B3 D4 G4', 'B4 E5'), ('F#1', 'A3 C#4 E4', 'A4 C#5'), ('G1', 'B3 D4 F#4', 'A4 D5'), ('A1', 'A3 D4 E4|A3 C#4 E4', 'A4 D5|A4 C#5')]
# the tune: note, beat it starts on, beats it lasts; each chord is eight beats
TUNE = ['F#5 0 3, E5 3 1, D5 4 2, A4 6 2', 'E5 0 3, D5 3 1, C#5 4 2, A4 6 2', 'D5 0 3, C#5 3 1, B4 4 2, F#4 6 2', 'B4 0 4, D5 4 4',
        'A4 0 2, D5 2 2, F#5 4 4', 'A5 0 3, F#5 3 1, D5 4 4', 'F#5 0 2, E5 2 2, B4 4 4', 'D5 0 4, C#5 4 4',
        'F#5 0 3, E5 3 1, D5 4 2, B4 6 2', 'B5 0 4, A5 4 2, F#5 6 2', 'A5 0 3, F#5 3 1, D5 4 4', 'E5 0 4, C#5 4 2, E5 6 2',
        'G5 0 3, F#5 3 1, E5 4 2, B4 6 2', 'A5 0 3, F#5 3 1, E5 4 2, C#5 6 2', 'B5 0 3, A5 3 1, F#5 4 2, D5 6 2', 'E5 0 4, A4 4 4']
CT = 8 * .5   # seconds in a chord
rng = np.random.default_rng(11); out = {}
def parts(s): a = s.split('|'); return [(M(a[0]), 0, 1.0)] if len(a) == 1 else [(M(a[0]), 0, .5), (M(a[1]), .5, .5)]

# ---- recordings
def piano(v): return Sampler([(midi(os.path.basename(p).split('v')[0].replace('s', '#')), p) for p in sorted(glob.glob(f'salam/*v{v}.flac')) if 26 <= midi(os.path.basename(p).split('v')[0].replace('s', '#')) <= 98], trim=.08, keep=9)
def strings(pat, rx): return Sampler([(midi(re.search(rx, os.path.basename(p))[1]) + 12, p) for p in sorted(glob.glob(pat))], trim=.10)
if want('theme') or want('flow'): SOFT, MED = piano(4), piano(7); print('piano', round(time.time() - t0, 1))
if want('strings') or want('pulse'):
    VLN = strings('vsco/Strings/Violin Section/susVib/*_v1.wav', r'Vib_([A-G]#?\d)'); VLA = strings('vsco/Strings/Viola Section/susvib/*_v1_1.wav', r'vib_([A-G]#?\d)'); CEL = strings('vsco/Strings/Cello Section/susvib/*_v1_1.wav', r'vib_([A-G]#?\d)'); CBS = strings('vsco/Strings/Solo Contrabass/SusVib/*_v1_rr1.wav', r'Vib_([A-G]#?\d)')
    SPC = Sampler([(midi(re.search(r'spic_([A-G]#?\d)', p)[1]) + 12, p) for p in sorted(glob.glob('vsco/Strings/Cello Section/spic/*_v2_*.wav'))], trim=.12); SPV = Sampler([(midi(re.search(r'Spic_([A-G]#?\d)', p)[1]) + 12, p) for p in sorted(glob.glob('vsco/Strings/Violin Section/Spic/*_v1_*.wav'))], trim=.12); print('strings', round(time.time() - t0, 1))
if want('flow') or want('glass'): HARP = Sampler([(midi(re.search(r'KSHarp_([A-G]#?\d)', p)[1]), p) for p in sorted(glob.glob('vsco/Strings/Harp/*_m*.wav'))], trim=.10, keep=7)

# ---- 1. pad: slow, dark, wide; the air of the piece
if want('pad'):
    x = buf()
    for i, (b, mid, top) in enumerate(CH):
        t = i * CT; r = midi(b); r2 = r + 12 if r < 36 else r
        for k, (ns, a, w) in enumerate(parts(mid)):
            for j, m in enumerate(ns):
                synth(x, t + a * CT - .35, m, w * CT + .2, .050, (-9, -3, 4, 10), .85, A=1.1 if a == 0 else .7, De=2, S=.85, R=.9, cut=520, octs=.9, FD=1.6, q=1.7, seed=100 + i * 7 + j)
                synth(x, t + a * CT - .1, m + 12, w * CT, .017, (-6, 6), 1.0, A=1.6, De=2, S=.8, R=1.1, cut=1500, octs=.5, FD=2.0, q=1.7, seed=900 + i * 7 + j)
        synth(x, t - .2, r2, CT + .1, .060, (-4, 4), .25, A=.7, De=2, S=.9, R=.8, cut=260, octs=.6, FD=1.2, q=1.8, sub=.5, seed=500 + i)
    n = np.arange(L) / SR; sway = 1 + .10 * np.sin(2 * np.pi * n / 16 - 1.2) + .05 * np.sin(2 * np.pi * n / 64 * 7)
    # breath: noise that rises and falls with the chords
    z = np.random.default_rng(5).standard_normal((L, 2)); z = eq(z, [(20, -90), (900, -40), (2500, -6), (5200, 0), (9000, -10), (16000, -34)]); br = .5 - .5 * np.cos(2 * np.pi * n / 8); x = x * sway[:, None].astype(np.float32) + (z * (br ** 2)[:, None] * .0080).astype(np.float32)
    x = eq(x, [(20, -20), (45, -3), (90, 0), (260, -1.5), (1000, 0), (4000, 1), (12000, 0)]); out['pad'] = x * .8 + reverb(x, .55, low=5.0, mid=4.4, high=2.0, seed=4); print('pad', round(time.time() - t0, 1))

# ---- 2. theme: the tune on a soft piano, close and a little veiled
if want('theme'):
    x = buf()
    for i, s in enumerate(TUNE):
        for j, q in enumerate(s.split(', ')):
            nm, b, d = q.split(); m = midi(nm); b, d = float(b), float(d); t = i * CT + b * .5 + rng.normal(0, .006) + .008; v = {0: 1.0, 3: .70, 4: .84, 6: .74, 2: .80}.get(int(b), .8) * rng.uniform(.94, 1.05)
            up = np.interp(m, [66, 78, 83], [-.10, .08, .16]); (MED if v > .8 else SOFT).play(x, t, m, d * .5 + 1.3, .60 * v, up, att=.004, rel=.9, width=.7)
            if b == 0 and i % 2 == 0: SOFT.play(x, t + .012, m - 12, d * .5 + 1.6, .22 * v, -.1, att=.006, rel=1.0, width=.8)
    x = eq(x, [(20, -30), (90, -8), (200, -1), (500, 0), (1200, 1.5), (2600, .5), (4500, -3.5), (8000, -10), (16000, -24)]); x = level(x, -26, 1.8, 60, 2)
    out['theme'] = x + echo(x, .75, .42, 5, .16, 300, 2600) + reverb(x, .55, low=4.4, mid=4.0, high=1.7, pre=.035, seed=6); print('theme', round(time.time() - t0, 1))

# ---- 3. flow: broken chords underneath, piano left hand and harp
if want('flow'):
    x = buf(); h = buf()
    for i, (b, mid, top) in enumerate(CH):
        r = midi(b); r = r + 12 if r < 36 else r; two = parts(mid)
        for k in range(8):
            ns = (two[0] if len(two) == 1 or k < 4 else two[1])[0]; pat = [r, ns[0], ns[1], ns[2] if len(ns) > 2 else ns[1], ns[-1], ns[2] if len(ns) > 2 else ns[0], ns[1], ns[0]]; m = pat[k]; v = [1, .62, .70, .60, .80, .58, .66, .56][k] * rng.uniform(.93, 1.06); t = i * CT + k * .5 + rng.normal(0, .007) + .01
            SOFT.play(x, t, m, 1.5 if k else 3.6, .40 * v, -.22 + .05 * k, att=.004, rel=.7, width=.8)
        for k in range(16):   # harp in eighths, an octave up, only on the notes of the chord
            if rng.random() < .42 and k % 4: continue
            ns = (two[0] if len(two) == 1 or k < 8 else two[1])[0]; tp = parts(top); tn = (tp[0] if len(tp) == 1 or k < 8 else tp[1])[0]; al = sorted(ns + tn); m = al[[0, 2, 4, 3, 1, 3, 5, 4, 0, 3, 4, 2, 1, 4, 5, 3][k] % len(al)] + (12 if k in (6, 14) else 0)
            HARP.play(h, i * CT + k * .25 + rng.normal(0, .006) + .01, m, 1.4, .24 * rng.uniform(.75, 1.05) * (1.15 if k % 8 == 0 else 1), .35 * np.sin(k * 1.9 + i), rel=.5)
    x = eq(x, [(20, -30), (60, -3), (120, 0), (700, 0), (2200, -4), (5000, -12), (12000, -26)]); h = eq(h, [(20, -40), (150, -9), (350, 0), (3000, 1), (7000, 0), (14000, -8)]); y = level(x, -28, 1.8, 60, 2) + h * .9
    out['flow'] = y + echo(h, .375, .40, 5, .20, 400, 5000) + reverb(y, .42, low=3.6, mid=3.2, high=1.6, seed=8); print('flow', round(time.time() - t0, 1))

# ---- 4. strings: a small orchestra holding the chords, with one line that moves
if want('strings'):
    x = buf(); LINE = [('D5 0 4', 'E5 4 4'), ('E5 0 8',), ('D5 0 4', 'F#5 4 4'), ('F#5 0 8',), ('A5 0 8',), ('B5 0 4', 'A5 4 4'), ('B5 0 8',), ('E5 0 4', 'E5 4 4'),
        ('F#5 0 4', 'A5 4 4'), ('B5 0 8',), ('A5 0 8',), ('E5 0 4', 'C#6 4 4'), ('B5 0 8',), ('A5 0 4', 'C#6 4 4'), ('D6 0 8',), ('E5 0 4', 'C#5 4 4')]
    for i, (b, mid, top) in enumerate(CH):
        t = i * CT; r = midi(b); r2 = r + 12 if r < 36 else r; sw = np.array([.72, .95, 1.0, .88, .78]); big = 1.0 if i < 8 else 1.12
        CBS.play(x, t - .10, r2 if r2 <= 45 else r2 - 12, CT + .1, .25 * big, .15, att=.25, rel=.7, k=i, shape=sw, skip=.02); CEL.play(x, t - .16, r2 + 12 if r2 < 40 else r2, CT + .15, .33 * big, .22, att=.28, rel=.7, shape=sw); CEL.play(x, t - .16, r2 + 7 if r2 + 7 >= 43 else r2 + 19, CT + .15, .22 * big, .10, att=.32, rel=.7, shape=sw)
        for ns, a, w in parts(mid):
            for j, m in enumerate(ns): VLA.play(x, t + a * CT - .16, m, w * CT + .15, .20 * big, .12 - .16 * j, att=.30, rel=.7, shape=sw)
        for ns, a, w in parts(top):
            for j, m in enumerate(ns): VLN.play(x, t + a * CT - .18, m, w * CT + .15, .22 * big, -.32 + .2 * j, att=.32, rel=.7, shape=sw)
        for q in LINE[i]: nm, s, d = q.split(); VLN.play(x, t + float(s) * .5 - .16, midi(nm), float(d) * .5 + .12, .32 * big, -.22, att=.24, rel=.6, k=1, shape=sw)
    x = eq(x, [(20, -30), (38, -4), (70, 0), (240, -2), (500, 0), (1500, 0), (3000, -1.5), (6500, -3), (12000, -7)]); x = level(x, -24, 1.7, 120, 1.5); out['strings'] = x * .85 + reverb(x, .62, low=3.8, mid=3.6, high=1.9, pre=.03, seed=10); print('strings', round(time.time() - t0, 1))

# ---- 5. pulse: what makes it drive: bass in eighths, an arpeggio in sixteenths, short bows
duck = np.ones(L); q_ = np.arange(BEAT) / SR; one = 1 - .62 * np.exp(-q_ / .085) * (1 - np.exp(-q_ / .004)); duck = np.tile(one, L // BEAT)
if want('pulse'):
    bs, ar, sp = buf(), buf(), buf(); acc = [1, .62, .74, .60, .92, .60, .78, .66]
    for i, (b, mid, top) in enumerate(CH):
        r = midi(b); r = r + 12 if r < 33 else r
        for k in range(16):
            m = r + (12 if k in (7, 15) else 7 if k == 11 and i % 2 else 0); synth(bs, i * CT + k * .25, m, .19, .30 * acc[k % 8], (-6, 6), .18, A=.003, De=.16, S=.45, R=.045, cut=170 + 70 * acc[k % 8] + 50 * np.sin(2 * np.pi * (i * 16 + k) / 256), octs=2.1, FD=.07, q=1.15, sub=.9, drive=1.3, seed=7)
        two = parts(mid)
        for k in range(32):
            ns = (two[0] if len(two) == 1 or k < 16 else two[1])[0]; al = ns + [n + 12 for n in ns]; o = [0, 2, 4, 1, 3, 5, 2, 4][k % 8]; m = al[o % len(al)] + 12 * (k % 16 in (7, 13)); f = .5 - .5 * np.cos(2 * np.pi * (i * 32 + k) / 512)
            synth(ar, i * CT + k * .125 + (.006 if k % 2 else 0), m, .085, .060 * (1.0 if k % 4 == 0 else .68 if k % 2 == 0 else .52), (-8, 8), .7, A=.002, De=.09, S=.18, R=.06, cut=420 + 900 * f, octs=2.6, FD=.055, q=.85, seed=31 + k, pan=.35 * np.sin(k * .7))
            if k % 2 == 0:
                g = [1, .5, .5, .85, .5, .5, .8, .5][(k // 2) % 8]; SPC.play(sp, i * CT + k * .125 - .012, (r + 12 if r < 43 else r) if (k // 2) % 8 not in (3, 6) else ns[0], .20, .34 * g, .18, rel=.10, k=k // 2)
                if i >= 8 or k % 8 in (0, 6): SPV.play(sp, i * CT + k * .125 - .02, ns[(k // 2) % len(ns)] + 12, .18, .15 * g, -.30, rel=.10, k=k // 2 + 1)
    dk = duck[:, None].astype(np.float32); bs = eq(bs, [(20, -24), (36, -2), (60, 0), (200, -1), (900, 0), (3000, 2), (8000, 0)]) * dk; ar = eq(ar, [(20, -60), (200, -18), (450, 0), (5000, 1), (12000, 0)]); sp = eq(sp, [(20, -30), (70, -3), (150, 0), (3000, 0), (9000, -5)])
    ar = ar + echo(ar, .375, .46, 6, .42, 500, 5200); ar = ar * (.45 + .55 * dk); out['pulse'] = bs * 1.0 + ar * 1.0 + sp * .9 + reverb(ar + sp * .8, .26, low=2.2, mid=2.2, high=1.3, seed=12); print('pulse', round(time.time() - t0, 1))

# ---- 6. drums, eight bars: soft low kick, clap far back, small hats
if want('drums'):
    N = BAR * 8; k_, c_, h_, s_ = buf(N), buf(N), buf(N), buf(N); r = np.random.default_rng(21)
    def add(o, t, x, g=1.0, pan=0.0):
        i = int(round(t * SR)) % len(o); q = (pan + 1) * np.pi / 4; x = (x[:, None] if x.ndim == 1 else x) * np.array([np.cos(q), np.sin(q)]) * 1.414 * g
        while len(x): n = min(len(x), len(o) - i); o[i:i + n] += x[:n]; x = x[n:]; i = 0
    n = int(.42 * SR); t = np.arange(n) / SR; f = 46 + 92 * np.exp(-t / .020) + 22 * np.exp(-t / .075); kick = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .155) * (1 - np.exp(-t / .0012)); kick = np.tanh(kick * 1.7) / 1.1; cl = r.standard_normal(n) * np.exp(-t / .0022); cl = np.convolve(cl, signal.firwin(101, [900, 5200], fs=SR, pass_zero=False), 'same'); kick = kick + cl * .16
    def clap():
        n = int(.30 * SR); t = np.arange(n) / SR; e = sum(np.where(t >= d, np.exp(-(t - d) / .0065), 0) for d in (0, .010, .021)) * .6 + np.where(t >= .030, np.exp(-(t - .030) / .072), 0); z = r.standard_normal((n, 2)) * e[:, None]; w = signal.firwin(301, [950, 6500], fs=SR, pass_zero=False); return np.c_[[np.convolve(z[:, i], w, 'same') for i in (0, 1)]].T + (np.sin(2 * np.pi * 188 * t) * np.exp(-t / .05) * .22)[:, None]
    def hat(d):
        n = int(max(.05, d * 5) * SR); t = np.arange(n) / SR; z = r.standard_normal(n) * .6 + sum(np.sign(np.sin(2 * np.pi * f * t + r.uniform(0, 6))) for f in (3127, 4211, 5333, 6287, 7411, 8779)) * .13; return np.convolve(z, signal.firwin(201, 7200, fs=SR, pass_zero=False), 'same') * np.exp(-t / d) * (1 - np.exp(-t / .0006))
    def shake():
        n = int(.09 * SR); t = np.arange(n) / SR; z = np.convolve(r.standard_normal(n), signal.firwin(201, [4200, 12500], fs=SR, pass_zero=False), 'same'); return z * np.exp(-((t - .020) / .017) ** 2)
    for b in range(8):
        for q in range(4):
            add(k_, b * 2 + q * .5, kick, 1.0 if q % 2 == 0 else .86)
            if q % 2: add(c_, b * 2 + q * .5 + .004, clap(), .42)
            add(h_, b * 2 + q * .5 + .25, hat(.050 if q != 3 else .085), .30, .18)
            for e in range(4): add(s_, b * 2 + q * .5 + e * .125 + (.010 if e % 2 else 0) - .02, shake(), [.10, .20, .15, .22][e] * r.uniform(.8, 1.15), -.28)
            if e and r.random() < .5: add(h_, b * 2 + q * .5 + .375 + .008, hat(.018), .12, .18)
        if b % 4 == 3: add(k_, b * 2 + 1.75, kick, .45); add(c_, b * 2 + 1.875, clap(), .16, .3)
    dr = k_ * .80 + eq(c_, [(20, -30), (300, 0), (9000, 0), (16000, -9)]) * .8 + h_ * .55 + s_ * .8; rv = reverb(np.tile(c_ * .9 + h_ * .12 + s_ * .2, (4, 1)), .34, low=1.4, mid=1.5, high=1.0, pre=.012, seed=14)[:N]; out['drums'] = dr + rv; print('drums', round(time.time() - t0, 1))

# ---- 7. heart, two bars: sixty beats a minute
if want('heart'):
    N = BAR * 2; x = buf(N); r = np.random.default_rng(31)
    def thump(f0, f1, d, bright):
        n = int(.55 * SR); t = np.arange(n) / SR; f = f1 + (f0 - f1) * np.exp(-t / .030); b = np.sin(2 * np.pi * np.cumsum(f) / SR); b = b + .62 * np.sin(4 * np.pi * np.cumsum(f) / SR + .4) + .46 * np.sin(6 * np.pi * np.cumsum(f) / SR) + .26 * np.sin(8 * np.pi * np.cumsum(f) / SR + 1.0); e = (1 - np.exp(-t / .006)) * np.exp(-t / d); z = np.convolve(r.standard_normal(n), signal.firwin(801, [55, bright], fs=SR, pass_zero=False), 'same') * np.exp(-t / .045) * 1.6; return (np.tanh(b * 1.2) * e + z * e * .5)
    for k in range(4):
        for dt, g, a in ((0, 1.0, (98, 52, .095, 420)), (.315, .66, (122, 66, .070, 560))):
            y = thump(*a) * g * (1.0 if k % 2 == 0 else .95); i = int((k + dt) * SR); y = np.c_[y, y]
            while len(y): n = min(len(y), N - i); x[i:i + n] += y[:n]; y = y[n:]; i = 0
    x = eq(x, [(20, -20), (40, 0), (120, 1.5), (300, 0), (900, -14), (4000, -50)]); out['heart'] = x * .8 + reverb(np.tile(x, (16, 1)), .16, low=1.2, mid=1.1, high=.6, seed=16)[:N]; print('heart', round(time.time() - t0, 1))

# ---- 8. glass: small bells that answer each other, for space and for the net
if want('glass'):
    x = buf(); h = buf(); r = np.random.default_rng(44)
    for i, (b, mid, top) in enumerate(CH):
        two = parts(mid); tt = parts(top); last = None
        for k in range(32):
            ns = (two[0] if len(two) == 1 or k < 16 else two[1])[0]; tn = (tt[0] if len(tt) == 1 or k < 16 else tt[1])[0]; al = sorted(set([n + 12 for n in ns] + [n + 12 for n in tn] + [n + 24 for n in ns[:2]])); wave = .5 + .5 * np.sin(2 * np.pi * (i * 32 + k) / 128 - 1.3)
            if r.random() > (.20 + .28 * wave) * (1.5 if k % 4 == 0 else 1.0 if k % 2 == 0 else .7): continue
            c = [a for a in al if a != last]; j = int(np.clip(r.normal(len(c) * (.35 + .4 * wave), 1.6), 0, len(c) - 1)); last = c[j]; g = r.uniform(.5, 1.0) * np.interp(last, [74, 94], [1, .62])
            bell(x, i * CT + k * .125 + r.normal(0, .004), last, .105 * g, dec=(1.3, .7, .22, .05), A=.0025, pan=r.uniform(-.8, .8))
        for j, m in enumerate(tt[0][0]):   # and something like a finger on the rim
            for d in (-3, 3): bell(h, i * CT + .3 * j, m + 12, .020, (1, 2, 3), (1, .16, .05), (1.6, 1.2, .8), A=1.1, pan=.6 * np.sign(d) * (1 - j * .4))
    y = x + h; y = eq(y, [(20, -60), (300, -8), (600, 0), (6000, 0), (12000, -3)]); out['glass'] = y * .8 + echo(x, .375, .55, 7, .42, 500, 6500) + reverb(y, .75, low=4.5, mid=4.6, high=2.6, pre=.04, seed=18); print('glass', round(time.time() - t0, 1))

# ---- even out, and write
AIM = dict(pad=-21, theme=-20, flow=-21.5, strings=-19.5, pulse=-18.5, drums=-18, heart=-22, glass=-22.5)
for k, x in out.items():
    x = x - x.mean(0); a, _ = lufs(np.tile(x, (max(1, 960000 // len(x) + 1), 1))); x = limit(x * 10 ** ((AIM[k] - a) / 20), .84); np.save(f'out/{k}.npy', x.astype(np.float32)) if os.path.isdir('out') else (os.makedirs('out'), np.save(f'out/{k}.npy', x.astype(np.float32))); print(k, 'was', a, 'now', lufs(np.tile(x, (max(1, 960000 // len(x) + 1), 1))), 'join', round(float(np.abs(x[0] - x[-1]).max()), 4), 'typical step', round(float(np.abs(np.diff(x, axis=0)).mean()), 4))
print('done', round(time.time() - t0, 1))
