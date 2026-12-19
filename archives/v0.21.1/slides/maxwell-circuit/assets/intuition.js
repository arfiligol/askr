// Intuition figures: "The parallel plate", "Fields leak at the edges" and "A
// dielectric pulls the field in". Every field and capacitance here is solved
// by field-solver.js on the slide (maxwell-model.js holds the geometries).
(() => {
  const kit = window.FigureKit;
  const model = window.MaxwellModel;
  const mx = window.MaxwellKit;

  const LABELS = {
    plateAria: {
      en: "Two parallel plates in cross-section, the top one at 1 volt and the bottom one at 0 volts, with the computed potential as a tint and field lines between them. The lines are straight and evenly spaced between the plates and bow outward at the edges.",
      "zh-TW": "兩塊平行板的截面，上板接 1 V、下板接 0 V；底色是算出的電位，線是電力線。兩板之間的線又直又等距，到邊緣才向外彎。"
    },
    fringeAria: {
      en: "Left: two plates a fixed gap apart, becoming narrower; the field lines bulge out at the edges. Right: the ratio of the solver's capacitance to epsilon A over d against the width-to-gap ratio, on a logarithmic axis. The ratio approaches 1 for wide plates and rises above 3 for plates half as wide as their gap.",
      "zh-TW": "左：兩塊間距固定的板，越變越窄，電力線從邊緣鼓出。右：solver 算出的電容與 εA/d 的比值，對板寬與間距的比作圖，橫軸取對數。寬板時比值接近 1，板寬只有間距一半時超過 3。"
    },
    dielectricAria: {
      en: "Two coplanar pads in cross-section, pad 1 at 1 volt and pad 2 at 0 volts, with a substrate below them. Flux lines run from pad 1 to pad 2 above and below the surface; as the substrate's permittivity grows, more of them run through the substrate.",
      "zh-TW": "兩塊共平面 pad 的截面，pad 1 接 1 V、pad 2 接 0 V，下方是基板。電通量線從 pad 1 經表面上下兩側走到 pad 2；基板的介電常數越大，越多線走進基板。"
    },
    oneVolt: { en: "1 V", "zh-TW": "1 V" },
    zeroVolt: { en: "0 V", "zh-TW": "0 V" },
    gap: { en: "*d*", "zh-TW": "*d*" },
    width: { en: "*w* = 600 µm", "zh-TW": "*w* = 600 µm" },
    ratioAxis: { en: "*C* / (*εA*/*d*)", "zh-TW": "*C* / (*εA*/*d*)" },
    aspectAxis: { en: "plate width / gap, *w*/*d* (log)", "zh-TW": "板寬 / 間距，*w*/*d*（對數）" },
    formula: { en: "*εA*/*d*", "zh-TW": "*εA*/*d*" },
    pad1: { en: "pad 1 · 1 V", "zh-TW": "pad 1 · 1 V" },
    pad2: { en: "pad 2 · 0 V", "zh-TW": "pad 2 · 0 V" },
    vacuum: { en: "vacuum", "zh-TW": "真空" },
    substrate: { en: "substrate, *ε*_{*r*} = ", "zh-TW": "基板，*ε*_{*r*} = " },
    linesBelow: {
      en: (below, all) => `${below} of ${all} flux lines run below the surface`,
      "zh-TW": (below, all) => `${all} 條通量線有 ${below} 條走在表面以下`
    }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);

  // Values a slider can take, for animating it in its own steps.
  const stops = (from, to, step) => {
    const count = Math.round(Math.abs(to - from) / step);
    return Array.from({ length: count + 1 }, (_, i) => Math.round((from + Math.sign(to - from) * step * i) * 10) / 10);
  };

  // ---- The parallel plate ----
  const PLATE_WIDTH = 600;
  const PLATE_ANSWER = 25;
  const PLATE_MOVE = 1.4; // seconds for the gap to reach the answer
  const plateLines = (d) => ({
    conductor: 1,
    count: 26,
    margin: Math.min(3, d / 8),
    step: (x, y) => 1.2 + 0.04 * Math.hypot(Math.max(0, Math.abs(x) - PLATE_WIDTH / 2), y),
    bounds: { x0: -480, x1: 480, y0: -240, y1: 240 }
  });

  window.AskrMotion.define("mx-parallel-plate", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const slider = stage?.querySelector("#plate-gap");
    const output = stage?.querySelector("#plate-gap-value");
    const estimateOut = stage?.querySelector("#plate-estimate");
    const solverOut = stage?.querySelector("#plate-solver");
    const fig = mx.figure(host, 776, 400, say(ctx, "plateAria"));
    const view = mx.fieldView(fig, { left: 0, top: 24, width: 776 }, { x0: -430, x1: 430, y0: -150, y1: 150 });
    const layer = kit.svg("g", {}, view.plot);
    const labels = kit.svg("g", {}, fig.root);

    let drawn = null;
    const show = (d) => {
      const result = model.plates(PLATE_WIDTH, d);
      if (output) output.textContent = `${d} µm`;
      if (estimateOut) estimateOut.textContent = mx.capacitance(result.estimate);
      if (solverOut) solverOut.textContent = mx.capacitance(result.capacitance);
      if (drawn === d) return;
      drawn = d;
      mx.paintPotential(view, result.problem, result.solution.phi, ctx);
      layer.replaceChildren();
      labels.replaceChildren();
      mx.fieldLinePaths(view, layer, mx.linesOf(result.problem, result.solution, plateLines(d)));
      const [bottom, top] = result.geometry.conductors.map((c) => c.rects[0]);
      mx.conductor(view, layer, top, "driven");
      mx.conductor(view, layer, bottom, "ground");
      kit.text(labels, view.ox(top.x0) - 56, view.oy(top.y0) + 7, say(ctx, "oneVolt"), { class: "rf-label askr-hl-1", "text-anchor": "end" });
      kit.text(labels, view.ox(bottom.x0) - 56, view.oy(bottom.y0) + 7, say(ctx, "zeroVolt"), { class: "rf-label rf-muted", "text-anchor": "end" });
      // The gap and the width, marked outside the plates.
      const gx = view.ox(top.x1) + 12;
      const gapMark = kit.svg("g", { class: "rf-text" }, labels);
      kit.line(gapMark, gx, view.oy(top.y0), gx, view.oy(bottom.y0), { "stroke-width": 1.4 });
      kit.line(gapMark, gx - 5, view.oy(top.y0), gx + 5, view.oy(top.y0), { "stroke-width": 1.4 });
      kit.line(gapMark, gx - 5, view.oy(bottom.y0), gx + 5, view.oy(bottom.y0), { "stroke-width": 1.4 });
      kit.text(gapMark, gx + 8, view.oy(0) + 7, `${say(ctx, "gap")} = ${d} µm`, { class: "rf-label" });
      kit.text(labels, view.ox(0), view.oy(bottom.y0) + 40, say(ctx, "width"), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    };

    let moveFrom = null;
    let path = null;
    const value = () => Number(slider?.value ?? 50);
    const timer = kit.timed(ctx, (step, seconds) => {
      let d = value();
      if (path) {
        const u = kit.clamp(seconds / PLATE_MOVE);
        d = path[Math.min(path.length - 1, Math.round(u * (path.length - 1)))];
        if (slider) slider.value = String(d);
        if (u >= 1) path = null;
      }
      show(d);
    }, {
      onStep(next, previous) {
        if (next >= 1 && previous < 1) {
          moveFrom = value();
          path = stops(moveFrom, PLATE_ANSWER, 5);
        } else if (next < 1 && previous >= 1 && moveFrom !== null) {
          path = null;
          if (slider) slider.value = String(moveFrom);
          moveFrom = null;
        }
      }
    });
    slider?.addEventListener("input", () => {
      path = null;
      show(value());
    });
    if (slider) kit.keepKeys(slider, kit.SLIDER_KEYS);
    return {
      ...timer,
      stop() {
        // Leaving the slide undoes the answer's move, so a return starts over.
        if (moveFrom !== null && slider) slider.value = String(moveFrom);
        moveFrom = null;
        path = null;
        timer.stop();
      },
      redraw() {
        drawn = null;
        timer.render();
      }
    };
  });

  // ---- Fields leak at the edges ----
  // The plates keep their width and the gap grows, so w/d falls from 16 to ½.
  const FRINGE_WIDTH = 160;
  const ASPECTS = [16, 12, 8, 6, 4, 3, 2, 1.5, 1, 0.75, 0.5];
  const FRINGE_STEP = 0.5; // seconds per point of the sweep
  const fringeLines = (gap) => ({
    conductor: 1,
    count: 22,
    margin: Math.min(3, gap / 8),
    step: (x, y) => 1 + 0.05 * Math.hypot(Math.max(0, Math.abs(x) - FRINGE_WIDTH / 2), Math.max(0, Math.abs(y) - gap / 2)),
    bounds: { x0: -460, x1: 460, y0: -320, y1: 320 }
  });

  window.AskrMotion.define("mx-fringing", (host, ctx) => {
    const fig = mx.figure(host, 1184, 420, say(ctx, "fringeAria"));
    const view = mx.fieldView(fig, { left: 0, top: 46, width: 560 }, { x0: -300, x1: 300, y0: -185, y1: 185 });
    const layer = kit.svg("g", {}, view.plot);
    const aspectOut = kit.text(fig.root, 0, 28, "", { class: "rf-label" });
    const ratioOut = kit.text(fig.root, 190, 28, "", { class: "rf-label rf-accent" });
    const PLOT = { left: 720, right: 1170, top: 46, bottom: 340 };
    const plot = mx.axes(fig.root, PLOT, {
      x: [0.4, 20], y: [1, 3.6], xLog: true, xTicks: [0.5, 1, 2, 5, 10, 20], yTicks: [1, 1.5, 2, 2.5, 3, 3.5],
      xFormat: (v) => String(v), yFormat: (v) => v.toFixed(1)
    });
    kit.text(fig.root, PLOT.left - 10, PLOT.top - 22, say(ctx, "ratioAxis"), { class: "rf-label rf-small rf-accent" });
    kit.text(fig.root, PLOT.right, PLOT.bottom + 54, say(ctx, "aspectAxis"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    kit.line(fig.root, PLOT.left, plot.py(1), PLOT.right, plot.py(1), { class: "rf-stroke rf-muted", "stroke-width": 1.8, "stroke-dasharray": "6 5" });
    kit.text(fig.root, plot.px(0.45), plot.py(1) - 10, say(ctx, "formula"), { class: "rf-label rf-small rf-muted" });
    const curve = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 2.6 }, fig.root);
    const dots = kit.svg("g", { class: "rf-accent" }, fig.root);
    const current = kit.svg("circle", { r: 8, class: "rf-fill rf-accent" }, fig.root);

    const results = [];
    const result = (k) => {
      while (results.length <= k) results.push(model.plates(FRINGE_WIDTH, FRINGE_WIDTH / ASPECTS[results.length]));
      return results[k];
    };
    let drawn = -1;
    const show = (k) => {
      const r = result(k);
      const points = ASPECTS.slice(0, k + 1).map((a, i) => [plot.px(a), plot.py(result(i).ratio)]);
      kit.set(curve, { d: kit.polyline(points) });
      dots.replaceChildren();
      for (const [x, y] of points) kit.svg("circle", { cx: x, cy: y, r: 4.5, class: "rf-fill" }, dots);
      const [x, y] = points[points.length - 1];
      kit.set(current, { cx: x, cy: y });
      kit.write(aspectOut, `*w*/*d* = ${mx.number(ASPECTS[k])}`);
      kit.write(ratioOut, `*C*/(*εA*/*d*) = ${mx.number(r.ratio)}`);
      if (drawn === k) return;
      drawn = k;
      mx.paintPotential(view, r.problem, r.solution.phi, ctx);
      layer.replaceChildren();
      mx.fieldLinePaths(view, layer, mx.linesOf(r.problem, r.solution, fringeLines(FRINGE_WIDTH / ASPECTS[k])));
      const [bottom, top] = r.geometry.conductors.map((c) => c.rects[0]);
      mx.conductor(view, layer, top, "driven");
      mx.conductor(view, layer, bottom, "ground");
    };
    const timer = kit.timed(ctx, (step, seconds) => {
      if (step < 1) return show(0);
      show(Math.min(ASPECTS.length - 1, Number.isFinite(seconds) ? Math.floor(seconds / FRINGE_STEP) : ASPECTS.length - 1));
    });
    return {
      ...timer,
      redraw() {
        drawn = -1;
        timer.render();
      }
    };
  });

  // ---- A dielectric pulls the field in ----
  const EPS_MOVE = 1.6; // seconds for ε_r to reach silicon's
  const padLines = {
    conductor: 1,
    count: 28,
    margin: 2,
    step: (x, y) => 0.8 + 0.05 * Math.hypot(Math.max(0, Math.abs(x) - 130), y),
    bounds: { x0: -420, x1: 420, y0: -320, y1: 320 }
  };

  window.AskrMotion.define("mx-dielectric", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const slider = stage?.querySelector("#substrate-eps");
    const output = stage?.querySelector("#substrate-eps-value");
    const cOut = stage?.querySelector("#substrate-c");
    const factorOut = stage?.querySelector("#substrate-factor");
    const shareOut = stage?.querySelector("#substrate-share");
    const fig = mx.figure(host, 776, 420, say(ctx, "dielectricAria"));
    const view = mx.fieldView(fig, { left: 0, top: 10, width: 776 }, { x0: -290, x1: 290, y0: -150, y1: 150 });
    const band = kit.svg("g", {}, view.plot);
    const layer = kit.svg("g", {}, view.plot);
    const labels = kit.svg("g", {}, fig.root);
    const vacuum = model.pads(1);
    let last = vacuum;
    let drawn = null;

    const solveAt = (eps) => {
      if (eps === 1) return vacuum;
      if (eps === model.SILICON) return model.pads(model.SILICON);
      return model.solvePads(eps, { initial: last.solution.phi });
    };
    const show = (eps) => {
      if (output) output.textContent = eps.toFixed(1);
      if (drawn === eps) return;
      drawn = eps;
      const r = solveAt(eps);
      last = r;
      const lines = eps === 1 || eps === model.SILICON
        ? mx.linesOf(r.problem, r.solution, padLines)
        : window.FieldSolver.fieldLines(r.problem, r.solution.phi, padLines);
      if (cOut) cOut.textContent = mx.capacitance(r.capacitance);
      if (factorOut) factorOut.textContent = (r.capacitance / vacuum.capacitance).toFixed(2);
      if (shareOut) shareOut.textContent = `${Math.round(100 * r.substrate)} %`;
      mx.paintPotential(view, r.problem, r.solution.phi, ctx);
      band.replaceChildren();
      layer.replaceChildren();
      labels.replaceChildren();
      mx.substrate(view, band, { y0: -1100, opacity: 0.04 + 0.1 * kit.clamp((eps - 1) / 10.7) });
      mx.fieldLinePaths(view, layer, lines);
      const [pad2, pad1] = r.geometry.conductors.map((c) => c.rects[0]);
      mx.conductor(view, layer, pad1, "driven");
      mx.conductor(view, layer, pad2, "ground");
      kit.text(labels, view.ox((pad1.x0 + pad1.x1) / 2), view.oy(0) - 16, say(ctx, "pad1"), { class: "rf-label rf-small askr-hl-1", "text-anchor": "middle" });
      kit.text(labels, view.ox((pad2.x0 + pad2.x1) / 2), view.oy(0) - 16, say(ctx, "pad2"), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
      kit.text(labels, 12, view.box.top + 28, say(ctx, "vacuum"), { class: "rf-label rf-small rf-muted" });
      kit.text(labels, 12, view.box.top + view.height - 14, `${say(ctx, "substrate")}${eps.toFixed(1)}`, { class: "rf-label rf-small askr-hl-3" });
      const below = lines.filter((line) => line.points.reduce((sum, [, y]) => sum + y, 0) < 0).length;
      kit.text(labels, view.box.width - 12, view.box.top + view.height - 14, say(ctx, "linesBelow")(below, lines.length), { class: "rf-label rf-small askr-hl-3", "text-anchor": "end" });
    };

    let moveFrom = null;
    let path = null;
    const value = () => Number(slider?.value ?? 1);
    const timer = kit.timed(ctx, (step, seconds) => {
      let eps = value();
      if (path) {
        const u = kit.clamp(seconds / EPS_MOVE);
        eps = path[Math.min(path.length - 1, Math.round(kit.easeInOut(u) * (path.length - 1)))];
        if (slider) slider.value = String(eps);
        if (u >= 1) path = null;
      }
      show(eps);
    }, {
      onStep(next, previous) {
        if (next >= 1 && previous < 1) {
          moveFrom = value();
          path = stops(moveFrom, model.SILICON, 0.1);
        } else if (next < 1 && previous >= 1 && moveFrom !== null) {
          path = null;
          if (slider) slider.value = String(moveFrom);
          moveFrom = null;
        }
      }
    });
    slider?.addEventListener("input", () => {
      path = null;
      show(value());
    });
    if (slider) kit.keepKeys(slider, kit.SLIDER_KEYS);
    return {
      ...timer,
      stop() {
        if (moveFrom !== null && slider) slider.value = String(moveFrom);
        moveFrom = null;
        path = null;
        timer.stop();
      },
      redraw() {
        drawn = null;
        timer.render();
      }
    };
  });

  model.warm(
    ...stops(60, 20, 5).map((d) => () => model.plates(PLATE_WIDTH, d)),
    ...ASPECTS.map((aspect) => () => model.plates(FRINGE_WIDTH, FRINGE_WIDTH / aspect))
  );
})();
