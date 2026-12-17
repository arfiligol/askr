// Backup "Many echoes make a filter": CPMG sequences with N = 1, 2, 4, 8 π
// pulses in the same total time T, and their filter functions.
//
// Pulses sit at t_k = (k − ½)T/N. The sign s(t) of the phase pickup flips at
// each pulse, and the phase variance is ∫ S(ω) |s̃(ω)|² dω/2π, with
// s̃(ω) = ∫₀^T s(t) e^{iωt} dt. The plot shows |s̃(2πf)|² against fT on one
// scale for all N, normalized to the largest peak; the passband sits near
// f ≈ N/2T (Carr–Purcell 1954; Meiboom–Gill 1958; used as a noise
// spectrometer by Bylander et al. 2011). Illustrative: arbitrary units.
(() => {
  const kit = window.RamseyKit;
  const NS = [1, 2, 4, 8];
  const F_MAX = 6; // in units of 1/T

  const times = (n) => Array.from({ length: n }, (_, k) => (k + 0.5) / n);
  // |s̃(2πf)|² with T = 1.
  const filter = (n, f) => {
    const w = kit.TURN * f;
    if (w === 0) return 0; // s(t) integrates to 0 for every CPMG sequence
    const edges = [0, ...times(n), 1];
    let re = 0;
    let im = 0;
    for (let j = 0; j < edges.length - 1; j += 1) {
      const sign = j % 2 === 0 ? 1 : -1;
      // ∫ e^{iωt} dt over [a, b] = (e^{iωb} − e^{iωa}) / (iω)
      const a = edges[j];
      const b = edges[j + 1];
      re += (sign * (Math.sin(w * b) - Math.sin(w * a))) / w;
      im += (sign * -(Math.cos(w * b) - Math.cos(w * a))) / w;
    }
    return re * re + im * im;
  };
  const GRID = Array.from({ length: 481 }, (_, i) => (F_MAX * i) / 480);
  const CURVES = NS.map((n) => GRID.map((f) => filter(n, f)));
  const PEAK = Math.max(...CURVES.flat());

  const SEQ = { left: 90, right: 1100, baseline: 92 };
  const sx = (t) => kit.lerp(SEQ.left, SEQ.right, t);
  const PLOT = { left: 90, right: 1100, top: 214, bottom: 380 };
  const px = (f) => kit.lerp(PLOT.left, PLOT.right, f / F_MAX);
  const py = (v) => kit.lerp(PLOT.bottom, PLOT.top, v);

  const LABELS = {
    aria: {
      en: "A pulse sequence of total time T with N pi pulses and the sign of the phase pickup flipping at each pulse; below, its filter function against noise frequency. As N doubles, the passband moves to higher frequency.",
      "zh-TW": "總長 T 的脈衝序列，其中有 N 個 π 脈衝，相位累積的正負號在每個脈衝翻轉；下方是對應的濾波函數對雜訊頻率。N 加倍時，通帶移到更高的頻率。"
    },
    sign: { en: "sign of the phase pickup", "zh-TW": "相位累積的正負號" },
    total: { en: "total time *T*", "zh-TW": "總時間 *T*" },
    filter: { en: "filter |*s̃*|^2, one scale", "zh-TW": "濾波 |*s̃*|^2，同一刻度" },
    frequency: { en: "noise frequency *f* (units of 1/*T*)", "zh-TW": "雜訊頻率 *f*（單位 1/*T*）" },
    pulses: { en: (n) => `*N* = ${n} *π* pulse${n > 1 ? "s" : ""}`, "zh-TW": (n) => `*N* = ${n} 個 *π* 脈衝` },
    passband: { en: "*f* ≈ *N*/2*T*", "zh-TW": "*f* ≈ *N*/2*T*" }
  };

  window.AskrMotion.define("cpmg", (host, ctx) => {
    const say = (key) => kit.say(ctx, LABELS[key]);
    const root = kit.canvas(host, 1184, 420, say("aria"));

    // Sequence.
    const seq = kit.svg("g", {}, root);
    kit.line(seq, SEQ.left - 10, SEQ.baseline, SEQ.right + 10, SEQ.baseline, { class: "rf-stroke rf-line", "stroke-width": 1.5 });
    const halfPi = kit.svg("g", { class: "askr-hl-2" }, seq);
    for (const t of [0, 1]) kit.svg("rect", { x: sx(t) - (t ? 14 : 0), y: SEQ.baseline - 26, width: 14, height: 26, rx: 2, class: "rf-fill", opacity: 0.6 }, halfPi);
    const piGroup = kit.svg("g", { class: "askr-hl-2" }, seq);
    const piBlocks = Array.from({ length: 8 }, () => kit.svg("rect", { y: SEQ.baseline - 50, width: 14, height: 50, rx: 2, class: "rf-fill" }, piGroup));
    const signPath = kit.svg("path", { class: "rf-stroke rf-text", "stroke-width": 2 }, seq);
    kit.text(seq, SEQ.left - 14, SEQ.baseline + 30, "+1", { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    kit.text(seq, SEQ.left - 14, SEQ.baseline + 72, "−1", { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    kit.text(seq, SEQ.right, SEQ.baseline + 100, say("sign"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const title = kit.text(seq, SEQ.left, 30, "", { class: "rf-label rf-text rf-strong" });
    kit.text(seq, SEQ.right, 30, say("total"), { class: "rf-label rf-muted", "text-anchor": "end" });

    // Filter plot.
    const plot = kit.svg("g", {}, root);
    kit.line(plot, PLOT.left, PLOT.bottom, PLOT.right, PLOT.bottom, { class: "rf-stroke rf-line", "stroke-width": 1.4 });
    for (let f = 0; f <= F_MAX; f += 1) kit.text(plot, px(f), PLOT.bottom + 26, String(f), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    kit.text(plot, PLOT.right, PLOT.bottom + 52, say("frequency"), { class: "rf-label rf-text", "text-anchor": "end" });
    kit.text(plot, PLOT.left, PLOT.top - 12, say("filter"), { class: "rf-label rf-text" });
    const ghosts = NS.map(() => kit.svg("path", { class: "rf-stroke rf-muted", "stroke-width": 1.5, opacity: 0 }, plot));
    const curve = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 3 }, plot);
    const peak = kit.text(plot, 0, 0, say("passband"), { class: "rf-label rf-accent" });

    let from = 0; // the curve a step change morphs from
    return kit.timed(ctx, (step, seconds) => {
      const target = Math.min(step, NS.length - 1);
      const length = kit.duration("--askr-motion-slow") || 0.0001;
      const u = Number.isFinite(seconds) ? kit.easeInOut(seconds / length) : 1;
      const n = NS[target];
      kit.write(title, (LABELS.pulses[ctx.locale] ?? LABELS.pulses.en)(n));
      const pulseTimes = times(n);
      piBlocks.forEach((block, k) => kit.set(block, { x: k < n ? sx(pulseTimes[k]) - 7 : 0, opacity: k < n ? 1 : 0 }));
      const edges = [0, ...pulseTimes, 1];
      const yUp = SEQ.baseline + 24;
      const yDown = SEQ.baseline + 66;
      let d = `M${sx(0)} ${yUp}`;
      for (let j = 0; j < edges.length - 1; j += 1) {
        const level = j % 2 === 0 ? yUp : yDown;
        d += ` L${sx(edges[j]).toFixed(1)} ${level} L${sx(edges[j + 1]).toFixed(1)} ${level}`;
      }
      kit.set(signPath, { d });

      const values = GRID.map((_, i) => kit.lerp(CURVES[from][i], CURVES[target][i], u) / PEAK);
      kit.set(curve, { d: kit.polyline(GRID.map((f, i) => [px(f), py(values[i])])) });
      ghosts.forEach((ghost, k) => {
        kit.set(ghost, { d: kit.polyline(GRID.map((f, i) => [px(f), py(CURVES[k][i] / PEAK)])), opacity: k < target ? 0.45 : 0 });
      });
      const best = CURVES[target].indexOf(Math.max(...CURVES[target]));
      kit.set(peak, { x: px(GRID[best]) + 10, y: py(CURVES[target][best] / PEAK) - 8, opacity: u >= 1 ? 1 : 0 });
    }, { onStep: (next, previous) => { from = Math.min(previous, NS.length - 1); } });
  });
})();
