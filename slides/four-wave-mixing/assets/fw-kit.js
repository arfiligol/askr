// The four-wave-mixing deck's models. Load it after ../../deck-kit/figure-kit.js
// and before the figure scripts; it defines window.FwmKit.
//
// Conventions follow SCQ Design KB (OrcaLovePenguin/SCQ-Design@d7c233e,
// docs/knowledge/): the time factor e^{−iωt}, the junction phase φ, the
// critical current I_c. Every number is illustrative.
//
// Resonant amplifier: Roy & Devoret, C. R. Physique 17, 740 (2016). With
// equal port rates κ and the pump at the mode's centre, Eqs. (58), (62) and
// (63) give the reflection gain at the signal detuning δ = ω_s − ω_p, in
// u = 2δ/κ and ρ = 2g/κ:
//
//   G(u) = (1 + u² + ρ²)² / [(1 − u² − ρ²)² + 4u²],  G(0) = [(1 + ρ²)/(1 − ρ²)]²  (Eq. 65)
//
// Traveling-wave amplifier: O'Brien et al., PRL 113, 157001 (2014). In the
// KB's convention, with waves e^{i(kx − ωt)} along +x and amplitudes scaled so
// that |a_s|² − |a_i|² is conserved, their Eqs. (1)–(2) read
//
//   da_s/dx = iγ a_i* e^{iΔk x},  da_i/dx = iγ a_s* e^{iΔk x},
//
// with Δk = 2k_p − k_s − k_i + Δk_NL, Δk_NL = 2α_p − α_s − α_i (their Eq. 26).
// The self- and cross-phase shifts and the coupling keep the line's own wave
// numbers but drop dispersion in their coefficients (their Eqs. 16–18 and 21):
// α_p = εk_p, α_s = 2εk_s, α_i = 2εk_i, γ = ε√(k_s k_i), ε = (I_p/I_c)²/16. In a
// dispersion-free line Δk_NL is then −2εk_p, their p. 2. Every slide uses this
// one Δk, for its plotted budget and its gain alike. For a_s(0) = 1, a_i(0) = 0
// the solution (their Eq. 3) is
//
//   a_s = [C(x) − i(Δk/2)S(x)] e^{iΔk x/2},  a_i = iγ S(x) e^{iΔk x/2},
//   C = cosh gx, S = sinh(gx)/g, g² = γ² − (Δk/2)²  (their Eq. 27),
//
// so the signal power gain is G = 1 + γ²S². The line's dispersion is the Bloch
// condition of their unit cell (Appendix 2, Eqs. 28–31).
window.FwmKit = (() => {
  const kit = window.FigureKit;
  const { complex, times, polar } = kit;
  const TURN = kit.TURN;

  // ---- Numbers for labels ----
  const dB = (gain) => 10 * Math.log10(gain);
  const minus = (text) => String(text).replace(/-/g, "−");
  const fixed = (value, digits = 1) => minus(value.toFixed(digits));

  // ---- Resonant amplifier (Roy & Devoret 2016) ----
  const jpaGain = (u, rho) => {
    const top = 1 + u * u + rho * rho;
    const a = 1 - u * u - rho * rho;
    return (top * top) / (a * a + 4 * u * u);
  };
  const jpaPeak = (rho) => ((1 + rho * rho) / (1 - rho * rho)) ** 2;
  // ρ for a chosen peak gain: √G₀ = (1 + ρ²)/(1 − ρ²).
  const rhoFor = (peak) => {
    const s = Math.sqrt(peak);
    return Math.sqrt((s - 1) / (s + 1));
  };
  // Full width at half maximum of G(δ) over κ: the half-width in u = 2δ/κ.
  // G falls from G₀ towards 1 far from the pump, so a half-maximum crossing
  // exists only when G₀ > 2 (a peak above 3 dB); below that, or if no crossing
  // is bracketed, the width is NaN: there is no half-maximum width.
  const jpaWidth = (rho) => {
    const half = jpaPeak(rho) / 2;
    if (!(half > 1)) return NaN;
    let lo = 0;
    let hi = 4;
    while (jpaGain(hi, rho) > half && hi < 1e6) hi *= 2;
    if (jpaGain(hi, rho) > half) return NaN;
    for (let i = 0; i < 80; i += 1) {
      const mid = (lo + hi) / 2;
      if (jpaGain(mid, rho) > half) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  };
  const JPA = { f0: 5, kappa: 0.2 }; // GHz: centre and κ/2π

  // ---- The line: O'Brien et al.'s unit cell (Fig. 1 caption) ----
  // L series inductance of a junction, Cj its capacitance, C the shunt
  // capacitance, Cc, Cr, Lr the coupled LC resonator of each cell.
  const LINE = { L: 100e-12, Cj: 329e-15, C: 39e-15, Cc: 10e-15, Cr: 7.036e-12, Lr: 100e-12, cells: 2000 };
  const ZERO = 1 / (TURN * Math.sqrt(LINE.Lr * LINE.Cr)) / 1e9; // GHz, 6.000: the resonators short nothing here
  const POLE = 1 / (TURN * Math.sqrt(LINE.Lr * (LINE.Cr + LINE.Cc))) / 1e9; // GHz, 5.996: the resonators' pole
  const PUMP = 0.53; // I_p/I_c, chosen so that the matched line gives about 20 dB
  const SIGNAL = 5; // GHz

  // The shunt seen at frequency f (GHz): C plus the resonator branch, which
  // acts as Cc(1 − f²/f_zero²)/(1 − f²/f_pole²). Without resonators the shunt
  // is C + Cc, so the line keeps its impedance and low-frequency speed.
  const shunt = (f, resonators = true) => {
    if (!resonators) return LINE.C + LINE.Cc;
    return LINE.C + (LINE.Cc * (1 - (f / ZERO) ** 2)) / (1 - (f / POLE) ** 2);
  };
  // k·a in radians per cell from cos ka = 1 − ω²L C_eff/[2(1 − ω²L C_j)];
  // NaN in a stop band, where k is imaginary.
  const wave = (f, resonators = true) => {
    const w = TURN * f * 1e9;
    const x = (w * w * LINE.L * shunt(f, resonators)) / (1 - w * w * LINE.L * LINE.Cj);
    return x > 0 && x < 4 ? 2 * Math.asin(Math.sqrt(x) / 2) : NaN;
  };
  // The straight part of k(ω): the low-frequency slope, per GHz.
  const SLOPE = wave(1e-3, false) / 1e-3;
  const bend = (f, resonators = true) => wave(f, resonators) - SLOPE * f;

  // The phase-matching budget of one signal frequency for a pump at fp (GHz)
  // and current ratio I_p/I_c, per cell: the Kerr part is 2α_p − α_s − α_i of
  // the per-wave shifts in `shift`, the same lifts the bend plots draw.
  const budget = (fs, fp, ratio = PUMP, resonators = true) => {
    const fi = 2 * fp - fs;
    const ks = wave(fs, resonators);
    const kp = wave(fp, resonators);
    const ki = wave(fi, resonators);
    const eps = (ratio * ratio) / 16;
    const shift = { p: eps * kp, s: 2 * eps * ks, i: 2 * eps * ki };
    const linear = 2 * kp - ks - ki;
    const kerr = 2 * shift.p - shift.s - shift.i;
    return { fs, fp, fi, ks, kp, ki, eps, linear, kerr, dk: linear + kerr, gamma: eps * Math.sqrt(ks * ki), shift };
  };

  // C(x) and S(x) of the solution, for real, zero or imaginary g.
  const parts = (gamma, dk, x) => {
    const g2 = gamma * gamma - (dk * dk) / 4;
    if (g2 > 1e-12 * gamma * gamma) {
      const g = Math.sqrt(g2);
      return { C: Math.cosh(g * x), S: Math.sinh(g * x) / g, g2 };
    }
    if (g2 < -1e-12 * gamma * gamma) {
      const m = Math.sqrt(-g2);
      return { C: Math.cos(m * x), S: Math.sin(m * x) / m, g2 };
    }
    return { C: 1, S: x, g2: 0 };
  };
  const signalGain = (gamma, dk, x) => {
    const { S } = parts(gamma, dk, x);
    return 1 + gamma * gamma * S * S;
  };
  const amplitudes = (gamma, dk, x) => {
    const { C, S } = parts(gamma, dk, x);
    const turn = polar(1, (dk * x) / 2);
    return { s: times(complex(C, -(dk / 2) * S), turn), i: times(complex(0, gamma * S), turn) };
  };

  // The pump frequency that zeroes Δk at the signal, just below the pole.
  const matchPump = (fs = SIGNAL, ratio = PUMP) => {
    let lo = 5.8;
    let hi = POLE - 1e-6;
    const f = (fp) => budget(fs, fp, ratio).dk;
    for (let i = 0; i < 80; i += 1) {
      const mid = (lo + hi) / 2;
      if (f(lo) * f(mid) <= 0) hi = mid; else lo = mid;
    }
    return (lo + hi) / 2;
  };
  const MATCHED = matchPump();
  // The deck's line: with resonators, pumped at MATCHED; and the same line
  // without them, pumped at the same frequency and current.
  const DEVICE = budget(SIGNAL, MATCHED);
  const BARE = budget(SIGNAL, MATCHED, PUMP, false);
  const LENGTH = LINE.cells;

  // ---- Bessel functions, for the pumped inductance ----
  // J_n(x) by its power series; enough terms for |x| ≤ 4.
  const bessel = (n, x) => {
    let sum = 0;
    let term = (x / 2) ** n;
    for (let m = 1; m <= n; m += 1) term /= m;
    for (let m = 0; m < 30; m += 1) {
      sum += term;
      term *= -((x / 2) ** 2) / ((m + 1) * (m + 1 + n));
    }
    return sum;
  };

  // ---- Plot helpers ----
  // A path through f(x) for x in [from, to], broken where f is not finite.
  const trace = (plot, f, from, to, count = 401) => {
    let d = "";
    let pen = false;
    for (let i = 0; i < count; i += 1) {
      const x = from + ((to - from) * i) / (count - 1);
      const y = f(x);
      if (!Number.isFinite(y)) {
        pen = false;
        continue;
      }
      d += `${pen ? "L" : "M"}${plot.px(x).toFixed(1)} ${plot.py(y).toFixed(1)} `;
      pen = true;
    }
    return d.trim();
  };
  // A two-stop control (0 or 1) read as a boolean.
  const isOn = (input) => Number(input?.value ?? 0) >= 0.5;

  return {
    dB, minus, fixed,
    jpaGain, jpaPeak, rhoFor, jpaWidth, JPA,
    LINE, ZERO, POLE, PUMP, SIGNAL, shunt, wave, SLOPE, bend, budget,
    parts, signalGain, amplitudes, matchPump, MATCHED, DEVICE, BARE, LENGTH,
    bessel, trace, isOn
  };
})();
