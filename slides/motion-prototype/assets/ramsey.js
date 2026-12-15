// "Phase becomes population": a Ramsey sequence on the Bloch sphere.
//
// Convention (SCQ Design, microwave-qubit-drive): |0⟩ is the north pole, the
// frame rotates at the drive, Δ = ω_q − ω_d, and both π/2 pulses turn about x
// with drive phase 0. The first pulse takes (0,0,1) to (0,1,0); free
// evolution turns it to (sin Δτ, cos Δτ, 0); the second pulse gives
// (sin Δτ, 0, −cos Δτ), so P₁ = (1 − z)/2 = (1 + cos Δτ)/2. Dephasing (step 2)
// shrinks the equatorial part by e^(−τ/T₂*), with an illustrative T₂* = 1 µs.
(() => {
  const kit = window.AskrFigureKit;
  const T2 = 1.0; // µs, illustrative
  const TAU_MAX = 2.0; // µs
  const SWEEP = Array.from({ length: 25 }, (_, i) => (i * TAU_MAX) / 24);
  const TAU_SINGLE = 0.375; // µs: Δτ = 135° at the default Δ/2π = 1 MHz
  const TURN = 2 * Math.PI;

  // Display seconds for each part of one sequence. The sweep is a time-lapse.
  const timing = (mode, phi) => mode === "sweep"
    ? { pulse: 0.14, free: kit.clamp((phi / TURN) * 0.5, 0.12, 1.0), measure: 0.16, rest: 0.06 }
    : { pulse: 0.7, free: Math.max(1.2, (phi / TURN) * 1.6), measure: 1.0, rest: 0.7 };
  const total = (t) => 2 * t.pulse + t.free + t.measure + t.rest;

  // Bloch vector at display time u in a sequence.
  const stateAt = (u, t, phi, decay) => {
    if (u < t.pulse) {
      const a = (u / t.pulse) * (Math.PI / 2);
      return [0, Math.sin(a), Math.cos(a)];
    }
    const b = kit.clamp((u - t.pulse) / t.free);
    const length = Math.exp(-decay * b);
    const angle = b * phi;
    if (u < t.pulse + t.free) return [length * Math.sin(angle), length * Math.cos(angle), 0];
    const c = kit.clamp((u - t.pulse - t.free) / t.pulse) * (Math.PI / 2);
    return [length * Math.sin(phi), length * Math.cos(phi) * Math.cos(c), -length * Math.cos(phi) * Math.sin(c)];
  };

  // Fixed oblique view: x toward the viewer and left, y to the right, z up.
  const SPHERE = { cx: 190, cy: 262, r: 118 };
  const AZIMUTH = (22 * Math.PI) / 180;
  const ELEVATION = (16 * Math.PI) / 180;
  const RIGHT = [-Math.sin(AZIMUTH), Math.cos(AZIMUTH), 0];
  const UP = [-Math.sin(ELEVATION) * Math.cos(AZIMUTH), -Math.sin(ELEVATION) * Math.sin(AZIMUTH), Math.cos(ELEVATION)];
  const VIEW = [Math.cos(ELEVATION) * Math.cos(AZIMUTH), Math.cos(ELEVATION) * Math.sin(AZIMUTH), Math.sin(ELEVATION)];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const project = (v) => [SPHERE.cx + SPHERE.r * dot(v, RIGHT), SPHERE.cy - SPHERE.r * dot(v, UP), dot(v, VIEW)];

  const PLOT = { left: 548, right: 1160, top: 128, bottom: 360 };
  const px = (tau) => kit.lerp(PLOT.left, PLOT.right, tau / TAU_MAX);
  const py = (p) => kit.lerp(PLOT.bottom, PLOT.top, p);
  const population = (tau, delta, decay) => 0.5 + 0.5 * kit.lerp(1, Math.exp(-tau / T2), decay) * Math.cos(delta * tau);

  const SEQUENCE = { x0: 36, pulse: 40, baseline: 64 };
  const gapWidth = (tau) => 30 + (480 * tau) / TAU_MAX;

  const drawSphere = (root) => {
    const group = kit.svg("g", {}, root);
    kit.svg("circle", { cx: SPHERE.cx, cy: SPHERE.cy, r: SPHERE.r, class: "mf-fill mf-surface", opacity: 0.55 }, group);
    kit.svg("circle", { cx: SPHERE.cx, cy: SPHERE.cy, r: SPHERE.r, class: "mf-stroke mf-line", "stroke-width": 1.5 }, group);
    const curve = (point, front) => {
      const parts = [];
      for (let i = 0; i <= 96; i += 1) {
        const v = point((TURN * i) / 96);
        const [sx, sy, depth] = project(v);
        parts.push({ sx, sy, front: depth >= 0 });
      }
      return parts.map((p, i) => (i && parts[i - 1].front === front && p.front === front ? `L${p.sx.toFixed(1)} ${p.sy.toFixed(1)}` : `M${p.sx.toFixed(1)} ${p.sy.toFixed(1)}`)).join(" ");
    };
    for (const point of [(t) => [Math.cos(t), Math.sin(t), 0], (t) => [Math.cos(t), 0, Math.sin(t)]]) {
      kit.svg("path", { d: curve(point, true), class: "mf-stroke mf-muted", "stroke-width": 1.5 }, group);
      kit.svg("path", { d: curve(point, false), class: "mf-stroke mf-muted", "stroke-width": 1.2, "stroke-dasharray": "3 5", opacity: 0.7 }, group);
    }
    const axis = (v, label, dx, dy) => {
      const [x1, y1] = project([0, 0, 0]);
      const [x2, y2] = project(v);
      kit.svg("line", { x1, y1, x2: x2.toFixed(1), y2: y2.toFixed(1), class: "mf-stroke mf-muted", "stroke-width": 1.5 }, group);
      if (label) kit.text(group, (x2 + dx).toFixed(1), (y2 + dy).toFixed(1), label, { class: "mf-label mf-muted", "text-anchor": "middle" });
    };
    axis([1.18, 0, 0], "*x*", -8, 20);
    axis([0, 1.22, 0], "*y*", 14, 6);
    axis([0, 0, 1], null);
    const [, northY] = project([0, 0, 1]);
    const [, southY] = project([0, 0, -1]);
    kit.svg("line", { x1: SPHERE.cx, y1: SPHERE.cy, x2: SPHERE.cx, y2: southY, class: "mf-stroke mf-muted", "stroke-width": 1.2, "stroke-dasharray": "3 5" }, group);
    kit.text(group, SPHERE.cx, northY - 14, "|0⟩", { class: "mf-label mf-text", "text-anchor": "middle" });
    kit.text(group, SPHERE.cx, southY + 30, "|1⟩", { class: "mf-label mf-text", "text-anchor": "middle" });

    const angle = kit.svg("g", { class: "askr-hl-1" }, group);
    const arc = kit.svg("path", { class: "mf-stroke", "stroke-width": 2 }, angle);
    const arcLabel = kit.text(angle, 0, 0, "*Δτ*", { class: "mf-label", "text-anchor": "middle" });
    const trail = kit.svg("g", { class: "mf-accent" }, group);
    const segments = Array.from({ length: 36 }, () => kit.svg("path", { class: "mf-stroke", "stroke-width": 2.5 }, trail));
    const arrow = kit.svg("g", { class: "mf-accent" }, group);
    const shaft = kit.svg("line", { x1: SPHERE.cx, y1: SPHERE.cy, class: "mf-stroke", "stroke-width": 3 }, arrow);
    const tip = kit.svg("circle", { r: 6.5, class: "mf-fill" }, arrow);

    const bar = kit.svg("g", {}, root);
    kit.text(bar, 372, 126, "*P*_1", { class: "mf-label mf-text", "text-anchor": "middle" });
    kit.svg("rect", { x: 362, y: 142, width: 20, height: 240, rx: 2, class: "mf-stroke mf-line", "stroke-width": 1.5 }, bar);
    const fill = kit.svg("rect", { x: 362, width: 20, rx: 2, class: "mf-fill mf-accent" }, bar);
    const value = kit.text(bar, 372, 406, "0.00", { class: "mf-label mf-text", "text-anchor": "middle" });
    return { arc, arcLabel, segments, arrow, shaft, tip, fill, value };
  };

  const drawSequence = (root) => {
    const group = kit.svg("g", {}, root);
    const { x0, pulse, baseline } = SEQUENCE;
    kit.svg("line", { x1: x0 - 12, y1: baseline, x2: 820, y2: baseline, class: "mf-stroke mf-line", "stroke-width": 1.5 }, group);
    const blocks = kit.svg("g", { class: "mf-text" }, group);
    const first = kit.svg("rect", { x: x0, y: baseline - 30, width: pulse, height: 30, rx: 2, class: "mf-fill", opacity: 0.85 }, blocks);
    const second = kit.svg("rect", { y: baseline - 30, width: pulse, height: 30, rx: 2, class: "mf-fill", opacity: 0.85 }, blocks);
    const measure = kit.svg("rect", { y: baseline - 30, width: 96, height: 30, rx: 2, class: "mf-stroke", "stroke-width": 1.5 }, blocks);
    kit.text(group, x0 + pulse / 2, baseline - 40, "*π*/2", { class: "mf-label mf-text", "text-anchor": "middle" });
    const secondLabel = kit.text(group, 0, baseline - 40, "*π*/2", { class: "mf-label mf-text", "text-anchor": "middle" });
    const measureLabel = kit.text(group, 0, baseline - 9, "measure", { class: "mf-label mf-small mf-text", "text-anchor": "middle" });
    const wait = kit.svg("g", { class: "askr-hl-2" }, group);
    const waitLine = kit.svg("path", { class: "mf-stroke", "stroke-width": 2 }, wait);
    const waitLabel = kit.text(wait, 0, baseline - 12, "wait *τ*", { class: "mf-label", "text-anchor": "middle" });
    const playhead = kit.svg("g", { class: "mf-accent" }, group);
    kit.svg("line", { x1: 0, y1: 8, x2: 0, y2: baseline + 8, class: "mf-stroke", "stroke-width": 2 }, playhead);
    kit.svg("circle", { cx: 0, cy: baseline, r: 5, class: "mf-fill" }, playhead);
    const status = kit.text(group, 1160, baseline - 9, "", { class: "mf-label mf-muted", "text-anchor": "end" });
    return { second, measure, secondLabel, measureLabel, waitLine, waitLabel, playhead, status };
  };

  const drawPlot = (root) => {
    const group = kit.svg("g", {}, root);
    const grid = kit.svg("g", { class: "mf-line" }, group);
    for (const p of [0, 0.5, 1]) {
      kit.svg("line", { x1: PLOT.left, y1: py(p), x2: PLOT.right, y2: py(p), class: "mf-stroke", "stroke-width": 1.2 }, grid);
      kit.text(group, PLOT.left - 12, py(p) + 6, String(p), { class: "mf-label mf-small mf-muted", "text-anchor": "end" });
    }
    for (const tau of [0, 0.5, 1, 1.5, 2]) {
      kit.text(group, px(tau), PLOT.bottom + 28, String(tau), { class: "mf-label mf-small mf-muted", "text-anchor": "middle" });
    }
    kit.text(group, PLOT.left - 12, PLOT.top - 20, "*P*_1", { class: "mf-label mf-text", "text-anchor": "end" });
    const axisTitle = kit.text(group, PLOT.right, PLOT.bottom + 52, "*τ* (µs)", { class: "mf-label askr-hl-2", "text-anchor": "end" });
    axisTitle.setAttribute("font-size", "19px");
    const marker = kit.svg("line", { y1: PLOT.top - 6, y2: PLOT.bottom, class: "mf-stroke askr-hl-2", "stroke-width": 1.5, "stroke-dasharray": "3 5" }, group);
    const decay = kit.svg("g", { class: "askr-hl-3", "data-askr-from": 2 }, group);
    const upper = kit.svg("path", { class: "mf-stroke", "stroke-width": 1.8, "stroke-dasharray": "7 6" }, decay);
    const lower = kit.svg("path", { class: "mf-stroke", "stroke-width": 1.8, "stroke-dasharray": "7 6" }, decay);
    kit.text(decay, PLOT.right, PLOT.top - 20, "envelope, *T*_2^* = 1 µs", { class: "mf-label", "text-anchor": "end" });
    const curve = kit.svg("path", { class: "mf-stroke mf-accent", "stroke-width": 1.5, opacity: 0.55, "data-askr-from": 2 }, group);
    const points = kit.svg("g", { class: "mf-accent" }, group);
    const dots = SWEEP.map(() => kit.svg("circle", { r: 5.5, class: "mf-fill", opacity: 0 }, points));
    const single = kit.svg("circle", { r: 6.5, class: "mf-fill mf-accent", opacity: 0 }, group);
    return { marker, upper, lower, curve, dots, single };
  };

  window.AskrMotion.define("ramsey", (host, ctx) => {
    const stage = host.closest(".mf-stage");
    const slider = stage?.querySelector("#ramsey-detuning");
    const output = stage?.querySelector("#ramsey-detuning-value");
    const play = stage?.querySelector("[data-motion-play]");
    const root = kit.canvas(host, 1184, 414,
      "Ramsey sequence: a pulse timeline with a moving playhead, a Bloch sphere whose state arrow goes to the equator, precesses by the detuning times the wait and is mapped back, and a plot of the excited-state probability against the wait time.");
    const sequence = drawSequence(root);
    const sphere = drawSphere(root);
    const plot = drawPlot(root);

    let step = 0;
    let clock = 0; // display seconds since this step's animation began
    let last = null;
    let playing = true;
    let decayShown = 0;
    let decayStart = 0;
    const detuning = () => TURN * Number(slider?.value ?? 1); // rad/µs from Δ/2π in MHz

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
      if (step === 1) {
        const plan = schedule();
        const end = plan.at(-1).start + total(plan.at(-1).t);
        const time = ctx.still ? end : Math.min(clock, end - 1e-6);
        const index = plan.findLastIndex((entry) => entry.start <= time);
        const entry = plan[index];
        const u = time - entry.start;
        const measured = u >= 2 * entry.t.pulse + entry.t.free;
        return { tau: entry.tau, t: entry.t, u, completed: index + (measured ? 1 : 0), index, sweep: true, done: time >= end - 1e-3 };
      }
      const tau = TAU_SINGLE;
      const t = timing("single", detuning() * tau);
      const length = total(t);
      const u = ctx.still ? 2 * t.pulse + t.free + t.measure : clock % length;
      return { tau, t, u, completed: clock >= 2 * t.pulse + t.free || ctx.still ? 1 : 0, sweep: false };
    };

    const render = () => {
      const delta = detuning();
      const state = frameState();
      const { tau, t, u } = state;
      const phi = delta * tau;
      const decayRate = step === 2 ? tau / T2 : 0;

      // Pulse timeline.
      const gap = gapWidth(tau);
      const secondX = SEQUENCE.x0 + SEQUENCE.pulse + gap;
      const measureX = secondX + SEQUENCE.pulse + 16;
      kit.set(sequence.second, { x: secondX });
      kit.set(sequence.secondLabel, { x: secondX + SEQUENCE.pulse / 2 });
      kit.set(sequence.measure, { x: measureX });
      kit.set(sequence.measureLabel, { x: measureX + 48 });
      kit.set(sequence.waitLine, { d: `M${SEQUENCE.x0 + SEQUENCE.pulse + 3} ${SEQUENCE.baseline} H${secondX - 3}` });
      kit.set(sequence.waitLabel, { x: SEQUENCE.x0 + SEQUENCE.pulse + gap / 2 });
      const marks = [0, t.pulse, t.pulse + t.free, 2 * t.pulse + t.free, 2 * t.pulse + t.free + t.measure];
      const xs = [SEQUENCE.x0, SEQUENCE.x0 + SEQUENCE.pulse, secondX, secondX + SEQUENCE.pulse, measureX + 96];
      let head = xs.at(-1);
      for (let i = 0; i < 4; i += 1) {
        if (u < marks[i + 1]) {
          head = kit.lerp(xs[i], xs[i + 1], (u - marks[i]) / (marks[i + 1] - marks[i]));
          break;
        }
      }
      kit.set(sequence.playhead, { transform: `translate(${head.toFixed(1)} 0)` });
      kit.write(sequence.status, state.sweep
        ? `sequence ${Math.min(state.index + 1, SWEEP.length)} of ${SWEEP.length}`
        : `one sequence, *τ* = ${tau.toFixed(3)} µs`);

      // Bloch sphere: arrow, trail and the precession angle.
      const vector = stateAt(u, t, phi, decayRate);
      const [sx, sy, depth] = project(vector);
      kit.set(sphere.shaft, { x2: sx.toFixed(1), y2: sy.toFixed(1) });
      kit.set(sphere.tip, { cx: sx.toFixed(1), cy: sy.toFixed(1) });
      kit.set(sphere.arrow, { opacity: depth < 0 ? 0.6 : 1 });
      const span = ctx.still ? u : Math.min(u, state.sweep ? 0.5 : 1.1);
      sphere.segments.forEach((segment, i) => {
        const a = u - (span * i) / sphere.segments.length;
        const b = u - (span * (i + 1)) / sphere.segments.length;
        const [x1, y1] = project(stateAt(Math.max(a, 0), t, phi, decayRate));
        const [x2, y2] = project(stateAt(Math.max(b, 0), t, phi, decayRate));
        kit.set(segment, {
          d: `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`,
          opacity: ((ctx.still ? 0.7 : 0.75) * (1 - i / sphere.segments.length)).toFixed(3)
        });
      });
      const swept = u <= t.pulse ? 0 : kit.clamp((u - t.pulse) / t.free) * phi;
      const shown = Math.min(swept, TURN - 0.01);
      const arcPoint = (a) => project([0.34 * Math.sin(a), 0.34 * Math.cos(a), 0]);
      const arcPath = [];
      for (let i = 0; i <= 32; i += 1) {
        const [ax, ay] = arcPoint((shown * i) / 32);
        arcPath.push(`${i ? "L" : "M"}${ax.toFixed(1)} ${ay.toFixed(1)}`);
      }
      kit.set(sphere.arc, { d: arcPath.join(" "), opacity: swept > 0.02 ? 1 : 0 });
      const [lx, ly] = project([0.62 * Math.sin(shown / 2), 0.62 * Math.cos(shown / 2), 0]);
      kit.set(sphere.arcLabel, { x: lx.toFixed(1), y: (ly + 6).toFixed(1), opacity: swept > 0.25 ? 1 : 0 });
      const p1 = (1 - vector[2]) / 2;
      kit.set(sphere.fill, { y: (382 - 240 * p1).toFixed(1), height: (240 * p1).toFixed(1) });
      kit.write(sphere.value, p1.toFixed(2));

      // P₁(τ) plot.
      const decayMix = step === 2 ? decayShown : 0;
      kit.set(plot.marker, { x1: px(tau), x2: px(tau), opacity: step === 2 ? 0 : 1 });
      plot.dots.forEach((point, i) => {
        const visible = step === 2 || (step === 1 && i < state.completed);
        kit.set(point, { cx: px(SWEEP[i]).toFixed(1), cy: py(population(SWEEP[i], delta, decayMix)).toFixed(1), opacity: visible ? 1 : 0 });
      });
      kit.set(plot.single, {
        cx: px(TAU_SINGLE),
        cy: py(population(TAU_SINGLE, delta, 0)).toFixed(1),
        opacity: step === 0 && state.completed ? 1 : 0
      });
      const envelope = (sign) => Array.from({ length: 61 }, (_, i) => {
        const tauI = (TAU_MAX * i) / 60;
        return `${i ? "L" : "M"}${px(tauI).toFixed(1)} ${py(0.5 + sign * 0.5 * Math.exp(-tauI / T2)).toFixed(1)}`;
      }).join(" ");
      kit.set(plot.upper, { d: envelope(1) });
      kit.set(plot.lower, { d: envelope(-1) });
      kit.set(plot.curve, {
        d: Array.from({ length: 241 }, (_, i) => {
          const tauI = (TAU_MAX * i) / 240;
          return `${i ? "L" : "M"}${px(tauI).toFixed(1)} ${py(population(tauI, delta, 1)).toFixed(1)}`;
        }).join(" ")
      });
      host.dataset.completed = String(state.completed);
    };

    const advance = (seconds) => {
      const dt = last === null ? 0 : seconds - last;
      last = seconds;
      if (playing) clock += dt;
      if (step === 2 && decayShown < 1) {
        const length = kit.duration("--askr-motion-base") || 0.0001;
        decayShown = kit.easeOut((clock - decayStart) / length);
      }
      render();
    };

    const setPlaying = (value) => {
      playing = value;
      if (play) {
        play.textContent = value ? "Pause" : "Play";
        play.setAttribute("aria-pressed", String(!value));
      }
    };

    slider?.addEventListener("input", () => {
      if (output) output.textContent = `${Number(slider.value).toFixed(1)} MHz`;
      if (step === 1 && !ctx.still) clock = 0;
      render();
    });
    if (slider) kit.keepKeys(slider, ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);
    play?.addEventListener("click", () => {
      if (!playing && step === 1 && frameState().done) clock = 0;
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
        if (next !== step) {
          clock = 0;
          decayStart = 0;
          decayShown = next === 2 && ctx.still ? 1 : 0;
        }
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
        decayShown = 1;
        render();
      }
    };
  });
})();
