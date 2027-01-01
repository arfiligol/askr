// "Two ways to lose a photon" and "Predict the circle": the normalised circle
// and dip of a matched notch resonator (φ = 0) for chosen internal and
// coupling losses.
//
// SCQ Design KB · quality-factor (1/Q_l = 1/Q_i + 1/Q_c) and
// complex-coupling-quality-factor (the circle through 1 of diameter
// Q_l/|Q̂_c|); KB resonator-spectroscopy, math details of step 5: matched,
// S_norm(ω_r) = Q_l/Q_i. Over-, critically and under-coupled mean
// κ_ext > κ_int, κ_ext = κ_int and κ_ext < κ_int (KB feedline-coupling-
// linewidth, after Göppl et al. 2008).
(() => {
  const kit = window.FigureKit;
  const model = window.S21Kit;
  const { complex, abs } = kit;

  const LABELS = {
    lossesAria: {
      en: "Left, the normalised resonance circle of a matched notch resonator; its resonance point sits on the real axis at Q_l over Q_i. A ruler on the real axis marks over-coupled below one half, critical coupling at one half and under-coupled above it. Right, the dip in the magnitude of S21. More coupling loss enlarges the circle and deepens the dip; more internal loss shrinks the circle and fills the dip.",
      "zh-TW": "左：匹配的 notch 型共振器 歸一化之後的共振圓；共振點在實軸上的 Q_l/Q_i。實軸上的尺標出：小於二分之一是過耦合，二分之一是臨界耦合，大於二分之一是欠耦合。右：S21 大小的 dip。耦合損耗變大，圓變大、dip 變深；內部損耗變大，圓變小、dip 變淺。"
    },
    over: { en: "over-coupled", "zh-TW": "過耦合" },
    critical: { en: "critical", "zh-TW": "臨界" },
    under: { en: "under-coupled", "zh-TW": "欠耦合" },
    overRule: { en: "*Q*_{*c*} < *Q*_{*i*}", "zh-TW": "*Q*_{*c*} < *Q*_{*i*}" },
    criticalRule: { en: "*Q*_{*c*} = *Q*_{*i*}", "zh-TW": "*Q*_{*c*} = *Q*_{*i*}" },
    underRule: { en: "*Q*_{*c*} > *Q*_{*i*}", "zh-TW": "*Q*_{*c*} > *Q*_{*i*}" },
    depth: { en: "*S*_{norm}(*ω*_{*r*}) = *Q*_{*l*}/*Q*_{*i*}", "zh-TW": "*S*_{norm}(*ω*_{*r*}) = *Q*_{*l*}/*Q*_{*i*}" },
    predictAria: {
      en: "Two notch resonators with the same coupling Q of ten thousand. A is clean, with an internal Q of one million; B is lossy, with an internal Q of ten thousand. After the reveal, A draws the large circle of diameter 0.99 and a dip almost to zero; B draws a circle of diameter one half and a dip to one half: B is critically coupled.",
      "zh-TW": "兩個 notch 型共振器，耦合 Q 都是一萬。A 乾淨，內部 Q 一百萬；B 有損耗，內部 Q 一萬。揭曉後，A 畫出直徑 0.99 的大圓，dip 幾乎到零；B 的圓直徑二分之一，dip 到二分之一：B 是臨界耦合。"
    },
    unknown: { en: "?", "zh-TW": "?" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);
  const matched = (qi, qc) => ({ fr: model.F_C, ql: model.loaded(qi, qc), qcAbs: qc, phi: 0 });

  // A normalised plane with the real axis from 0 to 1 and the coupling ruler.
  const planeWithRuler = (root, ctx, { ox, oy, scale }) => {
    const plane = kit.plane(root, { ox, oy, scale, extent: { left: 24, right: scale + 40, up: scale * 0.56, down: scale * 0.56 } });
    const [x0, y0] = plane.at(complex(0));
    const [xh] = plane.at(complex(0.5));
    const [x1] = plane.at(complex(1));
    const ruler = kit.svg("g", { class: "rf-muted" }, root);
    for (const x of [x0, xh, x1]) kit.line(ruler, x, y0 - 7, x, y0 + 7, { class: "rf-stroke", "stroke-width": 1.8 });
    kit.text(ruler, x1 + 4, y0 + 26, "1", { class: "rf-label rf-small rf-text" });
    // Below and left of ½, clear of a point sitting on it and of circles leaving it.
    kit.text(ruler, xh - 8, y0 + 24, "½", { class: "rf-label rf-small rf-text", "text-anchor": "end" });
    return plane;
  };

  // ---- Two ways to lose a photon ----
  const SETTLE = 2.2; // seconds for Q_c to glide to critical coupling
  window.AskrMotion.define("sl-two-losses", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const internal = stage?.querySelector("#loss-internal");
    const coupling = stage?.querySelector("#loss-coupling");
    const internalOut = stage?.querySelector("#loss-internal-value");
    const couplingOut = stage?.querySelector("#loss-coupling-value");
    const root = kit.canvas(host, 760, 460, say(ctx, "lossesAria"));
    const plane = planeWithRuler(root, ctx, { ox: 50, oy: 170, scale: 260 });
    const [x0, y0] = plane.at(complex(0));
    const [xh] = plane.at(complex(0.5));
    const [x1] = plane.at(complex(1));
    // The three regimes on a bar under the plane, below the real axis's 0, ½, 1.
    const BAR = 340;
    const bands = kit.svg("g", {}, root);
    kit.line(bands, x0, BAR, xh - 5, BAR, { class: "rf-stroke rf-line", "stroke-width": 6 });
    kit.line(bands, xh + 5, BAR, x1, BAR, { class: "rf-stroke rf-line", "stroke-width": 6 });
    kit.svg("circle", { cx: xh, cy: BAR, r: 6, class: "rf-fill rf-muted" }, bands);
    const regime = (x, y, label, rule, anchor = "middle") => {
      const group = kit.svg("g", { class: "rf-muted" }, root);
      kit.text(group, x, y, say(ctx, label), { class: "rf-label rf-small", "text-anchor": anchor });
      kit.text(group, x, y + 24, say(ctx, rule), { class: "rf-label rf-small", "text-anchor": anchor });
      return group;
    };
    const overLabel = regime(x0, BAR + 28, "over", "overRule", "start");
    const underLabel = regime(x1, BAR + 28, "under", "underRule", "end");
    const criticalLabel = regime(xh, BAR + 76, "critical", "criticalRule");

    const circle = kit.svg("circle", { class: "rf-stroke rf-accent", "stroke-width": 3 }, root);
    const diameter = kit.line(root, 0, y0, x1, y0, { class: "rf-stroke askr-hl-2", "stroke-width": 4 });
    const point = kit.svg("circle", { r: 8, cy: y0, class: "rf-fill askr-hl-1" }, root);
    const pointer = kit.line(root, 0, y0 + 12, 0, BAR - 8, { class: "rf-stroke askr-hl-3", "stroke-width": 1.6, "stroke-dasharray": "3 4" });
    const depthLabel = kit.text(root, 0, y0 - 16, "", { class: "rf-label rf-small askr-hl-3", "text-anchor": "middle" });

    // Right: the dip against detuning in MHz.
    const box = { left: 470, right: 740, top: 40, bottom: 300 };
    const span = 0.003;
    const plot = model.frequencyAxes(root, ctx, box, { y: [0, 1.05], yTicks: [0, 0.5, 1], yFormat: (v) => (v === 0.5 ? "½" : String(v)), span, ticks: [-2, 0, 2].map((t) => model.F_C + t / 1e3) });
    kit.text(root, box.left - 10, box.top - 16, "|*S*_{21}|", { class: "rf-label rf-small rf-accent", "text-anchor": "end" });
    const dip = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 3 }, root);
    const width = kit.svg("g", { class: "askr-hl-1" }, root);
    const widthBar = kit.line(width, 0, 0, 0, 0, { class: "rf-stroke", "stroke-width": 3 });
    const widthLabel = kit.text(width, 0, 0, "", { class: "rf-label rf-small", "text-anchor": "start" });
    const readout = kit.text(root, 470, 400, "", { class: "rf-label rf-small askr-hl-1" });

    const logQ = (input, fallback) => 10 ** Number(input?.value ?? fallback);
    let moveFrom = null;
    let moving = false;
    const show = (qi, qc) => {
      const d = matched(qi, qc);
      const ratio = d.ql / qc; // the diameter, κ_ext/κ
      const [ax] = plane.at(complex(1 - ratio));
      const [cx, cy] = plane.at(complex(1 - ratio / 2));
      kit.set(circle, { cx, cy, r: (ratio / 2) * plane.scale });
      kit.set(diameter, { x1: ax });
      kit.set(point, { cx: ax });
      kit.set(pointer, { x1: ax, x2: ax });
      kit.set(depthLabel, { x: ax });
      kit.write(depthLabel, `${(1 - ratio).toFixed(2)}`);
      const state = Math.abs(Math.log10(qi / qc)) < 0.03 ? "critical" : qc < qi ? "over" : "under";
      for (const [label, name] of [[overLabel, "over"], [criticalLabel, "critical"], [underLabel, "under"]]) {
        kit.set(label, { class: name === state ? "askr-hl-1" : "rf-muted" });
      }
      kit.set(dip, { d: kit.sample(plot, (f) => abs(model.device(f, d)), model.F_C - span, model.F_C + span, 1201) });
      const half = model.F_C / d.ql / 2;
      const level = Math.sqrt((1 + (1 - ratio) ** 2) / 2); // |S| where |S|² is half-way down
      const visible = Math.min(half, span);
      kit.set(widthBar, { x1: plot.px(model.F_C - visible), x2: plot.px(model.F_C + visible), y1: plot.py(level), y2: plot.py(level) });
      // Beside the bar's right end, where the curve has already risen past it.
      kit.set(widthLabel, { x: plot.px(model.F_C + visible) + 8, y: plot.py(level) + 5 });
      kit.write(widthLabel, "*κ*");
      kit.write(readout, `*Q*_{*l*} = ${model.q(d.ql)}   *κ*/2π = ${kit.trim(model.F_C / d.ql * 1e3, 2)} MHz`);
      if (internalOut) internalOut.textContent = model.q(qi, 2);
      if (couplingOut) couplingOut.textContent = model.q(qc, 2);
    };
    const timer = kit.timed(ctx, (step, seconds) => {
      const qi = logQ(internal, 5);
      let qc = logQ(coupling, 4);
      if (moving) {
        const u = kit.easeInOut(seconds / SETTLE);
        const target = Math.log10(qi);
        const value = kit.lerp(moveFrom, target, u);
        if (coupling) coupling.value = value.toFixed(2);
        qc = 10 ** value;
        if (u >= 1) moving = false;
      }
      show(qi, qc);
    }, {
      onStep(next, previous) {
        if (next >= 1 && previous < 1) {
          moveFrom = Number(coupling?.value ?? 4);
          moving = true;
        } else if (next < 1 && previous >= 1 && moveFrom !== null) {
          moving = false;
          if (coupling) coupling.value = moveFrom.toFixed(2);
          moveFrom = null;
        }
      }
    });
    for (const control of [internal, coupling]) {
      control?.addEventListener("input", () => {
        moving = false;
        timer.render();
      });
      if (control) kit.keepKeys(control, kit.SLIDER_KEYS);
    }
    return {
      ...timer,
      stop() {
        if (moveFrom !== null && coupling) coupling.value = moveFrom.toFixed(2);
        moveFrom = null;
        moving = false;
        timer.stop();
      }
    };
  });

  // ---- Predict the circle ----
  const DRAW = 2.4; // seconds to trace both circles
  const A = matched(1e6, 1e4);
  const B = matched(1e4, 1e4);
  window.AskrMotion.define("sl-predict-circle", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const vote = stage?.querySelector("#predict-big");
    const voteOut = stage?.querySelector("#predict-big-value");
    const root = kit.canvas(host, 760, 460, say(ctx, "predictAria"));
    const plane = planeWithRuler(root, ctx, { ox: 50, oy: 200, scale: 300 });
    const box = { left: 470, right: 740, top: 50, bottom: 300 };
    const span = 0.003;
    const plot = model.frequencyAxes(root, ctx, box, { y: [0, 1.05], yTicks: [0, 0.5, 1], yFormat: (v) => (v === 0.5 ? "½" : String(v)), span, ticks: [-2, 0, 2].map((t) => model.F_C + t / 1e3) });
    kit.text(root, box.left - 10, box.top - 16, "|*S*_{21}|", { class: "rf-label rf-small rf-accent", "text-anchor": "end" });
    const placeholder = kit.svg("g", { class: "rf-muted" }, root);
    const [qx, qy] = plane.at(complex(0.62, 0.08));
    kit.text(placeholder, qx, qy, say(ctx, "unknown"), { class: "rf-label rf-big", "text-anchor": "middle" });
    const curves = [A, B].map((d, k) => {
      const dash = k === 0 ? null : "7 6";
      const circle = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 3, "stroke-dasharray": dash }, root);
      const dip = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 3, "stroke-dasharray": dash }, root);
      const ratio = d.ql / d.qcAbs;
      const [lx, ly] = plane.at(complex(1 - ratio / 2, ratio / 2));
      const label = kit.text(root, lx, ly - 12, k === 0 ? "A" : "B", { class: "rf-label rf-big rf-strong rf-accent", "text-anchor": "middle" });
      const [dx, dy] = [plot.px(model.F_C + (k === 0 ? -0.0004 : 0.0011)), plot.py(1 - ratio + (k === 0 ? 0.08 : 0.06))];
      const dipLabel = kit.text(root, dx, dy, k === 0 ? "A" : "B", { class: "rf-label rf-strong rf-accent", "text-anchor": "middle" });
      return { d, circle, dip, label, dipLabel };
    });
    const choice = () => {
      const v = Number(vote?.value ?? 1);
      if (voteOut) voteOut.textContent = v === 0 ? "A" : v === 2 ? "B" : "?";
    };
    vote?.addEventListener("input", choice);
    if (vote) kit.keepKeys(vote, kit.SLIDER_KEYS);
    choice();
    return kit.timed(ctx, (step, seconds) => {
      const u = step >= 1 ? kit.easeInOut(seconds / DRAW) : 0;
      kit.set(placeholder, { opacity: 1 - u });
      for (const { d, circle, dip, label, dipLabel } of curves) {
        // Even steps in the angle seen from the centre: η = tan(t/2).
        const count = Math.max(2, Math.round(240 * u));
        const sweep = Array.from({ length: count }, (_, i) => {
          const t = -Math.PI * 0.995 + (kit.TURN * 0.995 * i) / 239;
          return plane.at(model.device(model.F_C * (1 + Math.tan(t / 2) / (2 * d.ql)), d));
        });
        kit.set(circle, { d: u > 0 ? kit.polyline(sweep) : "" });
        kit.set(dip, { d: u > 0 ? kit.sample(plot, (f) => abs(model.device(f, d)), model.F_C - span, model.F_C - span + 2 * span * u, Math.max(2, Math.round(600 * u))) : "" });
        kit.set(label, { opacity: u >= 1 ? 1 : 0 });
        kit.set(dipLabel, { opacity: u >= 1 ? 1 : 0 });
      }
    });
  });
})();
