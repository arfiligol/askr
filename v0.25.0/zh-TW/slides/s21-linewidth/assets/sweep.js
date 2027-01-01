// "One arrow per frequency" and "Guess the cable": the raw sweep in three
// linked views, |S₂₁| and its phase against frequency and the IQ plane.
//
// The data are synthetic: S21Kit.sweep(), the KB model (resonator-
// spectroscopy eq-start) with the illustrative chain and noise of the kit.
(() => {
  const kit = window.FigureKit;
  const model = window.S21Kit;

  const LABELS = {
    arrowAria: {
      en: "Three linked views of one synthetic frequency sweep. Top left, the magnitude of S21 against frequency; bottom left, its phase; right, the IQ plane, where S21 at the cursor's frequency is an arrow from the origin. Moving the cursor moves the dots on both frequency plots and the arrow's tip, which leaves a trail: the points wind around the origin with the cable delay and make a small loop at the resonance.",
      "zh-TW": "同一組合成掃頻的三張連動圖。左上是 S21 的大小對頻率，左下是相位，右邊是 IQ 平面，游標所在頻率的 S21 是一支從原點出發的箭頭。移動游標，兩張頻率圖上的點與箭頭尖端一起動，尖端留下軌跡：資料點隨電纜延遲繞著原點轉，在共振處繞出一個小圈。"
    },
    cableAria: {
      en: "The same synthetic sweep in three views while a trial delay is removed. Removing the right delay flattens the steep phase slope and closes the winding into one circle; the magnitude does not change.",
      "zh-TW": "同一組合成掃頻的三張圖，一邊扣掉試的延遲。扣對了，陡的相位斜線變平，繞圈收成一個圓；幅度完全不變。"
    },
    synthetic: { en: "synthetic data", "zh-TW": "合成資料" },
    onMagnitude: { en: "f − 6 GHz, on the magnitude plot", "zh-TW": "f − 6 GHz，在幅度圖上" },
    onPhase: { en: "f − 6 GHz, on the phase plot", "zh-TW": "f − 6 GHz，在相位圖上" },
    loop: { en: "resonance", "zh-TW": "共振" },
    unchanged: { en: "unchanged by any delay", "zh-TW": "延遲改不動它" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);

  const LAYOUT = {
    magnitude: { box: { left: 74, right: 352, top: 44, bottom: 176 }, y: [0, 0.5], ticks: [0, 0.2, 0.4] },
    phase: { box: { left: 74, right: 352, top: 250, bottom: 382 }, y: [-4.6, 2.6], ticks: [-Math.PI, -Math.PI / 2, 0, Math.PI / 2] },
    iq: { ox: 566, oy: 226, scale: 400, extent: { left: 186, right: 186, up: 186, down: 186 } }
  };
  const tag = (root, ctx, x, y) => kit.text(root, x, y, say(ctx, "synthetic"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
  const CANVAS = { width: 760, height: 460 };

  // A transparent range input laid over a plot's frequency span, with the range
  // of the slider it stands in for and an id of its own. Dragging the plot is
  // then a real range gesture: the browser moves the value under the pointer,
  // and Askr's presenter sync forwards it like any synced slider. The canvas
  // fills the figure's width at its own aspect, so percentages of the figure
  // are percentages of the canvas.
  const rangeOver = (host, source, id, label, box) => {
    const input = document.createElement("input");
    input.type = "range";
    input.className = "sl-scrub";
    input.id = id;
    input.min = source.min;
    input.max = source.max;
    input.step = source.step;
    input.value = source.value;
    input.setAttribute("aria-label", label);
    input.setAttribute("data-askr-presenter-sync", "");
    input.setAttribute("data-prevent-swipe", "");
    const percent = (value, total) => `${((100 * value) / total).toFixed(3)}%`;
    Object.assign(input.style, {
      left: percent(box.left, CANVAS.width),
      width: percent(box.right - box.left, CANVAS.width),
      top: percent(box.top - 10, CANVAS.height),
      height: percent(box.bottom - box.top + 20, CANVAS.height)
    });
    host.append(input);
    kit.keepKeys(input, kit.SLIDER_KEYS);
    return input;
  };

  // ---- One arrow per frequency ----
  const SWEEP = 5; // seconds for the cursor to run to the end of the sweep
  const SETTLE = 1.2; // seconds to glide back to the resonance
  window.AskrMotion.define("sl-one-arrow", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const slider = stage?.querySelector("#arrow-frequency");
    const output = stage?.querySelector("#arrow-frequency-value");
    const magOut = stage?.querySelector("#arrow-magnitude");
    const phaseOut = stage?.querySelector("#arrow-phase");
    const data = model.sweep();
    const { f, raw } = data;
    const last = f.length - 1;
    const resonance = Math.round(last / 2);
    const root = kit.canvas(host, CANVAS.width, CANVAS.height, say(ctx, "arrowAria"));
    const views = model.sweepViews(root, ctx, f, LAYOUT);
    tag(root, ctx, 756, 452);
    // Drag along either frequency plot to move the same cursor.
    const plots = slider ? [
      rangeOver(host, slider, "arrow-frequency-on-magnitude", say(ctx, "onMagnitude"), LAYOUT.magnitude.box),
      rangeOver(host, slider, "arrow-frequency-on-phase", say(ctx, "onPhase"), LAYOUT.phase.box)
    ] : [];
    const controls = slider ? [slider, ...plots] : [];

    const seen = new Array(f.length).fill(false);
    let index = 0;
    let from = 0; // where the step-1 run started
    let running = false;
    const indexOf = (control) => Math.round(kit.clamp((Number(control.value) / 1e3 + model.SPAN) / (2 * model.SPAN)) * last);
    const mark = (a, b) => {
      for (let i = Math.min(a, b); i <= Math.max(a, b); i += 1) seen[i] = true;
    };
    const show = () => {
      views.draw(raw, { shown: seen, faint: true });
      views.cursor(index);
      for (const control of controls) control.value = ((f[index] - model.F_C) * 1e3).toFixed(3);
      if (output) output.textContent = `${model.mhz(f[index] - model.F_C, 2)} MHz`;
      if (magOut) magOut.textContent = kit.abs(raw[index]).toFixed(2);
      if (phaseOut) phaseOut.textContent = `${model.signed(views.phaseAt(index), 2)} rad`;
    };
    const reset = () => {
      seen.fill(false);
      index = 0;
      seen[0] = true;
      running = false;
    };
    reset();

    const timer = kit.timed(ctx, (step, seconds) => {
      if (step >= 1 && running) {
        const run = Number.isFinite(seconds) ? seconds : Infinity;
        if (run < SWEEP) {
          const next = Math.round(kit.lerp(from, last, run / SWEEP));
          mark(index, next);
          index = next;
        } else {
          mark(0, last);
          const u = Number.isFinite(run) ? kit.easeInOut((run - SWEEP) / SETTLE) : 1;
          index = Math.round(kit.lerp(last, resonance, u));
          if (u >= 1) running = false;
        }
      }
      show();
    }, {
      onStep(next, previous) {
        if (next >= 1 && previous < 1) {
          from = index;
          running = true;
        } else if (next < 1) {
          running = false;
        }
      }
    });
    const move = (next) => {
      running = false; // a hand on the control takes over from the run
      mark(index, next);
      index = next;
      show();
    };
    for (const control of controls) control.addEventListener("input", () => move(indexOf(control)));
    if (slider) kit.keepKeys(slider, kit.SLIDER_KEYS);
    show();
    return {
      ...timer,
      start() {
        reset();
        timer.start();
      },
      stop() {
        timer.stop();
        reset();
        show();
      }
    };
  });

  // ---- Guess the cable ----
  const UNWIND = 1.6; // seconds for τ′ to reach the fitted delay
  window.AskrMotion.define("sl-guess-cable", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const slider = stage?.querySelector("#cable-delay");
    const output = stage?.querySelector("#cable-delay-value");
    const misfitOut = stage?.querySelector("#cable-misfit");
    const data = model.sweep();
    const { f, raw } = data;
    const fit = model.fitSweep(f, raw);
    const inside = fit.inside;
    const root = kit.canvas(host, 760, 460, say(ctx, "cableAria"));
    const views = model.sweepViews(root, ctx, f, LAYOUT);
    tag(root, ctx, 756, 452);
    const note = kit.text(root, LAYOUT.magnitude.box.right, LAYOUT.magnitude.box.top - 14, say(ctx, "unchanged"), { class: "rf-label rf-small rf-muted", "text-anchor": "end", "data-askr-from": 1 });

    let moveFrom = null;
    let moving = false;
    const read = () => Number(slider?.value ?? 0);
    const show = (tau) => {
      const z = raw.map((p, i) => model.removeDelay(f[i], p, tau));
      views.draw(z);
      views.cursor(null);
      if (output) output.textContent = `${tau.toFixed(1)} ns`;
      if (misfitOut) {
        const points = z.filter((_, i) => inside[i]);
        const { centre, radius } = model.circleFit(points);
        const rms = Math.sqrt(points.reduce((s, p) => s + (kit.abs(kit.subtract(p, centre)) - radius) ** 2, 0) / points.length);
        misfitOut.textContent = `${((100 * rms) / radius).toFixed(1)}\u00a0%`;
      }
    };
    const timer = kit.timed(ctx, (step, seconds) => {
      let tau = read();
      if (moving) {
        const u = kit.easeInOut(seconds / UNWIND);
        tau = kit.lerp(moveFrom, fit.tau, u);
        if (slider) slider.value = tau.toFixed(1);
        if (u >= 1) moving = false;
      }
      show(tau);
    }, {
      onStep(next, previous) {
        if (next >= 1 && previous < 1) {
          moveFrom = read();
          moving = true;
        } else if (next < 1 && previous >= 1 && moveFrom !== null) {
          moving = false;
          if (slider) slider.value = moveFrom.toFixed(1);
          moveFrom = null;
        }
      }
    });
    slider?.addEventListener("input", () => {
      moving = false;
      timer.render();
    });
    if (slider) kit.keepKeys(slider, kit.SLIDER_KEYS);
    return {
      ...timer,
      stop() {
        if (moveFrom !== null && slider) slider.value = moveFrom.toFixed(1);
        moveFrom = null;
        moving = false;
        timer.stop();
      }
    };
  });
})();
