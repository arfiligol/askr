// "One shot, one bit": simulated single shots fall into two bins, and the
// running estimate of P₁ settles inside a shrinking band.
//
// Each shot is a Bernoulli draw with p = 0.30 from a seeded generator, so
// every visit replays the same shots. The estimate after N shots is k/N; the
// band is p ± √(p(1 − p)/N), the binomial standard error (standard
// statistics, not an SCQ Design result).
(() => {
  const kit = window.FigureKit;
  const P = 0.3;
  const TOTAL = 1000;
  const SLOW = 14; // shots shown one by one in step 0
  const SLOW_EVERY = 0.42; // seconds per shot in step 0
  const FALL = 0.36; // seconds for a shot to fall
  const FAST = 7; // seconds from SLOW to TOTAL shots in step 1
  const draw = kit.random(20261215);
  const SHOTS = Array.from({ length: TOTAL }, () => (draw() < P ? 1 : 0));
  const ONES = SHOTS.reduce((list, shot, i) => [...list, (list[i - 1] ?? 0) + shot], []);
  const estimate = (n) => ONES[n - 1] / n;

  const BINS = [{ x: 62, label: "0" }, { x: 270, label: "1" }];
  const BIN = { width: 150, top: 130, bottom: 360 };
  const DOT = { r: 8, gap: 21, perRow: 6 };
  const SOURCE = { x: 246, y: 62 };
  const PLOT = { left: 640, right: 1150, top: 40, bottom: 330 };
  const px = (n) => kit.lerp(PLOT.left, PLOT.right, Math.log10(n) / 3);
  const py = (p) => kit.lerp(PLOT.bottom, PLOT.top, p);

  const LABELS = {
    aria: {
      en: "Simulated single shots fall one by one into a bin for 0 or a bin for 1. A plot of the running estimate of P1 against the number of shots settles near 0.3 inside a band that narrows as one over the square root of N.",
      "zh-TW": "模擬的單次量測一顆顆落進 0 或 1 的格子。P1 的累計估計對量測次數作圖，逐漸收斂到 0.3 附近，誤差帶以 1/√N 變窄。"
    },
    source: { en: "prepare, then read", "zh-TW": "準備，再讀出" },
    shots: { en: "shots *N*", "zh-TW": "量測次數 *N*" },
    estimate: { en: "estimate *k*/*N*", "zh-TW": "估計值 *k*/*N*" },
    truth: { en: "*p* = 0.30", "zh-TW": "*p* = 0.30" },
    band: { en: "± √(*p*(1 − *p*)/*N*)", "zh-TW": "± √(*p*(1 − *p*)/*N*)" },
    each: { en: "each shot: 0 or 1", "zh-TW": "每次量測只得到 0 或 1" }
  };

  window.AskrMotion.define("shots", (host, ctx) => {
    const say = (key) => kit.say(ctx, LABELS[key]);
    const root = kit.canvas(host, 1184, 400, say("aria"));

    // Source and bins.
    const source = kit.svg("g", {}, root);
    kit.svg("rect", { x: SOURCE.x - 110, y: 14, width: 220, height: 40, rx: 4, class: "rf-fill rf-surface" }, source);
    kit.svg("rect", { x: SOURCE.x - 110, y: 14, width: 220, height: 40, rx: 4, class: "rf-stroke rf-line", "stroke-width": 1.5 }, source);
    kit.text(source, SOURCE.x, 41, say("source"), { class: "rf-label rf-text", "text-anchor": "middle" });
    kit.text(root, SOURCE.x, 394, say("each"), { class: "rf-label rf-muted", "text-anchor": "middle" });
    const bins = BINS.map(({ x, label }) => {
      const group = kit.svg("g", {}, root);
      kit.svg("path", { d: `M${x} ${BIN.top} V${BIN.bottom} H${x + BIN.width} V${BIN.top}`, class: "rf-stroke rf-line", "stroke-width": 2 }, group);
      kit.text(group, x + BIN.width / 2, BIN.top - 12, label, { class: "rf-label rf-big rf-text rf-strong", "text-anchor": "middle" });
      const bar = kit.svg("rect", { x: x + 6, width: BIN.width - 12, class: "rf-fill rf-accent", opacity: 0.85 }, group);
      const count = kit.text(group, x + BIN.width / 2, BIN.bottom - 10, "", { class: "rf-label rf-text", "text-anchor": "middle" });
      const dots = Array.from({ length: SLOW }, () => kit.svg("circle", { r: DOT.r, class: "rf-fill rf-accent" }, group));
      return { x, bar, count, dots };
    });
    const falling = kit.svg("circle", { r: DOT.r, class: "rf-fill rf-accent" }, root);

    // Estimate plot.
    const plot = kit.svg("g", {}, root);
    for (const p of [0, 0.5, 1]) {
      kit.line(plot, PLOT.left, py(p), PLOT.right, py(p), { class: "rf-stroke rf-line", "stroke-width": 1.2 });
      kit.text(plot, PLOT.left - 10, py(p) + 6, String(p), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    }
    for (const n of [1, 10, 100, 1000]) kit.text(plot, px(n), PLOT.bottom + 26, String(n), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    kit.text(plot, PLOT.right, PLOT.bottom + 54, say("shots"), { class: "rf-label rf-text", "text-anchor": "end" });
    kit.text(plot, PLOT.left - 10, PLOT.top - 16, say("estimate"), { class: "rf-label rf-accent" });
    const band = kit.svg("g", { class: "askr-hl-4", "data-askr-from": 2 }, plot);
    const bandPoints = (sign) => Array.from({ length: 121 }, (_, i) => {
      const n = 10 ** ((3 * i) / 120);
      return [px(n), py(kit.clamp(P + sign * Math.sqrt((P * (1 - P)) / n)))];
    });
    kit.svg("path", { d: `${kit.polyline(bandPoints(1))} L${bandPoints(-1).reverse().map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L")} Z`, class: "rf-fill", opacity: 0.14 }, band);
    kit.svg("path", { d: kit.polyline(bandPoints(1)), class: "rf-stroke", "stroke-width": 1.6 }, band);
    kit.svg("path", { d: kit.polyline(bandPoints(-1)), class: "rf-stroke", "stroke-width": 1.6 }, band);
    kit.text(band, px(30), py(P + Math.sqrt((P * (1 - P)) / 30)) - 40, say("band"), { class: "rf-label" });
    kit.line(plot, PLOT.left, py(P), PLOT.right, py(P), { class: "rf-stroke rf-text", "stroke-width": 1.6, "stroke-dasharray": "6 6" });
    kit.text(plot, PLOT.right, py(P) + 32, say("truth"), { class: "rf-label rf-small rf-text", "text-anchor": "end" });
    const path = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 2.6 }, plot);
    const tip = kit.svg("circle", { r: 6, class: "rf-fill rf-accent" }, plot);
    const counter = kit.text(plot, PLOT.left + 12, PLOT.top + 30, "", { class: "rf-label rf-text rf-strong" });

    const dotPosition = (bin, index) => [
      bin.x + BIN.width / 2 + ((index % DOT.perRow) - (DOT.perRow - 1) / 2) * DOT.gap,
      BIN.bottom - 14 - Math.floor(index / DOT.perRow) * DOT.gap
    ];

    return kit.timed(ctx, (step, seconds) => {
      const t = seconds;
      let landed;
      let fallingShot = null;
      if (step === 0) {
        // Shot i leaves the source at i·SLOW_EVERY and lands FALL later.
        landed = t < FALL ? 0 : Math.min(SLOW, Math.floor((t - FALL) / SLOW_EVERY) + 1);
        const next = Number.isFinite(t) ? Math.floor(t / SLOW_EVERY) : SLOW;
        if (next < SLOW && next >= landed) fallingShot = { index: next, u: (t - next * SLOW_EVERY) / FALL };
      } else if (step === 1) {
        const u = Number.isFinite(t) ? kit.clamp(t / FAST) : 1;
        landed = Math.round(SLOW * (TOTAL / SLOW) ** u);
      } else {
        landed = TOTAL;
      }
      landed = kit.clamp(landed, 0, TOTAL);

      // Bins: dots while few, bars of the fraction once many.
      const ones = landed ? ONES[landed - 1] : 0;
      const counts = [landed - ones, ones];
      bins.forEach((bin, b) => {
        const dotted = step === 0;
        let seen = 0;
        bin.dots.forEach((dot) => kit.set(dot, { opacity: 0 }));
        SHOTS.slice(0, dotted ? landed : 0).forEach((shot) => {
          if (shot !== b) return;
          const [x, y] = dotPosition(bin, seen);
          kit.set(bin.dots[seen], { cx: x, cy: y, opacity: 1 });
          seen += 1;
        });
        const fraction = landed ? counts[b] / landed : 0;
        const height = dotted ? 0 : (BIN.bottom - BIN.top - 40) * fraction;
        kit.set(bin.bar, { y: BIN.bottom - height, height });
        kit.write(bin.count, dotted ? `${counts[b]}` : `${counts[b]}  (${fraction.toFixed(2)})`);
        kit.set(bin.count, { y: dotted ? BIN.top + 30 : BIN.bottom - height - 10 });
      });

      if (fallingShot && fallingShot.u >= 0 && fallingShot.u < 1) {
        const shot = SHOTS[fallingShot.index];
        const bin = bins[shot];
        const before = SHOTS.slice(0, fallingShot.index).filter((s) => s === shot).length;
        const [tx, ty] = dotPosition(bin, before);
        const u = kit.clamp(fallingShot.u);
        kit.set(falling, { cx: kit.lerp(SOURCE.x, tx, u), cy: kit.lerp(SOURCE.y, ty, u * u), opacity: 1 });
      } else {
        kit.set(falling, { opacity: 0 });
      }

      const points = Array.from({ length: landed }, (_, i) => [px(i + 1), py(estimate(i + 1))]);
      kit.set(path, { d: points.length > 1 ? kit.polyline(points) : "" });
      const last = points.at(-1);
      kit.set(tip, { cx: last?.[0] ?? 0, cy: last?.[1] ?? 0, opacity: last ? 1 : 0 });
      kit.write(counter, landed ? `*N* = ${landed},  *k*/*N* = ${estimate(landed).toFixed(2)}` : "*N* = 0");
    });
  });
})();
