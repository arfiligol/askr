// "Spread the junctions along a line" and "Amplitudes add along the line".
//
// The waves and the gain come from the coupled-mode model in FwmKit (O'Brien
// et al. 2014, Eqs. 1–3, in the KB's e^{−iωt} convention): the deck's line of
// 2000 cells with resonators, pumped at FwmKit.MATCHED. The resonant amplifier
// for comparison is Roy & Devoret (2016) Eq. (58) at 20 dB, κ/2π = 200 MHz.
(() => {
  const kit = window.FigureKit;
  const model = window.FwmKit;
  const { abs, subtract, complex } = kit;

  const LABELS = {
    lineAria: {
      en: "Top: a transmission line made of junctions in series, with capacitors to ground. A pump wave and a small signal travel along it together; the signal grows as it goes, and an idler grows with it. Bottom: gain against signal frequency. The line gives about 20 dB over several gigahertz; a resonant amplifier with the same peak gain covers about 19 MHz.",
      "zh-TW": "上：一條由串聯 junction 和接地電容組成的傳輸線。pump 波和一個小訊號一起沿線前進；訊號邊走邊長大，idler 也跟著長大。下：增益對訊號頻率。這條線在好幾 GHz 的範圍內給出約 20 dB；峰值增益相同的共振型放大器只涵蓋約 19 MHz。"
    },
    pump: { en: "pump", "zh-TW": "pump" },
    signal: { en: "signal", "zh-TW": "訊號" },
    idler: { en: "idler", "zh-TW": "idler" },
    cells: { en: "2000 cells, one junction each", "zh-TW": "2000 個單元，每個一顆 junction" },
    frequency: { en: "*f*_s (GHz)", "zh-TW": "*f*_s（GHz）" },
    gain: { en: "*G* (dB)", "zh-TW": "*G*（dB）" },
    twpa: { en: "along the line", "zh-TW": "沿線放大" },
    jpa: { en: "resonant, 19 MHz", "zh-TW": "共振型，19 MHz" },
    chainAria: {
      en: "Two phasor chains of the idler built along the line, at the same scale. Each arrow is what a stretch of line adds, placed head to tail. Top, in phase: every arrow points the same way, the arrows grow, and the chain runs straight to a long resultant. Bottom, with a phase drift of four gamma: each arrow turns a little from the last, the chain curls into a loop and comes back to where it started.",
      "zh-TW": "兩條沿線累加的 idler 相量鏈，比例相同。每支箭頭是一段線加上去的量，首尾相接。上，相位一致：每支箭頭方向相同，而且越來越長，鏈條拉直，合成的箭頭很長。下，相位以 4γ 漂移：每支箭頭比前一支轉一點，鏈條捲成一個圈，回到起點。"
    },
    inPhase: { en: "in phase, Δ*k* = 0", "zh-TW": "相位一致，Δ*k* = 0" },
    drifting: { en: "drifting, Δ*k* = 4*γ*", "zh-TW": "相位漂移，Δ*k* = 4*γ*" },
    unit: { en: "1 = the input signal", "zh-TW": "1 = 輸入訊號" },
    back: { en: "back to 0", "zh-TW": "回到 0" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);

  // ---- Spread the junctions along a line ----
  const TRAVEL = 4; // seconds for the packet to run the line
  const CELLS = 18; // drawn cells
  window.AskrMotion.define("fw-line", (host, ctx) => {
    const root = kit.canvas(host, 1184, 430, say(ctx, "lineAria"));
    const X0 = 60;
    const X1 = 1130;
    const WIRE = 120;
    const GROUND = 178;
    const schematic = kit.svg("g", { class: "rf-muted" }, root);
    kit.line(schematic, X0, GROUND, X1, GROUND, { "stroke-width": 2 });
    const pitch = (X1 - X0) / CELLS;
    for (let n = 0; n < CELLS; n += 1) {
      const a = X0 + n * pitch;
      const mid = a + pitch / 2;
      kit.line(schematic, a, WIRE, mid - 9, WIRE, { "stroke-width": 2 });
      kit.line(schematic, mid + 9, WIRE, a + pitch, WIRE, { "stroke-width": 2 });
      kit.svg("rect", { x: mid - 9, y: WIRE - 9, width: 18, height: 18, class: "rf-stroke", "stroke-width": 1.6 }, schematic);
      kit.line(schematic, mid - 9, WIRE - 9, mid + 9, WIRE + 9, { "stroke-width": 1.6 });
      kit.line(schematic, mid + 9, WIRE - 9, mid - 9, WIRE + 9, { "stroke-width": 1.6 });
      const node = a + pitch;
      kit.line(schematic, node, WIRE, node, 146, { "stroke-width": 1.6 });
      kit.line(schematic, node - 9, 146, node + 9, 146, { "stroke-width": 2.2 });
      kit.line(schematic, node - 9, 153, node + 9, 153, { "stroke-width": 2.2 });
      kit.line(schematic, node, 153, node, GROUND, { "stroke-width": 1.6 });
    }
    kit.text(root, X1, GROUND + 28, say(ctx, "cells"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });

    // Waves along the wire: a packet of pump, signal and idler centred at X;
    // the signal's and idler's heights follow |a_s| and |a_i| of the matched line.
    const d = model.DEVICE;
    const at = (u) => model.amplitudes(d.gamma, d.dk, u * model.LENGTH);
    const pumpWave = kit.svg("path", { class: "rf-stroke askr-hl-1", "stroke-width": 2.4, opacity: 0.75 }, root);
    const signalWave = kit.svg("path", { class: "rf-stroke askr-hl-2", "stroke-width": 3 }, root);
    const idlerWave = kit.svg("path", { class: "rf-stroke askr-hl-3", "stroke-width": 3 }, root);
    const labels = kit.svg("g", {}, root);
    const pumpLabel = kit.text(labels, 0, 0, say(ctx, "pump"), { class: "rf-label rf-small askr-hl-1" });
    const signalLabel = kit.text(labels, 0, 0, say(ctx, "signal"), { class: "rf-label rf-small askr-hl-2" });
    const idlerLabel = kit.text(labels, 0, 0, say(ctx, "idler"), { class: "rf-label rf-small askr-hl-3" });
    const WIDTH = 150; // px, the packet's width on screen
    const scale = 52 / abs(at(1).s); // px per unit amplitude, so the end fits
    const packet = (centre, carrier, height, y0, phase) => kit.polyline(Array.from({ length: 121 }, (_, i) => {
      const x = centre - WIDTH + (2 * WIDTH * i) / 120;
      const envelope = Math.exp(-(((x - centre) / (WIDTH * 0.45)) ** 2));
      return [x, y0 - height * envelope * Math.sin(carrier * x + phase)];
    }));
    const drawWaves = (u, seconds) => {
      const centre = kit.lerp(X0 + WIDTH, X1 - WIDTH, u);
      const { s, i } = at(u);
      const phase = Number.isFinite(seconds) ? -seconds * 9 : 0;
      kit.set(pumpWave, { d: packet(centre, 0.2, 14, WIRE - 74, phase) });
      kit.set(signalWave, { d: packet(centre, 0.16, scale * abs(s), WIRE - 2, phase) });
      kit.set(idlerWave, { d: packet(centre, 0.24, scale * abs(i), WIRE - 2, phase + 1) });
      kit.set(pumpLabel, { x: centre + WIDTH + 8, y: WIRE - 68 });
      kit.set(signalLabel, { x: centre + WIDTH + 8, y: WIRE - 30 });
      kit.set(idlerLabel, { x: centre + WIDTH + 8, y: WIRE - 6 });
    };

    // Bottom: gain against signal frequency, along the line and resonant.
    const panel = kit.svg("g", { "data-askr-from": 1 }, root);
    const plot = kit.axes(panel, { left: 80, right: 1130, top: 236, bottom: 376 }, {
      x: [2, 10], y: [0, 24], xTicks: [2, 3, 4, 5, 6, 7, 8, 9, 10], yTicks: [0, 10, 20], yFormat: String
    });
    kit.text(panel, 70, 228, say(ctx, "gain"), { class: "rf-label rf-small askr-hl-2", "text-anchor": "end" });
    kit.text(panel, 1130, 424, say(ctx, "frequency"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const twpa = (f) => {
      const b = model.budget(f, model.MATCHED);
      return Number.isFinite(b.dk) && Number.isFinite(b.gamma) ? model.dB(model.signalGain(b.gamma, b.dk, model.LENGTH)) : NaN;
    };
    kit.svg("path", { d: model.trace(plot, twpa, 2, 10, 1601), class: "rf-stroke askr-hl-2", "stroke-width": 3.2 }, panel);
    const rho = model.rhoFor(100);
    const jpa = (f) => model.dB(model.jpaGain((2 * (f - model.JPA.f0)) / model.JPA.kappa, rho));
    kit.svg("path", { d: model.trace(plot, jpa, 4.5, 5.5, 801), class: "rf-stroke rf-text", "stroke-width": 2.2, "stroke-dasharray": "5 4" }, panel);
    kit.text(panel, plot.px(7.1), plot.py(21.5), say(ctx, "twpa"), { class: "rf-label rf-small askr-hl-2" });
    kit.text(panel, plot.px(4.88), plot.py(21.5), say(ctx, "jpa"), { class: "rf-label rf-small rf-text", "text-anchor": "end" });

    return kit.timed(ctx, (step, seconds) => {
      const t = Number.isFinite(seconds) && step === 0 ? seconds : Infinity;
      drawWaves(kit.easeInOut(t / TRAVEL), Number.isFinite(t) ? t : Infinity);
    });
  });

  // ---- Amplitudes add along the line ----
  // Normalised: γ = 1; x runs to π/√3, where the drifting chain (Δk = 4γ,
  // |g| = √3 γ) closes its loop.
  const REACH = Math.PI / Math.sqrt(3);
  const ARROWS = 22;
  const BUILD = 2.6; // seconds per chain
  window.AskrMotion.define("fw-chain", (host, ctx) => {
    const root = kit.canvas(host, 1184, 350, say(ctx, "chainAria"));
    const chain = (dk) => {
      const points = Array.from({ length: ARROWS + 1 }, (_, n) => model.amplitudes(1, dk, (REACH * n) / ARROWS).i);
      return points.slice(1).map((z, n) => [points[n], z]);
    };
    const straight = chain(0);
    const curled = chain(4);
    const end = abs(straight[ARROWS - 1][1]);
    const SCALE = 960 / end; // px per unit: the straight chain fills the width
    // Turn the picture so the first arrows point right: multiply by −i.
    const place = (origin) => (z) => [origin[0] + SCALE * z.im, origin[1] + SCALE * z.re];
    // The straight chain runs along the top; the curled one closes its loop
    // above its origin, at the bottom left, with its labels to its right.
    const top = place([150, 70]);
    const bottom = place([300, 330]);

    // Each chain, with its label and origin, appears on its own step.
    const row = (links, at, label, [lx, ly], from) => {
      const parent = kit.svg("g", { "data-askr-from": from }, root);
      const group = kit.svg("g", { class: "askr-hl-3" }, parent);
      kit.text(parent, lx, ly, label, { class: "rf-label rf-small rf-text" });
      const arrows = links.map(() => kit.arrow(group, { "stroke-width": 2.6 }));
      const resultant = kit.arrow(group, { "stroke-width": 1.6, "stroke-dasharray": "5 5", opacity: 0.8 });
      const [ox, oy] = at(complex(0));
      kit.svg("circle", { cx: ox, cy: oy, r: 5, class: "rf-fill rf-text" }, parent);
      return {
        draw(u) {
          const shown = Math.round(ARROWS * u);
          links.forEach(([a, b], n) => {
            if (n < shown) arrows[n].to(...at(a), ...at(b), 9);
            else kit.set(arrows[n].path, { d: "" });
          });
          if (shown > 0) resultant.to(ox, oy, ...at(links[shown - 1][1]), 12);
          else kit.set(resultant.path, { d: "" });
        }
      };
    };
    const upper = row(straight, top, say(ctx, "inPhase"), [150, 34], 0);
    const lower = row(curled, bottom, say(ctx, "drifting"), [420, 236], 1);
    kit.text(root, 1170, 46, `|*a*_i| = ${end.toFixed(2)}`, { class: "rf-label askr-hl-3", "text-anchor": "end", "data-askr-from": 0 });
    const back = kit.text(root, 420, 270, `|*a*_i| → 0, ${say(ctx, "back")}`, { class: "rf-label askr-hl-3" });
    kit.text(root, 1170, 312, say(ctx, "unit"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    // A scale bar one unit long.
    const bar = kit.svg("g", { class: "rf-muted" }, root);
    kit.line(bar, 1170 - SCALE, 330, 1170, 330, { class: "rf-stroke", "stroke-width": 2 });
    kit.line(bar, 1170 - SCALE, 324, 1170 - SCALE, 336, { class: "rf-stroke", "stroke-width": 2 });
    kit.line(bar, 1170, 324, 1170, 336, { class: "rf-stroke", "stroke-width": 2 });

    return kit.timed(ctx, (step, seconds) => {
      const t = Number.isFinite(seconds) ? seconds : Infinity;
      upper.draw(step === 0 ? kit.clamp(t / BUILD) : 1);
      lower.draw(step >= 1 ? kit.clamp(t / BUILD) : 0);
      kit.set(back, { opacity: step >= 1 && t >= BUILD ? 1 : 0 });
    });
  });
})();
