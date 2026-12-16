// The S₂₁ deck's model, synthetic data and fits. Load it after
// ../../deck-kit/figure-kit.js and before the figure scripts; it defines
// window.S21Kit.
//
// The physics follows SCQ Design KB · resonator-spectroscopy and
// complex-coupling-quality-factor (OrcaLovePenguin/SCQ-Design@d7c233e,
// docs/knowledge/), in the KB's e^{−iωt} convention:
//
//   S₂₁(ω) = a_env e^{−iα_env} e^{iωτ} [1 − (Q_l/Q̂_c) / (1 − 2iQ_l(ω − ω_r)/ω_r)]
//
// A frequency f is ω/2π in GHz and a delay τ is in ns, so 2πfτ is the phase in
// radians. The figures remove the delay as e^{−i2π(f − f_c)τ} about the
// sweep's centre f_c: the constant e^{−i2πf_cτ} only turns the whole picture
// and joins α_env, which the normalisation by S∞ divides out anyway.
//
// The device is the KB's self-test example (complex-coupling-quality-factor,
// self-test 2): Q_l = 9000, |Q̂_c| = 10⁴, φ = 0.3, at 6 GHz. The chain values
// and the noise are illustrative, chosen here.
window.S21Kit = (() => {
  const kit = window.FigureKit;
  const { complex, add, subtract, times, divide, abs, phase, polar } = kit;

  // ---- The synthetic sweep ----
  const F_C = 6; // GHz: sweep centre, and ω_r/2π
  const DEVICE = { fr: 6, ql: 9000, qcAbs: 1e4, phi: 0.3 };
  const CHAIN = { a: 0.42, alpha: 1.1, tau: 55 }; // gain, phase (rad), delay (ns)
  const SPAN = 0.008; // GHz either side of f_c: ±8 MHz, twelve linewidths
  const POINTS = 641;
  const SNR = 300; // circle radius over the noise per quadrature (Probst et al. 2015, Eq. 14)
  const SEED = 161;

  // 1/Q_c = Re(1/Q̂_c) = cos φ/|Q̂_c| and 1/Q_i = 1/Q_l − 1/Q_c (KB eq-result).
  const lossOf = ({ ql, qcAbs, phi }) => {
    const qc = qcAbs / Math.cos(phi);
    return { qc, qi: 1 / (1 / ql - 1 / qc) };
  };
  // The other way round, from the two losses: 1/Q_l = 1/Q_i + 1/Q_c.
  const loaded = (qi, qc) => 1 / (1 / qi + 1 / qc);

  // The bracket of the KB's model: the device between the reference planes.
  const device = (f, { fr, ql, qcAbs, phi }) => {
    const eta = (2 * ql * (f - fr)) / fr;
    // (Q_l/Q̂_c)/(1 − iη) with Q_l/Q̂_c = (Q_l/|Q̂_c|) e^{−iφ}
    return subtract(complex(1), divide(polar(ql / qcAbs, -phi), complex(1, -eta)));
  };
  // The chain outside the planes, about the centre f_c.
  const chain = (f, { a, alpha, tau }) => polar(a, -alpha + kit.TURN * (f - F_C) * tau);
  // Multiply by e^{−i2π(f − f_c)τ}, or by the fraction u of it.
  const removeDelay = (f, z, tau, u = 1) => times(z, polar(1, -kit.TURN * (f - F_C) * tau * u));

  // Gaussian noise from a seeded generator (Box–Muller).
  const gaussian = (seed) => {
    const uniform = kit.random(seed);
    return () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(kit.TURN * uniform());
  };
  const frequencies = (count = POINTS, span = SPAN, centre = F_C) =>
    Array.from({ length: count }, (_, i) => centre - span + (2 * span * i) / (count - 1));

  // A sweep: f, the raw S₂₁ with chain and noise, and the noise-free device.
  // sigma is the noise per quadrature in units of the raw circle's radius.
  const sweep = ({ device: d = DEVICE, chain: c = CHAIN, f = frequencies(), snr = SNR, seed = SEED } = {}) => {
    const noise = gaussian(seed);
    const radius = (c.a * d.ql) / (2 * d.qcAbs);
    const sigma = radius / snr;
    const clean = f.map((x) => device(x, d));
    const raw = f.map((x, i) => add(times(chain(x, c), clean[i]), complex(sigma * noise(), sigma * noise())));
    return { f, raw, clean, device: d, chain: c, snr };
  };
  // A normalised sweep of the device alone (S∞ = 1), with noise: what is left
  // after a calibrated chain is divided out.
  const normalisedSweep = ({ device: d = DEVICE, f, snr = SNR, seed = SEED }) => {
    const noise = gaussian(seed);
    const sigma = d.ql / (2 * d.qcAbs) / snr;
    return f.map((x) => add(device(x, d), complex(sigma * noise(), sigma * noise())));
  };

  // ---- Fits ----
  // Algebraic circle fit with Pratt's constraint, by Chernov's Newton
  // iteration from zero to the smallest non-negative root (Chernov & Lesort
  // 2005); Probst et al. (2015) Sec. II solve the same problem.
  const circleFit = (points) => {
    const n = points.length;
    const x0 = points.reduce((s, p) => s + p.re, 0) / n;
    const y0 = points.reduce((s, p) => s + p.im, 0) / n;
    let mxx = 0, myy = 0, mxy = 0, mxz = 0, myz = 0, mzz = 0;
    for (const p of points) {
      const x = p.re - x0;
      const y = p.im - y0;
      const z = x * x + y * y;
      mxx += x * x; myy += y * y; mxy += x * y; mxz += x * z; myz += y * z; mzz += z * z;
    }
    mxx /= n; myy /= n; mxy /= n; mxz /= n; myz /= n; mzz /= n;
    const mz = mxx + myy;
    const cov = mxx * myy - mxy * mxy;
    const a2 = 4 * cov - 3 * mz * mz - mzz;
    const a1 = mzz * mz + 4 * cov * mz - mxz * mxz - myz * myz - mz * mz * mz;
    const a0 = mxz * mxz * myy + myz * myz * mxx - mzz * cov - 2 * mxz * myz * mxy + mz * mz * cov;
    let eta = 0;
    let value = Infinity;
    for (let i = 0; i < 40; i += 1) {
      const previous = value;
      value = a0 + eta * (a1 + eta * (a2 + 4 * eta * eta));
      if (Math.abs(value) > Math.abs(previous)) { eta = 0; break; }
      const slope = a1 + eta * (2 * a2 + 16 * eta * eta);
      const next = Math.max(0, eta - value / slope);
      if (next === 0 || Math.abs((next - eta) / next) < 1e-12) { eta = next; break; }
      eta = next;
    }
    const det = eta * eta - eta * mz + cov;
    const cx = (mxz * (myy - eta) - myz * mxy) / det / 2;
    const cy = (myz * (mxx - eta) - mxz * mxy) / det / 2;
    return { centre: complex(cx + x0, cy + y0), radius: Math.sqrt(cx * cx + cy * cy + mz + 2 * eta) };
  };
  // Sum of squared distances from the circle, the target of the delay search.
  const circleMisfit = (points) => {
    const { centre, radius } = circleFit(points);
    return points.reduce((s, p) => s + (abs(subtract(p, centre)) - radius) ** 2, 0);
  };

  // Solve A x = b for a small dense system (Gaussian elimination, pivoting).
  const solve = (matrix, vector) => {
    const n = vector.length;
    const m = matrix.map((row, i) => [...row, vector[i]]);
    for (let c = 0; c < n; c += 1) {
      let pivot = c;
      for (let r = c + 1; r < n; r += 1) if (Math.abs(m[r][c]) > Math.abs(m[pivot][c])) pivot = r;
      [m[c], m[pivot]] = [m[pivot], m[c]];
      if (Math.abs(m[c][c]) < 1e-300) return null;
      for (let r = c + 1; r < n; r += 1) {
        const k = m[r][c] / m[c][c];
        for (let j = c; j <= n; j += 1) m[r][j] -= k * m[c][j];
      }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r -= 1) {
      let s = m[r][n];
      for (let j = r + 1; j < n; j += 1) s -= m[r][j] * x[j];
      x[r] = s / m[r][r];
    }
    return x;
  };
  // Levenberg–Marquardt least squares with a forward-difference Jacobian.
  // steps[j] is the difference step of parameter j.
  const leastSquares = (residual, start, steps) => {
    let p = start.slice();
    let r = residual(p);
    let cost = r.reduce((s, v) => s + v * v, 0);
    let lambda = 1e-3;
    for (let iteration = 0; iteration < 80; iteration += 1) {
      const jac = p.map((_, j) => {
        const q = p.slice();
        q[j] += steps[j];
        const rq = residual(q);
        return rq.map((v, i) => (v - r[i]) / steps[j]);
      });
      const normal = jac.map((a) => jac.map((b) => a.reduce((s, v, i) => s + v * b[i], 0)));
      const gradient = jac.map((a) => a.reduce((s, v, i) => s + v * r[i], 0));
      let improved = false;
      for (let tries = 0; tries < 12 && !improved; tries += 1) {
        const damped = normal.map((row, i) => row.map((v, j) => (i === j ? v * (1 + lambda) + 1e-300 : v)));
        const delta = solve(damped, gradient.map((g) => -g));
        if (!delta) break;
        const trial = p.map((v, j) => v + delta[j]);
        const rt = residual(trial);
        const trialCost = rt.reduce((s, v) => s + v * v, 0);
        if (Number.isFinite(trialCost) && trialCost < cost) {
          const gain = (cost - trialCost) / Math.max(cost, 1e-300);
          p = trial; r = rt; cost = trialCost; lambda = Math.max(lambda / 3, 1e-12); improved = true;
          if (gain < 1e-13) return { p, cost };
        } else {
          lambda *= 4;
        }
      }
      if (!improved) break;
    }
    return { p, cost };
  };

  const unwrap = (angles) => {
    const out = angles.slice();
    for (let i = 1; i < out.length; i += 1) {
      let d = out[i] - out[i - 1];
      while (d > Math.PI) { out[i] -= kit.TURN; d -= kit.TURN; }
      while (d < -Math.PI) { out[i] += kit.TURN; d += kit.TURN; }
    }
    return out;
  };

  // θ(f) = θ₀ + 2 arctan(2Q_l(f − f_r)/f_r): the angle of each point seen from
  // the circle's centre (KB resonator-spectroscopy eq-phase). Starts from the
  // data: f_r where θ crosses the middle, Q_l from the total turn.
  const phaseFit = (f, theta) => {
    const th = unwrap(theta);
    const n = th.length;
    const middle = (th[0] + th[n - 1]) / 2;
    let fr = f[Math.floor(n / 2)];
    for (let i = 1; i < n; i += 1) {
      if ((th[i - 1] - middle) * (th[i] - middle) <= 0) {
        const u = (middle - th[i - 1]) / ((th[i] - th[i - 1]) || 1);
        fr = f[i - 1] + u * (f[i] - f[i - 1]);
        break;
      }
    }
    const turn = Math.abs(th[n - 1] - th[0]) / 2;
    const swing = (q) => Math.atan((2 * q * (f[n - 1] - fr)) / fr) - Math.atan((2 * q * (f[0] - fr)) / fr);
    let lo = 10;
    let hi = 1e7;
    for (let i = 0; i < 60; i += 1) {
      const mid = Math.sqrt(lo * hi);
      if (swing(mid) < turn) lo = mid; else hi = mid;
    }
    const sign = th[n - 1] >= th[0] ? 1 : -1;
    const start = [middle, fr - F_C, Math.sqrt(lo * hi)];
    const residual = ([t0, d, q]) => th.map((t, i) => t - (t0 + sign * 2 * Math.atan((2 * q * (f[i] - F_C - d)) / (F_C + d))));
    const { p } = leastSquares(residual, start, [1e-6, 1e-9, start[2] * 1e-6]);
    return { theta0: p[0], fr: F_C + p[1], ql: Math.abs(p[2]) };
  };

  // Steps 3 to 5 of KB resonator-spectroscopy on delay-free points: the circle,
  // the angle fit, S∞, the normalised resonance point and the Q values.
  const fitCircle = (f, z) => {
    const { centre, radius } = circleFit(z);
    const { theta0, fr, ql } = phaseFit(f, z.map((p) => phase(subtract(p, centre))));
    const sInf = add(centre, polar(radius, theta0 - Math.PI)); // S∞ = S_cen + r e^{−i(φ + α_env)}
    const atResonance = subtract(times(complex(2), divide(centre, sInf)), complex(1)); // 2 S_cen/S∞ − 1
    const diameter = subtract(complex(1), atResonance); // Q_l/Q̂_c
    const qcAbs = ql / abs(diameter);
    const phi = -phase(diameter);
    const { qc, qi } = lossOf({ ql, qcAbs, phi });
    return { centre, radius, theta0, fr, ql, sInf, atResonance, diameter, qcAbs, phi, qc, qi };
  };

  // The fit window: two 3 dB bandwidths either side of resonance,
  // 2Q_l|f − f_r|/f_r ≤ 4 (Probst et al. 2015, Sec. IV; KB).
  const fitWindow = (f, fr, ql, half = 4) => f.map((x) => Math.abs((2 * ql * (x - fr)) / fr) <= half);

  // The whole fit on a raw sweep: τ from the slope of the unwrapped phase,
  // refined until the points in the window lie closest to a circle (Probst et
  // al. 2015, Sec. III), then fitCircle.
  const fitSweep = (f, raw, { fr = F_C, ql = DEVICE.ql } = {}) => {
    const n = f.length;
    const th = unwrap(raw.map(phase));
    const fm = f.reduce((s, x) => s + x, 0) / n;
    const tm = th.reduce((s, x) => s + x, 0) / n;
    let sxy = 0;
    let sxx = 0;
    for (let i = 0; i < n; i += 1) { sxy += (f[i] - fm) * (th[i] - tm); sxx += (f[i] - fm) ** 2; }
    const tauSlope = sxy / sxx / kit.TURN;
    const inside = fitWindow(f, fr, ql);
    const fw = f.filter((_, i) => inside[i]);
    const zw = raw.filter((_, i) => inside[i]);
    const misfit = (tau) => circleMisfit(zw.map((z, i) => removeDelay(fw[i], z, tau)));
    let lo = tauSlope - 5;
    let hi = tauSlope + 5;
    const g = (Math.sqrt(5) - 1) / 2;
    for (let i = 0; i < 60; i += 1) {
      const m1 = hi - g * (hi - lo);
      const m2 = lo + g * (hi - lo);
      if (misfit(m1) < misfit(m2)) hi = m2; else lo = m1;
    }
    const tau = (lo + hi) / 2;
    const circle = fitCircle(fw, zw.map((z, i) => removeDelay(fw[i], z, tau)));
    return { tauSlope, tau, ...circle, inside };
  };

  // A symmetric Lorentzian fitted to |S₂₁|² with the far level fixed at 1:
  // |S|² = 1 − (1 − m²)/(1 + η²), η = 2Q_l(f − f_r)/f_r. Matched, the depth m
  // is Q_l/Q_i (KB resonator-spectroscopy, math details of step 5), so this
  // fit reports Q_i = Q_l/m. The magnitude alone cannot see the tilt φ.
  const lorentzFit = (f, z) => {
    const y = z.map((p) => abs(p) ** 2);
    let k = 0;
    y.forEach((v, i) => { if (v < y[k]) k = i; });
    const depth = Math.sqrt(Math.max(y[k], 1e-6));
    const half = (1 + y[k]) / 2;
    let width = 0;
    y.forEach((v, i) => { if (v < half) width = Math.max(width, Math.abs(f[i] - f[k])); });
    const start = [f[k] - F_C, Math.max(F_C / (4 * Math.max(width, 1e-6)), 100), depth];
    const model = ([d, q, m], x) => 1 - (1 - m * m) / (1 + ((2 * q * (x - F_C - d)) / (F_C + d)) ** 2);
    const { p } = leastSquares((params) => f.map((x, i) => model(params, x) - y[i]), start, [1e-9, start[1] * 1e-6, 1e-6]);
    const ql = Math.abs(p[1]);
    const m = Math.abs(p[2]);
    return { fr: F_C + p[0], ql, depth: m, qi: m > 0 ? ql / m : Infinity, model: (x) => model(p, x) };
  };

  // ---- Numbers for labels ----
  // A Q as "9.0 × 10³"; a frequency offset in MHz as "+0.33".
  const q = (value, digits = 2) => kit.scientific(value, digits);
  const mhz = (ghz, digits = 2) => {
    const v = ghz * 1e3;
    const text = Math.abs(v) < 0.5 * 10 ** -digits ? (0).toFixed(digits) : v.toFixed(digits);
    return (v > 0 && Number(text) !== 0 ? "+" : "") + text.replace("-", "−");
  };
  const signed = (value, digits = 2) => (value < 0 ? "−" : value > 0 ? "+" : "") + Math.abs(value).toFixed(digits);
  const percent = (ratio) => {
    const value = Math.round((ratio - 1) * 100);
    return value === 0 ? "±0\u00a0%" : `${value > 0 ? "+" : "−"}${Math.abs(value)}\u00a0%`;
  };

  // ---- Plot helpers ----
  // A frequency axis in MHz from f_c, with its label under the right end.
  const frequencyAxes = (parent, ctx, box, { y, yTicks, yFormat, span = SPAN, ticks, label = true }) => {
    const plot = kit.axes(parent, box, {
      x: [F_C - span, F_C + span], y, xTicks: ticks ?? [-8, -4, 0, 4, 8].map((t) => F_C + t / 1e3),
      yTicks, yFormat, xFormat: (v) => {
        const m = Math.round((v - F_C) * 1e4) / 10;
        return m === 0 ? "0" : String(m).replace("-", "−");
      }
    });
    if (label) kit.text(parent, box.right, box.bottom + 50, kit.say(ctx, { en: "*f* − 6 GHz (MHz)", "zh-TW": "*f* − 6 GHz（MHz）" }), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    return plot;
  };
  // A round-dot series drawn as one path; set(points) takes screen points.
  const dotSeries = (parent, className, size = 5, attributes = {}) => {
    const path = kit.svg("path", { class: `rf-stroke ${className}`, "stroke-width": size, "stroke-linecap": "round", ...attributes }, parent);
    return { path, set: (points) => kit.set(path, { d: kit.dots(points) }) };
  };

  // Phase labels in multiples of π/2.
  const radians = (value) => {
    const k = Math.round(value / (Math.PI / 2));
    return { "-4": "−2π", "-3": "−3π/2", "-2": "−π", "-1": "−π/2", 0: "0", 1: "π/2", 2: "π", 3: "3π/2", 4: "2π" }[k] ?? "";
  };
  // The unwrapped phase, shifted by whole turns so that the middle point lies
  // in (−π, π]: the curve stays in frame while a delay is removed.
  const phaseCurve = (z) => {
    const th = unwrap(z.map(phase));
    const middle = th[Math.floor(th.length / 2)];
    const shift = kit.TURN * Math.round(middle / kit.TURN);
    return th.map((t) => t - shift);
  };

  // Three views of one sweep that follow one frequency cursor: |S₂₁| and its
  // phase against frequency on the left, the IQ plane on the right. layout
  // gives the boxes and the plane; f is the sweep's frequencies.
  const sweepViews = (root, ctx, f, layout) => {
    const say = (labels) => kit.say(ctx, labels);
    const mag = frequencyAxes(root, ctx, layout.magnitude.box, { y: layout.magnitude.y, yTicks: layout.magnitude.ticks, yFormat: (v) => String(v), label: false });
    kit.text(root, layout.magnitude.box.left - 10, layout.magnitude.box.top - 14, "|*S*_{21}|", { class: "rf-label rf-small rf-accent", "text-anchor": "end" });
    const ph = frequencyAxes(root, ctx, layout.phase.box, { y: layout.phase.y, yTicks: layout.phase.ticks, yFormat: radians });
    kit.text(root, layout.phase.box.left - 10, layout.phase.box.top - 14, say({ en: "arg *S*_{21}", "zh-TW": "arg *S*_{21}" }), { class: "rf-label rf-small rf-accent", "text-anchor": "end" });
    const iq = kit.plane(root, { ...layout.iq, labels: ["*I*", "*Q*"] });
    const layers = {
      faint: kit.svg("g", { class: "rf-muted", opacity: 0.5 }, root),
      data: kit.svg("g", {}, root),
      cursor: kit.svg("g", {}, root)
    };
    const series = {
      magFaint: dotSeries(layers.faint, "", 3),
      phFaint: dotSeries(layers.faint, "", 3),
      mag: dotSeries(layers.data, "rf-accent", 4.5),
      ph: dotSeries(layers.data, "rf-accent", 4.5),
      iq: dotSeries(layers.data, "rf-accent", 4.5)
    };
    const guide = kit.svg("g", { class: "rf-text", opacity: 0 }, layers.cursor);
    const magLine = kit.line(guide, 0, layout.magnitude.box.top, 0, layout.magnitude.box.bottom, { "stroke-width": 1.4, "stroke-dasharray": "3 5" });
    const phLine = kit.line(guide, 0, layout.phase.box.top, 0, layout.phase.box.bottom, { "stroke-width": 1.4, "stroke-dasharray": "3 5" });
    const marks = kit.svg("g", { class: "rf-accent" }, guide);
    const magDot = kit.svg("circle", { r: 7.5, class: "rf-fill" }, marks);
    const phDot = kit.svg("circle", { r: 7.5, class: "rf-fill" }, marks);
    const vector = kit.arrow(marks, { "stroke-width": 3.4 });
    let z = [];
    let th = [];
    return {
      mag, ph, iq, layers,
      // Draw the sweep; shown[i] false leaves a point out of the coloured series
      // (it stays faint on the two frequency plots when faint is true).
      draw(values, { shown = null, faint = false } = {}) {
        z = values;
        th = phaseCurve(values);
        const keep = (i) => !shown || shown[i];
        series.mag.set(f.flatMap((x, i) => (keep(i) ? [[mag.px(x), mag.py(abs(z[i]))]] : [])));
        series.ph.set(f.flatMap((x, i) => (keep(i) ? [[ph.px(x), ph.py(th[i])]] : [])));
        series.iq.set(z.flatMap((p, i) => (keep(i) ? [iq.at(p)] : [])));
        series.magFaint.set(faint ? f.map((x, i) => [mag.px(x), mag.py(abs(z[i]))]) : []);
        series.phFaint.set(faint ? f.map((x, i) => [ph.px(x), ph.py(th[i])]) : []);
      },
      // Put the cursor on point i, or hide it with null.
      cursor(i) {
        kit.set(guide, { opacity: i === null ? 0 : 1 });
        if (i === null) return;
        const x = f[i];
        kit.set(magLine, { x1: mag.px(x), x2: mag.px(x) });
        kit.set(phLine, { x1: ph.px(x), x2: ph.px(x) });
        kit.set(magDot, { cx: mag.px(x), cy: mag.py(abs(z[i])) });
        kit.set(phDot, { cx: ph.px(x), cy: ph.py(th[i]) });
        const [x0, y0] = iq.at(complex(0));
        const [x1, y1] = iq.at(z[i]);
        vector.to(x0, y0, x1, y1, 13);
      },
      // The point index nearest to screen x on either frequency plot.
      indexAt(x) {
        const value = F_C - SPAN + ((x - mag.box.left) / (mag.box.right - mag.box.left)) * 2 * SPAN;
        return Math.round(kit.clamp((value - f[0]) / (f[f.length - 1] - f[0])) * (f.length - 1));
      },
      phaseAt: (i) => th[i]
    };
  };

  return {
    F_C, DEVICE, CHAIN, SPAN, POINTS, SNR, SEED,
    lossOf, loaded, device, chain, removeDelay, frequencies, sweep, normalisedSweep, gaussian,
    circleFit, phaseFit, fitCircle, fitSweep, lorentzFit, fitWindow, unwrap, leastSquares,
    q, mhz, signed, percent, radians,
    frequencyAxes, dotSeries, phaseCurve, sweepViews
  };
})();
