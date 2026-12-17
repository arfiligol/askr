// The theory slides: "The cosine has a quartic", "A pumped junction is a
// moving inductance", "Two pump photons in, two out" and "The pair-creation
// Hamiltonian".
//
// SCQ Design KB · josephson-cosine-and-quantum-anharmonicity (the expansion of
// −E_J cos φ), josephson-relations and harmonic-balance (eq-pumped-inductance,
// eq-sidebands, eq-mixing). The pair-creation Hamiltonian and its solution are
// derived in the speaker notes; Roy & Devoret (2016) Eqs. (55) and (87)–(89)
// have the same form.
(() => {
  const kit = window.FigureKit;
  const model = window.FwmKit;

  const LABELS = {
    cosineAria: {
      en: "Left: the Josephson potential, one minus cosine of phi, in units of E_J, beside the parabola phi squared over two. A marker moves out from phi equals zero; the two curves part, and the gap between them is shaded. Right: the gap against phi, with phi to the fourth over 24 dashed on top: the gap is the negative quartic term.",
      "zh-TW": "左：Josephson 位能 1 − cos φ（以 E_J 為單位），旁邊是拋物線 φ²/2。一個標記從 φ = 0 往外移，兩條曲線分開，中間的差距塗上顏色。右：差距對 φ 的圖，上面用虛線畫 φ⁴/24：差距就是負的四次項。"
    },
    potential: { en: "*U*/*E*_J", "zh-TW": "*U*/*E*_J" },
    cosine: { en: "1 − cos *φ*", "zh-TW": "1 − cos *φ*" },
    parabola: { en: "*φ*^2/2", "zh-TW": "*φ*^2/2" },
    gap: { en: "gap", "zh-TW": "差距" },
    quartic: { en: "*φ*^4/24", "zh-TW": "*φ*^4/24" },
    softer: { en: "softer than a spring", "zh-TW": "比彈簧軟" },
    phase: { en: "*φ* (rad)", "zh-TW": "*φ*（rad）" },
    inductanceAria: {
      en: "Top left: the pump's phase swings as a cosine. Bottom left: the junction's inverse inductance, cos of the pump phase, breathes twice per pump period. Right: a signal multiplied by it appears at its own frequency and at sidebands two pump frequencies away; the one at two omega p minus omega s is the idler.",
      "zh-TW": "左上：pump 的相位像餘弦一樣擺動。左下：junction 的反電感 cos(pump 相位)，每個 pump 週期呼吸兩次。右：訊號乘上它以後，除了原本的頻率，還出現在相距兩個 pump 頻率的 sideband；2ω_p − ω_s 那一個就是 idler。"
    },
    pumpPhase: { en: "pump phase *φ*(*t*)", "zh-TW": "pump 相位 *φ*(*t*)" },
    inverse: { en: "*L*_J/*L*_J(*t*) = cos *φ*(*t*)", "zh-TW": "*L*_J/*L*_J(*t*) = cos *φ*(*t*)" },
    time: { en: "time (pump periods)", "zh-TW": "時間（pump 週期）" },
    spectrum: { en: "signal current after the junction", "zh-TW": "經過 junction 的訊號電流" },
    frequency: { en: "frequency (units of *ω*_p)", "zh-TW": "頻率（以 *ω*_p 為單位）" },
    firstPass: { en: "first pass, *φ*_p = 0.8 rad", "zh-TW": "第一次混頻，*φ*_p = 0.8 rad" },
    energyAria: {
      en: "A frequency axis from 0 to 12 GHz. The pump sits at 6 GHz; the signal and the idler sit mirror-symmetrically around it. Drag the signal and the idler moves the other way. Below, on the same scale, two pump photons' energy laid end to end is as long as one signal photon plus one idler photon.",
      "zh-TW": "一條 0 到 12 GHz 的頻率軸。pump 在 6 GHz；訊號與 idler 以它為中心鏡像對稱。拖動訊號，idler 往反方向移動。下方用同一個尺度，兩個 pump 光子的能量首尾相接，和一個訊號光子加一個 idler 光子一樣長。"
    },
    ghz: { en: "*f* (GHz)", "zh-TW": "*f*（GHz）" },
    onAxis: { en: "signal frequency, on the axis", "zh-TW": "訊號頻率，在頻率軸上" },
    mirror: { en: "mirror", "zh-TW": "鏡像" },
    twoPump: { en: "two pump photons", "zh-TW": "兩個 pump 光子" },
    pair: { en: "one pair", "zh-TW": "一對光子" },
    pairAria: {
      en: "Top: two pump photons meet at the junction's quartic and leave as one signal photon and one idler photon. Bottom: under the pair-creation Hamiltonian the signal and idler photon numbers grow together, as cosh squared and sinh squared of g t; their difference, drawn flat at the bottom, stays at the input's photon number.",
      "zh-TW": "上：兩個 pump 光子在 junction 的四次項相遇，離開時變成一個訊號光子和一個 idler 光子。下：在配對生成的 Hamiltonian 下，訊號與 idler 的光子數一起長大，分別是 cosh²(gt) 與 sinh²(gt)；兩者的差（底部的水平線）一直是輸入的光子數。"
    },
    vertex: { en: "quartic", "zh-TW": "四次項" },
    count: { en: "photons / *n*_0", "zh-TW": "光子數 / *n*_0" },
    gt: { en: "*gt*", "zh-TW": "*gt*" },
    difference: { en: "*n*_s − *n*_i = *n*_0", "zh-TW": "*n*_s − *n*_i = *n*_0" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);

  // ---- The cosine has a quartic ----
  const SWEEP = 3; // seconds for the marker to reach its last phase
  const REACH = 2.1; // rad
  window.AskrMotion.define("fw-cosine", (host, ctx) => {
    const root = kit.canvas(host, 1184, 344, say(ctx, "cosineAria"));
    const TOP = 34;
    const BOTTOM = 290;
    const left = kit.axes(root, { left: 90, right: 600, top: TOP, bottom: BOTTOM }, {
      x: [-Math.PI, Math.PI], y: [0, 2.6], xTicks: [-3, -2, -1, 0, 1, 2, 3], yTicks: [0, 1, 2],
      xFormat: (v) => model.minus(v), yFormat: String
    });
    kit.text(root, 90, 18, say(ctx, "potential"), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    kit.text(root, 600, 338, say(ctx, "phase"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const gapFill = kit.svg("path", { class: "rf-fill rf-accent", opacity: 0.18 }, root);
    // The parabola only as far as the plot is tall: φ²/2 ≤ 2.6.
    const edge = Math.sqrt(2 * 2.6);
    kit.svg("path", { d: model.trace(left, (p) => p * p / 2, -edge, edge), class: "rf-stroke rf-muted", "stroke-width": 2.6, "stroke-dasharray": "7 6" }, root);
    kit.svg("path", { d: model.trace(left, (p) => 1 - Math.cos(p), -Math.PI, Math.PI), class: "rf-stroke rf-accent", "stroke-width": 3.4 }, root);
    kit.text(root, left.px(-edge) - 10, left.py(2.45), say(ctx, "parabola"), { class: "rf-label rf-muted", "text-anchor": "end" });
    kit.text(root, left.px(1.2), left.py(0.22), say(ctx, "cosine"), { class: "rf-label rf-accent" });
    const marks = kit.svg("g", {}, root);
    const guideL = kit.line(marks, 0, TOP, 0, BOTTOM, { class: "rf-stroke rf-text", "stroke-width": 1.4, "stroke-dasharray": "3 5" });
    const guideR = kit.line(marks, 0, TOP, 0, BOTTOM, { class: "rf-stroke rf-text", "stroke-width": 1.4, "stroke-dasharray": "3 5" });
    const softer = kit.text(root, left.px(0), left.py(2.3), say(ctx, "softer"), { class: "rf-label rf-small rf-accent", "text-anchor": "middle" });

    // Right: the gap and φ⁴/24.
    const right = kit.axes(root, { left: 740, right: 1150, top: TOP, bottom: BOTTOM }, {
      x: [0, Math.PI], y: [0, 1], xTicks: [0, 1, 2, 3], yTicks: [0, 0.5, 1], yFormat: String
    });
    kit.text(root, 740, 18, say(ctx, "gap"), { class: "rf-label rf-small rf-accent", "text-anchor": "middle" });
    kit.text(root, 1150, 338, say(ctx, "phase"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const panel = kit.svg("g", {}, root);
    const gapCurve = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 3.4 }, panel);
    const quartic = kit.svg("g", { "data-askr-from": 1 }, panel);
    const top = 24 ** 0.25; // φ⁴/24 = 1, the top of the plot
    kit.svg("path", { d: model.trace(right, (p) => p ** 4 / 24, 0, top), class: "rf-stroke rf-text", "stroke-width": 2.4, "stroke-dasharray": "6 6" }, quartic);
    kit.text(quartic, right.px(top) + 10, right.py(0.95), say(ctx, "quartic"), { class: "rf-label rf-text" });
    const dot = kit.svg("circle", { r: 7, class: "rf-fill rf-accent" }, panel);

    return kit.timed(ctx, (step, seconds) => {
      const t = Number.isFinite(seconds) ? seconds : Infinity;
      const reach = REACH * kit.easeInOut(t / SWEEP);
      const gap = (p) => p * p / 2 - (1 - Math.cos(p));
      // The shaded band between parabola and cosine, out to ± the marker.
      const xs = Array.from({ length: 81 }, (_, i) => -reach + (2 * reach * i) / 80);
      const upper = xs.map((p) => [left.px(p), left.py(p * p / 2)]);
      const lower = xs.slice().reverse().map((p) => [left.px(p), left.py(1 - Math.cos(p))]);
      kit.set(gapFill, { d: reach > 0.02 ? `${kit.polyline([...upper, ...lower])} Z` : "" });
      kit.set(guideL, { x1: left.px(-reach), x2: left.px(-reach) });
      kit.set(guideR, { x1: left.px(reach), x2: left.px(reach) });
      kit.set(softer, { opacity: reach > 1.4 ? 1 : 0 });
      kit.set(gapCurve, { d: reach > 0.02 ? model.trace(right, gap, 0, reach, 121) : "" });
      kit.set(dot, { cx: right.px(reach), cy: right.py(gap(reach)) });
    });
  });

  // ---- A pumped junction is a moving inductance ----
  const PHI_P = 0.8; // rad, illustrative pump amplitude
  const OMEGA_S = 5 / 6; // the signal in units of ω_p
  const PERIOD = 2.4; // seconds per pump period on screen
  window.AskrMotion.define("fw-inductance", (host, ctx) => {
    const root = kit.canvas(host, 1184, 344, say(ctx, "inductanceAria"));
    const top = kit.axes(root, { left: 90, right: 560, top: 30, bottom: 120 }, {
      x: [0, 2], y: [-1, 1], yTicks: [-PHI_P, 0, PHI_P], yFormat: (v) => (v === 0 ? "0" : model.fixed(v, 1)), xTicks: []
    });
    kit.text(root, 90, 16, say(ctx, "pumpPhase"), { class: "rf-label rf-small askr-hl-1" });
    const bottom = kit.axes(root, { left: 90, right: 560, top: 180, bottom: 290 }, {
      x: [0, 2], y: [0.6, 1.02], yTicks: [0.7, 1], yFormat: String, xTicks: [0, 0.5, 1, 1.5, 2], xFormat: (v) => String(v)
    });
    kit.text(root, 90, 166, say(ctx, "inverse"), { class: "rf-label rf-small rf-accent" });
    kit.text(root, 560, 338, say(ctx, "time"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const pump = (u) => PHI_P * Math.cos(kit.TURN * u);
    kit.svg("path", { d: model.trace(top, pump, 0, 2), class: "rf-stroke askr-hl-1", "stroke-width": 3 }, root);
    kit.svg("path", { d: model.trace(bottom, (u) => Math.cos(pump(u)), 0, 2), class: "rf-stroke rf-accent", "stroke-width": 3.2 }, root);
    const cursor = kit.svg("g", { class: "rf-text" }, root);
    const cursorLine = kit.line(cursor, 0, 30, 0, 290, { "stroke-width": 1.4, "stroke-dasharray": "3 5" });
    const pumpDot = kit.svg("circle", { r: 7, class: "rf-fill askr-hl-1" }, root);
    const inductanceDot = kit.svg("circle", { r: 7, class: "rf-fill rf-accent" }, root);

    // Right: one pass of a signal through the breathing inductance. Its current
    // (1/L_J(t)) φ_s cos ω_s t has the Fourier series of cos(φ_p cos ω_p t),
    // J₀ − 2J₂ cos 2ω_p t + 2J₄ cos 4ω_p t − …, so each line sits at
    // |ω_s ± 2mω_p| with height |J_{2m}(φ_p)|, relative to J₀ at ω_s.
    const spec = kit.axes(root, { left: 680, right: 1150, top: 50, bottom: 260 }, {
      x: [0, 3.4], y: [0, 1.1], xTicks: [0, 1, 2, 3], yTicks: [], grid: false
    });
    kit.text(root, 680, 24, say(ctx, "spectrum"), { class: "rf-label rf-small rf-muted" });
    kit.text(root, 1150, 308, say(ctx, "frequency"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const j0 = model.bessel(0, PHI_P);
    const lines = [
      { at: OMEGA_S, height: 1, label: "*ω*_s", className: "askr-hl-2", from: 0 },
      { at: 2 - OMEGA_S, height: Math.abs(model.bessel(2, PHI_P)) / j0, label: "2*ω*_p − *ω*_s", className: "askr-hl-3", from: 1 },
      { at: 2 + OMEGA_S, height: Math.abs(model.bessel(2, PHI_P)) / j0, label: "*ω*_s + 2*ω*_p", className: "rf-muted", from: 1 },
      { at: 4 - OMEGA_S, height: Math.abs(model.bessel(4, PHI_P)) / j0, label: "", className: "rf-muted", from: 1 }
    ];
    for (const item of lines) {
      const group = kit.svg("g", { class: item.className, "data-askr-from": item.from }, root);
      const y = spec.py(item.height);
      kit.line(group, spec.px(item.at), spec.py(0), spec.px(item.at), y, { class: "rf-stroke", "stroke-width": 6, "stroke-linecap": "butt" });
      if (item.label) kit.text(group, spec.px(item.at), Math.min(y, spec.py(0) - 6) - 14, item.label, { class: "rf-label", "text-anchor": "middle" });
    }
    const pumpMark = kit.svg("g", { class: "askr-hl-1" }, root);
    kit.line(pumpMark, spec.px(1), spec.py(0), spec.px(1), spec.py(0) - 12, { class: "rf-stroke", "stroke-width": 3 });
    kit.text(pumpMark, spec.px(1), spec.py(0) + 46, "*ω*_p", { class: "rf-label rf-small", "text-anchor": "middle" });
    kit.text(root, 1150, 80, say(ctx, "firstPass"), { class: "rf-label rf-small rf-muted", "text-anchor": "end", "data-askr-from": 1 });
    const sideband = Math.abs(model.bessel(2, PHI_P)) / j0;
    kit.text(root, spec.px(2 - OMEGA_S) + 18, spec.py(sideband) - 40, `*J*_2/*J*_0 = ${sideband.toFixed(2)}`, { class: "rf-label rf-small askr-hl-3", "data-askr-from": 1 });

    return kit.timed(ctx, (step, seconds) => {
      // The cursor runs round the two periods while the slide moves; the
      // resting frame parks it a quarter period in, where the pump crosses zero.
      const u = Number.isFinite(seconds) ? (seconds / PERIOD) % 2 : 0.25;
      kit.set(cursorLine, { x1: top.px(u), x2: top.px(u) });
      kit.set(pumpDot, { cx: top.px(u), cy: top.py(pump(u)) });
      kit.set(inductanceDot, { cx: bottom.px(u), cy: bottom.py(Math.cos(pump(u))) });
    });
  });

  // ---- Two pump photons in, two out ----
  const F_PUMP = 6; // GHz, illustrative
  const GLIDE = 1.4; // seconds for the signal to glide to the answer
  window.AskrMotion.define("fw-energy", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const slider = stage?.querySelector("#energy-signal");
    const output = stage?.querySelector("#energy-signal-value");
    const idlerOut = stage?.querySelector("#energy-idler");
    const root = kit.canvas(host, 760, 420, say(ctx, "energyAria"));
    const AXIS = { left: 40, right: 730, top: 40, bottom: 170 };
    const axis = kit.axes(root, AXIS, { x: [0, 12], y: [0, 1], xTicks: [0, 2, 4, 6, 8, 10, 12], grid: false });
    kit.text(root, 730, 220, say(ctx, "ghz"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const spike = (className, label, height) => {
      const group = kit.svg("g", { class: className }, root);
      const stem = kit.arrow(group, { "stroke-width": 4 });
      const text = kit.text(group, 0, 0, label, { class: "rf-label", "text-anchor": "middle" });
      return {
        group,
        at(f) {
          const x = axis.px(f);
          stem.to(x, AXIS.bottom, x, AXIS.bottom - height, 12);
          kit.set(text, { x, y: AXIS.bottom - height - 12 });
        }
      };
    };
    const pump = spike("askr-hl-1", "*ω*_p", 130);
    const signal = spike("askr-hl-2", "*ω*_s", 96);
    const idler = spike("askr-hl-3", "*ω*_i", 96);
    pump.at(F_PUMP);
    const mirror = kit.svg("g", { class: "rf-muted", "data-askr-from": 1 }, root);
    const arc = kit.svg("path", { class: "rf-stroke", "stroke-width": 1.6, "stroke-dasharray": "4 5" }, mirror);
    const mirrorText = kit.text(mirror, axis.px(F_PUMP), AXIS.bottom + 76, say(ctx, "mirror"), { class: "rf-label rf-small", "text-anchor": "middle" });

    // Energy bars on the axis's own scale: ħω is proportional to f, so two pump
    // photons laid end to end reach 12 GHz, and so do the signal and the idler.
    const row = (y, label) => {
      kit.text(root, AXIS.left, y - 10, label, { class: "rf-label rf-small rf-muted" });
      return (parts) => {
        let at = 0;
        for (const [rect, value] of parts) {
          kit.set(rect, { x: axis.px(at) + 1, y, width: Math.max(0, axis.px(at + value) - axis.px(at) - 2), height: 32 });
          at += value;
        }
      };
    };
    const block = (className) => kit.svg("rect", { class: `rf-fill ${className}`, opacity: 0.8, rx: 3 }, root);
    const pumpBlocks = [block("askr-hl-1"), block("askr-hl-1")];
    const pairBlocks = [block("askr-hl-2"), block("askr-hl-3")];
    const drawPump = row(292, say(ctx, "twoPump"));
    const drawPair = row(370, say(ctx, "pair"));
    drawPump([[pumpBlocks[0], F_PUMP], [pumpBlocks[1], F_PUMP]]);
    const pairText = kit.text(root, AXIS.right, 360, "", { class: "rf-label rf-small rf-muted", "text-anchor": "end" });

    // The axis itself is a slider: a transparent range input over its span.
    const overlay = slider ? (() => {
      const input = document.createElement("input");
      input.type = "range";
      input.className = "fw-scrub";
      input.id = "energy-signal-on-axis";
      input.min = slider.min;
      input.max = slider.max;
      input.step = slider.step;
      input.value = slider.value;
      input.setAttribute("aria-label", say(ctx, "onAxis"));
      input.setAttribute("data-askr-presenter-sync", "");
      input.setAttribute("data-prevent-swipe", "");
      // Over the part of the axis the signal can take: min to max GHz.
      const percent = (value, total) => `${((100 * value) / total).toFixed(3)}%`;
      const x0 = axis.px(Number(slider.min));
      const x1 = axis.px(Number(slider.max));
      Object.assign(input.style, {
        left: percent(x0, 760), width: percent(x1 - x0, 760), top: percent(AXIS.top, 420), height: percent(AXIS.bottom - AXIS.top + 20, 420)
      });
      host.append(input);
      kit.keepKeys(input, kit.SLIDER_KEYS);
      return input;
    })() : null;
    const controls = [slider, overlay].filter(Boolean);

    let from = null;
    let gliding = false;
    const read = () => Number(slider?.value ?? 4);
    const show = (fs) => {
      const fi = 2 * F_PUMP - fs;
      signal.at(fs);
      idler.at(fi);
      const a = axis.px(fs);
      const b = axis.px(fi);
      kit.set(arc, { d: `M${a.toFixed(1)} ${AXIS.bottom + 34} Q${axis.px(F_PUMP).toFixed(1)} ${AXIS.bottom + 80} ${b.toFixed(1)} ${AXIS.bottom + 34}` });
      drawPair([[pairBlocks[0], fs], [pairBlocks[1], fi]]);
      kit.write(pairText, `${fs.toFixed(1)} + ${fi.toFixed(1)} = ${(2 * F_PUMP).toFixed(0)} GHz`);
      for (const control of controls) control.value = fs.toFixed(2);
      if (output) output.textContent = `${fs.toFixed(2)} GHz`;
      if (idlerOut) idlerOut.textContent = `${fi.toFixed(2)} GHz`;
    };
    const timer = kit.timed(ctx, (step, seconds) => {
      let fs = read();
      if (gliding) {
        const u = kit.easeInOut(seconds / GLIDE);
        fs = kit.lerp(from, 5, u);
        if (u >= 1) gliding = false;
      }
      show(fs);
    }, {
      onStep(next, previous) {
        if (next >= 1 && previous < 1) {
          from = read();
          gliding = true;
        } else if (next < 1 && previous >= 1 && from !== null) {
          gliding = false;
          if (slider) slider.value = from.toFixed(2);
          from = null;
        }
      }
    });
    for (const control of controls) {
      control.addEventListener("input", () => {
        gliding = false;
        if (slider && control !== slider) slider.value = control.value;
        timer.render();
      });
    }
    if (slider) kit.keepKeys(slider, kit.SLIDER_KEYS);
    return {
      ...timer,
      stop() {
        if (from !== null && slider) slider.value = from.toFixed(2);
        from = null;
        gliding = false;
        timer.stop();
      }
    };
  });

  // ---- The pair-creation Hamiltonian ----
  const GROW = 2.6; // seconds for the photon numbers to grow
  const REACH_GT = 2.4;
  window.AskrMotion.define("fw-pair", (host, ctx) => {
    const root = kit.canvas(host, 520, 426, say(ctx, "pairAria"));
    // A vertex: two pump lines in from the left, signal and idler out right.
    const V = [250, 84];
    const leg = (x, y, className, label, dx) => {
      const group = kit.svg("g", { class: className }, root);
      kit.arrow(group, { "stroke-width": 3.4 }).to(...(dx < 0 ? [x, y, V[0] - 10, V[1] + (y - V[1]) * 0.12] : [V[0] + 10, V[1] + (y - V[1]) * 0.12, x, y]), 11);
      kit.text(group, x + dx * 14, y + 6, label, { class: "rf-label", "text-anchor": dx < 0 ? "end" : "start" });
      return group;
    };
    const pumps = kit.svg("g", {}, root);
    pumps.append(leg(90, 28, "askr-hl-1", "*ω*_p", -1), leg(90, 140, "askr-hl-1", "*ω*_p", -1));
    const vertex = kit.svg("g", { class: "rf-accent" }, root);
    kit.svg("circle", { cx: V[0], cy: V[1], r: 11, class: "rf-fill" }, vertex);
    kit.text(vertex, V[0], V[1] + 38, say(ctx, "vertex"), { class: "rf-label rf-small", "text-anchor": "middle" });
    const out = kit.svg("g", {}, root);
    out.append(leg(410, 28, "askr-hl-2", "*ω*_s", 1), leg(410, 140, "askr-hl-3", "*ω*_i", 1));

    // Photon numbers for a strong input n₀ and an empty idler: n_s = n₀cosh²gt,
    // n_i = n₀sinh²gt, so n_s − n_i = n₀ at every time.
    // The plot appears with the solution, on the last step.
    const axes = kit.svg("g", { "data-askr-from": 3 }, root);
    const plot = kit.axes(axes, { left: 70, right: 490, top: 214, bottom: 372 }, {
      x: [0, REACH_GT], y: [0, 32], xTicks: [0, 1, 2], yTicks: [0, 10, 20, 30], yFormat: String
    });
    kit.text(axes, 70, 200, say(ctx, "count"), { class: "rf-label rf-small rf-muted" });
    kit.text(axes, 490, 420, say(ctx, "gt"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const curves = kit.svg("g", {}, root);
    const ns = kit.svg("path", { class: "rf-stroke askr-hl-2", "stroke-width": 3.4 }, curves);
    const ni = kit.svg("path", { class: "rf-stroke askr-hl-3", "stroke-width": 3.4, "stroke-dasharray": "8 6" }, curves);
    const tags = kit.svg("g", {}, curves);
    const sTag = kit.text(tags, 0, 0, "*n*_s", { class: "rf-label askr-hl-2", "text-anchor": "end" });
    const iTag = kit.text(tags, 0, 0, "*n*_i", { class: "rf-label askr-hl-3", "text-anchor": "start" });
    // Their difference, n_s − n_i = n₀: a flat line at 1.
    const difference = kit.svg("path", { class: "rf-stroke rf-text", "stroke-width": 2.4, "stroke-dasharray": "2 5" }, curves);
    const differenceText = kit.text(curves, plot.px(REACH_GT), plot.py(1) - 10, say(ctx, "difference"), { class: "rf-label rf-small rf-text", "text-anchor": "end" });

    return kit.timed(ctx, (step, seconds) => {
      const t = Number.isFinite(seconds) ? seconds : Infinity;
      kit.set(vertex, { opacity: step >= 1 ? 1 : 0.25 });
      kit.set(out, { opacity: step >= 1 ? kit.easeOut(step === 1 ? t / 0.8 : 1).toFixed(3) : 0 });
      kit.set(curves, { opacity: step >= 3 ? 1 : 0 });
      const reach = step >= 3 ? REACH_GT * kit.easeInOut(t / GROW) : 0;
      kit.set(ns, { d: reach > 0.01 ? model.trace(plot, (x) => Math.cosh(x) ** 2, 0, reach, 161) : "" });
      kit.set(ni, { d: reach > 0.01 ? model.trace(plot, (x) => Math.sinh(x) ** 2, 0, reach, 161) : "" });
      const ys = plot.py(Math.cosh(reach) ** 2);
      const yi = plot.py(Math.sinh(reach) ** 2);
      kit.set(sTag, { x: plot.px(reach) - 10, y: ys - 8 });
      kit.set(iTag, { x: plot.px(reach) + 8, y: yi + 22 });
      kit.set(difference, { d: reach > 0.01 ? `M${plot.px(0).toFixed(1)} ${plot.py(1).toFixed(1)} H${plot.px(reach).toFixed(1)}` : "" });
      kit.set(differenceText, { opacity: reach > 2.2 ? 1 : 0 });
    });
  });
})();
