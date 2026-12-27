// Motivation figures: "One layout, three answers" and "Why not Q = CV with
// εA/d?". The layout of the first is a sketch; every number of the second is
// solved on the slide.
(() => {
  const kit = window.FigureKit;
  const model = window.MaxwellModel;
  const mx = window.MaxwellKit;

  const LABELS = {
    answersAria: {
      en: "A sketch of a chip layout seen from above: a qubit of two pads, a quarter-wave readout resonator and a feedline with two ports. Three arrows lead from it to three answers: the capacitance matrix from an electrostatic solver, complex frequencies and mode fields from an eigenmode solver, and S-parameters from a driven solver.",
      "zh-TW": "從上往下看的晶片佈局示意：兩塊 pad 組成的 qubit、四分之一波長的讀出 resonator、兩端各有一個 port 的 feedline。三個箭頭從佈局指向三種答案：靜電 solver 給電容矩陣，模態 solver 給複數頻率與場型，驅動 solver 給 S 參數。"
    },
    layout: { en: "one layout (sketch)", "zh-TW": "一張佈局（示意）" },
    qubit: { en: "qubit", "zh-TW": "qubit" },
    resonator: { en: "readout resonator", "zh-TW": "讀出 resonator" },
    feedline: { en: "feedline", "zh-TW": "feedline" },
    port1: { en: "port 1", "zh-TW": "port 1" },
    port2: { en: "port 2", "zh-TW": "port 2" },
    electrostatic: { en: "ELECTROSTATIC", "zh-TW": "靜電" },
    eigenmode: { en: "EIGENMODE", "zh-TW": "模態" },
    driven: { en: "DRIVEN", "zh-TW": "驅動" },
    matrix: { en: "capacitance matrix", "zh-TW": "電容矩陣" },
    modes: { en: "complex frequencies and fields", "zh-TW": "複數頻率與場型" },
    sparams: { en: "S-parameters", "zh-TW": "S 參數" },
    whyAria: {
      en: "Left: two coplanar pads in cross-section; first only their facing edges, which the parallel-plate formula uses, then the computed field in vacuum and on silicon. Right: three bars of capacitance per millimetre: the parallel-plate estimate, about 0.09 femtofarad, too thin to see; the solver in vacuum, about 23; and on silicon, about 147.",
      "zh-TW": "左：兩塊共平面 pad 的截面；先只看平行板公式用到的相對邊緣，再看真空中與矽上算出的場。右：每毫米電容的三條長條：平行板估計約 0.09 fF，細到看不見；真空中的 solver 結果約 23；在矽上約 147。"
    },
    facing: { en: "εA/d sees only the facing edges", "zh-TW": "εA/d 只看到相對的邊緣" },
    facingSize: { en: "*A* = 0.2 µm × length, *d* = 20 µm", "zh-TW": "*A* = 0.2 µm × 長度，*d* = 20 µm" },
    estimate: { en: "*εA*/*d*", "zh-TW": "*εA*/*d*" },
    vacuumBar: { en: "solver, vacuum", "zh-TW": "solver，真空" },
    siliconBar: { en: "solver, on silicon", "zh-TW": "solver，在矽上" },
    perMm: { en: "*C* (fF per mm of length)", "zh-TW": "*C*（每 mm 長度的 fF）" },
    fringe: { en: "fringing fields", "zh-TW": "邊緣場" },
    substrate: { en: "substrate", "zh-TW": "基板" },
    share: { en: "of *C*", "zh-TW": "的 *C*" },
    silicon: { en: "silicon, *ε*_{*r*} = 11.7", "zh-TW": "矽，*ε*_{*r*} = 11.7" },
    vacuum: { en: "vacuum", "zh-TW": "真空" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);

  // ---- One layout, three answers ----
  const TRAVEL = 0.9; // seconds for a path to reach its answer
  window.AskrMotion.define("mx-three-answers", (host, ctx) => {
    const root = kit.canvas(host, 1184, 400, say(ctx, "answersAria"));
    // The layout sketch, top view.
    const chip = kit.svg("g", {}, root);
    kit.svg("rect", { x: 10, y: 30, width: 440, height: 340, rx: 6, class: "rf-fill rf-surface" }, chip);
    kit.svg("rect", { x: 10, y: 30, width: 440, height: 340, rx: 6, class: "rf-stroke rf-line", "stroke-width": 1.5 }, chip);
    kit.text(chip, 10, 18, say(ctx, "layout"), { class: "rf-label rf-small rf-muted" });
    const metal = kit.svg("g", { class: "rf-text" }, chip);
    kit.line(metal, 40, 80, 420, 80, { "stroke-width": 6 });
    kit.svg("rect", { x: 26, y: 70, width: 20, height: 20, class: "rf-fill" }, metal);
    kit.svg("rect", { x: 414, y: 70, width: 20, height: 20, class: "rf-fill" }, metal);
    kit.text(chip, 36, 112, say(ctx, "port1"), { class: "rf-label rf-small", "text-anchor": "middle" });
    kit.text(chip, 424, 112, say(ctx, "port2"), { class: "rf-label rf-small", "text-anchor": "middle" });
    kit.text(chip, 230, 64, say(ctx, "feedline"), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    // A meandered quarter-wave line: shorted near the feedline, open near the qubit.
    const meander = "M150 96 L300 96 L300 136 L150 136 L150 176 L300 176 L300 216 L150 216 L150 256 L236 256 L236 282";
    kit.svg("path", { d: meander, class: "rf-stroke", "stroke-width": 4 }, metal);
    kit.line(metal, 150, 88, 150, 96, { "stroke-width": 4 });
    kit.text(chip, 312, 160, say(ctx, "resonator"), { class: "rf-label rf-small rf-muted" });
    kit.svg("rect", { x: 196, y: 292, width: 34, height: 54, rx: 3, class: "rf-fill" }, metal);
    kit.svg("rect", { x: 244, y: 292, width: 34, height: 54, rx: 3, class: "rf-fill" }, metal);
    kit.line(metal, 230, 319, 244, 319, { "stroke-width": 2 });
    kit.line(metal, 233, 313, 241, 325, { "stroke-width": 2 });
    kit.line(metal, 233, 325, 241, 313, { "stroke-width": 2 });
    kit.text(chip, 290, 324, say(ctx, "qubit"), { class: "rf-label rf-small rf-muted" });

    // Three answers on the right, each reached by a path from the layout.
    const ROWS = [72, 200, 328];
    const answers = [
      { kind: "electrostatic", what: "matrix" },
      { kind: "eigenmode", what: "modes" },
      { kind: "driven", what: "sparams" }
    ].map((answer, index) => {
      const y = ROWS[index];
      const group = kit.svg("g", { "data-askr-from": index + 1 }, root);
      const path = kit.svg("path", { d: `M466 200 C 540 200, 560 ${y}, 640 ${y}`, class: "rf-stroke rf-muted", "stroke-width": 2, pathLength: 1, "stroke-dasharray": "1 1" }, group);
      const tip = kit.svg("path", { d: kit.head(640, y, 0, 10), class: "rf-stroke rf-muted", "stroke-width": 2 }, group);
      const card = kit.svg("g", {}, group);
      kit.svg("rect", { x: 656, y: y - 52, width: 520, height: 104, rx: 6, class: "rf-fill rf-surface", opacity: 0.7 }, card);
      kit.svg("rect", { x: 656, y: y - 52, width: 520, height: 104, rx: 6, class: "rf-stroke rf-line", "stroke-width": 1.2 }, card);
      kit.text(card, 676, y - 22, say(ctx, answer.kind), { class: "rf-label rf-small rf-accent rf-strong", "letter-spacing": "0.06em" });
      kit.text(card, 676, y + 12, say(ctx, answer.what), { class: "rf-label rf-big rf-strong" });
      return { group, path, tip, card, y };
    });
    // Glyphs inside the cards.
    const [electrostatic, eigenmode, driven] = answers;
    const glyph1 = kit.svg("g", {}, electrostatic.card);
    const bx = 1010;
    const by = electrostatic.y;
    kit.svg("path", { d: `M${bx} ${by - 34} h-8 v68 h8 M${bx + 140} ${by - 34} h8 v68 h-8`, class: "rf-stroke rf-text", "stroke-width": 2 }, glyph1);
    kit.text(glyph1, bx + 36, by - 6, "*C*_{11}", { class: "rf-label rf-plain", "text-anchor": "middle" });
    kit.text(glyph1, bx + 104, by - 6, "*C*_{12}", { class: "rf-label rf-plain rf-accent", "text-anchor": "middle" });
    kit.text(glyph1, bx + 36, by + 26, "*C*_{21}", { class: "rf-label rf-plain rf-accent", "text-anchor": "middle" });
    kit.text(glyph1, bx + 104, by + 26, "*C*_{22}", { class: "rf-label rf-plain", "text-anchor": "middle" });
    const glyph2 = kit.svg("g", { class: "askr-hl-1" }, eigenmode.card);
    const wave = Array.from({ length: 61 }, (_, i) => [1060 + (96 * i) / 60, eigenmode.y + 22 - 46 * Math.sin((Math.PI / 2) * (i / 60))]);
    kit.line(glyph2, 1060, eigenmode.y + 22, 1156, eigenmode.y + 22, { class: "rf-stroke rf-line", "stroke-width": 1.2 });
    kit.svg("path", { d: kit.polyline(wave), class: "rf-stroke", "stroke-width": 2.6 }, glyph2);
    const glyph3 = kit.svg("g", {}, driven.card);
    // |S₂₁| near 1 with a dip at resonance.
    const dip = Array.from({ length: 81 }, (_, i) => {
      const x = (i - 40) / 8;
      return [1060 + 1.2 * i, driven.y - 26 + (52 * 0.75) / (1 + x * x)];
    });
    kit.svg("path", { d: kit.polyline(dip), class: "rf-stroke rf-text", "stroke-width": 2.6 }, glyph3);
    kit.text(glyph3, 1156, driven.y + 34, "|*S*_{21}|", { class: "rf-label rf-small", "text-anchor": "end" });

    return kit.timed(ctx, (step, seconds) => {
      answers.forEach((answer, index) => {
        const reached = step > index + 1 || !Number.isFinite(seconds) ? 1 : step === index + 1 ? kit.easeInOut(seconds / TRAVEL) : 0;
        kit.set(answer.path, { "stroke-dashoffset": (1 - reached).toFixed(4) });
        kit.set(answer.tip, { opacity: reached >= 1 ? 1 : 0 });
        kit.set(answer.card, { opacity: kit.clamp((reached - 0.5) * 2).toFixed(3) });
      });
    });
  });

  // ---- Why not Q = CV with εA/d? ----
  const linesFor = {
    conductor: 1, count: 24, margin: 2,
    step: (x, y) => 0.8 + 0.05 * Math.hypot(Math.max(0, Math.abs(x) - 130), y),
    bounds: { x0: -320, x1: 320, y0: -200, y1: 200 }
  };
  window.AskrMotion.define("mx-why-not", (host, ctx) => {
    const fig = mx.figure(host, 1184, 420, say(ctx, "whyAria"));
    const view = mx.fieldView(fig, { left: 0, top: 30, width: 600 }, { x0: -200, x1: 200, y0: -125, y1: 125 });
    const band = kit.svg("g", {}, view.plot);
    const layer = kit.svg("g", {}, view.plot);
    const labels = kit.svg("g", {}, fig.root);
    const vacuum = model.pads(1);
    const silicon = model.pads(model.SILICON);
    const estimate = model.padEstimate;

    // Bars on the right.
    const BARS = { left: 760, right: 1170, top: 50, bottom: 330 };
    const plot = mx.axes(fig.root, BARS, { x: [0, 3], y: [0, 200], yTicks: [0, 50, 100, 150, 200], xTicks: [] });
    kit.text(fig.root, BARS.left - 10, BARS.top - 24, say(ctx, "perMm"), { class: "rf-label rf-small rf-text" });
    const bar = (index, value, className, key, from) => {
      const group = kit.svg("g", { class: className, ...(from ? { "data-askr-from": from } : {}) }, fig.root);
      const x = plot.px(index + 0.5);
      const top = plot.py(model.fF(value)); // the axis is in fF/mm, the solver in ε₀
      kit.svg("rect", { x: x - 40, y: top, width: 80, height: Math.max(0.6, BARS.bottom - top), class: "rf-fill" }, group);
      kit.text(group, x, top - 12, mx.capacitance(value), { class: "rf-label rf-small rf-strong", "text-anchor": "middle" });
      kit.text(group, x, BARS.bottom + 28, say(ctx, key), { class: "rf-label rf-small", "text-anchor": "middle" });
      return { group, x, top };
    };
    const first = bar(0, estimate, "rf-muted", "estimate");
    const second = bar(1, vacuum.capacitance, "rf-accent", "vacuumBar", 1);
    const third = bar(2, silicon.capacitance, "rf-accent", "siliconBar", 2);
    const factor = (from, to, text, key, step) => {
      const group = kit.svg("g", { class: "rf-text", "data-askr-from": step }, fig.root);
      const y = Math.min(from.top, to.top) - 46;
      kit.svg("path", { d: `M${from.x + 20} ${from.top - 30} Q ${(from.x + to.x) / 2} ${y - 18} ${to.x - 20} ${to.top - 32}`, class: "rf-stroke", "stroke-width": 1.4 }, group);
      kit.text(group, (from.x + to.x) / 2, y - 26, `${text} ${say(ctx, key)}`, { class: "rf-label rf-small", "text-anchor": "middle" });
    };
    factor(first, second, `×${Math.round(vacuum.capacitance / estimate)}`, "fringe", 1);
    factor(second, third, `×${(silicon.capacitance / vacuum.capacitance).toFixed(2)}`, "substrate", 2);
    kit.text(fig.root, first.x - 40, BARS.bottom + 54, `*εA*/*d* = ${(100 * estimate / silicon.capacitance).toFixed(2)} % ${say(ctx, "share")}`, { class: "rf-label rf-small rf-muted", "data-askr-from": 2 });

    let drawn = -1;
    const show = (step) => {
      if (drawn === step) return;
      drawn = step;
      const r = step >= 2 ? silicon : vacuum;
      band.replaceChildren();
      layer.replaceChildren();
      labels.replaceChildren();
      const g = view.canvas.getContext("2d");
      if (step >= 1) mx.paintPotential(view, r.problem, r.solution.phi, ctx);
      else {
        g.fillStyle = mx.css(mx.tone(ctx, "bg"));
        g.fillRect(0, 0, view.canvas.width, view.canvas.height);
      }
      if (step >= 2) {
        mx.substrate(view, band, { y0: -1100, opacity: 0.14 });
        kit.text(labels, 12, view.box.top + view.height - 14, say(ctx, "silicon"), { class: "rf-label rf-small askr-hl-3" });
      }
      if (step >= 1) {
        mx.fieldLinePaths(view, layer, mx.linesOf(r.problem, r.solution, linesFor));
        kit.text(labels, 12, view.box.top + 26, say(ctx, "vacuum"), { class: "rf-label rf-small rf-muted" });
      }
      const [pad2, pad1] = r.geometry.conductors.map((c) => c.rects[0]);
      mx.conductor(view, layer, pad1, "driven");
      mx.conductor(view, layer, pad2, "ground");
      if (step === 0) {
        // The two facing edges, the plates of the estimate.
        const marks = kit.svg("g", { class: "rf-text" }, layer);
        for (const x of [pad1.x1, pad2.x0]) kit.svg("rect", { x: view.px(x) - 2, y: view.py(0) - 7, width: 4, height: 14, class: "rf-fill" }, marks);
        kit.text(labels, view.ox(0), view.oy(0) + 52, say(ctx, "facing"), { class: "rf-label rf-small", "text-anchor": "middle" });
        kit.text(labels, view.ox(0), view.oy(0) + 78, say(ctx, "facingSize"), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
      }
      kit.text(labels, view.ox((pad1.x0 + pad1.x1) / 2), view.oy(0) - 16, "pad 1 · 1 V", { class: "rf-label rf-small askr-hl-1", "text-anchor": "middle" });
      kit.text(labels, view.ox((pad2.x0 + pad2.x1) / 2), view.oy(0) - 16, "pad 2 · 0 V", { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    };
    const render = (step) => show(step);
    let current = 0;
    return {
      step(next) {
        current = next;
        render(current);
      },
      still: () => render(current),
      redraw() {
        drawn = -1;
        render(current);
      }
    };
  });

  model.warm(() => model.pads(1), () => model.pads(model.SILICON));
})();
