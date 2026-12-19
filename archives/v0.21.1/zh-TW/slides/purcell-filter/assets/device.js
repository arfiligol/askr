// Device figures: "Capacitive meets inductive" and "Put the zero on ω_q".
//
// Spring et al. (2025) run the readout and filter resonators side by side
// along a multi-conductor line; capacitive and inductive coupling cancel at one
// frequency and the transfer impedance Z₂₁ vanishes (SCQ Design KB ·
// purcell-filter, "Intrinsic notch"). The figures use a lumped picture of that
// idea, derived from the KB's element admittances in the e^{−iωt} convention
// (KB phasor-convention): a mutual capacitance gives −iωC_m and a mutual
// inductance i/(ωL_m), opposite in direction, one growing and one shrinking
// with ω. Their sum Y_c vanishes at ω_z = 1/√(L_m C_m), and so does
// Z₂₁ = Y_c/[Y₁Y₂ + Y_c(Y₁ + Y₂)] of the two-port they couple. The lumped
// scaling is ours, for intuition; it is not Spring et al.'s line model.
//
// "Put the zero on ω_q" plots the readout resonator's loss rate κ(ω): the KB's
// bandpass κ(ω) times |Y_c(ω)/Y_c(ω_r)|², which keeps κ(ω_r) = κ_r, with the
// zero 10 MHz below the real axis (illustrative), so the notch is deep but
// finite. The notch enters only through the coupling factor; this is our
// illustrative model, not Spring et al.'s full Z₂₁ (whose denominator it omits).
(() => {
  const kit = window.FigureKit;
  const model = window.PurcellKit;

  const LABELS = {
    cancelAria: {
      en: "Top left: the readout and filter resonators run side by side along a coupled section. Bottom left: the capacitive coupling arrow points down and grows with frequency; the inductive coupling arrow points up and shrinks. Right: the length of their sum against frequency. At one frequency the two are equal and opposite and the coupling, and with it Z21, is zero.",
      "zh-TW": "左上：讀出 resonator 與 filter resonator 沿一段耦合區並排。左下：電容耦合的箭頭向下、隨頻率變長；電感耦合的箭頭向上、隨頻率變短。右：兩者和的長度對頻率作圖。在某個頻率兩者等長反向，耦合、也就是 Z21，等於零。"
    },
    readout: { en: "readout resonator", "zh-TW": "讀出 resonator" },
    filter: { en: "filter resonator", "zh-TW": "filter resonator" },
    section: { en: "coupled section: *C*_{*m*} and *L*_{*m*}", "zh-TW": "耦合區：*C*_{*m*} 與 *L*_{*m*}" },
    toQubit: { en: "to the qubit", "zh-TW": "接 qubit" },
    toLine: { en: "to the line", "zh-TW": "接輸出線" },
    capacitive: { en: "capacitive −*iωC*_{*m*}", "zh-TW": "電容 −*iωC*_{*m*}" },
    inductive: { en: "inductive *i*/(*ωL*_{*m*})", "zh-TW": "電感 *i*/(*ωL*_{*m*})" },
    net: { en: "net *Y*_{*c*}", "zh-TW": "合 *Y*_{*c*}" },
    netAxis: { en: "|*Y*_{*c*}(*ω*)|, net coupling", "zh-TW": "|*Y*_{*c*}(*ω*)|，合耦合" },
    frequency: { en: "*ω*/2π (GHz)", "zh-TW": "*ω*/2π（GHz）" },
    zeroHere: { en: "*Z*_{21} = 0", "zh-TW": "*Z*_{21} = 0" },
    placeAria: {
      en: "The readout resonator's loss rate kappa against frequency on a logarithmic scale: with the bandpass filter alone, and with the bandpass filter and the coupling notch, whose zero a slider moves. The readout passband stays put. Readouts give kappa at the readout frequency, which stays at 10 MHz, kappa at the qubit frequency, and the Purcell-limited T1. The last step moves the zero onto the qubit frequency.",
      "zh-TW": "讀出 resonator 的損耗率 kappa 對頻率作圖，縱軸取對數：只有 bandpass filter，以及 bandpass filter 加上耦合的凹口；拉桿移動凹口的零點。讀出的通帶不動。讀數是讀出頻率的 kappa（維持 10 MHz）、qubit 頻率的 kappa，以及 Purcell 限制的 T1。最後一步把零點移到 qubit 頻率。"
    },
    kappaAxis: { en: "*κ*(*ω*)/2π (MHz, log)", "zh-TW": "*κ*(*ω*)/2π（MHz，對數）" },
    bandpassCurve: { en: "bandpass alone", "zh-TW": "只有 bandpass" },
    notchCurve: { en: "bandpass × notch", "zh-TW": "bandpass × 凹口" },
    readoutKappa: { en: "readout *κ*(*ω*_{*r*})", "zh-TW": "讀出 *κ*(*ω*_{*r*})" },
    qubitKappa: { en: "qubit decay *κ*(*ω*_{*q*})", "zh-TW": "qubit 衰減 *κ*(*ω*_{*q*})" },
    t1: { en: "Purcell-limited *T*_1", "zh-TW": "Purcell 限制的 *T*_1" },
    hidden: { en: "?", "zh-TW": "?" },
    bandpassOnly: { en: "bandpass alone: 161 µs", "zh-TW": "只有 bandpass：161 µs" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);

  // ---- Capacitive meets inductive ----
  const F_Z = model.F_Q; // the zero sits at the qubit frequency
  const SWEEP = 6;
  const BACK = 1.4;
  window.AskrMotion.define("pf-cancel", (host, ctx) => {
    const root = kit.canvas(host, 1184, 350, say(ctx, "cancelAria"));

    // Device sketch: two strips side by side over a coupled section.
    const sketch = kit.svg("g", {}, root);
    const top = 44;
    const bottom = 104;
    kit.svg("rect", { x: 150, y: top - 16, width: 230, height: bottom - top + 32, rx: 6, class: "rf-fill askr-hl-4", opacity: 0.12 }, sketch);
    kit.svg("path", { d: `M30 ${top} H380`, class: "rf-stroke askr-hl-2", "stroke-width": 7 }, sketch);
    kit.svg("path", { d: `M150 ${bottom} H500`, class: "rf-stroke askr-hl-3", "stroke-width": 7 }, sketch);
    for (let x = 170; x <= 360; x += 38) kit.line(sketch, x, top + 8, x, bottom - 8, { class: "rf-stroke rf-muted", "stroke-width": 1.4, "stroke-dasharray": "3 4" });
    kit.text(sketch, 30, top - 14, say(ctx, "readout"), { class: "rf-label rf-small askr-hl-2" });
    kit.text(sketch, 500, bottom + 30, say(ctx, "filter"), { class: "rf-label rf-small askr-hl-3", "text-anchor": "end" });
    kit.text(sketch, 500, top - 14, say(ctx, "section"), { class: "rf-label rf-small askr-hl-4", "text-anchor": "end" });
    kit.text(sketch, 30, top + 26, say(ctx, "toQubit"), { class: "rf-label rf-small rf-muted" });
    kit.text(sketch, 110, bottom + 30, say(ctx, "toLine"), { class: "rf-label rf-small rf-muted" });

    // Coupling arrows on the complex plane (Im up): capacitive down, inductive up.
    const O = { x: 110, y: 250 };
    const UNIT = 62; // pixels for each arrow at ω = ω_z
    kit.line(root, 40, O.y, 520, O.y, { class: "rf-stroke rf-muted", "stroke-width": 1.2 });
    kit.text(root, 520, O.y + 22, "Re", { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const capacitive = model.arrow(kit.svg("g", { class: "rf-text" }, root), { "stroke-width": 3.4 });
    const inductive = model.arrow(kit.svg("g", { class: "askr-hl-4" }, root), { "stroke-width": 3.4 });
    const net = model.arrow(kit.svg("g", { class: "rf-accent" }, root), { "stroke-width": 4 });
    const capacitiveLabel = kit.text(root, O.x - 14, 0, say(ctx, "capacitive"), { class: "rf-label rf-small rf-text", "text-anchor": "end" });
    const inductiveLabel = kit.text(root, O.x + 56, 0, say(ctx, "inductive"), { class: "rf-label rf-small askr-hl-4" });
    const netLabel = kit.text(root, 330, O.y + 28, say(ctx, "net"), { class: "rf-label rf-small rf-accent" });
    const netDot = kit.svg("circle", { cx: 310, cy: O.y, r: 7, class: "rf-fill rf-accent" }, root);
    const freqText = kit.text(root, 330, O.y - 40, "", { class: "rf-label rf-small rf-muted" });

    // |Y_c(ω)| against frequency, normalised so each arrow is 1 at ω_z.
    const coupling = (f) => Math.abs(f / F_Z - F_Z / f);
    const plot = model.axes(root, { left: 640, right: 1150, top: 40, bottom: 270 }, {
      x: [4.5, 9.5], y: [0, 1.3], xTicks: [5, 6, 7, 8, 9], yTicks: [0, 0.5, 1]
    });
    kit.text(root, 640, 22, say(ctx, "netAxis"), { class: "rf-label rf-small rf-accent" });
    kit.text(root, 1150, 322, say(ctx, "frequency"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    model.marker(root, plot, F_Z, "*ω*_{*z*} = *ω*_{*q*}", "askr-hl-4", { above: -14 });
    const trace = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 3 }, root);
    const dot = kit.svg("circle", { r: 7, class: "rf-fill rf-accent" }, root);
    const zeroText = kit.text(root, plot.px(F_Z) + 22, plot.py(0) - 14, say(ctx, "zeroHere"), { class: "rf-label rf-small rf-accent" });

    return kit.timed(ctx, (step, seconds) => {
      const sweeping = Number.isFinite(seconds) && seconds < SWEEP;
      const f = sweeping ? kit.lerp(4.5, 9.5, seconds / SWEEP)
        : Number.isFinite(seconds) ? kit.lerp(9.5, F_Z, kit.easeInOut((seconds - SWEEP) / BACK)) : F_Z;
      const down = UNIT * (f / F_Z); // capacitive, −i direction
      const up = UNIT * (F_Z / f); // inductive, +i direction
      capacitive.to(O.x, O.y, O.x, O.y + down);
      inductive.to(O.x + 40, O.y + down, O.x + 40, O.y + down - up);
      kit.set(capacitiveLabel, { y: O.y + down / 2 + 6 });
      kit.set(inductiveLabel, { y: O.y + down - up / 2 + 6 });
      const sum = down - up; // > 0 points down
      net.to(310, O.y, 310, O.y + sum);
      kit.set(netDot, { opacity: Math.abs(sum) < 3 ? 1 : 0 });
      kit.set(netLabel, { y: O.y + (sum > 0 ? sum + 22 : sum - 10) });
      kit.write(freqText, `*ω*/2π = ${f.toFixed(2)} GHz`);
      kit.set(trace, { d: model.sample(plot, coupling, 4.5, sweeping ? f : 9.5, sweeping ? Math.max(2, Math.round(300 * (f - 4.5) / 5)) : 301) });
      kit.set(dot, { cx: plot.px(f), cy: plot.py(coupling(f)) });
      kit.set(zeroText, { opacity: sweeping ? 0 : 1 });
    });
  });

  // ---- Put the zero on ω_q ----
  // Step 0 asks, step 1 reveals κ(ω_q) and T₁ wherever the slider is, and step 2
  // moves the zero onto ω_q (the resting frame of print and reduced motion).
  // The slider stays live throughout; stepping back below 2 restores where it
  // was, so the question can be asked again.
  const BOX = { left: 120, right: 760, top: 40, bottom: 262 };
  const MOVE = 1.6; // seconds for the zero to slide onto ω_q
  window.AskrMotion.define("pf-place-zero", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const slider = stage?.querySelector("#zero-frequency");
    const output = stage?.querySelector("#zero-frequency-value");
    const root = kit.canvas(host, 1184, 330, say(ctx, "placeAria"));
    const plot = model.axes(root, BOX, {
      x: [4.5, 9.5], y: [1e-9, 1e-1], log: true, xTicks: [5, 6, 7, 8, 9], yTicks: [1e-9, 1e-7, 1e-5, 1e-3, 1e-1],
      yFormat: (v) => model.power(v * 1e3)
    });
    kit.text(root, BOX.left - 10, BOX.top - 22, say(ctx, "kappaAxis"), { class: "rf-label rf-small askr-hl-2" });
    kit.text(root, BOX.right, BOX.bottom + 52, say(ctx, "frequency"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    kit.svg("rect", { x: plot.px(model.F_F - model.KAPPA_F / 2), y: BOX.top, width: plot.px(model.F_F + model.KAPPA_F / 2) - plot.px(model.F_F - model.KAPPA_F / 2), height: BOX.bottom - BOX.top, class: "rf-fill askr-hl-3", opacity: 0.16 }, root);
    model.marker(root, plot, model.F_Q, "*ω*_{*q*}", "askr-hl-1", { above: -14 });
    model.marker(root, plot, model.F_R, "*ω*_{*r*}", "askr-hl-2", { above: -14 });
    kit.svg("path", { d: model.sample(plot, model.kappaBandpass, 4.5, 9.5, 501), class: "rf-stroke askr-hl-2", "stroke-width": 2.4 }, root);
    const zero = kit.svg("g", { class: "askr-hl-4" }, root);
    const zeroLine = kit.line(zero, 0, BOX.top, 0, BOX.bottom, { "stroke-width": 2 });
    const zeroLabel = kit.text(zero, 0, BOX.bottom - 10, "*ω*_{*z*}", { class: "rf-label" });
    const trace = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 3.2 }, root);
    kit.svg("circle", { cx: plot.px(model.F_R), cy: plot.py(model.KAPPA_R), r: 7, class: "rf-fill askr-hl-2" }, root);
    const qubitDot = kit.svg("circle", { cx: plot.px(model.F_Q), r: 7, class: "rf-fill askr-hl-2", "data-askr-from": 1 }, root);

    const legend = kit.svg("g", {}, root);
    kit.line(legend, 540, BOX.top + 14, 568, BOX.top + 14, { class: "rf-stroke askr-hl-2", "stroke-width": 2.4 });
    kit.text(legend, 576, BOX.top + 20, say(ctx, "bandpassCurve"), { class: "rf-label rf-small askr-hl-2" });
    kit.line(legend, 540, BOX.top + 40, 568, BOX.top + 40, { class: "rf-stroke rf-accent", "stroke-width": 3.2 });
    kit.text(legend, 576, BOX.top + 46, say(ctx, "notchCurve"), { class: "rf-label rf-small rf-accent" });

    const panel = kit.svg("g", {}, root);
    kit.text(panel, 820, 56, say(ctx, "readoutKappa"), { class: "rf-label askr-hl-2" });
    kit.text(panel, 820, 90, model.rate(model.KAPPA_R), { class: "rf-label rf-big rf-strong askr-hl-2" });
    kit.text(panel, 820, 134, say(ctx, "qubitKappa"), { class: "rf-label askr-hl-2" });
    const kappaValue = kit.text(panel, 820, 168, "", { class: "rf-label rf-big rf-strong askr-hl-2" });
    kit.text(panel, 820, 212, say(ctx, "t1"), { class: "rf-label askr-hl-1" });
    const t1Value = kit.text(panel, 820, 246, "", { class: "rf-label rf-big rf-strong askr-hl-1" });
    kit.text(panel, 820, 284, say(ctx, "bandpassOnly"), { class: "rf-label rf-small rf-muted", "data-askr-from": 1 });

    let moveFrom = null; // the slider value before step 2, while the zero is moving or parked on ω_q
    let moving = false;
    let drawn = null;
    const setSlider = (fz) => {
      if (slider) slider.value = fz.toFixed(2);
    };
    const show = (step, fz) => {
      if (output) output.textContent = `${fz.toFixed(2)} GHz`;
      if (fz !== drawn) {
        kit.set(trace, { d: model.sample(plot, (f) => model.kappaBoth(f, fz), 4.5, 9.5, 801) });
        drawn = fz;
      }
      kit.set(zeroLine, { x1: plot.px(fz), x2: plot.px(fz) });
      kit.set(zeroLabel, { x: plot.px(fz) + (fz < model.F_Q ? -10 : 10), "text-anchor": fz < model.F_Q ? "end" : "start" });
      const kappaQubit = model.kappaBoth(model.F_Q, fz);
      kit.set(qubitDot, { cy: plot.py(kappaQubit) });
      kit.write(kappaValue, step >= 1 ? model.rate(kappaQubit) : say(ctx, "hidden"));
      kit.write(t1Value, step >= 1 ? model.time(model.t1(model.purcell(kappaQubit))) : say(ctx, "hidden"));
    };
    const timer = kit.timed(ctx, (step, seconds) => {
      let fz = Number(slider?.value ?? 6.4);
      if (moving) {
        const u = kit.easeInOut(seconds / MOVE);
        fz = kit.lerp(moveFrom, model.F_Q, u);
        setSlider(fz);
        if (u >= 1) {
          moving = false;
          fz = model.F_Q;
          setSlider(fz);
        }
      }
      show(step, fz);
    }, {
      onStep(next, previous) {
        if (next >= 2 && previous < 2) {
          moveFrom = Number(slider?.value ?? 6.4);
          moving = true;
        } else if (next < 2 && previous >= 2 && moveFrom !== null) {
          moving = false;
          setSlider(moveFrom);
          moveFrom = null;
        }
      }
    });
    slider?.addEventListener("input", () => {
      moving = false; // a hand on the slider takes over from the move
      timer.render();
    });
    if (slider) kit.keepKeys(slider, kit.SLIDER_KEYS);
    return {
      ...timer,
      stop() {
        if (moveFrom !== null) setSlider(moveFrom);
        moveFrom = null;
        moving = false;
        timer.stop();
      }
    };
  });
})();
