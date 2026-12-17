// "The energy view": the field energy of the chip of "One conductor at 1 V"
// for three sets of potentials, computed from the solved fields, and the
// off-diagonal entry read from them as Palace does:
// C₁₂ = W_E(1,1) − W_E(1,0) − W_E(0,1) at 1 V (SCQ Design KB ·
// maxwell-capacitance-matrix, step 2, math details).
(() => {
  const kit = window.FigureKit;
  const model = window.MaxwellModel;
  const solver = window.FieldSolver;
  const mx = window.MaxwellKit;

  const LABELS = {
    aria: {
      en: "Three small fields of the chip: pad 1 at 1 volt, pad 2 at 1 volt, and both at 1 volt, each with its field energy per millimetre. The off-diagonal capacitance follows from the three energies and matches the one read from charges.",
      "zh-TW": "晶片的三個小場圖：pad 1 接 1 V、pad 2 接 1 V、兩塊都接 1 V，各自標出每毫米的電場能量。由三個能量算出的非對角電容，和由電荷讀出的相同。"
    },
    energy: { en: "*W*_{*E*} =", "zh-TW": "*W*_{*E*} =" },
    fromEnergy: { en: "from energies:", "zh-TW": "由能量：" },
    fromCharge: { en: "from charges:", "zh-TW": "由電荷：" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);

  window.AskrMotion.define("mx-energy", (host, ctx) => {
    const result = model.chip(false);
    const [one, two] = result.solutions.map((s) => s.phi);
    const both = one.map((v, i) => v + two[i]);
    const cases = [
      { v: "(1, 0)", phi: one, from: 0 },
      { v: "(0, 1)", phi: two, from: 0 },
      { v: "(1, 1)", phi: both, from: 2 }
    ].map((c) => ({ ...c, w: solver.energy(result.problem, c.phi).total }));
    const fig = mx.figure(host, 560, 430, say(ctx, "aria"));
    const views = cases.map((c, index) => {
      const view = mx.fieldView(fig, { left: 0, top: 8 + 112 * index, width: 250 }, { x0: -320, x1: 320, y0: -160, y1: 100 });
      const layer = kit.svg("g", {}, view.plot);
      const group = kit.svg("g", c.from ? { "data-askr-from": c.from } : {}, fig.root);
      if (c.from) view.canvas.dataset.askrFrom = String(c.from);
      kit.text(group, 270, view.box.top + 40, `**V** = ${c.v}`, { class: "rf-label rf-small askr-hl-1" });
      kit.text(group, 270, view.box.top + 70, `${say(ctx, "energy")} ${mx.number(model.fF(c.w), 3)} fJ/mm`, { class: "rf-label rf-small rf-strong" });
      return { view, layer, c };
    });
    const c12Energy = cases[2].w - cases[0].w - cases[1].w; // ½(2C₁₂)·(1 V)²
    const sym = kit.svg("g", { "data-askr-from": 1 }, fig.root);
    kit.text(sym, 0, 370, `${say(ctx, "fromCharge")} *C*_{12} = ${mx.number(model.fF(result.matrix[0][1]), 3)},  *C*_{21} = ${mx.capacitance(result.matrix[1][0])}`, { class: "rf-label rf-small rf-accent" });
    const fromEnergy = kit.svg("g", { "data-askr-from": 2 }, fig.root);
    kit.text(fromEnergy, 0, 404, `${say(ctx, "fromEnergy")} *C*_{12} = *W*(1,1) − *W*(1,0) − *W*(0,1) = ${mx.capacitance(c12Energy)}`, { class: "rf-label rf-small rf-accent rf-strong" });

    const draw = () => {
      for (const { view, layer, c } of views) {
        mx.paintPotential(view, result.problem, c.phi, ctx, { strength: 0.5 });
        layer.replaceChildren();
        result.geometry.conductors.forEach((conductor, index) => {
          const driven = (index === 1 && c.v !== "(0, 1)") || (index === 2 && c.v !== "(1, 0)");
          for (const rect of conductor.rects) mx.conductor(view, layer, rect, index === 0 ? "ground" : driven ? "driven" : "zero", { bar: 5 });
        });
      }
    };
    draw();
    return { redraw: draw };
  });
})();
