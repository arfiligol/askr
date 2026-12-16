// The Purcell filter deck's model and plot helpers. Load it after
// ../../deck-kit/figure-kit.js and before the figure scripts; it defines
// window.PurcellKit.
//
// The physics follows SCQ Design KB · purcell-filter and transmission-zero
// (OrcaLovePenguin/SCQ-Design@d7c233e, docs/knowledge/). Inside the model a
// frequency f is ω/2π in GHz and every rate (g, κ, Γ) is divided by 2π and in
// GHz too; only the labels change unit. The numbers are the KB's illustrative
// example: ω_r/2π = 7 GHz, ω_q/2π = 6 GHz (Δ/2π = −1 GHz), g/2π = 100 MHz,
// κ_r/2π = 10 MHz, κ_f/2π = 200 MHz and ω_f = ω_r.
window.PurcellKit = (() => {
  const kit = window.FigureKit;

  // ---- Model ----
  const F_R = 7; // readout resonator ω_r/2π
  const F_Q = 6; // qubit ω_q/2π
  const F_F = 7; // filter ω_f/2π
  const G = 0.1; // g/2π
  const KAPPA_R = 0.01; // κ_r/2π
  const KAPPA_F = 0.2; // κ_f/2π
  // How far below the real axis the notch's zero sits, Im ω̃_z/2π (illustrative).
  // A zero off the axis leaves a finite notch (KB transmission-zero).
  const ZERO_LOSS = 0.01;

  // The share of the qubit's excitation in the resonator, (g/Δ)², Δ = ω_q − ω_r.
  const share = (fq = F_Q, fr = F_R) => (G / (fq - fr)) ** 2;
  // No filter: the resonator couples to the line through a capacitor, so
  // κ(ω) ∝ ω² and κ(ω_r) = κ_r.
  const kappaBare = (f) => KAPPA_R * (f / F_R) ** 2;
  // Bandpass filter: the Lorentzian of width κ_f at ω_f, with J chosen so that
  // κ(ω_r) = κ_r (KB eq-lorentzian).
  const lorentz = (f) => 1 / (1 + (4 * (f - F_F) ** 2) / KAPPA_F ** 2);
  const kappaBandpass = (f) => (KAPPA_R * lorentz(f)) / lorentz(F_R);
  // A readout–filter coupling Y_c(ω) = −iωC_m + i/(ωL_m) ∝ (ω² − ω_z²)/ω has
  // its zero at ω_z; the loss puts it at ω̃_z = ω_z − i·ZERO_LOSS. κ(ω) scales
  // as |Y_c|² (KB purcell-filter step 4, with ωC_c replaced by Y_c), so the
  // notch multiplies the bandpass by |Y_c(ω)/Y_c(ω_r)|², which keeps κ_r.
  const coupling = (f, fz, loss = ZERO_LOSS) => {
    const zr = fz * fz - loss * loss; // Re ω̃_z²
    const zi = -2 * fz * loss; // Im ω̃_z²
    return Math.hypot(f * f - zr, -zi) / f;
  };
  const notch = (f, fz, loss = ZERO_LOSS) => (coupling(f, fz, loss) / coupling(F_R, fz, loss)) ** 2;
  const kappaBoth = (f, fz = F_Q) => kappaBandpass(f) * notch(f, fz);
  // Γ_P/2π ≈ (g/Δ)² κ(ω_q)/2π (KB eq-purcell).
  const purcell = (kappaAtQubit, fq = F_Q) => share(fq) * kappaAtQubit;
  // T₁ in µs from Γ_P/2π in GHz: T₁ = 1/Γ_P, and Γ_P = 2π × (Γ_P/2π).
  const t1 = (gammaOver2pi) => 1e-3 / (kit.TURN * gammaOver2pi);

  // ---- Numbers for labels ----
  const trim = (value, digits) => {
    const text = Number(value.toPrecision(digits)).toString();
    return text.includes("e") ? value.toFixed(0) : text;
  };
  // A time in µs as "16 ns", "1.6 µs", "161 µs", "1.4 s".
  const time = (micro, digits = 2) => {
    if (micro < 1) return `${trim(micro * 1000, digits)} ns`;
    if (micro < 1000) return `${trim(micro, micro >= 100 ? 3 : digits)} µs`;
    if (micro < 1e6) return `${trim(micro / 1000, digits)} ms`;
    return `${trim(micro / 1e6, digits)} s`;
  };
  // A rate/2π in GHz as "10 MHz", "99 kHz".
  const rate = (ghz, digits = 2) => {
    if (ghz >= 1) return `${trim(ghz, digits)} GHz`;
    if (ghz >= 1e-3) return `${trim(ghz * 1e3, digits)} MHz`;
    if (ghz >= 1e-6) return `${trim(ghz * 1e6, digits)} kHz`;
    return `${trim(ghz * 1e9, digits)} Hz`;
  };
  // A factor as "×101", "×8600".
  const factor = (value) => `×${value >= 1000 ? Math.round(value / 100) * 100 : trim(value, value >= 100 ? 3 : 2)}`;

  // ---- Complex numbers, for the path sums ----
  const complex = (re, im = 0) => ({ re, im });
  const add = (a, b) => complex(a.re + b.re, a.im + b.im);
  const times = (a, b) => complex(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
  const abs = (a) => Math.hypot(a.re, a.im);
  const polar = (length, angle) => complex(length * Math.cos(angle), length * Math.sin(angle));

  // The path through a notch resonator side-coupled to a feedline, in the KB's
  // e^{−iωt} convention: S₂₁ = 1 − a e^{iφ}(κ/2)/(κ/2 − i(ω − ω₀)), with
  // x = (ω − ω₀)/κ. a = κ_ext/κ and φ = 0 is the matched case (KB
  // transmission-zero, after Probst et al. 2015); φ ≠ 0 is a mismatch phase.
  const resonatorPath = (x, a = 1, phi = 0) => {
    const lorentzian = complex(1 / (1 + 4 * x * x), (2 * x) / (1 + 4 * x * x)); // 1/(1 − 2ix)
    return times(polar(-a, phi), lorentzian);
  };
  const s21 = (x, a = 1, phi = 0) => add(complex(1), resonatorPath(x, a, phi));

  // ---- Plotting ----
  // Axes in a box { left, right, top, bottom }. x is linear; y is linear or,
  // with log: true, logarithmic. Returns px and py and draws ticks and labels.
  const axes = (parent, box, { x, y, log = false, xTicks = [], yTicks = [], xFormat = String, yFormat = String, grid = true }) => {
    const group = kit.svg("g", {}, parent);
    const px = (value) => kit.lerp(box.left, box.right, (value - x[0]) / (x[1] - x[0]));
    const toUnit = log
      ? (value) => (Math.log10(Math.max(value, 1e-30)) - Math.log10(y[0])) / (Math.log10(y[1]) - Math.log10(y[0]))
      : (value) => (value - y[0]) / (y[1] - y[0]);
    const py = (value) => kit.lerp(box.bottom, box.top, kit.clamp(toUnit(value), -0.02, 1.02));
    for (const tick of yTicks) {
      if (grid) kit.line(group, box.left, py(tick), box.right, py(tick), { class: "rf-stroke rf-line", "stroke-width": 1.1 });
      kit.text(group, box.left - 10, py(tick) + 6, yFormat(tick), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    }
    kit.line(group, box.left, box.bottom, box.right, box.bottom, { class: "rf-stroke rf-muted", "stroke-width": 1.3 });
    for (const tick of xTicks) {
      kit.line(group, px(tick), box.bottom, px(tick), box.bottom + 5, { class: "rf-stroke rf-muted", "stroke-width": 1.2 });
      kit.text(group, px(tick), box.bottom + 26, xFormat(tick), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    }
    return { px, py, group, box };
  };
  // "10⁻²" style labels for a log axis.
  const SUPERSCRIPT = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
  const power = (value) => {
    const exponent = Math.round(Math.log10(value));
    if (exponent === 0) return "1";
    if (exponent === 1) return "10";
    return `10${String(exponent).split("").map((c) => SUPERSCRIPT[c]).join("")}`;
  };
  const sample = (plot, f, from, to, count = 361) => kit.polyline(Array.from({ length: count }, (_, i) => {
    const value = from + ((to - from) * i) / (count - 1);
    return [plot.px(value), plot.py(f(value))];
  }));

  // An arrow from (x0, y0) to (x1, y1): a shaft and an open head.
  const arrow = (parent, attributes = {}) => {
    const path = kit.svg("path", { class: "rf-stroke", "stroke-width": 3, ...attributes }, parent);
    return {
      path,
      to(x0, y0, x1, y1, size = 11) {
        const length = Math.hypot(x1 - x0, y1 - y0);
        if (length < 1.5) return kit.set(path, { d: "" });
        const angle = Math.atan2(y1 - y0, x1 - x0);
        return kit.set(path, { d: `M${x0.toFixed(1)} ${y0.toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)} ${kit.head(x1, y1, angle, Math.min(size, length * 0.6))}` });
      }
    };
  };

  // A vertical frequency marker with its label on top.
  const marker = (parent, plot, f, label, className, { dash = "4 5", above = 14 } = {}) => {
    const group = kit.svg("g", { class: className }, parent);
    kit.line(group, plot.px(f), plot.box.top - 4, plot.px(f), plot.box.bottom, { "stroke-width": 1.6, "stroke-dasharray": dash });
    kit.text(group, plot.px(f), plot.box.top - above, label, { class: "rf-label", "text-anchor": "middle" });
    return group;
  };

  return {
    F_R, F_Q, F_F, G, KAPPA_R, KAPPA_F, ZERO_LOSS,
    share, kappaBare, lorentz, kappaBandpass, coupling, notch, kappaBoth, purcell, t1,
    time, rate, factor, trim,
    complex, add, times, abs, polar, resonatorPath, s21,
    axes, power, sample, arrow, marker
  };
})();
