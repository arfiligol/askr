// Backup "From Re Y to Γ_P": the lumped circuit of the derivation, with each
// step marking the part of the circuit its equation uses.
//
// SCQ Design KB · purcell-filter, steps 1 to 3 and the figure
// readout-chain.svg: the qubit (junction ∥ C_Σ), the coupling capacitor C_g,
// the readout resonator (L_r ∥ C_r) and the environment Y_env seen from the
// resonator node.
(() => {
  const kit = window.FigureKit;

  const LABELS = {
    aria: {
      en: "The lumped circuit of the derivation: the qubit, a junction in parallel with C sigma; the coupling capacitor C g; the readout resonator, L r in parallel with C r; and a dashed box, the environment Y env. Each step marks the admittance Y q seen from the qubit, the voltage divider, the environment's loss rate kappa, and the coupling g.",
      "zh-TW": "推導用的集總電路：qubit（junction 與 C_Σ 並聯）、耦合電容 C_g、讀出 resonator（L_r 與 C_r 並聯），以及代表環境 Y_env 的虛線框。每一步標出從 qubit 看出去的導納 Y_q、分壓、環境的損耗率 κ 與耦合 g。"
    },
    environment: { en: "environment", "zh-TW": "環境" },
    divider: { en: "voltage divider", "zh-TW": "分壓" }
  };

  window.AskrMotion.define("pf-derivation", (host, ctx) => {
    const say = (key) => kit.say(ctx, LABELS[key]);
    const root = kit.canvas(host, 600, 400, say("aria"));
    const TOP = 130;
    const GROUND = 300;
    const plate = (group, x, y, horizontal = true) => horizontal
      ? [kit.line(group, x - 22, y, x + 22, y, { "stroke-width": 3 }), kit.line(group, x - 22, y + 12, x + 22, y + 12, { "stroke-width": 3 })]
      : [kit.line(group, x, y - 22, x, y + 22, { "stroke-width": 3 }), kit.line(group, x + 12, y - 22, x + 12, y + 22, { "stroke-width": 3 })];
    const coil = (group, x, y0, y1) => {
      const turns = 4;
      const step = (y1 - y0) / turns;
      kit.svg("path", { d: `M${x} ${y0} ${Array.from({ length: turns }, () => `a${step / 2} ${step / 2} 0 0 1 0 ${step}`).join(" ")}`, class: "rf-stroke", "stroke-width": 2.4 }, group);
    };

    // Qubit: C_Σ and the junction.
    const qubit = kit.svg("g", { class: "askr-hl-1" }, root);
    kit.line(qubit, 50, TOP, 130, TOP, { "stroke-width": 2.4 });
    kit.line(qubit, 60, TOP, 60, 200, { "stroke-width": 2.4 });
    plate(qubit, 60, 200);
    kit.line(qubit, 60, 212, 60, GROUND, { "stroke-width": 2.4 });
    kit.line(qubit, 115, TOP, 115, 196, { "stroke-width": 2.4 });
    kit.svg("path", { d: "M105 196 l20 20 M125 196 l-20 20", class: "rf-stroke", "stroke-width": 2.6 }, qubit);
    kit.line(qubit, 115, 216, 115, GROUND, { "stroke-width": 2.4 });
    kit.text(qubit, 20, 212, "*C*_Σ", { class: "rf-label", "text-anchor": "end" });

    // Coupling capacitor C_g.
    const coupler = kit.svg("g", { class: "rf-text" }, root);
    kit.line(coupler, 130, TOP, 194, TOP, { "stroke-width": 2.4 });
    plate(coupler, 194, TOP, false);
    kit.line(coupler, 206, TOP, 270, TOP, { "stroke-width": 2.4 });
    kit.text(coupler, 200, TOP - 34, "*C*_{*g*}", { class: "rf-label", "text-anchor": "middle" });

    // Readout resonator: C_r ∥ L_r.
    const resonator = kit.svg("g", { class: "askr-hl-2" }, root);
    kit.line(resonator, 270, TOP, 390, TOP, { "stroke-width": 2.4 });
    kit.line(resonator, 290, TOP, 290, 200, { "stroke-width": 2.4 });
    plate(resonator, 290, 200);
    kit.line(resonator, 290, 212, 290, GROUND, { "stroke-width": 2.4 });
    kit.line(resonator, 350, TOP, 350, 180, { "stroke-width": 2.4 });
    coil(resonator, 350, 180, 240);
    kit.line(resonator, 350, 240, 350, GROUND, { "stroke-width": 2.4 });
    kit.text(resonator, 262, 212, "*C*_{*r*}", { class: "rf-label", "text-anchor": "end" });
    kit.text(resonator, 372, 214, "*L*_{*r*}", { class: "rf-label" });

    // Environment box.
    const environment = kit.svg("g", { class: "rf-muted" }, root);
    kit.line(environment, 390, TOP, 430, TOP, { class: "rf-stroke", "stroke-width": 2.4 });
    kit.svg("rect", { x: 430, y: TOP - 30, width: 140, height: GROUND - TOP + 30, rx: 6, class: "rf-stroke", "stroke-width": 1.8, "stroke-dasharray": "6 5" }, environment);
    kit.text(environment, 500, 214, "*Y*_{env}", { class: "rf-label rf-big rf-text", "text-anchor": "middle" });
    kit.text(environment, 500, GROUND + 28, say("environment"), { class: "rf-label rf-small", "text-anchor": "middle" });
    kit.line(root, 40, GROUND, 400, GROUND, { class: "rf-stroke rf-muted", "stroke-width": 2 });
    kit.line(environment, 400, GROUND, 430, GROUND, { class: "rf-stroke", "stroke-width": 2 });

    // Step 0: Y_q, seen from the junction.
    const yq = kit.svg("g", { class: "rf-accent", "data-askr-from": 0 }, root);
    kit.svg("path", { d: `M120 ${TOP - 24} H200 ${kit.head(202, TOP - 24, 0, 9)}`, class: "rf-stroke", "stroke-width": 2.6 }, yq);
    kit.text(yq, 120, TOP - 34, "*Y*_{*q*}", { class: "rf-label rf-strong" });

    // Step 1: the divider, C_g against the resonator.
    const divider = kit.svg("g", { class: "rf-accent", "data-askr-from": 1 }, root);
    kit.svg("rect", { x: 170, y: TOP - 56, width: 210, height: GROUND - TOP + 70, rx: 8, class: "rf-stroke", "stroke-width": 2, opacity: 0.8 }, divider);
    kit.text(divider, 275, 354, say("divider"), { class: "rf-label rf-small", "text-anchor": "middle" });
    kit.text(divider, 300, TOP - 66, "*V*_{*r*}/*V*", { class: "rf-label rf-small" });

    // Step 2: κ(ω) = Re Y_env/C_r.
    const kappa = kit.svg("g", { class: "askr-hl-2", "data-askr-from": 2 }, root);
    kit.svg("path", { d: `M396 ${TOP - 24} H470 ${kit.head(472, TOP - 24, 0, 9)}`, class: "rf-stroke", "stroke-width": 2.6 }, kappa);
    kit.text(kappa, 500, 252, "*κ*(*ω*)", { class: "rf-label rf-big rf-strong", "text-anchor": "middle" });

    // Step 3: g from C_g.
    const coupling = kit.svg("g", { class: "askr-hl-1", "data-askr-from": 3 }, root);
    kit.text(coupling, 200, TOP + 46, "→ *g*", { class: "rf-label rf-big rf-strong", "text-anchor": "middle" });

    return {};
  });
})();
