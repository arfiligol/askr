// Method figures: "Finite elements" and "Where the mesh must be fine". Both
// draw the real meshes of maxwell-model.js (uniform and adaptive refinement
// of the same start) with the capacitance each one gives, against the number
// of unknowns.
(() => {
  const kit = window.FigureKit;
  const model = window.MaxwellModel;
  const mx = window.MaxwellKit;

  const LABELS = {
    femAria: {
      en: "Left: the box around two pads on silicon cut into triangles, each shaded with its mean potential; each refinement halves every edge. Right: the capacitance against the number of unknowns on a logarithmic axis, falling toward the value of the finest adaptive mesh.",
      "zh-TW": "左：兩塊矽上 pad 周圍的方框切成三角形，每個三角形以平均電位著色；每次加密把每條邊對半切。右：電容對未知數個數作圖（橫軸取對數），逐步降向最細自適應網格的值。"
    },
    adaptiveAria: {
      en: "Left: the same mesh, each triangle shaded by its error indicator; refinement rounds add triangles only at the four pad edges. Right: the capacitance against the number of unknowns for uniform and adaptive refinement; the adaptive points reach the same value with far fewer unknowns.",
      "zh-TW": "左：同一個網格，每個三角形以誤差指標著色；每一輪只在四個 pad 邊緣加入三角形。右：均勻加密與自適應加密的電容對未知數個數作圖；自適應用少得多的未知數就到同樣的值。"
    },
    unknowns: { en: "unknowns (log)", "zh-TW": "未知數個數（對數）" },
    cAxis: { en: "*C* (fF/mm)", "zh-TW": "*C*（fF/mm）" },
    uniform: { en: "uniform", "zh-TW": "均勻" },
    adaptive: { en: "adaptive", "zh-TW": "自適應" },
    finest: { en: "finest adaptive mesh", "zh-TW": "最細的自適應網格" },
    triangles: { en: "triangles", "zh-TW": "個三角形" },
    unknownsShort: { en: "unknowns", "zh-TW": "個未知數" },
    potential: { en: "shade: mean potential of each triangle", "zh-TW": "底色：每個三角形的平均電位" },
    error: { en: "shade: error indicator (log)", "zh-TW": "底色：誤差指標（對數）" },
    fewer: { en: (n) => `same *C*, 1/${n} of the unknowns`, "zh-TW": (n) => `同樣的 *C*，只要 1/${n} 的未知數` }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);

  // The C-against-unknowns plot shared by both slides.
  const convergencePlot = (parent, ctx, box, { finestLabel = true } = {}) => {
    const plot = mx.axes(parent, box, {
      x: [30, 30000], y: [100, 350], xLog: true, xTicks: [100, 1000, 10000], yTicks: [100, 150, 200, 250, 300, 350],
      xFormat: (v) => mx.grouped(v), yFormat: String
    });
    kit.text(parent, box.left - 10, box.top - 20, say(ctx, "cAxis"), { class: "rf-label rf-small rf-accent" });
    kit.text(parent, box.right, box.bottom + 52, say(ctx, "unknowns"), { class: "rf-label rf-small askr-hl-4", "text-anchor": "end" });
    const finest = model.adaptive().at(-1).capacitance;
    kit.line(parent, box.left, plot.py(model.fF(finest)), box.right, plot.py(model.fF(finest)), { class: "rf-stroke rf-muted", "stroke-width": 1.6, "stroke-dasharray": "6 5" });
    if (finestLabel) kit.text(parent, box.right, plot.py(model.fF(finest)) + 20, `${say(ctx, "finest")} ${mx.capacitance(finest, 4)}`, { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    return plot;
  };
  const series = (parent, plot, list, count, { className, hollow = false, width = 2.6 }) => {
    const group = kit.svg("g", { class: className }, parent);
    const points = list.slice(0, count).map((entry) => [plot.px(entry.dof), plot.py(model.fF(entry.capacitance))]);
    kit.svg("path", { d: kit.polyline(points), class: "rf-stroke", "stroke-width": width }, group);
    for (const [x, y] of points) kit.svg("circle", { cx: x, cy: y, r: 5, class: hollow ? "rf-stroke" : "rf-fill", "stroke-width": 2 }, group);
    return group;
  };

  // ---- Finite elements ----
  const LEVEL_STEP = 1.1; // seconds per refinement
  window.AskrMotion.define("mx-finite-elements", (host, ctx) => {
    const levels = model.uniform();
    const fig = mx.figure(host, 1184, 420, say(ctx, "femAria"));
    const view = mx.fieldView(fig, { left: 0, top: 36, width: 520 }, model.FEM_BOX);
    const over = kit.svg("g", {}, view.plot);
    const readout = kit.text(fig.root, 0, 24, "", { class: "rf-label rf-small askr-hl-4" });
    const value = kit.text(fig.root, 520, 24, "", { class: "rf-label rf-small rf-accent rf-strong", "text-anchor": "end" });
    kit.text(fig.root, 0, 36 + view.height + 24, say(ctx, "potential"), { class: "rf-label rf-small rf-muted" });
    const BOX = { left: 690, right: 1170, top: 40, bottom: 330 };
    const plot = convergencePlot(fig.root, ctx, BOX);
    const curve = kit.svg("g", {}, fig.root);
    let drawn = -1;
    const show = (k) => {
      const level = levels[k];
      kit.write(readout, `${mx.grouped(level.mesh.tri.length / 3)} ${say(ctx, "triangles")} · ${mx.grouped(level.dof)} ${say(ctx, "unknownsShort")}`);
      kit.write(value, `*C* = ${mx.capacitance(level.capacitance)}`);
      curve.replaceChildren();
      series(curve, plot, levels, k + 1, { className: "rf-accent" });
      if (drawn === k) return;
      drawn = k;
      mx.paintMesh(view, level.mesh, ctx, { phi: level.solution.phi, edges: [0.7, 0.6, 0.45, 0.25, 0.12][k], width: k >= 3 ? 0.35 : 0.7 });
      over.replaceChildren();
      const geometry = model.femGeometry();
      geometry.conductors.forEach((c, index) => mx.conductor(view, over, c.rects[0], index ? "driven" : "ground", { bar: 5 }));
    };
    const timer = kit.timed(ctx, (step, seconds) => {
      if (step < 1) return show(0);
      show(Math.min(levels.length - 1, Number.isFinite(seconds) ? 1 + Math.floor(seconds / LEVEL_STEP) : levels.length - 1));
    });
    return { ...timer, redraw() { drawn = -1; timer.render(); } };
  });

  // ---- Where the mesh must be fine ----
  const ROUND_STEP = 0.32; // seconds per adaptive round
  window.AskrMotion.define("mx-adaptive", (host, ctx) => {
    const rounds = model.adaptive();
    const levels = model.uniform();
    const fig = mx.figure(host, 776, 420, say(ctx, "adaptiveAria"));
    const view = mx.fieldView(fig, { left: 0, top: 36, width: 380 }, model.FEM_BOX);
    const over = kit.svg("g", {}, view.plot);
    const readout = kit.text(fig.root, 0, 24, "", { class: "rf-label rf-small askr-hl-4" });
    const value = kit.text(fig.root, 380, 24, "", { class: "rf-label rf-small rf-accent rf-strong", "text-anchor": "end" });
    kit.text(fig.root, 0, 36 + view.height + 26, say(ctx, "error"), { class: "rf-label rf-small rf-muted" });
    const BOX = { left: 470, right: 770, top: 40, bottom: 300 };
    const plot = convergencePlot(fig.root, ctx, BOX, { finestLabel: false });
    series(fig.root, plot, levels, levels.length, { className: "rf-muted", hollow: true, width: 1.6 });
    const curve = kit.svg("g", {}, fig.root);
    // Legend and the saving, in the empty top right of the plot.
    const LX = BOX.right - 150;
    const legend = kit.svg("g", {}, fig.root);
    kit.line(legend, LX, BOX.top + 10, LX + 22, BOX.top + 10, { class: "rf-stroke rf-accent", "stroke-width": 2.6 });
    kit.text(legend, LX + 30, BOX.top + 16, say(ctx, "adaptive"), { class: "rf-label rf-small rf-accent" });
    kit.line(legend, LX, BOX.top + 36, LX + 22, BOX.top + 36, { class: "rf-stroke rf-muted", "stroke-width": 1.6 });
    kit.svg("circle", { cx: LX + 11, cy: BOX.top + 36, r: 4.5, class: "rf-stroke rf-muted", "stroke-width": 2 }, legend);
    kit.text(legend, LX + 30, BOX.top + 42, say(ctx, "uniform"), { class: "rf-label rf-small rf-muted" });
    const finestUniform = levels.at(-1);
    const match = rounds.find((round) => round.capacitance <= finestUniform.capacitance);
    const gain = kit.svg("g", { class: "rf-accent", "data-askr-from": 1 }, fig.root);
    if (match) {
      kit.text(gain, BOX.right, BOX.top + 82, say(ctx, "fewer")(Math.round(finestUniform.dof / match.dof)), { class: "rf-label rf-small rf-strong", "text-anchor": "end" });
      kit.text(gain, BOX.right, BOX.top + 106, `${mx.grouped(match.dof)} / ${mx.grouped(finestUniform.dof)} ${say(ctx, "unknownsShort")}`, { class: "rf-label rf-small", "text-anchor": "end" });
    }
    let drawn = -1;
    const show = (k) => {
      const round = rounds[k];
      kit.write(readout, `${mx.grouped(round.dof)} ${say(ctx, "unknownsShort")}`);
      kit.write(value, `*C* = ${mx.capacitance(round.capacitance)}`);
      curve.replaceChildren();
      if (k > 0) series(curve, plot, rounds, k + 1, { className: "rf-accent" });
      if (drawn === k) return;
      drawn = k;
      // The error indicator on a log scale: four decades below the largest.
      const eta = round.eta;
      const top = Math.log10(Math.max(...eta));
      const weight = Array.from(eta, (v) => kit.clamp((Math.log10(Math.max(v, 1e-300)) - top + 4) / 4));
      mx.paintMesh(view, round.mesh, ctx, { weight, edges: 0.55, width: 0.5 });
      over.replaceChildren();
      const geometry = model.femGeometry();
      geometry.conductors.forEach((c, index) => mx.conductor(view, over, c.rects[0], index ? "driven" : "ground", { bar: 4 }));
    };
    const timer = kit.timed(ctx, (step, seconds) => {
      if (step < 1) return show(0);
      show(Math.min(rounds.length - 1, Number.isFinite(seconds) ? 1 + Math.floor(seconds / ROUND_STEP) : rounds.length - 1));
    });
    return { ...timer, redraw() { drawn = -1; timer.render(); } };
  });

  model.warm(model.uniform, model.adaptive);
})();
