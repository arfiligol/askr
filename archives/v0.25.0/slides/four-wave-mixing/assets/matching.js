// "Phase matching", "Same pump, two endings", "Fixing the mismatch" and
// "Energy conserved, gain still small".
//
// The line and the gain come from FwmKit: O'Brien et al. (2014), their unit
// cell's dispersion (Appendix 2, Eqs. 28–31), the mismatch Δk = 2k_p − k_s − k_i
// + Δk_NL (Eq. 26) with Δk_NL ≈ −2εk_p (p. 2), and the gain
// G = 1 + γ²S(x)² from their Eq. (3), all in the KB's e^{−iωt} convention.
//
// The figures plot k(ω) with its straight part removed, "the bend", times the
// line's length: energy conservation (2ω_p = ω_s + ω_i) cancels the straight
// part in Δk, so Δk·ℓ = 2b_p − b_s − b_i, twice the gap between the pump's
// point and the middle of the chord from the signal's point to the idler's.
(() => {
  const kit = window.FigureKit;
  const model = window.FwmKit;
  const N = model.LENGTH;

  const LABELS = {
    matchingAria: {
      en: "The bend of the line's dispersion k of omega, with its straight part removed, against frequency. Points mark the signal at 5 GHz, the pump near 6 GHz and the idler near 7 GHz. The gap between the pump's point and the middle of the chord from signal to idler is half the phase mismatch. Raising the pump current lifts all three points by the Kerr effect, the signal and idler twice as much as the pump, so the mismatch grows. Below, the mismatch over the line stays at the edge of the band where exponential gain is possible.",
      "zh-TW": "傳輸線色散 k(ω) 扣掉直線部分以後的彎曲，對頻率作圖。三個點標出 5 GHz 的訊號、6 GHz 附近的 pump 與 7 GHz 附近的 idler。pump 的點和「訊號到 idler 的弦」中點之間的距離，是相位失配的一半。加大 pump 電流，Kerr 效應把三個點都往上推，訊號與 idler 推得是 pump 的兩倍，所以失配變大。下方：整條線的失配一直停在能指數放大的範圍邊緣。"
    },
    bend: { en: "*k*ℓ minus its straight part (rad)", "zh-TW": "*k*ℓ 扣掉直線部分（rad）" },
    ghz: { en: "*f* (GHz)", "zh-TW": "*f*（GHz）" },
    half: { en: "Δ*k*ℓ/2", "zh-TW": "Δ*k*ℓ/2" },
    budget: { en: "Δ*k*ℓ (rad)", "zh-TW": "Δ*k*ℓ（rad）" },
    band: { en: "|Δ*k*| < 2*γ*: exponential gain", "zh-TW": "|Δ*k*| < 2*γ*：指數放大" },
    bare: { en: "line without resonators", "zh-TW": "沒有共振元件的線" },
    noResonators: { en: "no resonators", "zh-TW": "沒有共振元件" },
    endingsAria: {
      en: "The signal's gain in dB along the line, from 0 to 4000 cells; the line of this deck ends at 2000 cells. Matched, the gain grows exponentially, past 19 dB at 2000 cells. Mismatched by the bare line's own Kerr effect, the gain rises to about 6.5 dB near 2000 cells and falls back to 0 dB before 4000 cells: the signal hands its power back to the idler.",
      "zh-TW": "訊號增益（dB）沿線的變化，從 0 到 4000 個單元；本場的傳輸線在 2000 個單元處結束。匹配時增益指數成長，在 2000 個單元處超過 19 dB。被這條線自己的 Kerr 效應弄成失配時，增益在 2000 個單元附近只升到約 6.5 dB，不到 4000 個單元又回到 0 dB：訊號把功率還給了 idler。"
    },
    cells: { en: "position along the line (cells)", "zh-TW": "沿線位置（單元數）" },
    gain: { en: "*G* (dB)", "zh-TW": "*G*（dB）" },
    end: { en: "end of this line", "zh-TW": "這條線的終點" },
    longer: { en: "if the line went on", "zh-TW": "如果線更長" },
    matched: { en: "matched", "zh-TW": "匹配" },
    mismatched: { en: "mismatched", "zh-TW": "失配" },
    rpmAria: {
      en: "The bend of the dispersion of the line with resonators. Near the resonators' pole just below 6 GHz the wave number rises steeply, and between the pole and 6 GHz no wave travels. The pump sits just below the pole, so its wave number is raised; with the Kerr lifts of the deck's pump, moving the pump toward the pole closes the gap between the pump's point and the chord's middle. At about 5.973 GHz the mismatch is zero and the gain is about 20 dB.",
      "zh-TW": "加上共振元件的傳輸線，色散扣掉直線部分以後的彎曲。在 6 GHz 下方一點的共振極點附近，波數急遽上升；極點到 6 GHz 之間沒有波能前進。pump 放在極點下方一點，它的波數就被抬高；加上本場 pump 的 Kerr 抬升，把 pump 往極點移，pump 的點與弦中點之間的距離就縮小。約在 5.973 GHz 時失配是零，增益約 20 dB。"
    },
    stop: { en: "no wave", "zh-TW": "波不能走" },
    cell: { en: "one cell", "zh-TW": "一個單元" },
    smallAria: {
      en: "The signal's gain at the end of the line, in dB, against the phase mismatch in units of gamma, with the pump fixed. Every point has the same frequencies, so energy is conserved everywhere on the axis. Inside the band where the mismatch is less than two gamma the gain grows exponentially, with its maximum of about 20 dB at zero; at two gamma it is about 10 dB; beyond, the gain only oscillates and stays below a few dB. The bare line sits at about 2.3 gamma.",
      "zh-TW": "固定 pump，線末端的訊號增益（dB）對相位失配（以 γ 為單位）作圖。軸上每一點的頻率都相同，能量都守恆。失配小於 2γ 的範圍內增益指數成長，在零的地方最大，約 20 dB；在 2γ 約 10 dB；超過以後，增益只會來回振盪，停在幾 dB 以下。沒有共振元件的線落在約 2.3γ。"
    },
    mismatch: { en: "Δ*k*/*γ*", "zh-TW": "Δ*k*/*γ*" },
    exponential: { en: "exponential", "zh-TW": "指數成長" },
    oscillating: { en: "oscillating", "zh-TW": "來回振盪" },
    chainMark: { en: "Δ*k* = 4*γ*", "zh-TW": "Δ*k* = 4*γ*" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);

  // The three points of a budget on a bend plot, lifted by u × their Kerr
  // shifts, with the chord and the half-mismatch bar. At u = 1 the bar is half
  // of b.dk: 2 bend_p − bend_s − bend_i is the linear part, since f_i = 2f_p − f_s
  // cancels the straight part, and the lifts are the per-wave shifts of b.kerr.
  const bendPoints = (root, plot, ctx, side = 1) => {
    const group = kit.svg("g", {}, root);
    const chord = kit.line(group, 0, 0, 0, 0, { class: "rf-stroke rf-muted", "stroke-width": 1.8, "stroke-dasharray": "6 5" });
    const ghosts = kit.svg("g", { opacity: 0.55 }, group);
    const ghost = (className) => kit.svg("circle", { r: 7, class: `rf-stroke ${className}`, "stroke-width": 2 }, ghosts);
    const lifts = kit.svg("g", {}, group);
    const lift = (className) => kit.line(lifts, 0, 0, 0, 0, { class: `rf-stroke ${className}`, "stroke-width": 1.6, "stroke-dasharray": "2 4" });
    const dot = (className, label) => {
      const g = kit.svg("g", { class: className }, group);
      const c = kit.svg("circle", { r: 8, class: "rf-fill" }, g);
      const t = kit.text(g, 0, 0, label, { class: "rf-label", "text-anchor": "middle" });
      return { c, t };
    };
    const ring = { s: ghost("askr-hl-2"), p: ghost("askr-hl-1"), i: ghost("askr-hl-3") };
    const rise = { s: lift("askr-hl-2"), p: lift("askr-hl-1"), i: lift("askr-hl-3") };
    const dots = { s: dot("askr-hl-2", "*ω*_s"), p: dot("askr-hl-1", "*ω*_p"), i: dot("askr-hl-3", "*ω*_i") };
    const mid = kit.svg("circle", { r: 5, class: "rf-fill rf-muted" }, group);
    const gap = kit.svg("g", { class: "askr-hl-4" }, group);
    const gapLine = kit.line(gap, 0, 0, 0, 0, { class: "rf-stroke", "stroke-width": 4.5, "stroke-linecap": "butt" });
    const gapText = kit.text(gap, 0, 0, say(ctx, "half"), { class: "rf-label rf-small" });
    return (b, bendOf, u = 1) => {
      const f = { s: b.fs, p: b.fp, i: b.fi };
      const base = { s: bendOf(b.fs) * N, p: bendOf(b.fp) * N, i: bendOf(b.fi) * N };
      const y = { s: base.s + u * b.shift.s * N, p: base.p + u * b.shift.p * N, i: base.i + u * b.shift.i * N };
      for (const key of ["s", "p", "i"]) {
        kit.set(ring[key], { cx: plot.px(f[key]), cy: plot.py(base[key]), opacity: u > 0.01 ? 1 : 0 });
        kit.set(rise[key], { x1: plot.px(f[key]), x2: plot.px(f[key]), y1: plot.py(base[key]), y2: plot.py(y[key]) });
        kit.set(dots[key].c, { cx: plot.px(f[key]), cy: plot.py(y[key]) });
        kit.set(dots[key].t, { x: plot.px(f[key]), y: plot.py(y[key]) - 16 });
      }
      // On the side away from anything steep next to the pump: right on the
      // bare line, left beside the resonators' pole.
      if (side < 0) kit.set(dots.p.t, { x: plot.px(f.p) - 14, y: plot.py(y.p) - 12, "text-anchor": "end" });
      const middle = (y.s + y.i) / 2;
      kit.set(chord, { x1: plot.px(f.s), y1: plot.py(y.s), x2: plot.px(f.i), y2: plot.py(y.i) });
      kit.set(mid, { cx: plot.px(f.p), cy: plot.py(middle) });
      kit.set(gapLine, { x1: plot.px(f.p) + 16 * side, x2: plot.px(f.p) + 16 * side, y1: plot.py(middle), y2: plot.py(y.p) });
      kit.set(gapText, { x: plot.px(f.p) + 26 * side, y: (plot.py(middle) + plot.py(y.p)) / 2 + 30, "text-anchor": side < 0 ? "end" : "start" });
    };
  };

  // A number line of Δk·ℓ with the band |Δk| < 2γ, where exponential gain is possible.
  const budgetLine = (root, ctx, box, range) => {
    const plot = kit.axes(root, { ...box, top: box.bottom - 1 }, { x: [-range, range], y: [0, 1], xTicks: [-range, -range / 2, 0, range / 2, range], xFormat: (v) => model.minus(v), grid: false });
    kit.text(root, box.left - 12, box.bottom + 6, say(ctx, "budget"), { class: "rf-label rf-small askr-hl-4", "text-anchor": "end" });
    const band = kit.svg("rect", { y: box.bottom - 22, height: 22, class: "rf-fill rf-accent", opacity: 0.2 }, root);
    const bandText = kit.text(root, 0, box.bottom - 30, say(ctx, "band"), { class: "rf-label rf-small rf-accent", "text-anchor": "middle" });
    const mark = kit.svg("path", { class: "rf-fill askr-hl-4" }, root);
    return (dkl, twoGammaL) => {
      const clip = (v) => kit.clamp(v, -range, range);
      kit.set(band, { x: plot.px(clip(-twoGammaL)), width: plot.px(clip(twoGammaL)) - plot.px(clip(-twoGammaL)) });
      kit.set(bandText, { x: plot.px(0) });
      const x = plot.px(clip(dkl));
      kit.set(mark, { d: `M${x.toFixed(1)} ${box.bottom - 2} l-9 -18 h18 Z` });
    };
  };

  // The usual slider-glides-to-the-answer behaviour of the deck's ask slides.
  const glider = (ctx, slider, target, seconds, digits, draw) => {
    let from = null;
    let gliding = false;
    const read = () => Number(slider?.value ?? target);
    const timer = kit.timed(ctx, (step, t) => {
      let value = read();
      if (gliding) {
        const u = kit.easeInOut(t / seconds);
        value = kit.lerp(from, target, u);
        if (slider) slider.value = value.toFixed(digits);
        if (u >= 1) gliding = false;
      }
      draw(value, step, t);
    }, {
      onStep(next, previous) {
        if (next >= 1 && previous < 1) {
          from = read();
          gliding = true;
        } else if (next < 1 && previous >= 1 && from !== null) {
          gliding = false;
          if (slider) slider.value = from.toFixed(digits);
          from = null;
        }
      }
    });
    slider?.addEventListener("input", () => {
      gliding = false;
      timer.render();
    });
    if (slider) kit.keepKeys(slider, kit.SLIDER_KEYS);
    return {
      ...timer,
      stop() {
        if (from !== null && slider) slider.value = from.toFixed(digits);
        from = null;
        gliding = false;
        timer.stop();
      }
    };
  };

  // ---- Phase matching ----
  window.AskrMotion.define("fw-matching", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const slider = stage?.querySelector("#matching-pump");
    const output = stage?.querySelector("#matching-pump-value");
    const dkOut = stage?.querySelector("#matching-dk");
    const gammaOut = stage?.querySelector("#matching-gamma");
    const root = kit.canvas(host, 760, 424, say(ctx, "matchingAria"));
    const plot = kit.axes(root, { left: 70, right: 730, top: 40, bottom: 262 }, {
      x: [3, 9], y: [0, 20], xTicks: [3, 4, 5, 6, 7, 8, 9], yTicks: [0, 5, 10, 15, 20], yFormat: String
    });
    kit.text(root, 70, 22, say(ctx, "bend"), { class: "rf-label rf-small rf-muted" });
    kit.text(root, 730, 310, say(ctx, "ghz"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const bendOf = (f) => model.bend(f, false);
    kit.svg("path", { d: model.trace(plot, (f) => bendOf(f) * N, 3, 9), class: "rf-stroke rf-text", "stroke-width": 2.6 }, root);
    kit.text(root, plot.px(8.9), plot.py(bendOf(8.9) * N) + 26, say(ctx, "bare"), { class: "rf-label rf-small rf-text", "text-anchor": "end" });
    const points = bendPoints(root, plot, ctx);
    const line = budgetLine(root, ctx, { left: 170, right: 730, bottom: 392 }, 12);
    return glider(ctx, slider, model.PUMP, 1.6, 3, (ratio) => {
      const b = model.budget(model.SIGNAL, model.MATCHED, ratio, false);
      // Plot the lifts of this current: ratio² against the kit's own ε.
      points(b, bendOf, 1);
      const dkl = b.dk * N;
      line(dkl, 2 * b.gamma * N);
      if (output) output.textContent = ratio.toFixed(2);
      if (dkOut) dkOut.textContent = `${model.fixed(dkl, 1)} rad`;
      if (gammaOut) gammaOut.textContent = `${(2 * b.gamma * N).toFixed(1)} rad`;
    });
  });

  // ---- Same pump, two endings ----
  const DRAW = 1.8; // seconds to draw a curve along the line
  window.AskrMotion.define("fw-endings", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const toggle = stage?.querySelector("#endings-switch");
    const toggleOut = stage?.querySelector("#endings-switch-value");
    const endOut = stage?.querySelector("#endings-end");
    const root = kit.canvas(host, 760, 416, say(ctx, "endingsAria"));
    const plot = kit.axes(root, { left: 70, right: 730, top: 40, bottom: 362 }, {
      x: [0, 2 * N], y: [0, 25], xTicks: [0, 1000, 2000, 3000, 4000], yTicks: [0, 5, 10, 15, 20, 25], yFormat: String
    });
    kit.text(root, 70, 22, say(ctx, "gain"), { class: "rf-label rf-small askr-hl-2", "text-anchor": "middle" });
    kit.text(root, 730, 410, say(ctx, "cells"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    kit.svg("rect", { x: plot.px(N), y: 40, width: plot.px(2 * N) - plot.px(N), height: 322, class: "rf-fill rf-surface", opacity: 0.7 }, root);
    kit.line(root, plot.px(N), 40, plot.px(N), 362, { class: "rf-stroke rf-text", "stroke-width": 1.6, "stroke-dasharray": "5 5" });
    // Low on the plot, where neither curve runs near the 2000-cell mark.
    kit.text(root, plot.px(N) - 8, plot.py(1.4), say(ctx, "end"), { class: "rf-label rf-small rf-text", "text-anchor": "end" });
    kit.text(root, plot.px(N) + 10, plot.py(1.4), say(ctx, "longer"), { class: "rf-label rf-small rf-muted" });
    const cases = {
      matched: model.DEVICE,
      mismatched: model.BARE
    };
    const curve = (key, dash) => kit.svg("path", { class: "rf-stroke askr-hl-2", "stroke-width": 3.4, "stroke-dasharray": dash }, root);
    const paths = { matched: curve("matched", null), mismatched: curve("mismatched", "9 7") };
    const labels = {
      // Left of the rising matched curve; above the falling mismatched one.
      matched: kit.text(root, plot.px(1300), plot.py(14), say(ctx, "matched"), { class: "rf-label askr-hl-2", "text-anchor": "end" }),
      mismatched: kit.text(root, plot.px(2950), plot.py(7.6), say(ctx, "mismatched"), { class: "rf-label askr-hl-2", "text-anchor": "middle" })
    };
    const gainAt = (b, x) => model.dB(model.signalGain(b.gamma, b.dk, x));
    const draw = (key, u) => {
      const b = cases[key];
      // The matched curve leaves the plot near 2400 cells: stop it at the top.
      kit.set(paths[key], { d: u > 0 ? model.trace(plot, (x) => {
        const g = gainAt(b, x);
        return g <= 25 ? g : NaN;
      }, 0, 2 * N * u, Math.max(2, Math.round(801 * u))) : "" });
      kit.set(labels[key], { opacity: u >= 1 ? 1 : 0 });
    };

    let changed = 0;
    let latest = 0;
    const which = () => (model.isOn(toggle) ? "mismatched" : "matched");
    const timer = kit.timed(ctx, (step, seconds) => {
      latest = Number.isFinite(seconds) ? seconds : Infinity;
      const u = Number.isFinite(latest) ? kit.clamp((latest - changed) / DRAW) : 1;
      const shown = which();
      for (const key of Object.keys(cases)) {
        if (key === shown) draw(key, u);
        else draw(key, step >= 1 ? 1 : 0);
      }
      if (toggleOut) toggleOut.textContent = say(ctx, shown);
      if (endOut) endOut.textContent = `${gainAt(cases[shown], N).toFixed(1)} dB`;
    }, {
      onStep() {
        changed = 0;
      }
    });
    toggle?.addEventListener("input", () => {
      changed = Number.isFinite(latest) ? latest : 0;
      timer.render();
    });
    if (toggle) kit.keepKeys(toggle, kit.SLIDER_KEYS);
    return {
      ...timer,
      start() {
        changed = 0;
        latest = 0;
        timer.start();
      }
    };
  });

  // ---- Fixing the mismatch ----
  window.AskrMotion.define("fw-rpm", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const slider = stage?.querySelector("#rpm-pump");
    const output = stage?.querySelector("#rpm-pump-value");
    const dkOut = stage?.querySelector("#rpm-dk");
    const gainOut = stage?.querySelector("#rpm-gain");
    const root = kit.canvas(host, 760, 424, say(ctx, "rpmAria"));
    const plot = kit.axes(root, { left: 70, right: 730, top: 40, bottom: 262 }, {
      x: [4.6, 7.4], y: [0, 20], xTicks: [5, 5.5, 6, 6.5, 7], yTicks: [0, 5, 10, 15, 20], yFormat: String, xFormat: (v) => String(v)
    });
    kit.text(root, 70, 22, say(ctx, "bend"), { class: "rf-label rf-small rf-muted" });
    kit.text(root, 730, 310, say(ctx, "ghz"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    // The stop band between the resonators' pole and zero, widened to be seen.
    const x0 = plot.px(model.POLE);
    kit.svg("rect", { x: x0 - 1, y: 40, width: Math.max(3, plot.px(model.ZERO) - x0 + 2), height: 222, class: "rf-fill askr-hl-4", opacity: 0.3 }, root);
    kit.text(root, x0 + 8, 62, say(ctx, "stop"), { class: "rf-label rf-small askr-hl-4" });
    const bendOf = (f) => model.bend(f, true);
    kit.svg("path", { d: model.trace(plot, (f) => {
      const v = bendOf(f) * N;
      return v > -0.5 && v < 21 ? v : NaN;
    }, 4.6, 7.4, 2801), class: "rf-stroke rf-text", "stroke-width": 2.6 }, root);
    kit.svg("path", { d: model.trace(plot, (f) => model.bend(f, false) * N, 4.6, 7.4), class: "rf-stroke rf-muted", "stroke-width": 1.6, "stroke-dasharray": "3 5" }, root);

    // One cell, top left: junction in series, C to ground, Cc to an LC resonator.
    const cell = kit.svg("g", { class: "rf-muted", transform: "translate(96 60)" }, root);
    kit.line(cell, 0, 10, 46, 10, { "stroke-width": 2 });
    kit.svg("rect", { x: 46, y: 1, width: 18, height: 18, class: "rf-stroke", "stroke-width": 1.6 }, cell);
    kit.line(cell, 46, 1, 64, 19, { "stroke-width": 1.6 });
    kit.line(cell, 64, 1, 46, 19, { "stroke-width": 1.6 });
    kit.line(cell, 64, 10, 150, 10, { "stroke-width": 2 });
    kit.line(cell, 100, 10, 100, 34, { "stroke-width": 1.6 });
    kit.line(cell, 92, 34, 108, 34, { "stroke-width": 2.2 });
    kit.line(cell, 92, 40, 108, 40, { "stroke-width": 2.2 });
    kit.line(cell, 100, 40, 100, 70, { "stroke-width": 1.6 });
    kit.line(cell, 130, 10, 130, 24, { "stroke-width": 1.6 });
    kit.line(cell, 122, 24, 138, 24, { "stroke-width": 2.2 });
    kit.line(cell, 122, 30, 138, 30, { "stroke-width": 2.2 });
    const res = kit.svg("g", { class: "askr-hl-4" }, cell);
    kit.svg("rect", { x: 118, y: 36, width: 24, height: 26, rx: 3, class: "rf-stroke", "stroke-width": 2 }, res);
    kit.text(res, 130, 55, "LC", { class: "rf-label rf-small rf-plain", "text-anchor": "middle", "font-size": "13px" });
    kit.line(cell, 130, 30, 130, 36, { "stroke-width": 1.6 });
    kit.line(cell, 130, 62, 130, 70, { "stroke-width": 1.6 });
    kit.line(cell, 80, 70, 150, 70, { "stroke-width": 2 });
    kit.text(cell, 160, 46, say(ctx, "cell"), { class: "rf-label rf-small" });

    const points = bendPoints(root, plot, ctx, -1);
    const line = budgetLine(root, ctx, { left: 170, right: 730, bottom: 392 }, 12);
    return glider(ctx, slider, model.MATCHED, 1.8, 4, (fp) => {
      const b = model.budget(model.SIGNAL, fp);
      points(b, bendOf, 1);
      // The readout, the marker and the gain all use the same Δk.
      const dkl = b.dk * N;
      line(dkl, 2 * b.gamma * N);
      if (output) output.textContent = `${fp.toFixed(3)} GHz`;
      if (dkOut) dkOut.textContent = `${model.fixed(dkl, 1)} rad`;
      if (gainOut) gainOut.textContent = `${model.dB(model.signalGain(b.gamma, b.dk, N)).toFixed(1)} dB`;
    });
  });

  // ---- Energy conserved, gain still small ----
  window.AskrMotion.define("fw-small", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const slider = stage?.querySelector("#small-dk");
    const output = stage?.querySelector("#small-dk-value");
    const gainOut = stage?.querySelector("#small-gain");
    const root = kit.canvas(host, 760, 416, say(ctx, "smallAria"));
    const RANGE = 6;
    const plot = kit.axes(root, { left: 70, right: 730, top: 40, bottom: 362 }, {
      x: [-RANGE, RANGE], y: [0, 22], xTicks: [-6, -4, -2, 0, 2, 4, 6], yTicks: [0, 5, 10, 15, 20], xFormat: (v) => model.minus(v), yFormat: String
    });
    kit.text(root, 70, 22, say(ctx, "gain"), { class: "rf-label rf-small askr-hl-2", "text-anchor": "middle" });
    kit.text(root, 730, 410, say(ctx, "mismatch"), { class: "rf-label rf-small askr-hl-4", "text-anchor": "end" });
    const gammaL = model.DEVICE.gamma * N;
    const gainOf = (ratio) => model.dB(model.signalGain(1, ratio, gammaL));
    const answer = kit.svg("g", { "data-askr-from": 1 }, root);
    kit.svg("rect", { x: plot.px(-2), y: 40, width: plot.px(2) - plot.px(-2), height: 322, class: "rf-fill rf-accent", opacity: 0.12 }, answer);
    kit.text(answer, plot.px(0), 350, say(ctx, "exponential"), { class: "rf-label rf-small rf-accent", "text-anchor": "middle" });
    kit.text(answer, plot.px(4.2), plot.py(8), say(ctx, "oscillating"), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    kit.svg("path", { d: model.trace(plot, gainOf, -RANGE, RANGE, 1201), class: "rf-stroke askr-hl-2", "stroke-width": 3.2 }, answer);
    const bareRatio = model.BARE.dk / model.BARE.gamma;
    const markAt = (ratio, label, [dx, dy], anchor) => {
      const x = plot.px(ratio);
      const y = plot.py(gainOf(ratio));
      kit.svg("circle", { cx: x, cy: y, r: 7, class: "rf-fill askr-hl-4" }, answer);
      kit.text(answer, x + dx, y + dy, label, { class: "rf-label rf-small askr-hl-4", "text-anchor": anchor });
    };
    markAt(bareRatio, `${say(ctx, "noResonators")}: ${gainOf(bareRatio).toFixed(1)} dB`, [-10, -14], "end");
    // Centred a little right of its point, clear of the falling edge at 2–3γ.
    markAt(4, `${say(ctx, "chainMark")}: ${gainOf(4).toFixed(1)} dB`, [16, -28], "middle");
    // Before the reveal: the points the room has tried, and the current one.
    const tried = kit.svg("path", { class: "rf-stroke askr-hl-2", "stroke-width": 8, "stroke-linecap": "round", opacity: 0.45 }, root);
    const cursor = kit.svg("circle", { r: 9, class: "rf-fill askr-hl-2" }, root);
    const visited = new Set();
    const timer = kit.timed(ctx, () => {
      const ratio = Number(slider?.value ?? 0);
      visited.add(Math.round(ratio * 4) / 4);
      kit.set(tried, { d: kit.dots([...visited].map((r) => [plot.px(r), plot.py(gainOf(r))])) });
      kit.set(cursor, { cx: plot.px(ratio), cy: plot.py(gainOf(ratio)) });
      if (output) output.textContent = model.fixed(ratio, 2);
      if (gainOut) gainOut.textContent = `${gainOf(ratio).toFixed(1)} dB`;
    });
    slider?.addEventListener("input", timer.render);
    if (slider) kit.keepKeys(slider, kit.SLIDER_KEYS);
    return {
      ...timer,
      start() {
        visited.clear();
        timer.start();
      }
    };
  });
})();
