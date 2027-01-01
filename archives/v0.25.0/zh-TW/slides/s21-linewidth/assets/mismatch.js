// "A tilted circle" and "Don't fit the magnitude alone": the complex coupling
// Q̂_c = |Q̂_c|e^{iφ} turns the circle about 1 (SCQ Design KB ·
// complex-coupling-quality-factor, steps 4 and 5): the diameter is
// Q_l/|Q̂_c|, its projection on the real axis Q_l/Q_c with
// 1/Q_c = cos φ/|Q̂_c|, and 1/Q_i = 1/Q_l − cos φ/|Q̂_c|.
//
// The magnitude-only fit is ours: a symmetric Lorentzian fitted to |S₂₁|²
// with the far level fixed at 1, read as Q_i = Q_l/depth (S21Kit.lorentzFit).
(() => {
  const kit = window.FigureKit;
  const model = window.S21Kit;
  const { complex, abs, polar } = kit;

  const LABELS = {
    tiltAria: {
      en: "Left, the normalised circle for a mismatch phase phi, with the matched circle dashed. The circle turns about the point 1; its diameter grows while its projection on the real axis stays the length of the matched diameter. Right, the dip in the magnitude of S21: as phi grows it becomes asymmetric, steep on one side, shallow on the other, and rises above 1 below the resonance.",
      "zh-TW": "左：失配相位 φ 下歸一化之後的圓，虛線是匹配時的圓。圓繞著 1 轉；直徑變長，投影到實軸上卻和匹配時的直徑一樣長。右：S21 大小的 dip：φ 變大時變得不對稱，一邊陡一邊緩，在共振下方高過 1。"
    },
    matchedRef: { en: "*φ* = 0", "zh-TW": "*φ* = 0" },
    projection: { en: "*Q*_{*l*}/*Q*_{*c*}", "zh-TW": "*Q*_{*l*}/*Q*_{*c*}" },
    above: { en: "above 1", "zh-TW": "高過 1" },
    magnitudeAria: {
      en: "The same synthetic asymmetric resonance fitted two ways. Left, the squared magnitude of S21 with a symmetric Lorentzian fitted to it. Right, the IQ plane with the circle fit. Below, after the reveal, the error of the internal Q from the magnitude fit against Q_i over the magnitude of the complex coupling Q: it grows quickly, while the circle fit stays on the true value.",
      "zh-TW": "同一組合成的不對稱共振，用兩種方法擬合。左：S21 大小的平方，以及對它擬合的對稱 Lorentzian。右：IQ 平面與圓擬合。下方在揭曉後畫出幅度擬合的 Q_i 誤差，對 Q_i 除以複數耦合 Q 的大小作圖：誤差很快變大，圓擬合則一直在真值上。"
    },
    magFit: { en: "symmetric Lorentzian", "zh-TW": "對稱 Lorentzian" },
    circleFit: { en: "circle fit", "zh-TW": "圓擬合" },
    trend: { en: "error of *Q*_{*i*} from the magnitude fit", "zh-TW": "幅度擬合的 *Q*_{*i*} 誤差" },
    ratioAxis: { en: "*Q*_{*i*}/|*Q̂*_{*c*}|", "zh-TW": "*Q*_{*i*}/|*Q̂*_{*c*}|" },
    synthetic: { en: "synthetic data", "zh-TW": "合成資料" },
    hidden: { en: "?", "zh-TW": "?" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);

  // ---- A tilted circle ----
  // Q_l = 9000 and Q_c = |Q̂_c|/cos φ held fixed at the deck's values, so the
  // true losses do not change while the circle turns (as in the KB's explorer).
  const QL = model.DEVICE.ql;
  const QC = model.lossOf(model.DEVICE).qc;
  const SETTLE = 1.8;
  window.AskrMotion.define("sl-tilt", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const slider = stage?.querySelector("#tilt-phase");
    const output = stage?.querySelector("#tilt-phase-value");
    const qcAbsOut = stage?.querySelector("#tilt-qc-abs");
    const root = kit.canvas(host, 760, 460, say(ctx, "tiltAria"));
    const plane = kit.plane(root, { ox: 40, oy: 220, scale: 290, extent: { left: 20, right: 350, up: 200, down: 200 } });
    const [ux, uy] = plane.at(complex(1));
    kit.line(root, ux, uy - 8, ux, uy + 8, { class: "rf-stroke rf-text", "stroke-width": 2 });
    kit.text(root, ux + 6, uy + 26, "1", { class: "rf-label rf-text" });
    const ratio = QL / QC; // Q_l/Q_c: the matched diameter
    const [mcx, mcy] = plane.at(complex(1 - ratio / 2));
    kit.svg("circle", { cx: mcx, cy: mcy, r: (ratio / 2) * 290, class: "rf-stroke rf-muted", "stroke-width": 1.6, "stroke-dasharray": "5 6" }, root);
    kit.text(root, mcx, mcy + (ratio / 2) * 290 + 24, say(ctx, "matchedRef"), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    const circle = kit.svg("circle", { class: "rf-stroke rf-accent", "stroke-width": 3 }, root);
    const coupling = kit.svg("g", { class: "askr-hl-2" }, root);
    const diameter = kit.arrow(coupling, { "stroke-width": 3.4 });
    const projection = kit.line(coupling, 0, uy, ux, uy, { class: "rf-stroke", "stroke-width": 6, opacity: 0.45 });
    const projectionLabel = kit.text(coupling, 0, uy + 26, say(ctx, "projection"), { class: "rf-label rf-small", "text-anchor": "middle" });
    const drop = kit.line(coupling, 0, 0, 0, 0, { class: "rf-stroke", "stroke-width": 1.4, "stroke-dasharray": "3 4" });
    const arc = kit.svg("path", { class: "rf-stroke", "stroke-width": 1.8 }, coupling);
    const phiLabel = kit.text(coupling, 0, 0, "*φ*", { class: "rf-label rf-small", "text-anchor": "end" });
    const point = kit.svg("circle", { r: 7.5, class: "rf-fill askr-hl-1" }, root);

    const box = { left: 470, right: 740, top: 50, bottom: 320 };
    const half = 4 * model.F_C / (2 * QL); // two linewidths either side
    const plot = model.frequencyAxes(root, ctx, box, { y: [0, 1.2], yTicks: [0, 0.5, 1], yFormat: String, span: half, ticks: [-1, 0, 1].map((t) => model.F_C + t / 1e3) });
    kit.text(root, box.left - 10, box.top - 16, "|*S*_{21}|", { class: "rf-label rf-small rf-accent", "text-anchor": "end" });
    kit.line(root, box.left, plot.py(1), box.right, plot.py(1), { class: "rf-stroke rf-muted", "stroke-width": 1.4 });
    const matched = { fr: model.F_C, ql: QL, qcAbs: QC, phi: 0 };
    kit.svg("path", { d: kit.sample(plot, (f) => abs(model.device(f, matched)), model.F_C - half, model.F_C + half, 401), class: "rf-stroke rf-muted", "stroke-width": 1.6, "stroke-dasharray": "5 6" }, root);
    const dip = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 3 }, root);
    const aboveMark = kit.text(root, box.left + 8, plot.py(1) - 12, say(ctx, "above"), { class: "rf-label rf-small rf-accent" });

    let moveFrom = null;
    let moving = false;
    const show = (phi) => {
      const qcAbs = QC * Math.cos(phi);
      const d = { fr: model.F_C, ql: QL, qcAbs, phi };
      const r = QL / qcAbs / 2;
      const centre = kit.subtract(complex(1), polar(r, -phi));
      const [cx, cy] = plane.at(centre);
      kit.set(circle, { cx, cy, r: r * 290 });
      const atResonance = kit.subtract(complex(1), polar(2 * r, -phi));
      const [px, py] = plane.at(atResonance);
      diameter.to(px, py, ux, uy, 13);
      kit.set(point, { cx: px, cy: py });
      kit.set(projection, { x1: px, x2: ux });
      kit.set(projectionLabel, { x: (px + ux) / 2 });
      kit.set(drop, { x1: px, y1: py, x2: px, y2: uy });
      const t = Math.PI - phi;
      kit.set(arc, { d: Math.abs(phi) < 0.02 ? "" : `M${ux - 56} ${uy} A56 56 0 0 ${phi > 0 ? 1 : 0} ${ux + 56 * Math.cos(-t)} ${uy + 56 * Math.sin(-t)}` });
      kit.set(phiLabel, { x: ux - 64, y: uy + (phi > 0 ? -10 : 24), opacity: Math.abs(phi) < 0.02 ? 0 : 1 });
      kit.set(dip, { d: kit.sample(plot, (f) => abs(model.device(f, d)), model.F_C - half, model.F_C + half, 401) });
      kit.set(aboveMark, { opacity: Math.abs(phi) > 0.15 ? 1 : 0, x: phi > 0 ? box.left + 8 : box.right - 8, "text-anchor": phi > 0 ? "start" : "end" });
      if (output) output.textContent = `${model.signed(phi, 2)} rad`;
      if (qcAbsOut) qcAbsOut.textContent = model.q(qcAbs, 3);
    };
    const timer = kit.timed(ctx, (step, seconds) => {
      let phi = Number(slider?.value ?? 0);
      if (moving) {
        const u = kit.easeInOut(seconds / SETTLE);
        phi = kit.lerp(moveFrom, model.DEVICE.phi, u);
        if (slider) slider.value = phi.toFixed(2);
        if (u >= 1) moving = false;
      }
      show(phi);
    }, {
      onStep(next, previous) {
        if (next >= 1 && previous < 1) {
          moveFrom = Number(slider?.value ?? 0);
          moving = true;
        } else if (next < 1 && previous >= 1 && moveFrom !== null) {
          moving = false;
          if (slider) slider.value = moveFrom.toFixed(2);
          moveFrom = null;
        }
      }
    });
    slider?.addEventListener("input", () => {
      moving = false;
      timer.render();
    });
    if (slider) kit.keepKeys(slider, kit.SLIDER_KEYS);
    return {
      ...timer,
      stop() {
        if (moveFrom !== null && slider) slider.value = moveFrom.toFixed(2);
        moveFrom = null;
        moving = false;
        timer.stop();
      }
    };
  });

  // ---- Don't fit the magnitude alone ----
  const PHI = model.DEVICE.phi;
  const QC_ABS = model.DEVICE.qcAbs;
  const deviceFor = (ratio) => {
    const qi = ratio * QC_ABS;
    const qc = QC_ABS / Math.cos(PHI);
    return { fr: model.F_C, ql: model.loaded(qi, qc), qcAbs: QC_ABS, phi: PHI, qi };
  };
  // 81 points over two linewidths either side, SNR 100 (synthetic).
  const dataFor = (ratio) => {
    const d = deviceFor(ratio);
    const f = model.frequencies(81, (4 * model.F_C) / (2 * d.ql));
    const z = model.normalisedSweep({ device: d, f, snr: 100, seed: 1161 });
    return { d, f, z, magnitude: model.lorentzFit(f, z), circle: model.fitCircle(f, z) };
  };
  // The trend on noise-free data, which the figure computes once.
  const RATIOS = Array.from({ length: 36 }, (_, i) => 1 + (7 * i) / 35);
  let trendCache = null;
  const trend = () => {
    if (!trendCache) {
      trendCache = RATIOS.map((ratio) => {
        const d = deviceFor(ratio);
        const f = model.frequencies(161, (4 * model.F_C) / (2 * d.ql));
        const z = f.map((x) => model.device(x, d));
        return [ratio, model.lorentzFit(f, z).qi / d.qi - 1];
      });
    }
    return trendCache;
  };
  window.AskrMotion.define("sl-magnitude", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const slider = stage?.querySelector("#magnitude-ratio");
    const output = stage?.querySelector("#magnitude-ratio-value");
    const outs = {
      truth: stage?.querySelector("#magnitude-truth"),
      circle: stage?.querySelector("#magnitude-circle"),
      lorentz: stage?.querySelector("#magnitude-lorentz")
    };
    const root = kit.canvas(host, 760, 460, say(ctx, "magnitudeAria"));
    kit.text(root, 740, 282, say(ctx, "synthetic"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const box = { left: 70, right: 360, top: 40, bottom: 210 };
    kit.text(root, box.left - 10, box.top - 16, "|*S*_{21}|²", { class: "rf-label rf-small rf-accent", "text-anchor": "end" });
    kit.text(root, box.right, box.top - 16, say(ctx, "magFit"), { class: "rf-label rf-small rf-text", "text-anchor": "end" });
    const plane = kit.plane(root, { ox: 450, oy: 125, scale: 250, extent: { left: 20, right: 300, up: 105, down: 105 } });
    kit.text(root, 740, 246, say(ctx, "circleFit"), { class: "rf-label rf-small rf-text", "text-anchor": "end" });
    const layers = { plot: kit.svg("g", {}, root), data: kit.svg("g", {}, root) };
    const magDots = model.dotSeries(layers.data, "rf-accent", 4.5);
    const magFit = kit.svg("path", { class: "rf-stroke rf-text", "stroke-width": 2.4, "stroke-dasharray": "6 5" }, layers.data);
    const iqDots = model.dotSeries(layers.data, "rf-accent", 4.5);
    const iqFit = kit.svg("circle", { class: "rf-stroke rf-text", "stroke-width": 2.4, "stroke-dasharray": "6 5" }, layers.data);
    const [ux, uy] = plane.at(complex(1));
    kit.line(root, ux, uy - 7, ux, uy + 7, { class: "rf-stroke rf-text", "stroke-width": 2 });
    kit.text(root, ux + 4, uy + 24, "1", { class: "rf-label rf-small rf-text" });

    // The trend below, revealed with the answer.
    const trendGroup = kit.svg("g", { "data-askr-from": 1 }, root);
    const tbox = { left: 70, right: 740, top: 300, bottom: 400 };
    const tplot = kit.axes(trendGroup, tbox, {
      x: [1, 8], y: [0, 1.2], xTicks: [1, 2, 4, 6, 8], yTicks: [0, 0.4, 0.8, 1.2], xFormat: String, yFormat: (v) => (v === 0 ? "0" : `+${Math.round(v * 100)} %`)
    });
    kit.text(trendGroup, tbox.left, tbox.top - 18, say(ctx, "trend"), { class: "rf-label rf-small rf-text" });
    kit.text(trendGroup, tbox.right, tbox.bottom + 48, say(ctx, "ratioAxis"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    kit.svg("path", { d: kit.polyline(trend().map(([r, e]) => [tplot.px(r), tplot.py(e)])), class: "rf-stroke askr-hl-3", "stroke-width": 3 }, trendGroup);
    const trendDot = kit.svg("circle", { r: 7, class: "rf-fill askr-hl-3" }, trendGroup);

    let drawn = null;
    let current = null;
    const show = (step) => {
      const ratio = Number(slider?.value ?? 6.4);
      if (output) output.textContent = ratio.toFixed(1);
      if (ratio !== drawn) {
        current = dataFor(ratio);
        drawn = ratio;
        const { d, f, z, magnitude, circle } = current;
        const span = f[f.length - 1] - model.F_C;
        layers.plot.replaceChildren();
        const plot = model.frequencyAxes(layers.plot, ctx, box, { y: [0, 1.15], yTicks: [0, 0.5, 1], yFormat: String, span, ticks: [model.F_C - span / 2, model.F_C, model.F_C + span / 2] });
        magDots.set(f.map((x, i) => [plot.px(x), plot.py(abs(z[i]) ** 2)]));
        kit.set(magFit, { d: kit.sample(plot, magnitude.model, f[0], f[f.length - 1], 241) });
        iqDots.set(z.map((p) => plane.at(p)));
        const [cx, cy] = plane.at(circle.centre);
        kit.set(iqFit, { cx, cy, r: circle.radius * 250 });
        // This data set's error, on or near the noise-free curve.
        kit.set(trendDot, { cx: tplot.px(ratio), cy: tplot.py(magnitude.qi / d.qi - 1) });
      }
      const { d, magnitude, circle } = current;
      const reveal = step >= 1;
      if (outs.truth) outs.truth.textContent = model.q(d.qi, 2);
      if (outs.circle) outs.circle.textContent = reveal ? `${model.q(circle.qi, 2)} (${model.percent(circle.qi / d.qi)})` : say(ctx, "hidden");
      if (outs.lorentz) outs.lorentz.textContent = reveal ? `${model.q(magnitude.qi, 2)} (${model.percent(magnitude.qi / d.qi)})` : say(ctx, "hidden");
    };
    let step = 0;
    slider?.addEventListener("input", () => show(step));
    if (slider) kit.keepKeys(slider, kit.SLIDER_KEYS);
    show(0);
    const draw = (k) => {
      step = k;
      show(k);
    };
    return { step: draw, still: () => show(step), redraw: () => show(step), stop: () => { step = 0; } };
  });
})();
