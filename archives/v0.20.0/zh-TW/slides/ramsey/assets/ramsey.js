// "Phase becomes population": a Ramsey sequence on the Bloch sphere.
//
// Convention (SCQ Design, microwave-qubit-drive and rotating-frame): |0⟩ is
// the north pole, the frame turns at the drive, Δ_qd = ω_q − ω_d, and
// H_rot = −(ħ/2)[Δ_qd σ_z + Ω(cos φ_d σ_x + sin φ_d σ_y)] turns the Bloch
// vector by |𝛀|t about −𝛀. Both π/2 pulses have φ_d = 0 and turn about −x:
// (0,0,1) → (0,1,0). The wait turns about −z by Δ_qd τ, clockwise seen from
// above: (0,1,0) → (sin Δτ, cos Δτ, 0). The second pulse gives
// (sin Δτ, 0, −cos Δτ), so P₁ = (1 − z)/2 = ½(1 + cos Δ_qd τ).
//
// Step 0 plays one sequence on a loop; step 1 sweeps τ and builds the fringe
// point by point. The sweep is a time-lapse: the sphere speeds up, but it
// still turns through the full angle Δ_qd τ.
(() => {
  const kit = window.RamseyKit;
  const TAU_MAX = 2.0; // µs
  const SWEEP = Array.from({ length: 25 }, (_, i) => (i * TAU_MAX) / 24);
  const TAU_SINGLE = 0.375; // µs: Δτ = 135° at the default Δ_qd/2π = 1 MHz

  // Display seconds for each part of one sequence.
  const timing = (mode, phi) => mode === "sweep"
    ? { pulse: 0.14, free: kit.clamp((phi / kit.TURN) * 0.5, 0.12, 1.0), measure: 0.16, rest: 0.06 }
    : { pulse: 0.7, free: Math.max(1.2, (phi / kit.TURN) * 1.6), measure: 1.0, rest: 0.7 };
  const total = (t) => 2 * t.pulse + t.free + t.measure + t.rest;

  // Bloch vector at display time u in a sequence with phase phi = Δ_qd τ.
  const stateAt = (u, t, phi) => {
    if (u < t.pulse) return kit.evolve([0, 0, 1], [1, 0, 0], (u / t.pulse) * (Math.PI / 2));
    const b = kit.clamp((u - t.pulse) / t.free);
    const waited = kit.evolve([0, 1, 0], [0, 0, 1], b * phi);
    if (u < t.pulse + t.free) return waited;
    const c = kit.clamp((u - t.pulse - t.free) / t.pulse);
    return kit.evolve(waited, [1, 0, 0], c * (Math.PI / 2));
  };

  const SPHERE = { cx: 190, cy: 244, r: 116 };
  const PLOT = { left: 560, right: 1160, top: 122, bottom: 338 };
  const px = (tau) => kit.lerp(PLOT.left, PLOT.right, tau / TAU_MAX);
  const py = (p) => kit.lerp(PLOT.bottom, PLOT.top, p);
  const population = (tau, delta) => 0.5 + 0.5 * Math.cos(delta * tau);
  const SEQUENCE = { x0: 36, pulse: 44, baseline: 66 };
  const BAR = { top: 132, height: 220 };
  const gapWidth = (tau) => 30 + (480 * tau) / TAU_MAX;

  const LABELS = {
    aria: {
      en: "Ramsey sequence: a pulse timeline with a moving playhead; a Bloch sphere whose state goes to the equator, turns by the detuning times the wait and is tipped back; and a plot of the probability of reading 1 against the wait.",
      "zh-TW": "Ramsey 序列：有播放頭的脈衝時間軸；Bloch 球上的狀態先到赤道、轉過失諧乘等待時間的角度、再被轉回；以及讀到 1 的機率對等待時間的圖。"
    },
    wait: { en: "wait *τ*", "zh-TW": "等待 *τ*" },
    measure: { en: "measure", "zh-TW": "量測" },
    axis: { en: "−*x*", "zh-TW": "−*x*" },
    tau: { en: "*τ* (µs)", "zh-TW": "*τ*（µs）" },
    sweepStatus: { en: (i, n) => `sequence ${i} of ${n}`, "zh-TW": (i, n) => `第 ${i} / ${n} 組` },
    singleStatus: { en: (tau) => `one sequence, *τ* = ${tau} µs`, "zh-TW": (tau) => `單一序列，*τ* = ${tau} µs` },
    play: { en: "Play", "zh-TW": "播放" },
    pause: { en: "Pause", "zh-TW": "暫停" }
  };

  const drawSphere = (root, ctx) => {
    const { view, top } = kit.drawBloch(root, ctx, SPHERE);
    const axis = kit.svg("g", { class: "askr-hl-2", opacity: 0 }, top);
    const [ax0, ay0] = view.project([0.25, 0, 0]);
    const [ax1, ay1] = view.project([-1.3, 0, 0]);
    kit.svg("path", { d: `M${ax0.toFixed(1)} ${ay0.toFixed(1)} L${ax1.toFixed(1)} ${ay1.toFixed(1)} ${kit.head(ax1, ay1, Math.atan2(ay1 - ay0, ax1 - ax0), 10)}`, class: "rf-stroke", "stroke-width": 2.6 }, axis);
    kit.text(axis, ax1 + 8, ay1 - 6, kit.say(ctx, LABELS.axis), { class: "rf-label" });
    const angle = kit.svg("g", { class: "askr-hl-1" }, top);
    const arc = kit.svg("path", { class: "rf-stroke", "stroke-width": 2.2 }, angle);
    const arcLabel = kit.text(angle, 0, 0, "*Δ*_{*qd*}*τ*", { class: "rf-label", "text-anchor": "middle" });
    const trail = kit.svg("g", { class: "rf-accent" }, top);
    const segments = Array.from({ length: 36 }, () => kit.svg("path", { class: "rf-stroke", "stroke-width": 2.6 }, trail));
    const arrow = kit.blochArrow(top, view);

    const bar = kit.svg("g", {}, root);
    kit.text(bar, 382, BAR.top - 14, "*P*_1", { class: "rf-label rf-text", "text-anchor": "middle" });
    kit.svg("rect", { x: 372, y: BAR.top, width: 20, height: BAR.height, rx: 2, class: "rf-stroke rf-line", "stroke-width": 1.5 }, bar);
    const fill = kit.svg("rect", { x: 372, width: 20, rx: 2, class: "rf-fill rf-accent" }, bar);
    const value = kit.text(bar, 382, BAR.top + BAR.height + 26, "0.00", { class: "rf-label rf-text", "text-anchor": "middle" });
    return { view, axis, arc, arcLabel, segments, arrow, fill, value };
  };

  const drawSequence = (root, ctx) => {
    const group = kit.svg("g", {}, root);
    const { x0, pulse, baseline } = SEQUENCE;
    kit.line(group, x0 - 12, baseline, 830, baseline, { class: "rf-stroke rf-line", "stroke-width": 1.5 });
    const blocks = kit.svg("g", { class: "askr-hl-2" }, group);
    kit.svg("rect", { x: x0, y: baseline - 32, width: pulse, height: 32, rx: 2, class: "rf-fill", opacity: 0.9 }, blocks);
    const second = kit.svg("rect", { y: baseline - 32, width: pulse, height: 32, rx: 2, class: "rf-fill", opacity: 0.9 }, blocks);
    kit.text(blocks, x0 + pulse / 2, baseline - 42, "*π*/2", { class: "rf-label", "text-anchor": "middle" });
    const secondLabel = kit.text(blocks, 0, baseline - 42, "*π*/2", { class: "rf-label", "text-anchor": "middle" });
    const measure = kit.svg("rect", { y: baseline - 32, width: 104, height: 32, rx: 2, class: "rf-stroke rf-text", "stroke-width": 1.5 }, group);
    const measureLabel = kit.text(group, 0, baseline - 10, kit.say(ctx, LABELS.measure), { class: "rf-label rf-small rf-text", "text-anchor": "middle" });
    const wait = kit.svg("g", { class: "rf-text" }, group);
    const waitLine = kit.svg("path", { class: "rf-stroke", "stroke-width": 2 }, wait);
    const waitLabel = kit.text(wait, 0, baseline - 12, kit.say(ctx, LABELS.wait), { class: "rf-label", "text-anchor": "middle" });
    const playhead = kit.svg("g", { class: "rf-accent" }, group);
    kit.line(playhead, 0, 8, 0, baseline + 8, { "stroke-width": 2 });
    kit.svg("circle", { cx: 0, cy: baseline, r: 5, class: "rf-fill" }, playhead);
    const status = kit.text(group, 1160, baseline - 10, "", { class: "rf-label rf-muted", "text-anchor": "end" });
    return { second, measure, secondLabel, measureLabel, waitLine, waitLabel, playhead, status };
  };

  const drawPlot = (root, ctx) => {
    const group = kit.svg("g", {}, root);
    for (const p of [0, 0.5, 1]) {
      kit.line(group, PLOT.left, py(p), PLOT.right, py(p), { class: "rf-stroke rf-line", "stroke-width": 1.2 });
      kit.text(group, PLOT.left - 12, py(p) + 6, String(p), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    }
    for (const tau of [0, 0.5, 1, 1.5, 2]) {
      kit.text(group, px(tau), PLOT.bottom + 28, String(tau), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    }
    kit.text(group, PLOT.left - 12, PLOT.top - 20, "*P*_1", { class: "rf-label rf-text", "text-anchor": "end" });
    kit.text(group, PLOT.right, PLOT.bottom + 54, kit.say(ctx, LABELS.tau), { class: "rf-label rf-text", "text-anchor": "end" });
    const marker = kit.line(group, 0, PLOT.top - 6, 0, PLOT.bottom, { class: "rf-stroke rf-text", "stroke-width": 1.5, "stroke-dasharray": "3 5" });
    const curve = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 1.6, opacity: 0 }, group);
    const points = kit.svg("g", { class: "rf-accent" }, group);
    const dots = SWEEP.map(() => kit.svg("circle", { r: 5.5, class: "rf-fill", opacity: 0 }, points));
    const single = kit.svg("circle", { r: 7, class: "rf-fill rf-accent", opacity: 0 }, group);
    return { marker, curve, dots, single };
  };

  window.AskrMotion.define("ramsey", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const slider = stage?.querySelector("#ramsey-detuning");
    const output = stage?.querySelector("#ramsey-detuning-value");
    const play = stage?.querySelector("[data-rf-play]");
    const root = kit.canvas(host, 1184, 396, kit.say(ctx, LABELS.aria));
    const sequence = drawSequence(root, ctx);
    const sphere = drawSphere(root, ctx);
    const plot = drawPlot(root, ctx);

    let step = 0;
    let clock = 0; // display seconds since this step's animation began
    let last = null;
    let playing = true;
    const detuning = () => kit.TURN * Number(slider?.value ?? 1); // rad/µs from Δ_qd/2π in MHz

    // The sweep's schedule: display start time of each sequence.
    const schedule = () => {
      let start = 0;
      return SWEEP.map((tau) => {
        const t = timing("sweep", detuning() * tau);
        const entry = { tau, t, start };
        start += total(t);
        return entry;
      });
    };

    const frameState = () => {
      if (step >= 1) {
        const plan = schedule();
        const end = plan.at(-1).start + total(plan.at(-1).t);
        const time = ctx.still ? end : Math.min(clock, end - 1e-6);
        const index = plan.findLastIndex((entry) => entry.start <= time);
        const entry = plan[index];
        const u = time - entry.start;
        const measured = u >= 2 * entry.t.pulse + entry.t.free;
        return { tau: entry.tau, t: entry.t, u, completed: index + (measured ? 1 : 0), index, sweep: true, done: ctx.still || time >= end - 1e-3 };
      }
      const tau = TAU_SINGLE;
      const t = timing("single", detuning() * tau);
      const length = total(t);
      const u = ctx.still ? 2 * t.pulse + t.free + t.measure : clock % length;
      return { tau, t, u, completed: ctx.still || u >= 2 * t.pulse + t.free ? 1 : 0, sweep: false };
    };

    const render = () => {
      const delta = detuning();
      const state = frameState();
      const { tau, t, u } = state;
      const phi = delta * tau;

      // Pulse timeline.
      const gap = gapWidth(tau);
      const secondX = SEQUENCE.x0 + SEQUENCE.pulse + gap;
      const measureX = secondX + SEQUENCE.pulse + 16;
      kit.set(sequence.second, { x: secondX });
      kit.set(sequence.secondLabel, { x: secondX + SEQUENCE.pulse / 2 });
      kit.set(sequence.measure, { x: measureX });
      kit.set(sequence.measureLabel, { x: measureX + 52 });
      kit.set(sequence.waitLine, { d: `M${SEQUENCE.x0 + SEQUENCE.pulse + 3} ${SEQUENCE.baseline} H${secondX - 3}` });
      kit.set(sequence.waitLabel, { x: SEQUENCE.x0 + SEQUENCE.pulse + gap / 2 });
      const marks = [0, t.pulse, t.pulse + t.free, 2 * t.pulse + t.free, 2 * t.pulse + t.free + t.measure];
      const xs = [SEQUENCE.x0, SEQUENCE.x0 + SEQUENCE.pulse, secondX, secondX + SEQUENCE.pulse, measureX + 104];
      let head = xs.at(-1);
      for (let i = 0; i < 4; i += 1) {
        if (u < marks[i + 1]) {
          head = kit.lerp(xs[i], xs[i + 1], (u - marks[i]) / (marks[i + 1] - marks[i]));
          break;
        }
      }
      kit.set(sequence.playhead, { transform: `translate(${head.toFixed(1)} 0)` });
      const labels = LABELS[state.sweep ? "sweepStatus" : "singleStatus"];
      const status = labels[ctx.locale] ?? labels.en;
      kit.write(sequence.status, state.sweep ? status(Math.min(state.index + 1, SWEEP.length), SWEEP.length) : status(tau.toFixed(3)));

      // Bloch sphere: the −x axis during the pulses, the arrow, its trail and Δτ.
      const pulsing = u < t.pulse || (u >= t.pulse + t.free && u < 2 * t.pulse + t.free);
      kit.set(sphere.axis, { opacity: pulsing && !ctx.still ? 1 : 0 });
      const vector = stateAt(u, t, phi);
      sphere.arrow.to(vector);
      const span = ctx.still ? u : Math.min(u, state.sweep ? 0.5 : 1.1);
      sphere.segments.forEach((segment, i) => {
        const a = u - (span * i) / sphere.segments.length;
        const b = u - (span * (i + 1)) / sphere.segments.length;
        const [x1, y1] = sphere.view.project(stateAt(Math.max(a, 0), t, phi));
        const [x2, y2] = sphere.view.project(stateAt(Math.max(b, 0), t, phi));
        kit.set(segment, {
          d: `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`,
          opacity: (0.75 * (1 - i / sphere.segments.length)).toFixed(3)
        });
      });
      const swept = u <= t.pulse ? 0 : kit.clamp((u - t.pulse) / t.free) * phi;
      const shown = Math.min(swept, kit.TURN - 0.01);
      const arcPath = Array.from({ length: 33 }, (_, i) => sphere.view.project(kit.evolve([0, 0.34, 0], [0, 0, 1], (shown * i) / 32)));
      kit.set(sphere.arc, { d: kit.polyline(arcPath), opacity: swept > 0.02 ? 1 : 0 });
      const [lx, ly] = sphere.view.project(kit.evolve([0, 0.62, 0], [0, 0, 1], shown / 2));
      kit.set(sphere.arcLabel, { x: lx, y: ly + 6, opacity: swept > 0.25 ? 1 : 0 });
      const p1 = (1 - vector[2]) / 2;
      kit.set(sphere.fill, { y: BAR.top + BAR.height * (1 - p1), height: BAR.height * p1 });
      kit.write(sphere.value, p1.toFixed(2));

      // P₁(τ) plot.
      kit.set(plot.marker, { x1: px(tau), x2: px(tau) });
      plot.dots.forEach((point, i) => {
        const visible = step >= 1 && i < state.completed;
        kit.set(point, { cx: px(SWEEP[i]), cy: py(population(SWEEP[i], delta)), opacity: visible ? 1 : 0 });
      });
      kit.set(plot.single, { cx: px(TAU_SINGLE), cy: py(population(TAU_SINGLE, delta)), opacity: step === 0 && state.completed ? 1 : 0 });
      kit.set(plot.curve, {
        d: kit.polyline(Array.from({ length: 241 }, (_, i) => {
          const tauI = (TAU_MAX * i) / 240;
          return [px(tauI), py(population(tauI, delta))];
        })),
        opacity: step >= 1 && state.done ? 0.5 : 0
      });
      host.dataset.completed = String(state.completed);
    };

    const advance = (seconds) => {
      const dt = last === null ? 0 : seconds - last;
      last = seconds;
      if (playing) clock += dt;
      render();
    };

    const setPlaying = (value) => {
      playing = value;
      if (play) {
        play.textContent = kit.say(ctx, value ? LABELS.pause : LABELS.play);
        play.setAttribute("aria-pressed", String(!value));
      }
    };

    slider?.addEventListener("input", () => {
      if (output) output.textContent = `${Number(slider.value).toFixed(1)} MHz`;
      if (step >= 1 && !ctx.still) clock = 0;
      render();
    });
    if (slider) kit.keepKeys(slider, kit.SLIDER_KEYS);
    play?.addEventListener("click", () => {
      if (!playing && step >= 1 && frameState().done) clock = 0;
      setPlaying(!playing);
    });
    if (play) kit.keepKeys(play, [" ", "Enter"]);

    render();
    return {
      start() {
        clock = 0;
        last = null;
        if (play) play.hidden = false;
        setPlaying(true);
        ctx.frame(advance);
      },
      step(next) {
        if (next !== step) clock = 0;
        step = next;
        render();
      },
      stop() {
        step = 0;
        clock = 0;
      },
      redraw: render,
      still() {
        if (play) play.hidden = true; // nothing plays in a still view; the slider still works
        render();
      }
    };
  });
})();
