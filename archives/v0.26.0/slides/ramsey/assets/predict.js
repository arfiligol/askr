// "Predict, then reveal": the audience sets Δ_qd and τ, calls out P₁, and
// the reveal step shows the value and the fringe with a marker at τ.
//
// P₁ = ½(1 + cos Δ_qd τ) from the previous slide; with Δ_qd/2π in MHz and τ
// in µs, the number of turns Δ_qd τ/2π is their product.
(() => {
  const kit = window.FigureKit;
  const TAU_MAX = 2;
  const PLOT = { left: 92, right: 620, top: 196, bottom: 378 };
  const px = (tau) => kit.lerp(PLOT.left, PLOT.right, tau / TAU_MAX);
  const py = (p) => kit.lerp(PLOT.bottom, PLOT.top, p);
  const population = (turnsPerMicrosecond, tau) => 0.5 + 0.5 * Math.cos(kit.TURN * turnsPerMicrosecond * tau);

  const LABELS = {
    aria: {
      en: "A large question mark where the probability of reading 1 will appear, above an empty plot with a marker at the chosen wait. The reveal shows the value and the fringe.",
      "zh-TW": "讀到 1 的機率還是一個大問號，下方的圖只有所選等待時間的標記。揭曉後顯示數值與條紋。"
    },
    callOut: { en: "call it out, then reveal", "zh-TW": "先喊出答案，再揭曉" },
    tau: { en: "*τ* (µs)", "zh-TW": "*τ*（µs）" },
    phase: {
      en: (turns, degrees) => `Phase <span class="askr-hl-1"><i>Δ</i><sub>qd</sub></span><i>τ</i> = ${turns} turns (${degrees}°)`,
      "zh-TW": (turns, degrees) => `相位 <span class="askr-hl-1"><i>Δ</i><sub>qd</sub></span><i>τ</i> = ${turns} 圈（${degrees}°）`
    }
  };

  window.AskrMotion.define("predict", (host, ctx) => {
    const say = (key) => kit.say(ctx, LABELS[key]);
    const stage = host.closest(".rf-stage");
    const detuning = stage?.querySelector("#predict-detuning");
    const wait = stage?.querySelector("#predict-wait");
    const detuningOut = stage?.querySelector("#predict-detuning-value");
    const waitOut = stage?.querySelector("#predict-wait-value");
    const phaseText = stage?.querySelector("#predict-phase");
    const root = kit.canvas(host, 640, 440, say("aria"));

    const answer = kit.svg("g", {}, root);
    kit.svg("rect", { x: 92, y: 8, width: 528, height: 128, rx: 6, class: "rf-fill rf-surface" }, answer);
    kit.svg("rect", { x: 92, y: 8, width: 528, height: 128, rx: 6, class: "rf-stroke rf-line", "stroke-width": 1.5 }, answer);
    kit.text(answer, 130, 92, "*P*_1 =", { class: "rf-label rf-text", style: "font-size: 46px" });
    const value = kit.text(answer, 300, 96, "?", { class: "rf-label rf-accent rf-strong", style: "font-size: 64px" });
    const hint = kit.text(answer, 600, 124, say("callOut"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });

    const plot = kit.svg("g", {}, root);
    for (const p of [0, 0.5, 1]) {
      kit.line(plot, PLOT.left, py(p), PLOT.right, py(p), { class: "rf-stroke rf-line", "stroke-width": 1.2 });
      kit.text(plot, PLOT.left - 12, py(p) + 6, String(p), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    }
    for (const tau of [0, 0.5, 1, 1.5, 2]) kit.text(plot, px(tau), PLOT.bottom + 26, String(tau), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    kit.text(plot, PLOT.left - 12, PLOT.top - 16, "*P*_1", { class: "rf-label rf-text", "text-anchor": "end" });
    kit.text(plot, PLOT.right, PLOT.bottom + 54, say("tau"), { class: "rf-label rf-text", "text-anchor": "end" });
    const curve = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 2.4, "data-askr-from": 1 }, plot);
    const marker = kit.line(plot, 0, PLOT.top - 4, 0, PLOT.bottom, { class: "rf-stroke rf-text", "stroke-width": 1.8, "stroke-dasharray": "4 5" });
    const dot = kit.svg("circle", { r: 8, class: "rf-fill rf-accent", "data-askr-from": 1 }, plot);

    let step = 0;
    const render = () => {
      const turnsPerMicrosecond = Number(detuning?.value ?? 1);
      const tau = Number(wait?.value ?? 0.375);
      const p1 = population(turnsPerMicrosecond, tau);
      const turns = turnsPerMicrosecond * tau;
      if (detuningOut) detuningOut.textContent = `${turnsPerMicrosecond.toFixed(2)} MHz`;
      if (waitOut) waitOut.textContent = `${tau.toFixed(3)} µs`;
      if (phaseText) {
        const phase = LABELS.phase[ctx.locale] ?? LABELS.phase.en;
        phaseText.innerHTML = phase(turns.toFixed(3).replace(/0+$/, "").replace(/\.$/, ""), Math.round(360 * turns));
      }
      kit.write(value, step >= 1 ? p1.toFixed(2) : "?");
      kit.set(hint, { opacity: step >= 1 ? 0 : 1 });
      kit.set(curve, {
        d: kit.polyline(Array.from({ length: 241 }, (_, i) => {
          const t = (TAU_MAX * i) / 240;
          return [px(t), py(population(turnsPerMicrosecond, t))];
        }))
      });
      kit.set(marker, { x1: px(tau), x2: px(tau) });
      kit.set(dot, { cx: px(tau), cy: py(p1) });
    };

    for (const control of [detuning, wait]) {
      control?.addEventListener("input", render);
      if (control) kit.keepKeys(control, kit.SLIDER_KEYS);
    }
    render();
    return {
      step(next) {
        step = next;
        render();
      },
      redraw: render,
      still: render
    };
  });
})();
