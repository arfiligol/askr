// "One curve, three readings": an illustrative Ramsey fringe and three
// callouts that the slide's steps reveal (period, envelope, contrast).
//
// P₁(τ) = ½ + (A/2) e^(−τ/T₂*) cos(Δ_qd τ), with Δ_qd/2π = 2 MHz,
// T₂* = 1.2 µs and A = 0.84; an exponential envelope is assumed.
(() => {
  const kit = window.RamseyKit;
  const DELTA = kit.TURN * 2; // rad/µs
  const T2 = 1.2; // µs
  const A = 0.84;
  const TAU_MAX = 2;
  const PLOT = { left: 120, right: 740, top: 66, bottom: 372 };
  const px = (tau) => kit.lerp(PLOT.left, PLOT.right, tau / TAU_MAX);
  const py = (p) => kit.lerp(PLOT.bottom, PLOT.top, p);
  const envelope = (tau) => Math.exp(-tau / T2);
  const fringe = (tau) => 0.5 + (A / 2) * envelope(tau) * Math.cos(DELTA * tau);
  const sample = (f, count = 241) => Array.from({ length: count }, (_, i) => {
    const tau = (TAU_MAX * i) / (count - 1);
    return [px(tau), py(f(tau))];
  });

  const LABELS = {
    aria: {
      en: "An illustrative Ramsey fringe: the probability of reading 1 against the wait, oscillating and fading. Callouts mark the period, the envelope and the contrast.",
      "zh-TW": "示意的 Ramsey 條紋：讀到 1 的機率對等待時間振盪並衰減。標註指出週期、包絡與對比。"
    },
    axis: { en: "wait *τ* between the pulses (µs)", "zh-TW": "兩個脈衝之間的等待 *τ*（µs）" },
    period: { en: "period 2π/|*Δ*_{*qd*}|  →  detuning", "zh-TW": "週期 2π/|*Δ*_{*qd*}|  →  失諧" },
    envelope: { en: "envelope  →  phase memory", "zh-TW": "包絡  →  相位記憶" },
    envelopeSymbol: { en: "time constant *T*_2^*", "zh-TW": "時間常數 *T*_2^*" },
    contrast: { en: "contrast *A*  →  pulse and readout quality", "zh-TW": "對比 *A*  →  脈衝與讀出的品質" }
  };

  window.AskrMotion.define("answer-fringe", (host, ctx) => {
    const say = (key) => kit.say(ctx, LABELS[key]);
    const root = kit.canvas(host, 760, 440, say("aria"));

    // Axes and grid.
    const grid = kit.svg("g", { class: "rf-line" }, root);
    for (const p of [0, 0.5, 1]) {
      kit.line(grid, PLOT.left - 40, py(p), PLOT.right, py(p), { "stroke-width": 1.2 });
      kit.text(root, PLOT.left - 52, py(p) + 6, String(p), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    }
    for (const tau of [0, 0.5, 1, 1.5, 2]) {
      kit.text(root, px(tau), PLOT.bottom + 28, String(tau), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    }
    kit.text(root, PLOT.left - 52, PLOT.top - 22, "*P*_1", { class: "rf-label rf-text", "text-anchor": "end" });
    kit.text(root, PLOT.right, PLOT.bottom + 58, say("axis"), { class: "rf-label rf-text", "text-anchor": "end" });

    // Step 2: the envelope.
    const env = kit.svg("g", { class: "askr-hl-4", "data-askr-from": 2 }, root);
    for (const sign of [1, -1]) {
      kit.svg("path", { d: kit.polyline(sample((tau) => 0.5 + sign * (A / 2) * envelope(tau))), class: "rf-stroke", "stroke-width": 2, "stroke-dasharray": "8 6" }, env);
    }
    kit.text(env, PLOT.right, py(0.9), say("envelope"), { class: "rf-label", "text-anchor": "end" });
    kit.text(env, PLOT.right, py(0.9) + 26, say("envelopeSymbol"), { class: "rf-label rf-small", "text-anchor": "end" });

    // The fringe, with points every 0.05 µs.
    const curve = kit.svg("g", { class: "rf-accent" }, root);
    kit.svg("path", { d: kit.polyline(sample(fringe)), class: "rf-stroke", "stroke-width": 2, opacity: 0.6 }, curve);
    for (let i = 0; i <= 40; i += 1) {
      const tau = (TAU_MAX * i) / 40;
      kit.svg("circle", { cx: px(tau), cy: py(fringe(tau)), r: 4.5, class: "rf-fill" }, curve);
    }

    // Step 1: the period, between the peaks at 0.5 µs and 1 µs.
    const period = kit.svg("g", { class: "askr-hl-1", "data-askr-from": 1 }, root);
    const yArrow = py(0.97);
    for (const tau of [0.5, 1]) kit.line(period, px(tau), py(fringe(tau)) - 10, px(tau), yArrow - 8, { "stroke-width": 1.4, "stroke-dasharray": "3 4" });
    kit.line(period, px(0.5) + 2, yArrow, px(1) - 2, yArrow, { "stroke-width": 2 });
    kit.svg("path", { d: `${kit.head(px(0.5) + 1, yArrow, Math.PI)} ${kit.head(px(1) - 1, yArrow, 0)}`, class: "rf-stroke", "stroke-width": 2 }, period);
    kit.text(period, px(0.5), yArrow - 16, say("period"), { class: "rf-label" });

    // Step 3: the contrast, the swing as τ → 0.
    const contrast = kit.svg("g", { class: "rf-text", "data-askr-from": 3 }, root);
    for (const p of [0.5 + A / 2, 0.5 - A / 2]) kit.line(contrast, PLOT.left - 30, py(p), PLOT.right, py(p), { "stroke-width": 1.4, "stroke-dasharray": "2 5", opacity: 0.8 });
    const xArrow = PLOT.left - 22;
    kit.line(contrast, xArrow, py(0.5 + A / 2) + 2, xArrow, py(0.5 - A / 2) - 2, { "stroke-width": 2 });
    kit.svg("path", { d: `${kit.head(xArrow, py(0.5 + A / 2) + 1, -Math.PI / 2)} ${kit.head(xArrow, py(0.5 - A / 2) - 1, Math.PI / 2)}`, class: "rf-stroke", "stroke-width": 2 }, contrast);
    kit.text(contrast, PLOT.right, py(0.5 - A / 2) - 12, say("contrast"), { class: "rf-label", "text-anchor": "end" });
    return {};
  });
})();
