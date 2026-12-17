// "Pulses are rotations": a pulse envelope, the Bloch sphere and P₁ move
// together.
//
// Square pulses of Rabi rate Ω. Resonant pulses with φ_d = 0 turn the state
// about −x by Θ = Ωt, so from |0⟩: z = cos Θ and P₁ = sin²(Θ/2). Step 0 is a
// π/2 pulse, step 1 a π pulse. Step 2 detunes the drive by Δ_qd = Ω: the
// state turns about −𝛀 with 𝛀 = (Ω, 0, Δ_qd) at √2 Ω, and P₁ peaks at
// Ω²/(Ω² + Δ_qd²) = ½ (SCQ Design, microwave-qubit-drive). Click the figure to
// replay the step.
(() => {
  const kit = window.RamseyKit;
  const STEPS = [
    { theta: Math.PI / 2, detuning: 0, seconds: 1.6 },
    { theta: Math.PI, detuning: 0, seconds: 2.4 },
    { theta: (2 * Math.PI) / Math.SQRT2, detuning: 1, seconds: 3.6 } // one full turn about −𝛀
  ];
  const THETA_MAX = 2 * Math.PI;

  const PULSE = { left: 40, right: 330, baseline: 262, height: 120 };
  const pulseX = (theta) => PULSE.left + ((PULSE.right - PULSE.left) * theta) / THETA_MAX;
  const PLOT = { left: 858, right: 1160, top: 70, bottom: 262 };
  const plotX = (theta) => kit.lerp(PLOT.left, PLOT.right, theta / THETA_MAX);
  const plotY = (p) => kit.lerp(PLOT.bottom, PLOT.top, p);
  const population = (theta, detuning) => {
    const rate = Math.sqrt(1 + detuning * detuning);
    return (1 / (rate * rate)) * Math.sin((rate * theta) / 2) ** 2;
  };
  const stateAt = (theta, detuning) => kit.evolve([0, 0, 1], [1, 0, detuning], theta);

  const LABELS = {
    aria: {
      en: "Three panels move together: a square pulse whose shaded area is the rotation angle, a Bloch sphere where the state turns about the minus x axis, and the probability of reading 1 against the angle. A detuned pulse tilts the axis and never reaches the south pole.",
      "zh-TW": "三個面板同步：方形脈衝的陰影面積是轉動角、Bloch 球上狀態繞 −x 軸轉、讀到 1 的機率對轉動角。失諧的脈衝讓轉軸傾斜，到不了南極。"
    },
    detunedPulse: { en: "pulse, *Δ*_{*qd*} = *Ω*", "zh-TW": "失諧脈衝，*Δ*_{*qd*} = *Ω*" },
    halfPi: { en: "*π*/2 pulse", "zh-TW": "*π*/2 脈衝" },
    pi: { en: "*π* pulse", "zh-TW": "*π* 脈衝" },
    time: { en: "time *t*", "zh-TW": "時間 *t*" },
    axisX: { en: "axis −*x*", "zh-TW": "轉軸 −*x*" },
    axisTilt: { en: "axis −~Ω~", "zh-TW": "轉軸 −~Ω~" },
    angle: { en: "*Θ* = *Ωt*", "zh-TW": "*Θ* = *Ωt*" },
    resonant: { en: "resonant", "zh-TW": "共振" },
    detuned: { en: "*Δ*_{*qd*} = *Ω*", "zh-TW": "*Δ*_{*qd*} = *Ω*" },
    replay: { en: "Click to replay", "zh-TW": "點一下重播" }
  };

  window.AskrMotion.define("pulses", (host, ctx) => {
    const say = (key) => kit.say(ctx, LABELS[key]);
    const root = kit.canvas(host, 1184, 330, say("aria"));
    kit.set(root, { style: "cursor: pointer" });
    kit.svg("title", {}, root).textContent = say("replay");

    // Pulse panel.
    const pulse = kit.svg("g", {}, root);
    kit.svg("path", { d: `M${PULSE.left - 10} ${PULSE.baseline} H${PULSE.right + 14} ${kit.head(PULSE.right + 16, PULSE.baseline, 0, 8)}`, class: "rf-stroke rf-muted", "stroke-width": 1.5 }, pulse);
    kit.svg("path", { d: `M${PULSE.left} ${PULSE.baseline} V${PULSE.baseline - PULSE.height - 34} ${kit.head(PULSE.left, PULSE.baseline - PULSE.height - 36, -Math.PI / 2, 8)}`, class: "rf-stroke rf-muted", "stroke-width": 1.5 }, pulse);
    kit.text(pulse, PULSE.left + 10, PULSE.baseline - PULSE.height - 26, "*Ω*(*t*)", { class: "rf-label askr-hl-2" });
    kit.text(pulse, PULSE.right + 14, PULSE.baseline + 30, say("time"), { class: "rf-label rf-muted", "text-anchor": "end" });
    const outline = kit.svg("path", { class: "rf-stroke askr-hl-2", "stroke-width": 2.4 }, pulse);
    const area = kit.svg("rect", { y: PULSE.baseline - PULSE.height, height: PULSE.height, class: "rf-fill askr-hl-2", opacity: 0.28 }, pulse);
    const areaLabel = kit.text(pulse, 0, PULSE.baseline - PULSE.height / 2 + 8, "", { class: "rf-label rf-big askr-hl-2", "text-anchor": "middle" });
    const head = kit.line(pulse, 0, PULSE.baseline + 6, 0, PULSE.baseline - PULSE.height - 12, { class: "rf-stroke rf-accent", "stroke-width": 2 });
    const tag = kit.text(pulse, PULSE.left, 30, "", { class: "rf-label rf-text rf-strong" });

    // Sphere panel.
    const { view, top } = kit.drawBloch(root, ctx, { cx: 590, cy: 178, r: 132 });
    const axis = kit.svg("g", { class: "rf-text" }, top);
    const axisLine = kit.svg("path", { class: "rf-stroke", "stroke-width": 2.4 }, axis);
    const axisLabel = kit.text(axis, 0, 0, "", { class: "rf-label" });
    const path = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 3, opacity: 0.55 }, top);
    const arrow = kit.blochArrow(top, view);

    // P₁ panel.
    const plot = kit.svg("g", {}, root);
    for (const p of [0, 0.5, 1]) {
      kit.line(plot, PLOT.left, plotY(p), PLOT.right, plotY(p), { class: "rf-stroke rf-line", "stroke-width": 1.2 });
      kit.text(plot, PLOT.left - 10, plotY(p) + 6, String(p), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    }
    [["0", 0], ["π", Math.PI], ["2π", 2 * Math.PI]].forEach(([label, theta]) =>
      kit.text(plot, plotX(theta), PLOT.bottom + 26, label, { class: "rf-label rf-small rf-muted", "text-anchor": "middle" }));
    kit.text(plot, PLOT.left - 10, PLOT.top - 22, "*P*_1", { class: "rf-label rf-text", "text-anchor": "end" });
    kit.text(plot, PLOT.right, PLOT.bottom + 54, say("angle"), { class: "rf-label askr-hl-2", "text-anchor": "end" });
    const curve = (detuning) => kit.polyline(Array.from({ length: 121 }, (_, i) => {
      const theta = (THETA_MAX * i) / 120;
      return [plotX(theta), plotY(population(theta, detuning))];
    }));
    const resonant = kit.svg("path", { d: curve(0), class: "rf-stroke rf-text", "stroke-width": 2 }, plot);
    const detunedCurve = kit.svg("path", { d: curve(1), class: "rf-stroke rf-accent", "stroke-width": 2.4, "data-askr-from": 2 }, plot);
    const resonantLabel = kit.text(plot, plotX(Math.PI) + 8, plotY(1) - 10, say("resonant"), { class: "rf-label rf-small rf-text" });
    kit.text(plot, plotX(1.5 * Math.PI) + 6, plotY(0.5) - 12, say("detuned"), { class: "rf-label rf-small rf-accent", "data-askr-from": 2 });
    const guide = kit.line(plot, 0, PLOT.top, 0, PLOT.bottom, { class: "rf-stroke rf-accent", "stroke-width": 1.4, "stroke-dasharray": "3 5" });
    const marker = kit.svg("circle", { r: 7, class: "rf-fill rf-accent" }, plot);

    let replayed = 0; // seconds into the step when the figure was last clicked
    let lastSeconds = 0;
    let lastStep = 0;
    const figure = kit.timed(ctx, (step, seconds) => {
      lastStep = step;
      lastSeconds = seconds;
      const { theta: end, detuning, seconds: length } = STEPS[Math.min(step, 2)];
      const shown = Number.isFinite(seconds) ? Math.max(0, seconds - replayed) : Infinity;
      const theta = end * kit.easeInOut(shown / length);

      kit.set(outline, { d: `M${PULSE.left} ${PULSE.baseline} V${PULSE.baseline - PULSE.height} H${pulseX(end)} V${PULSE.baseline}` });
      kit.set(area, { x: PULSE.left, width: pulseX(theta) - PULSE.left });
      kit.set(head, { x1: pulseX(theta), x2: pulseX(theta) });
      const angleText = step === 0 ? "*π*/2" : step === 1 ? "*π*" : "";
      kit.write(areaLabel, angleText ? `*Θ* = ${angleText}` : "");
      kit.set(areaLabel, { x: (PULSE.left + pulseX(end)) / 2 + (step === 0 ? 30 : 0), opacity: theta >= end - 1e-6 ? 1 : 0.35 });
      kit.write(tag, step === 0 ? say("halfPi") : step === 1 ? say("pi") : say("detunedPulse"));

      const axisVector = kit.unit([1, 0, detuning]);
      const [ax0, ay0] = view.project(kit.scale(axisVector, 1.18));
      const [ax1, ay1] = view.project(kit.scale(axisVector, -1.32));
      kit.set(axisLine, { d: `M${ax0.toFixed(1)} ${ay0.toFixed(1)} L${ax1.toFixed(1)} ${ay1.toFixed(1)} ${kit.head(ax1, ay1, Math.atan2(ay1 - ay0, ax1 - ax0), 10)}` });
      kit.write(axisLabel, say(detuning ? "axisTilt" : "axisX"));
      kit.set(axisLabel, { x: ax1 + 10, y: ay1 - 8 });

      const state = stateAt(theta, detuning);
      arrow.to(state);
      const points = Array.from({ length: 61 }, (_, i) => stateAt((theta * i) / 60, detuning));
      kit.set(path, { d: theta > 0.01 ? kit.blochCurve(view, points, true) : "" });

      kit.set(resonant, { opacity: detuning ? 0.35 : 1, "stroke-dasharray": detuning ? "5 6" : null });
      kit.set(resonantLabel, { opacity: detuning ? 0.5 : 1 });
      kit.set(detunedCurve, { opacity: detuning ? 1 : 0 });
      kit.set(guide, { x1: plotX(theta), x2: plotX(theta) });
      kit.set(marker, { cx: plotX(theta), cy: plotY(population(theta, detuning)) });
    }, { onStep: () => { replayed = 0; } });

    // `timed` restarts its clock on start and stop, so the replay offset must restart with it.
    const { start, stop } = figure;
    figure.start = () => { replayed = 0; lastSeconds = 0; start(); };
    figure.stop = () => { replayed = 0; lastSeconds = 0; stop(); };

    root.addEventListener("click", () => {
      if (ctx.still || !Number.isFinite(lastSeconds)) return;
      replayed = lastSeconds;
      figure.step(lastStep);
    });
    return figure;
  });
})();
