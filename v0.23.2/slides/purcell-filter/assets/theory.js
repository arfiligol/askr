// Theory figures: "Two frequencies, one wire", "A little of the qubit lives in
// the resonator", "Leak at the qubit's frequency" and "Shape κ(ω), not κ_r".
//
// SCQ Design KB · purcell-filter: the share (g/Δ)² (eq-share), Γ_P ≈ (g/Δ)²
// κ(ω_q) (eq-purcell), κ(ω) ∝ ω² without a filter and the Lorentzian with a
// bandpass filter (eq-lorentzian). Illustrative values from the KB:
// ω_r/2π = 7 GHz, ω_q/2π = 6 GHz, g/2π = 100 MHz, κ_r/2π = 10 MHz,
// κ_f/2π = 200 MHz, ω_f = ω_r.
(() => {
  const kit = window.FigureKit;
  const model = window.PurcellKit;

  const LABELS = {
    lineAria: {
      en: "A circuit: the qubit couples with strength g to the readout resonator, which couples to the output line. Wave packets leave along the line: large ones at the readout frequency and, rarely, a small one at the qubit frequency. Below, a frequency axis marks both frequencies.",
      "zh-TW": "電路：qubit 以耦合強度 g 接到讀出 resonator，resonator 再接到輸出線。波包沿著線離開：大的在讀出頻率，偶爾一個小的在 qubit 頻率。下方的頻率軸標出兩個頻率。"
    },
    qubit: { en: "qubit", "zh-TW": "qubit" },
    readout: { en: "readout resonator", "zh-TW": "讀出 resonator" },
    line: { en: "output line → amplifier", "zh-TW": "輸出線 → 放大器" },
    frequency: { en: "frequency *ω*/2π (GHz)", "zh-TW": "頻率 *ω*/2π（GHz）" },
    photons: { en: "readout photons", "zh-TW": "讀出光子" },
    leak: { en: "the qubit's energy, a little", "zh-TW": "qubit 的能量，一點點" },
    shareAria: {
      en: "The share of the qubit's excitation found in the readout resonator, (g over Delta) squared, against the detuning. Doubling the detuning from minus 1 to minus 2 GHz moves the point down the curve and shrinks the bar to a quarter.",
      "zh-TW": "qubit 的激發待在讀出 resonator 裡的比例 (g/Δ)²，對 detuning 作圖。detuning 從 −1 GHz 加倍到 −2 GHz，點沿曲線往下，長條縮成四分之一。"
    },
    shareName: { en: "share in the resonator", "zh-TW": "待在 resonator 裡的比例" },
    detuning: { en: "detuning *Δ*/2π (GHz)", "zh-TW": "detuning *Δ*/2π（GHz）" },
    quarter: { en: "*Δ* × 2 → share ÷ 4", "zh-TW": "*Δ* × 2 → 比例 ÷ 4" },
    kappaAria: {
      en: "The readout resonator's loss rate kappa against frequency, on a logarithmic scale. Without a filter it rises slowly with frequency. Two probes read it at the readout frequency, which sets readout, and at the qubit frequency, which sets the qubit's decay.",
      "zh-TW": "讀出 resonator 的損耗率 κ 對頻率作圖，縱軸取對數。沒有 filter 時它隨頻率緩慢上升。兩個探針分別讀出讀出頻率的值（決定讀出）與 qubit 頻率的值（決定 qubit 的衰減）。"
    },
    shapeAria: {
      en: "The loss rate kappa against frequency, on a logarithmic scale. A bandpass filter reshapes it into a peak centred on the readout frequency: the value at the readout frequency stays at 10 MHz, the value at the qubit frequency falls a hundredfold, and the Purcell-limited T1 grows from about 1.6 to about 161 microseconds.",
      "zh-TW": "損耗率 κ 對頻率作圖，縱軸取對數。bandpass filter 把它變成以讀出頻率為中心的峰：讀出頻率的值維持 10 MHz，qubit 頻率的值掉一百倍，Purcell 限制的 T1 從約 1.6 µs 變成約 161 µs。"
    },
    kappaAxis: { en: "*κ*(*ω*)/2π (MHz, log)", "zh-TW": "*κ*(*ω*)/2π（MHz，對數）" },
    readoutProbe: { en: "*κ*(*ω*_{*r*}) = *κ*_{*r*}: readout", "zh-TW": "*κ*(*ω*_{*r*}) = *κ*_{*r*}：讀出" },
    qubitProbe: { en: "*κ*(*ω*_{*q*}): qubit decay", "zh-TW": "*κ*(*ω*_{*q*})：qubit 衰減" },
    noFilter: { en: "no filter", "zh-TW": "沒有 filter" },
    bandpass: { en: "bandpass filter, width *κ*_{*f*}", "zh-TW": "bandpass filter，寬 *κ*_{*f*}" },
    t1: { en: "Purcell-limited *T*_1", "zh-TW": "Purcell 限制的 *T*_1" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);

  // ---- Two frequencies, one wire ----
  // A wave packet centred at x: a sine under a Gaussian envelope.
  const packet = (x, y, wavelength, amplitude, half = 46) => kit.polyline(Array.from({ length: 61 }, (_, i) => {
    const s = -half + (2 * half * i) / 60;
    return [x + s, y - amplitude * Math.exp(-((s / (half * 0.55)) ** 2)) * Math.sin((kit.TURN * s) / wavelength)];
  }));
  const LINE = { from: 640, to: 1150, y: 112, speed: 150 };

  window.AskrMotion.define("pf-two-frequencies", (host, ctx) => {
    const root = kit.canvas(host, 1184, 420, say(ctx, "lineAria"));
    const wire = { y: LINE.y, ground: 196 };

    // Qubit: a capacitor and a junction (×) to ground.
    const qubit = kit.svg("g", { class: "askr-hl-1" }, root);
    const qx = 120;
    kit.line(qubit, qx, wire.y, qx, 140, { "stroke-width": 2.4 });
    kit.line(qubit, qx - 26, 140, qx + 26, 140, { "stroke-width": 3 });
    kit.line(qubit, qx - 26, 152, qx + 26, 152, { "stroke-width": 3 });
    kit.line(qubit, qx, 152, qx, wire.ground, { "stroke-width": 2.4 });
    kit.svg("path", { d: `M${qx + 34} 158 l16 16 M${qx + 50} 158 l-16 16`, class: "rf-stroke", "stroke-width": 2.6 }, qubit);
    kit.line(qubit, qx, 128, qx + 42, 128, { "stroke-width": 2 });
    kit.line(qubit, qx + 42, 128, qx + 42, 158, { "stroke-width": 2 });
    kit.line(qubit, qx + 42, 174, qx + 42, 188, { "stroke-width": 2 });
    kit.line(qubit, qx + 42, 188, qx, 188, { "stroke-width": 2 });
    kit.text(qubit, qx, 50, say(ctx, "qubit"), { class: "rf-label rf-strong", "text-anchor": "middle" });
    kit.text(qubit, qx, 76, "*ω*_{*q*}", { class: "rf-label", "text-anchor": "middle" });

    // Coupling g, then the readout resonator (C ∥ L), then κ to the line.
    const neutral = kit.svg("g", { class: "rf-text" }, root);
    kit.line(neutral, qx, wire.y, 238, wire.y, { "stroke-width": 2.4 });
    kit.line(neutral, 238, wire.y - 22, 238, wire.y + 22, { "stroke-width": 3 });
    kit.line(neutral, 250, wire.y - 22, 250, wire.y + 22, { "stroke-width": 3 });
    kit.line(neutral, 250, wire.y, 360, wire.y, { "stroke-width": 2.4 });
    kit.text(neutral, 244, wire.y - 34, "*g*", { class: "rf-label rf-big", "text-anchor": "middle" });

    const resonator = kit.svg("g", { class: "askr-hl-2" }, root);
    const rx = 400;
    kit.line(resonator, 360, wire.y, 470, wire.y, { "stroke-width": 2.4 });
    kit.line(resonator, rx - 20, wire.y, rx - 20, 140, { "stroke-width": 2.4 });
    kit.line(resonator, rx - 42, 140, rx + 2, 140, { "stroke-width": 3 });
    kit.line(resonator, rx - 42, 152, rx + 2, 152, { "stroke-width": 3 });
    kit.line(resonator, rx - 20, 152, rx - 20, wire.ground, { "stroke-width": 2.4 });
    const coil = Array.from({ length: 4 }, (_, i) => `a8 8 0 0 1 0 16`).join(" ");
    kit.line(resonator, rx + 30, wire.y, rx + 30, 132, { "stroke-width": 2.4 });
    kit.svg("path", { d: `M${rx + 30} 132 ${coil}`, class: "rf-stroke", "stroke-width": 2.4 }, resonator);
    kit.line(resonator, rx + 30, 196, rx + 30, wire.ground, { "stroke-width": 2.4 });
    kit.text(resonator, rx + 5, 50, say(ctx, "readout"), { class: "rf-label rf-strong", "text-anchor": "middle" });
    kit.text(resonator, rx + 5, 76, "*ω*_{*r*}", { class: "rf-label", "text-anchor": "middle" });
    const lineCap = kit.svg("g", { class: "askr-hl-2" }, root);
    kit.line(lineCap, 470, wire.y, 548, wire.y, { "stroke-width": 2.4 });
    kit.line(lineCap, 548, wire.y - 22, 548, wire.y + 22, { "stroke-width": 3 });
    kit.line(lineCap, 560, wire.y - 22, 560, wire.y + 22, { "stroke-width": 3 });
    kit.text(lineCap, 554, wire.y - 34, "*κ*", { class: "rf-label rf-big", "text-anchor": "middle" });
    const ground = kit.svg("g", { class: "rf-muted" }, root);
    kit.line(ground, qx - 20, wire.ground, rx + 50, wire.ground, { class: "rf-stroke", "stroke-width": 2 });
    for (const x of [qx - 20, qx - 10, qx]) kit.line(ground, x, wire.ground, x - 8, wire.ground + 10, { class: "rf-stroke", "stroke-width": 1.4 });

    // Output line.
    const out = kit.svg("g", { class: "rf-text" }, root);
    kit.svg("path", { d: `M560 ${wire.y} H${LINE.to} ${kit.head(LINE.to + 2, wire.y, 0, 11)}`, class: "rf-stroke", "stroke-width": 2.4 }, out);
    kit.text(out, LINE.to, wire.y + 44, say(ctx, "line"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });

    // Frequency axis with the two frequencies and what leaves at each.
    const plot = model.axes(root, { left: 120, right: 1150, top: 270, bottom: 370 }, {
      x: [4.5, 9.5], y: [0, 1], xTicks: [5, 6, 7, 8, 9], grid: false
    });
    kit.text(root, 1150, 416, say(ctx, "frequency"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    model.marker(root, plot, model.F_Q, "*ω*_{*q*}", "askr-hl-1", { above: 10 });
    model.marker(root, plot, model.F_R, "*ω*_{*r*}", "askr-hl-2", { above: 10 });
    const bar = (f, className) => kit.svg("rect", { x: plot.px(f) - 16, width: 32, rx: 2, class: `rf-fill ${className}`, opacity: 0.85 }, root);
    const readoutBar = bar(model.F_R, "askr-hl-2");
    const qubitBar = bar(model.F_Q, "askr-hl-1");
    const readoutNote = kit.text(root, plot.px(model.F_R) + 26, 300, say(ctx, "photons"), { class: "rf-label rf-small askr-hl-2", "data-askr-from": 1 });
    kit.text(root, plot.px(model.F_Q) - 26, 342, say(ctx, "leak"), { class: "rf-label rf-small askr-hl-1", "text-anchor": "end", "data-askr-from": 2 });

    // Packets: readout photons at ω_r (step 1) and the qubit's leak at ω_q (step 2).
    const readoutPackets = Array.from({ length: 4 }, () => kit.svg("path", { class: "rf-stroke askr-hl-2", "stroke-width": 2.6 }, root));
    const qubitPackets = Array.from({ length: 2 }, () => kit.svg("path", { class: "rf-stroke askr-hl-1", "stroke-width": 2.4 }, root));
    const EVERY = 1.1; // seconds between packets
    // Position of packet k of n after `seconds`: all leave at LINE.speed; the
    // last one slows to a stop at `rest`, so the frame settles with it on the line.
    const position = (k, n, seconds, rest) => {
      const start = LINE.from + 50;
      const travelled = Math.max(0, seconds - k * EVERY) * LINE.speed;
      if (k < n - 1) return start + travelled;
      const stop = rest - start;
      const u = kit.clamp(travelled / (stop * 1.5));
      return start + stop * kit.easeOut(u);
    };
    const drawPackets = (paths, n, seconds, rest, wavelength, amplitude, active) => {
      let arrived = 0;
      paths.forEach((path, k) => {
        if (!active || k >= n) return kit.set(path, { d: "" });
        const x = Number.isFinite(seconds) ? position(k, n, seconds, rest) : (k === n - 1 ? rest : LINE.to + 100);
        if (x > LINE.to - 50) arrived += 1;
        const started = !Number.isFinite(seconds) || seconds >= k * EVERY;
        kit.set(path, { d: started && x < LINE.to - 50 ? packet(x, wire.y, wavelength, amplitude) : "" });
      });
      return Number.isFinite(seconds) ? arrived : n - 1;
    };

    return kit.timed(ctx, (step, seconds) => {
      const readoutTime = step === 1 ? seconds : Infinity;
      const qubitTime = step >= 2 ? seconds : Infinity;
      const arrivedReadout = drawPackets(readoutPackets, 4, readoutTime, 760, 22, 20, step >= 1);
      const arrivedQubit = drawPackets(qubitPackets, 2, qubitTime, 980, 22 * 7 / 6, 7, step >= 2);
      // The spectrum grows as packets reach the end of the line.
      const readoutHeight = step >= 1 ? 80 * kit.clamp((arrivedReadout + 1) / 4) : 0;
      const qubitHeight = step >= 2 ? 14 * kit.clamp((arrivedQubit + 1) / 2) : 0;
      kit.set(readoutBar, { y: plot.box.bottom - readoutHeight, height: readoutHeight });
      kit.set(qubitBar, { y: plot.box.bottom - qubitHeight, height: qubitHeight });
      kit.set(readoutNote, { y: plot.box.bottom - readoutHeight + 14 });
    });
  });

  // ---- A little of the qubit lives in the resonator ----
  const SHARE_PLOT = { left: 640, right: 1150, top: 60, bottom: 330 };
  window.AskrMotion.define("pf-share", (host, ctx) => {
    const root = kit.canvas(host, 1184, 400, say(ctx, "shareAria"));
    const percent = (delta) => 100 * model.share(model.F_R + delta, model.F_R);
    const plot = model.axes(root, SHARE_PLOT, {
      x: [-2.5, -0.5], y: [0, 4], xTicks: [-2.5, -2, -1.5, -1, -0.5], yTicks: [0, 1, 2, 3, 4],
      xFormat: (v) => String(v).replace("-", "−"), yFormat: (v) => `${v}%`
    });
    kit.text(root, SHARE_PLOT.left - 10, SHARE_PLOT.top - 22, "(*g*/*Δ*)^2", { class: "rf-label askr-hl-1", "text-anchor": "end" });
    kit.text(root, SHARE_PLOT.right, SHARE_PLOT.bottom + 56, say(ctx, "detuning"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    kit.svg("path", { d: model.sample(plot, percent, -2.5, -0.5), class: "rf-stroke askr-hl-1", "stroke-width": 2.6 }, root);
    const guide = kit.line(root, 0, SHARE_PLOT.top, 0, SHARE_PLOT.bottom, { class: "rf-stroke rf-text", "stroke-width": 1.4, "stroke-dasharray": "3 5" });
    kit.svg("circle", { r: 7, class: "rf-stroke askr-hl-1", "stroke-width": 2, cx: plot.px(-1), cy: plot.py(percent(-1)), "data-askr-from": 1 }, root);
    const dot = kit.svg("circle", { r: 8, class: "rf-fill askr-hl-1" }, root);

    // The bar on the left: the share, full height at 1 %.
    const BAR = { x: 180, top: 70, height: 260, width: 64 };
    const barGroup = kit.svg("g", { class: "askr-hl-1" }, root);
    kit.text(barGroup, BAR.x + BAR.width / 2, BAR.top - 22, say(ctx, "shareName"), { class: "rf-label rf-small", "text-anchor": "middle" });
    kit.svg("rect", { x: BAR.x, y: BAR.top, width: BAR.width, height: BAR.height, rx: 3, class: "rf-stroke", "stroke-width": 1.5, "stroke-dasharray": "5 5", opacity: 0.6 }, barGroup);
    const fill = kit.svg("rect", { x: BAR.x, width: BAR.width, rx: 3, class: "rf-fill", opacity: 0.85 }, barGroup);
    const value = kit.text(barGroup, BAR.x + BAR.width + 18, 0, "", { class: "rf-label rf-big rf-strong" });
    const deltaText = kit.text(root, BAR.x + BAR.width / 2, BAR.top + BAR.height + 40, "", { class: "rf-label rf-text", "text-anchor": "middle" });
    kit.text(root, plot.px(-1.5), plot.py(2.6), say(ctx, "quarter"), { class: "rf-label rf-text", "text-anchor": "middle", "data-askr-from": 1 });

    return kit.timed(ctx, (step, seconds) => {
      const u = step >= 1 ? kit.easeInOut(seconds / 2.4) : 0;
      const delta = kit.lerp(-1, -2, u);
      const p = percent(delta);
      kit.set(guide, { x1: plot.px(delta), x2: plot.px(delta) });
      kit.set(dot, { cx: plot.px(delta), cy: plot.py(p) });
      const height = BAR.height * (p / 1);
      kit.set(fill, { y: BAR.top + BAR.height - height, height });
      kit.set(value, { y: BAR.top + BAR.height - height + 8 });
      kit.write(value, `1/${Math.round(100 / p)}`);
      kit.write(deltaText, `*Δ*/2π = ${model.trim(delta, 3).replace("-", "−")} GHz`);
    });
  });

  // ---- κ(ω) plots shared by "Leak at the qubit's frequency" and "Shape κ(ω)" ----
  const KAPPA_BOX = { left: 150, right: 860, top: 40, bottom: 250 };
  const KAPPA_Y = [1e-5, 1e-1]; // GHz: 0.01 to 100 MHz
  const kappaPlot = (root, ctx) => {
    const plot = model.axes(root, KAPPA_BOX, {
      x: [4.5, 9.5], y: KAPPA_Y, log: true, xTicks: [5, 6, 7, 8, 9], yTicks: [1e-5, 1e-4, 1e-3, 1e-2, 1e-1],
      yFormat: (v) => model.trim(v * 1e3, 1)
    });
    kit.text(root, KAPPA_BOX.left - 10, KAPPA_BOX.top - 24, say(ctx, "kappaAxis"), { class: "rf-label askr-hl-2", "text-anchor": "start" });
    kit.text(root, KAPPA_BOX.right, KAPPA_BOX.bottom + 56, say(ctx, "frequency"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    model.marker(root, plot, model.F_Q, "*ω*_{*q*}", "askr-hl-1", { above: -14 });
    model.marker(root, plot, model.F_R, "*ω*_{*r*}", "askr-hl-2", { above: -14 });
    return plot;
  };
  // A probe: a dot on the curve and its reading to the right of the plot.
  const probe = (root, className, y) => {
    const group = kit.svg("g", { class: className }, root);
    const dot = kit.svg("circle", { r: 7.5, class: "rf-fill" }, group);
    const leader = kit.line(group, 0, 0, 0, 0, { "stroke-width": 1.2, "stroke-dasharray": "2 4" });
    const name = kit.text(group, 900, y, "", { class: "rf-label" });
    const value = kit.text(group, 900, y + 32, "", { class: "rf-label rf-big rf-strong" });
    return {
      group,
      show(plot, f, kappa, label) {
        kit.set(dot, { cx: plot.px(f), cy: plot.py(kappa) });
        kit.set(leader, { x1: plot.px(f) + 9, y1: plot.py(kappa), x2: 892, y2: y + 22 });
        kit.write(name, label);
        kit.write(value, model.rate(kappa));
      }
    };
  };

  window.AskrMotion.define("pf-kappa-probes", (host, ctx) => {
    const root = kit.canvas(host, 1184, 316, say(ctx, "kappaAria"));
    const plot = kappaPlot(root, ctx);
    const curve = kit.svg("path", { d: model.sample(plot, model.kappaBare, 4.5, 9.5), pathLength: 1, "stroke-dasharray": "1 1", class: "rf-stroke askr-hl-2", "stroke-width": 3 }, root);
    kit.text(root, plot.px(9.3), plot.py(model.kappaBare(9.3)) - 14, say(ctx, "noFilter"), { class: "rf-label rf-small askr-hl-2", "text-anchor": "end" });
    const readout = probe(root, "askr-hl-2", 60);
    const qubit = probe(root, "askr-hl-2", 160);
    kit.set(qubit.group, { "data-askr-from": 1 });
    readout.show(plot, model.F_R, model.kappaBare(model.F_R), say(ctx, "readoutProbe"));
    qubit.show(plot, model.F_Q, model.kappaBare(model.F_Q), say(ctx, "qubitProbe"));
    return kit.timed(ctx, (step, seconds) => {
      kit.set(curve, { "stroke-dashoffset": step === 0 ? (1 - kit.easeInOut(seconds / 1.6)).toFixed(4) : 0 });
    });
  });

  window.AskrMotion.define("pf-kappa-shape", (host, ctx) => {
    const root = kit.canvas(host, 1184, 316, say(ctx, "shapeAria"));
    const plot = kappaPlot(root, ctx);
    // The filter's passband: ω_f ± κ_f/2.
    const band = kit.svg("g", { class: "askr-hl-3", "data-askr-from": 1 }, root);
    kit.svg("rect", { x: plot.px(model.F_F - model.KAPPA_F / 2), y: KAPPA_BOX.top, width: plot.px(model.F_F + model.KAPPA_F / 2) - plot.px(model.F_F - model.KAPPA_F / 2), height: KAPPA_BOX.bottom - KAPPA_BOX.top, class: "rf-fill", opacity: 0.16 }, band);
    kit.text(band, plot.px(model.F_F) + 30, plot.py(2e-5), say(ctx, "bandpass"), { class: "rf-label rf-small" });
    const ghost = kit.svg("path", { d: model.sample(plot, model.kappaBare, 4.5, 9.5), class: "rf-stroke askr-hl-2", "stroke-width": 2, "stroke-dasharray": "6 6", opacity: 0, }, root);
    const ghostLabel = kit.text(root, plot.px(9.3), plot.py(model.kappaBare(9.3)) - 14, say(ctx, "noFilter"), { class: "rf-label rf-small askr-hl-2", "text-anchor": "end" });
    const curve = kit.svg("path", { class: "rf-stroke askr-hl-2", "stroke-width": 3 }, root);
    const readout = probe(root, "askr-hl-2", 30);
    const qubit = probe(root, "askr-hl-2", 118);
    const t1 = kit.svg("g", { class: "askr-hl-1" }, root);
    kit.text(t1, 900, 222, say(ctx, "t1"), { class: "rf-label" });
    const t1Value = kit.text(t1, 900, 258, "", { class: "rf-label rf-big rf-strong" });

    return kit.timed(ctx, (step, seconds) => {
      const u = step >= 1 ? kit.easeInOut(seconds / 2.6) : 0;
      // Morph on the log scale: log κ moves from the bare curve to the Lorentzian.
      const kappa = (f) => 10 ** kit.lerp(Math.log10(model.kappaBare(f)), Math.log10(model.kappaBandpass(f)), u);
      kit.set(curve, { d: model.sample(plot, kappa, 4.5, 9.5, 501) });
      kit.set(ghost, { opacity: u > 0 ? 0.6 * u : 0 });
      kit.set(ghostLabel, { opacity: 1 });
      readout.show(plot, model.F_R, kappa(model.F_R), say(ctx, "readoutProbe"));
      // The KB's T₁ readout takes κ(ω_q) ≈ κ_r without a filter, so the
      // qubit's factor runs from 1 (no filter) to 1/101 (bandpass).
      const factor = 10 ** kit.lerp(0, Math.log10(model.kappaBandpass(model.F_Q) / model.KAPPA_R), u);
      qubit.show(plot, model.F_Q, kappa(model.F_Q), say(ctx, "qubitProbe"));
      kit.write(t1Value, model.time(model.t1(model.purcell(model.KAPPA_R * factor))));
    });
  });
})();
