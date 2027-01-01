// "Why the fringe fades" and "Echo: run the film backwards": many repetitions
// seen from above the north pole.
//
// The top view looks down from +z: y points right and x points down, so free
// precession about −z (Δ > 0) turns clockwise on screen, from +y toward +x.
// A vector at angle θ from +y sits at (x, y) = (sin θ, cos θ). After the
// second π/2 pulse (about −x), z = −y, so P₁ = ½(1 + y).
//
// Dephasing: each faint arrow is one repetition with detuning Δ₀ + δ, where
// δ runs over 24 quantiles of a Lorentzian of half-width γ = 1/T₂*. The bold
// arrow is the exact ensemble average, e^(−γτ) along the Δ₀τ direction, so
// the fringe envelope is exactly exponential. A Gaussian spread would give a
// Gaussian envelope; 1/f noise gives neither (SCQ Design,
// lindblad-master-equation, "when it fails").
//
// Echo: the frame turns at the mean qubit frequency (Δ₀ = 0). A π pulse
// about −x at τ/2 maps (x, y) → (x, −y), so θ → π − θ, and the same drift
// brings every static δ to −y at τ (Hahn 1950). The second run adds an
// Ornstein–Uhlenbeck detuning noise (correlation 0.1 µs) and energy decay
// T₁ = 4 µs (each arrow shrinks as e^(−t/2T₁)). The bold arrow and the trace
// are ensemble averages: exact for the static Lorentzian part, and over 400
// seeded noise realizations for the noise part; the faint arrows are 24
// members.
(() => {
  const kit = window.FigureKit;
  const COUNT_FADE = 48;
  const COUNT_ECHO = 24;
  const lorentzian = (gamma, count = COUNT_FADE) => Array.from({ length: count }, (_, k) => gamma * Math.tan(Math.PI * ((k + 0.5) / count - 0.5)));

  // ---- Top view of the equator ----
  const topView = (root, cx, cy, r, ctx, labels, count) => {
    const group = kit.svg("g", {}, root);
    kit.svg("circle", { cx, cy, r, class: "rf-fill rf-surface", opacity: 0.6 }, group);
    kit.svg("circle", { cx, cy, r, class: "rf-stroke rf-line", "stroke-width": 1.6 }, group);
    const axes = kit.svg("g", { class: "rf-muted" }, group);
    kit.line(axes, cx - r - 14, cy, cx + r + 14, cy, { "stroke-width": 1.3 });
    kit.line(axes, cx, cy - r - 14, cx, cy + r + 14, { "stroke-width": 1.3 });
    kit.text(axes, cx + r + 22, cy + 6, "+*y*", {});
    kit.text(axes, cx - r - 22, cy + 6, "−*y*", { "text-anchor": "end" });
    kit.text(axes, cx + 10, cy + r + 30, "+*x*", {});
    kit.text(axes, cx, cy - r - 24, kit.say(ctx, labels.above), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    const fan = kit.svg("g", { class: "rf-accent" }, root);
    // Faint radii plus a dot where each arrow meets the rim: the dots bunch
    // where the arrows bunch, so the fan reads even with heavy tails.
    const opacity = count > 30 ? 0.2 : 0.3;
    const faint = Array.from({ length: count }, () => kit.line(fan, cx, cy, cx, cy, { "stroke-width": 2, opacity }));
    const tips = Array.from({ length: count }, () => kit.svg("circle", { r: 4.5, class: "rf-fill", opacity: 0.55 }, fan));
    const mean = kit.svg("g", { class: "rf-accent" }, root);
    const meanLine = kit.line(mean, cx, cy, cx, cy, { "stroke-width": 6 });
    const meanTip = kit.svg("circle", { r: 8, class: "rf-fill" }, mean);
    kit.svg("circle", { cx, cy, r: 4, class: "rf-fill rf-text" }, root);
    const at = (length, theta) => [cx + r * length * Math.cos(theta), cy + r * length * Math.sin(theta)];
    // Screen: +y is right (θ = 0 → right), +x is down: a vector at angle θ
    // from +y toward +x is drawn at screen angle θ.
    return {
      faint(index, length, theta) {
        const [x, y] = at(length, theta);
        kit.set(faint[index], { x2: x, y2: y });
        kit.set(tips[index], { cx: x, cy: y });
      },
      mean(length, theta) {
        const [x, y] = at(length, theta);
        kit.set(meanLine, { x2: x, y2: y });
        kit.set(meanTip, { cx: x, cy: y });
      }
    };
  };

  const plotFrame = (root, plot, { xMax, xTicks, xLabel, yLabel, yTicks = [0, 0.5, 1] }) => {
    const px = (t) => kit.lerp(plot.left, plot.right, t / xMax);
    const py = (p) => kit.lerp(plot.bottom, plot.top, p);
    const group = kit.svg("g", {}, root);
    for (const p of yTicks) {
      kit.line(group, plot.left, py(p), plot.right, py(p), { class: "rf-stroke rf-line", "stroke-width": 1.2 });
      kit.text(group, plot.left - 12, py(p) + 6, String(p), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    }
    for (const t of xTicks) kit.text(group, px(t), plot.bottom + 26, String(t), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    kit.text(group, plot.right, plot.bottom + 54, xLabel, { class: "rf-label rf-text", "text-anchor": "end" });
    kit.text(group, plot.left - 12, plot.top - 18, yLabel, { class: "rf-label rf-text", "text-anchor": "end" });
    return { px, py };
  };

  // ---- Why the fringe fades ----
  const FADE = {
    delta: kit.TURN * 1.0, // rad/µs: Δ₀/2π = 1 MHz
    t2: 0.8, // µs: T₂*, illustrative
    tauMax: 2,
    sweep: 8, // seconds per sweep on screen
    hold: 1.4,
    rest: 0.45 // µs: resting frame, while the fan is still a fan
  };
  const FADE_LABELS = {
    aria: {
      en: "Seen from above, many faint arrows start together and fan out as the wait grows; their bold average shrinks. Beside it, the fringe traced so far gains an envelope.",
      "zh-TW": "從上往下看，許多淡色箭頭一起出發，隨等待時間散開；粗的平均箭頭變短。旁邊描出的條紋長出包絡。"
    },
    above: { en: "seen from above |0⟩", "zh-TW": "從 |0⟩ 上方往下看" },
    tau: { en: "wait *τ* (µs)", "zh-TW": "等待 *τ*（µs）" },
    envelope: { en: "exponential, *T*_2^* = 0.8 µs", "zh-TW": "指數，*T*_2^* = 0.8 µs" },
    gaussian: { en: "Gaussian, same 1/*e* time", "zh-TW": "高斯，1/*e* 時間相同" },
    average: { en: "average", "zh-TW": "平均" },
    one: { en: "one repetition", "zh-TW": "一次重複" }
  };

  window.AskrMotion.define("dephasing", (host, ctx) => {
    const say = (key) => kit.say(ctx, FADE_LABELS[key]);
    const root = kit.canvas(host, 1184, 448, say("aria"));
    const view = topView(root, 230, 214, 160, ctx, FADE_LABELS, COUNT_FADE);
    const legend = kit.svg("g", {}, root);
    kit.line(legend, 40, 436, 70, 436, { class: "rf-stroke rf-accent", "stroke-width": 2, opacity: 0.5 });
    kit.svg("circle", { cx: 70, cy: 436, r: 4.5, class: "rf-fill rf-accent", opacity: 0.55 }, legend);
    kit.text(legend, 82, 442, say("one"), { class: "rf-label rf-small rf-text" });
    kit.line(legend, 250, 436, 280, 436, { class: "rf-stroke rf-accent", "stroke-width": 6 });
    kit.text(legend, 292, 442, say("average"), { class: "rf-label rf-small rf-text" });

    const PLOT = { left: 560, right: 1150, top: 48, bottom: 330 };
    const { px, py } = plotFrame(root, PLOT, { xMax: FADE.tauMax, xTicks: [0, 0.5, 1, 1.5, 2], xLabel: say("tau"), yLabel: "*P*_1" });
    const gamma = 1 / FADE.t2;
    const spread = lorentzian(gamma);
    const fringe = (tau) => 0.5 + 0.5 * Math.exp(-gamma * tau) * Math.cos(FADE.delta * tau);
    const sample = (f, to = FADE.tauMax) => Array.from({ length: 241 }, (_, i) => {
      const tau = (to * i) / 240;
      return [px(tau), py(f(tau))];
    });
    const envelope = kit.svg("g", { class: "askr-hl-4", "data-askr-from": 1 }, root);
    for (const sign of [1, -1]) kit.svg("path", { d: kit.polyline(sample((tau) => 0.5 + sign * 0.5 * Math.exp(-gamma * tau))), class: "rf-stroke", "stroke-width": 2.2, "stroke-dasharray": "8 6" }, envelope);
    kit.text(envelope, PLOT.right, py(0.5 + 0.5 * Math.exp(-gamma * 0.5)) - 64, say("envelope"), { class: "rf-label", "text-anchor": "end" });
    const gaussian = kit.svg("g", { class: "askr-hl-4", "data-askr-from": 2 }, root);
    for (const sign of [1, -1]) kit.svg("path", { d: kit.polyline(sample((tau) => 0.5 + sign * 0.5 * Math.exp(-((gamma * tau) ** 2)))), class: "rf-stroke", "stroke-width": 1.6, "stroke-dasharray": "2 5" }, gaussian);
    kit.text(gaussian, PLOT.right, py(0.5) + 70, say("gaussian"), { class: "rf-label", "text-anchor": "end" });
    const trace = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 2.6 }, root);
    const marker = kit.svg("circle", { r: 7, class: "rf-fill rf-accent" }, root);

    return kit.timed(ctx, (step, seconds) => {
      const cycle = FADE.sweep + FADE.hold;
      const tau = Number.isFinite(seconds)
        ? Math.min(FADE.tauMax, ((seconds % cycle) / FADE.sweep) * FADE.tauMax)
        : FADE.rest;
      spread.forEach((delta, k) => {
        const theta = (FADE.delta + delta) * tau;
        view.faint(k, 1, theta);
      });
      view.mean(Math.exp(-gamma * tau), FADE.delta * tau);
      const drawnTo = Number.isFinite(seconds) ? tau : FADE.tauMax;
      kit.set(trace, { d: kit.polyline(sample(fringe, Math.max(drawnTo, 0.001))) });
      kit.set(marker, { cx: px(tau), cy: py(fringe(tau)) });
    });
  });

  // ---- Echo ----
  const ECHO = {
    tau: 2, // µs
    t2: 0.6, // µs: static spread
    t1: 4, // µs
    noise: { correlation: 0.1, sigma: 2.4 }, // µs, rad/µs
    realizations: 400,
    play: 6, // seconds for the whole wait
    flip: 0.7, // seconds for the π pulse
    hold: 1.6,
    samples: 400
  };
  const ECHO_LABELS = {
    aria: {
      en: "Seen from above, a fan of arrows opens, a pi pulse halfway mirrors it, and it closes again at the end of the wait. A plot shows the length of the average arrow dipping and recovering. A second run with fast noise and energy decay recovers only part of the way.",
      "zh-TW": "從上往下看，一把扇形的箭頭散開，中途的 π 脈衝把它鏡射，等待結束時重新聚攏。旁邊的圖是平均箭頭的長度先降後升；加上快速雜訊與能量衰減的第二次只回升一部分。"
    },
    above: { en: "seen from above |0⟩", "zh-TW": "從 |0⟩ 上方往下看" },
    time: { en: "time *t* (µs)", "zh-TW": "時間 *t*（µs）" },
    length: { en: "length of the average arrow", "zh-TW": "平均箭頭的長度" },
    pulse: { en: "*π* pulse", "zh-TW": "*π* 脈衝" },
    static: { en: "static spread only: refocused", "zh-TW": "只有靜態分布：重新聚焦" },
    noisy: { en: "+ fast noise and *T*_1: partly", "zh-TW": "＋快速雜訊與 *T*_1：只聚回一部分" },
    echoMark: { en: "echo", "zh-TW": "回波" }
  };

  // Phase noise of one realization on the time grid: the integral of an
  // Ornstein–Uhlenbeck detuning.
  const noisePhases = (draw) => {
    const normal = () => Math.sqrt(-2 * Math.log(1 - draw())) * Math.cos(kit.TURN * draw());
    const dt = ECHO.tau / ECHO.samples;
    const decay = Math.exp(-dt / ECHO.noise.correlation);
    let eta = ECHO.noise.sigma * normal();
    let phase = 0;
    const phases = [0];
    for (let i = 1; i <= ECHO.samples; i += 1) {
      phase += eta * dt;
      phases.push(phase);
      eta = eta * decay + ECHO.noise.sigma * Math.sqrt(1 - decay * decay) * normal();
    }
    return phases;
  };
  const draw = kit.random(1950);
  const NOISE = Array.from({ length: ECHO.realizations }, () => noisePhases(draw));
  const STATIC = lorentzian(1 / ECHO.t2, COUNT_ECHO);
  const ZERO = new Array(ECHO.samples + 1).fill(0);
  const grid = (t) => Math.round((kit.clamp(t, 0, ECHO.tau) / ECHO.tau) * ECHO.samples);
  const HALF = ECHO.samples / 2;

  // Angle from +y of an arrow with static detuning δ and noise phases ψ, with
  // the π pulse at τ/2: θ → π − θ, then the drift continues.
  const echoAngle = (delta, psi, t) => {
    const i = grid(t);
    if (i <= HALF) return delta * t + psi[i];
    return Math.PI - (delta * ECHO.tau / 2 + psi[HALF]) + delta * (t - ECHO.tau / 2) + (psi[i] - psi[HALF]);
  };

  // Ensemble average, signed along +y (before the pulse) or −y (after it).
  // The static Lorentzian part is exact: e^(−γ t) before, e^(−γ(τ − t)) after.
  // The noise part averages cos(ψ) over all realizations; T₁ shrinks by e^(−t/2T₁).
  const NOISE_MEAN = Array.from({ length: ECHO.samples + 1 }, (_, i) => {
    let sum = 0;
    for (const psi of NOISE) sum += Math.cos(i <= HALF ? psi[i] : psi[i] - 2 * psi[HALF]);
    return sum / NOISE.length;
  });
  const ensemble = (t, noisy) => {
    const gamma = 1 / ECHO.t2;
    const staticPart = t <= ECHO.tau / 2 ? Math.exp(-gamma * t) : Math.exp(-gamma * (ECHO.tau - t));
    const noisePart = noisy ? NOISE_MEAN[grid(t)] * Math.exp(-t / (2 * ECHO.t1)) : 1;
    return staticPart * noisePart;
  };

  window.AskrMotion.define("echo", (host, ctx) => {
    const say = (key) => kit.say(ctx, ECHO_LABELS[key]);
    const root = kit.canvas(host, 1184, 420, say("aria"));
    const view = topView(root, 230, 214, 160, ctx, ECHO_LABELS, COUNT_ECHO);
    const PLOT = { left: 600, right: 1090, top: 74, bottom: 330 };
    const { px, py } = plotFrame(root, PLOT, { xMax: ECHO.tau, xTicks: [0, 0.5, 1, 1.5, 2], xLabel: say("time"), yLabel: "" });
    kit.text(root, PLOT.left - 56, PLOT.bottom, say("length"), { class: "rf-label rf-text", transform: `rotate(-90 ${PLOT.left - 56} ${PLOT.bottom})` });
    const pulse = kit.svg("g", { class: "askr-hl-2" }, root);
    kit.svg("rect", { x: px(ECHO.tau / 2) - 5, y: PLOT.top, width: 10, height: PLOT.bottom - PLOT.top, class: "rf-fill", opacity: 0.35 }, pulse);
    kit.text(pulse, px(ECHO.tau / 2), PLOT.top - 12, say("pulse"), { class: "rf-label", "text-anchor": "middle" });
    kit.text(root, PLOT.right + 12, py(1) + 6, say("echoMark"), { class: "rf-label rf-text rf-strong" });

    // Legend above the plot.
    const legend = kit.svg("g", {}, root);
    kit.line(legend, PLOT.left - 40, 22, PLOT.left - 10, 22, { class: "rf-stroke rf-accent", "stroke-width": 3 });
    kit.text(legend, PLOT.left - 2, 28, say("static"), { class: "rf-label rf-small rf-text" });
    const noisyKey = kit.svg("g", { "data-askr-from": 1 }, legend);
    kit.line(noisyKey, PLOT.left + 290, 22, PLOT.left + 320, 22, { class: "rf-stroke askr-hl-4", "stroke-width": 3 });
    kit.text(noisyKey, PLOT.left + 328, 28, say("noisy"), { class: "rf-label rf-small rf-text" });

    const tracePoints = (noisy, to) => Array.from({ length: 201 }, (_, i) => {
      const t = (to * i) / 200;
      return [px(t), py(ensemble(t, noisy))];
    });
    const traces = [
      kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 2.8 }, root),
      kit.svg("path", { class: "rf-stroke askr-hl-4", "stroke-width": 2.8, "data-askr-from": 1 }, root)
    ];
    const marker = kit.svg("circle", { r: 7, class: "rf-fill rf-accent" }, root);

    return kit.timed(ctx, (step, seconds) => {
      const run = Math.min(step, 1);
      const noisy = run === 1;
      const flipAt = ECHO.play / 2;
      const cycle = ECHO.play + ECHO.flip + ECHO.hold;
      let t = ECHO.tau;
      let flip = 1;
      if (Number.isFinite(seconds)) {
        const s = seconds % cycle;
        if (s < flipAt) t = (s / ECHO.play) * ECHO.tau;
        else if (s < flipAt + ECHO.flip) {
          // The π pulse turns every arrow about −x; from above, y passes through 0.
          t = ECHO.tau / 2;
          flip = Math.cos(Math.PI * kit.easeInOut((s - flipAt) / ECHO.flip));
        } else t = Math.min(ECHO.tau, ((s - ECHO.flip) / ECHO.play) * ECHO.tau);
      }
      const during = flip !== 1;
      const shrink = noisy ? Math.exp(-t / (2 * ECHO.t1)) : 1;
      for (let k = 0; k < COUNT_ECHO; k += 1) {
        const angle = echoAngle(STATIC[k], noisy ? NOISE[k] : ZERO, during ? ECHO.tau / 2 : t);
        const x = Math.sin(angle) * shrink;
        const y = Math.cos(angle) * shrink * (during ? flip : 1);
        view.faint(k, Math.hypot(x, y), Math.atan2(x, y));
      }
      // The bold arrow: +y before the pulse, −y after it; the pulse flips it through 0.
      const length = ensemble(t, noisy);
      const along = during ? length * flip : t < ECHO.tau / 2 ? length : -length; // signed along +y
      view.mean(Math.abs(along), along >= 0 ? 0 : Math.PI);

      traces.forEach((trace, r) => {
        const to = r === run ? t : r < run ? ECHO.tau : 0;
        kit.set(trace, { d: to > 0.001 ? kit.polyline(tracePoints(r === 1, to)) : "", opacity: r < run ? 0.5 : 1 });
      });
      kit.set(marker, { cx: px(t), cy: py(length), class: `rf-fill ${noisy ? "askr-hl-4" : "rf-accent"}` });
    });
  });
})();
