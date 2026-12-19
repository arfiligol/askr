// Interference figures: "Two paths, one sum", "Tune the notch" and "Zeros
// live off the axis".
//
// SCQ Design KB · transmission-zero, the notch resonator example after Probst
// et al. (2015), in the KB's e^{−iωt} convention:
// S₂₁(ω) = 1 − a e^{iφ}(κ/2)/(κ/2 − i(ω − ω₀)) = (ω − ω̃_z)/(ω − ω̃₀),
// with the pole ω̃₀ = ω₀ − iκ/2. For φ = 0 and a = κ_ext/κ the zero is
// ω̃_z = ω₀ − iκ_int/2. Frequencies are in units of κ, from ω₀.
//
// Arrows on the complex plane: Re to the right, Im up. In this convention every
// phasor turns clockwise in time (e^{−iωt}); the figures draw t = 0. As ω rises
// through the resonance, the resonator path turns counterclockwise: it lags,
// like a delay e^{+iωτ} (KB phasor-convention).
(() => {
  const kit = window.FigureKit;
  const model = window.PurcellKit;

  const LABELS = {
    pathsAria: {
      en: "Left: two complex arrows head to tail. The direct path is fixed along the real axis; the path through the resonator turns as the frequency sweeps. Their sum is a third arrow. Right: the length of the sum against frequency, drawn as the sweep runs. At the resonance the two arrows are equal and opposite, the sum is zero and the curve has a notch.",
      "zh-TW": "左：兩個複數箭頭首尾相接。直接路徑固定在實軸上，經過 resonator 的路徑隨頻率掃描而轉。兩者的和是第三個箭頭。右：和的長度對頻率作圖，隨掃描畫出。在共振處兩個箭頭等長反向，和為零，曲線出現凹口。"
    },
    direct: { en: "direct path", "zh-TW": "直接路徑" },
    viaResonator: { en: "through the resonator", "zh-TW": "經過 resonator" },
    sum: { en: "sum *S*_{21}", "zh-TW": "和 *S*_{21}" },
    clock: { en: "every arrow turns clockwise in time, e^{−*iωt*}; drawn at *t* = 0", "zh-TW": "每個箭頭都隨時間順時針轉，e^{−*iωt*}；這裡畫 *t* = 0" },
    detuningAxis: { en: "(*ω* − *ω*_0)/*κ*", "zh-TW": "(*ω* − *ω*_0)/*κ*" },
    cancel: { en: "equal and opposite: sum = 0", "zh-TW": "等長反向：和 = 0" },
    tuneAria: {
      en: "Left: the two path arrows at the bottom of the notch and their sum. Right: the magnitude of S21 against frequency. The relative phase moves the notch sideways; the amplitude ratio sets its depth; only equal and opposite arrows reach zero.",
      "zh-TW": "左：凹口最低點的兩條路徑箭頭與它們的和。右：S21 的大小對頻率作圖。相對相位讓凹口左右移動，幅度比決定深度；只有等長而且反向的箭頭才到零。"
    },
    atNotch: { en: "at the notch", "zh-TW": "凹口最低點" },
    where: { en: "notch at", "zh-TW": "凹口位置" },
    depth: { en: "depth |*S*_{21}|_{min}", "zh-TW": "深度 |*S*_{21}|_{min}" },
    planeAria: {
      en: "Left: the complex frequency plane. The pole sits below the real axis, the zero above it. A point walks along the real axis with lines to the zero and to the pole. Right: their length ratio, the magnitude of S21, drawn as the point walks. When the zero rises onto the axis, the notch reaches zero.",
      "zh-TW": "左：複數頻率平面。pole 在實軸下方，zero 在它上方。一個點沿實軸走，連線到 zero 與 pole。右：兩段長度的比值，也就是 S21 的大小，隨點移動畫出。zero 升到實軸上時，凹口到零。"
    },
    measured: { en: "we measure along the real axis", "zh-TW": "量測只走實軸" },
    pole: { en: "pole *ω̃*_0", "zh-TW": "pole *ω̃*_0" },
    zero: { en: "zero *ω̃*_{*z*}", "zh-TW": "zero *ω̃*_{*z*}" },
    reAxis: { en: "Re *ω*", "zh-TW": "Re *ω*" },
    imAxis: { en: "Im *ω*", "zh-TW": "Im *ω*" },
    ratio: { en: "|*S*_{21}| = distance to zero ÷ distance to pole", "zh-TW": "|*S*_{21}| = 到 zero 的距離 ÷ 到 pole 的距離" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);

  // A complex plane with its origin at (ox, oy) and `scale` pixels per unit.
  const plane = (parent, ox, oy, scale, extent) => {
    const group = kit.svg("g", { class: "rf-muted" }, parent);
    kit.line(group, ox - extent.left, oy, ox + extent.right, oy, { "stroke-width": 1.2 });
    kit.line(group, ox, oy + extent.down, ox, oy - extent.up, { "stroke-width": 1.2 });
    kit.text(group, ox + extent.right, oy + 24, "Re", { class: "rf-label rf-small", "text-anchor": "end" });
    kit.text(group, ox + 8, oy - extent.up + 4, "Im", { class: "rf-label rf-small" });
    const at = (z) => [ox + scale * z.re, oy - scale * z.im];
    return { at, group };
  };
  // Direct path, resonator path and their sum, head to tail.
  const paths = (parent) => ({
    direct: model.arrow(kit.svg("g", { class: "rf-text" }, parent), { "stroke-width": 3.4 }),
    resonator: model.arrow(kit.svg("g", { class: "askr-hl-4" }, parent), { "stroke-width": 3.4 }),
    sum: model.arrow(kit.svg("g", { class: "rf-accent" }, parent), { "stroke-width": 4 })
  });
  const drawPaths = (arrows, at, x, a, phi) => {
    const one = model.complex(1);
    const path = model.resonatorPath(x, a, phi);
    const total = model.add(one, path);
    const [x0, y0] = at(model.complex(0));
    const [x1, y1] = at(one);
    const [x2, y2] = at(total);
    arrows.direct.to(x0, y0, x1, y1);
    // Near cancellation the resonator arrow lies on top of the direct one;
    // lift it a few pixels off it so both stay visible.
    const lift = 9 * kit.clamp(1 - model.abs(total) / 0.35);
    const length = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = ((y2 - y1) / length) * lift;
    const ny = (-(x2 - x1) / length) * lift;
    arrows.resonator.to(x1 + nx, y1 + ny, x2 + nx, y2 + ny);
    arrows.sum.to(x0, y0, x2, y2);
    return total;
  };
  const magnitudePlot = (root, ctx, box, range = [-2, 2]) => {
    const plot = model.axes(root, box, {
      x: range, y: [0, 1.15], xTicks: [-2, -1, 0, 1, 2].filter((v) => v >= range[0] && v <= range[1]), yTicks: [0, 0.5, 1],
      xFormat: (v) => String(v).replace("-", "−")
    });
    kit.text(root, box.left - 10, box.top - 18, "|*S*_{21}|", { class: "rf-label rf-accent", "text-anchor": "end" });
    kit.text(root, box.right, box.bottom + 52, say(ctx, "detuningAxis"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    return plot;
  };
  // A clockwise arc arrow: the time factor e^{−iωt}.
  const clockGlyph = (parent, cx, cy, r) => {
    const group = kit.svg("g", { class: "rf-muted" }, parent);
    const start = -Math.PI * 0.9;
    const end = Math.PI * 0.55;
    // SVG y points down, so increasing angle runs clockwise on screen.
    const point = (t) => [cx + r * Math.cos(t), cy + r * Math.sin(t)];
    const [sx, sy] = point(start);
    const [ex, ey] = point(end);
    kit.svg("path", { d: `M${sx.toFixed(1)} ${sy.toFixed(1)} A${r} ${r} 0 1 1 ${ex.toFixed(1)} ${ey.toFixed(1)}`, class: "rf-stroke", "stroke-width": 2 }, group);
    kit.svg("path", { d: kit.head(ex, ey, end + Math.PI / 2, 7), class: "rf-stroke", "stroke-width": 2 }, group);
    return group;
  };

  // ---- Two paths, one sum ----
  const SWEEP = 6; // seconds from x = −2 to x = +2
  const BACK = 1.4; // seconds to glide back to x = 0
  window.AskrMotion.define("pf-two-paths", (host, ctx) => {
    const root = kit.canvas(host, 1184, 340, say(ctx, "pathsAria"));
    const SCALE = 190;
    const { at } = plane(root, 110, 160, SCALE, { left: 40, right: 250, up: 140, down: 140 });
    // The circle the resonator arrow's tip runs on, from 1 through 0.
    const [cx, cy] = at(model.complex(0.5));
    kit.svg("circle", { cx, cy, r: SCALE / 2, class: "rf-stroke askr-hl-4", "stroke-width": 1.3, "stroke-dasharray": "3 6", opacity: 0.6 }, root);
    const arrows = paths(root);
    const [dx, dy] = at(model.complex(0.5));
    kit.text(root, dx, dy - 14, say(ctx, "direct"), { class: "rf-label rf-small rf-text", "text-anchor": "middle" });
    const resonatorLabel = kit.text(root, 0, 0, say(ctx, "viaResonator"), { class: "rf-label rf-small askr-hl-4" });
    const sumLabel = kit.text(root, 0, 0, say(ctx, "sum"), { class: "rf-label rf-small rf-accent" });
    const zeroDot = kit.svg("circle", { r: 7, class: "rf-fill rf-accent", opacity: 0 }, root);
    clockGlyph(root, 66, 300, 13);
    kit.text(root, 88, 306, say(ctx, "clock"), { class: "rf-label rf-small rf-muted" });

    const plot = magnitudePlot(root, ctx, { left: 560, right: 1150, top: 36, bottom: 262 });
    const trace = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 3 }, root);
    const guide = kit.line(root, 0, 36, 0, 262, { class: "rf-stroke rf-text", "stroke-width": 1.3, "stroke-dasharray": "3 5" });
    const dot = kit.svg("circle", { r: 7, class: "rf-fill rf-accent" }, root);
    const cancel = kit.text(root, plot.px(0) + 16, plot.py(0) - 12, say(ctx, "cancel"), { class: "rf-label rf-small rf-accent" });
    const magnitude = (x) => model.abs(model.s21(x));

    return kit.timed(ctx, (step, seconds) => {
      const sweeping = Number.isFinite(seconds) && seconds < SWEEP;
      const x = sweeping
        ? kit.lerp(-2, 2, seconds / SWEEP)
        : Number.isFinite(seconds) ? kit.lerp(2, 0, kit.easeInOut((seconds - SWEEP) / BACK)) : 0;
      const drawnTo = sweeping ? x : 2;
      kit.set(trace, { d: model.sample(plot, magnitude, -2, drawnTo, Math.max(2, Math.round(240 * (drawnTo + 2) / 4))) });
      const total = drawPaths(arrows, at, x, 1, 0);
      const [x1, y1] = at(model.complex(1));
      const [x2, y2] = at(total);
      const flat = Math.abs(y2 - y1) < 30; // nearly on the axis: keep the label clear of both arrows
      kit.set(resonatorLabel, { x: (x1 + x2) / 2 + 14, y: (y1 + y2) / 2 + (flat ? 38 : y2 < y1 ? -8 : 22) });
      kit.set(sumLabel, { x: x2 + 12, y: y2 + (y2 < 160 ? -10 : 24), opacity: model.abs(total) > 0.15 ? 1 : 0 });
      const settled = !Number.isFinite(seconds) || seconds >= SWEEP + BACK;
      kit.set(zeroDot, { cx: at(model.complex(0))[0], cy: at(model.complex(0))[1], opacity: settled ? 1 : 0 });
      kit.set(cancel, { opacity: settled ? 1 : 0 });
      kit.set(guide, { x1: plot.px(x), x2: plot.px(x) });
      kit.set(dot, { cx: plot.px(x), cy: plot.py(magnitude(x)) });
    });
  });

  // ---- Tune the notch ----
  // The frequency of the smallest |S₂₁| for given a and φ, by a coarse scan
  // and a golden-section refinement.
  const notchOf = (a, phi) => {
    const f = (x) => model.abs(model.s21(x, a, phi));
    let best = 0;
    for (let x = -2; x <= 2; x += 0.01) if (f(x) < f(best)) best = x;
    let lo = best - 0.01;
    let hi = best + 0.01;
    for (let i = 0; i < 40; i += 1) {
      const m1 = hi - (hi - lo) * 0.618;
      const m2 = lo + (hi - lo) * 0.618;
      if (f(m1) < f(m2)) hi = m2;
      else lo = m1;
    }
    const x = (lo + hi) / 2;
    return { x, depth: f(x) };
  };

  window.AskrMotion.define("pf-tune", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const phase = stage?.querySelector("#tune-phase");
    const ratio = stage?.querySelector("#tune-ratio");
    const phaseOut = stage?.querySelector("#tune-phase-value");
    const ratioOut = stage?.querySelector("#tune-ratio-value");
    const root = kit.canvas(host, 760, 430, say(ctx, "tuneAria"));
    const SCALE = 120;
    const { at } = plane(root, 60, 150, SCALE, { left: 30, right: 200, up: 120, down: 120 });
    const circle = kit.svg("circle", { class: "rf-stroke askr-hl-4", "stroke-width": 1.3, "stroke-dasharray": "3 6", opacity: 0.6 }, root);
    const arrows = paths(root);
    kit.text(root, 60, 300, say(ctx, "atNotch"), { class: "rf-label rf-small rf-muted" });

    const plot = magnitudePlot(root, ctx, { left: 340, right: 740, top: 40, bottom: 262 });
    const trace = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 3 }, root);
    const guide = kit.line(root, 0, 40, 0, 262, { class: "rf-stroke askr-hl-4", "stroke-width": 1.4, "stroke-dasharray": "3 5" });
    const dot = kit.svg("circle", { r: 7, class: "rf-fill rf-accent" }, root);

    const readout = kit.svg("g", {}, root);
    kit.text(readout, 40, 360, say(ctx, "where"), { class: "rf-label rf-small rf-muted" });
    const whereValue = kit.text(readout, 40, 392, "", { class: "rf-label rf-big rf-strong askr-hl-4" });
    kit.text(readout, 380, 360, say(ctx, "depth"), { class: "rf-label rf-small rf-muted" });
    const depthValue = kit.text(readout, 380, 392, "", { class: "rf-label rf-big rf-strong rf-accent" });

    const render = () => {
      const phi = (Number(phase?.value ?? 0) * Math.PI) / 180;
      const a = Number(ratio?.value ?? 0.7);
      if (phaseOut) phaseOut.textContent = `${Number(phase?.value ?? 0)}°`;
      if (ratioOut) ratioOut.textContent = a.toFixed(2);
      kit.set(trace, { d: model.sample(plot, (x) => model.abs(model.s21(x, a, phi)), -2, 2, 401) });
      const notch = notchOf(a, phi);
      kit.set(guide, { x1: plot.px(notch.x), x2: plot.px(notch.x) });
      kit.set(dot, { cx: plot.px(notch.x), cy: plot.py(notch.depth) });
      // The resonator arrow's tip runs on a circle of diameter a through 1.
      const [cx, cy] = at(model.add(model.complex(1), model.polar(-a / 2, phi)));
      kit.set(circle, { cx, cy, r: (SCALE * a) / 2 });
      drawPaths(arrows, at, notch.x, a, phi);
      kit.write(whereValue, `(*ω* − *ω*_0)/*κ* = ${model.trim(notch.x, 2).replace("-", "−")}`);
      kit.write(depthValue, notch.depth < 0.005 ? "0" : notch.depth.toFixed(2));
    };
    for (const control of [phase, ratio]) {
      control?.addEventListener("input", render);
      if (control) kit.keepKeys(control, kit.SLIDER_KEYS);
    }
    render();
    return { step: render, redraw: render, still: render };
  });

  // ---- Zeros live off the axis ----
  window.AskrMotion.define("pf-pole-zero", (host, ctx) => {
    const root = kit.canvas(host, 1184, 340, say(ctx, "planeAria"));
    const BOX = { left: 70, right: 560, top: 40, bottom: 290 };
    const IM = [-0.7, 0.2];
    const px = (x) => kit.lerp(BOX.left, BOX.right, (x + 2) / 4);
    const py = (y) => kit.lerp(BOX.bottom, BOX.top, (y - IM[0]) / (IM[1] - IM[0]));
    const axes = kit.svg("g", { class: "rf-muted" }, root);
    kit.line(axes, px(0), BOX.top, px(0), BOX.bottom, { class: "rf-stroke", "stroke-width": 1.1, "stroke-dasharray": "2 5" });
    kit.text(axes, BOX.right, py(0) + 26, say(ctx, "reAxis"), { class: "rf-label rf-small", "text-anchor": "end" });
    kit.text(axes, px(0) + 10, BOX.top + 4, say(ctx, "imAxis"), { class: "rf-label rf-small" });
    kit.line(root, BOX.left, py(0), BOX.right, py(0), { class: "rf-stroke rf-accent", "stroke-width": 4 });
    kit.text(root, BOX.left, py(0) - 14, say(ctx, "measured"), { class: "rf-label rf-small rf-accent" });
    const pole = kit.svg("g", { class: "rf-text" }, root);
    kit.svg("path", { d: `M${px(0) - 9} ${py(-0.5) - 9} l18 18 M${px(0) + 9} ${py(-0.5) - 9} l-18 18`, class: "rf-stroke", "stroke-width": 3 }, pole);
    kit.text(pole, px(0) + 18, py(-0.5) + 7, say(ctx, "pole"), { class: "rf-label" });
    kit.text(root, px(0) - 16, py(-0.5) + 30, "−*κ*/2", { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const zero = kit.svg("g", { class: "askr-hl-4" }, root);
    const zeroRing = kit.svg("circle", { r: 9, class: "rf-stroke", "stroke-width": 3 }, zero);
    const zeroLabel = kit.text(zero, 0, 0, say(ctx, "zero"), { class: "rf-label" });
    const toZero = kit.line(root, 0, 0, 0, 0, { class: "rf-stroke askr-hl-4", "stroke-width": 2 });
    const toPole = kit.line(root, 0, 0, 0, 0, { class: "rf-stroke rf-text", "stroke-width": 2 });
    const walker = kit.svg("circle", { r: 7, class: "rf-fill rf-text" }, root);

    const plot = magnitudePlot(root, ctx, { left: 720, right: 1150, top: 40, bottom: 262 });
    kit.text(root, 1150, 16, say(ctx, "ratio"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const trace = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 3 }, root);
    const dot = kit.svg("circle", { r: 7, class: "rf-fill rf-accent" }, root);
    const depthLabel = kit.text(root, 0, 0, "", { class: "rf-label rf-small rf-accent" });

    const WALK = 5;
    const RISE = 2.2;
    return kit.timed(ctx, (step, seconds) => {
      // κ_int/κ: 0.4 in step 0, rising to the axis (0) in step 1.
      const internal = step >= 1 ? 0.4 * (1 - kit.easeInOut(seconds / RISE)) : 0.4;
      const zy = -internal / 2;
      const walking = step === 0 && Number.isFinite(seconds) && seconds < WALK;
      const x = walking ? kit.lerp(-2, 2, seconds / WALK) : step === 0 && Number.isFinite(seconds) ? kit.lerp(2, 0, kit.easeInOut((seconds - WALK) / 1.2)) : 0;
      const magnitude = (w) => Math.hypot(w, zy) / Math.hypot(w, 0.5);
      kit.set(trace, { d: model.sample(plot, magnitude, -2, walking ? x : 2, walking ? Math.max(2, Math.round(240 * (x + 2) / 4)) : 241) });
      kit.set(zeroRing, { cx: px(0), cy: py(zy) });
      kit.set(zeroLabel, { x: px(0) + 18, y: py(zy) - 8 });
      kit.set(toZero, { x1: px(x), y1: py(0), x2: px(0), y2: py(zy) });
      kit.set(toPole, { x1: px(x), y1: py(0), x2: px(0), y2: py(-0.5) });
      kit.set(walker, { cx: px(x), cy: py(0) });
      kit.set(dot, { cx: plot.px(x), cy: plot.py(magnitude(x)) });
      const depth = magnitude(0);
      kit.set(depthLabel, { x: plot.px(0) + 16, y: plot.py(depth) - 14, opacity: walking ? 0 : 1 });
      kit.write(depthLabel, step >= 1 ? `*κ*_{int} → 0: ${depth < 0.005 ? "0" : depth.toFixed(2)}` : `*κ*_{int}/*κ* = ${depth.toFixed(1)}`);
    });
  });
})();
