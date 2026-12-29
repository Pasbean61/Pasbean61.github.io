// one synth note: a few detuned saws (and a square an octave down if wanted) through a 4-pole lowpass with its own envelope, added into a stereo loop
#include <math.h>
static double blep(double t, double dt) { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; }
typedef struct { double a, b; } sv;
static inline double lp(sv *s, double x, double g, double k) { double h = 1 / (1 + g * (g + k)), v1 = h * (s->a + g * (x - s->b)), v2 = s->b + g * v1; s->a = 2 * v1 - s->a; s->b = 2 * v2 - s->b; return v2; }
void note(float *out, long L, long start, long hold, double f0, int nv, const double *cents, const double *pan, double sr, double A, double D, double S, double R, double cut, double octs, double FD, double q, double amp, double sub, double drive, unsigned seed) {
  double ph[16], inc[16], gl[16], gr[16], ps = 0; sv l1 = {0, 0}, l2 = {0, 0}, r1 = {0, 0}, r2 = {0, 0}; long n = hold + (long)(R * sr * 5);
  for (int v = 0; v < nv; v++) { seed = seed * 1103515245u + 12345u; ph[v] = (seed >> 8 & 0xffff) / 65536.0; inc[v] = f0 * pow(2, cents[v] / 1200) / sr; double p = (pan[v] + 1) * M_PI / 4; gl[v] = cos(p); gr[v] = sin(p); }
  double e = 0, is = f0 * .5 / sr, rel = 0, erel = 1; double ka = 1 / (A * sr), kd = exp(-1 / (D * sr)), kr = exp(-1 / (R * sr)), kf = exp(-1 / (FD * sr)), fe = 1, dec = 1;
  for (long i = 0; i < n; i++) {
    double en; if (i * ka < 1) { double t = i * ka; en = t * t * (3 - 2 * t); } else { dec *= kd; en = S + (1 - S) * dec; } if (i >= hold) { erel *= kr; en *= erel; if (erel < 1e-4) break; }
    fe *= kf; double fc = cut * pow(2, octs * fe); if (fc > sr * .42) fc = sr * .42; double g = tan(M_PI * fc / sr), l = 0, r = 0;
    for (int v = 0; v < nv; v++) { double s = 2 * ph[v] - 1 - blep(ph[v], inc[v]); l += s * gl[v]; r += s * gr[v]; ph[v] += inc[v]; if (ph[v] >= 1) ph[v] -= 1; }
    if (sub > 0) { double s = sin(2 * M_PI * ps) * sub; l += s; r += s; ps += is; if (ps >= 1) ps -= 1; }
    l = lp(&l2, lp(&l1, l, g, 1.85), g, q); r = lp(&r2, lp(&r1, r, g, 1.85), g, q);
    if (drive > 0) { l = tanh(l * drive) / drive; r = tanh(r * drive) / drive; }
    long k = (start + i) % L; if (k < 0) k += L; out[2 * k] += l * en * amp; out[2 * k + 1] += r * en * amp;
  }
}
// a bell: sines at given ratios, each with its own decay
void bell(float *out, long L, long start, double f0, int np, const double *ratio, const double *lev, const double *dec, double sr, double A, double pan, double amp) {
  double p = (pan + 1) * M_PI / 4, gl = cos(p) * amp, gr = sin(p) * amp;
  for (int j = 0; j < np; j++) {
    double f = f0 * ratio[j]; if (f > sr * .4) continue; double w = 2 * M_PI * f / sr, k = exp(-1 / (dec[j] * sr)), e = lev[j], c = cos(w), s = sin(w), x = 0, y = 1; long n = (long)(dec[j] * sr * 7);
    for (long i = 0; i < n; i++) { double a = i / (A * sr); a = a < 1 ? a * a * (3 - 2 * a) : 1; double o = x * e * a; long t = (start + i) % L; if (t < 0) t += L; out[2 * t] += o * gl; out[2 * t + 1] += o * gr; double nx = x * c + y * s; y = y * c - x * s; x = nx; e *= k; }
  }
}
