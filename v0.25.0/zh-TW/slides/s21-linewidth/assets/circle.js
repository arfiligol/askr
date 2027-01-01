// "The circle" and "Linewidth on the circle": the delay-free sweep, its
// anchor S∞, the normalised circle through 1, and the two points a quarter
// turn either side of the resonance.
//
// SCQ Design KB · resonator-spectroscopy, steps 2 to 5: S∞ = a_env e^{−iα_env}
// (eq-anchor), S_norm = S₂₁e^{−iωτ}/S∞ (eq-normalized), the diameter from the
// resonance point to 1 is Q_l/Q̂_c (eq-result), and the angle seen from the
// centre is θ₀ + 2 arctan(2Q_l(ω − ω_r)/ω_r) (eq-phase): it turns by π
// between ω_r − κ/2 and ω_r + κ/2, κ = ω_r/Q_l. The data are synthetic.
(() => {
  const kit = window.FigureKit;
  const model = window.S21Kit;
  const { complex, subtract, divide, abs, phase, polar } = kit;

  const LABELS = {
    circleAria: {
      en: "Two complex planes. Left, the synthetic sweep after removing the cable delay: the points far from resonance gather at one point, S-infinity, at distance a_env from the origin; the resonance circle passes through it. Right, after dividing by S-infinity: the circle passes through 1, and the diameter from the resonance point to 1 is Q_l over the complex coupling Q, tilted by the angle phi.",
      "zh-TW": "兩個複數平面。左：扣掉電纜延遲之後的合成掃頻，遠離共振的點聚在一點 S∞，離原點 a_env；共振圓通過它。右：除以 S∞ 之後，圓通過 1，從共振點到 1 的直徑是 Q_l 除以複數耦合 Q，傾斜角是 φ。"
    },
    left: { en: "delay removed", "zh-TW": "扣掉延遲" },
    right: { en: "divided by *S*_∞", "zh-TW": "除以 *S*_∞" },
    far: { en: "far from resonance", "zh-TW": "遠離共振" },
    resonance: { en: "*ω*_{*r*}", "zh-TW": "*ω*_{*r*}" },
    linewidthAria: {
      en: "Left, the normalised resonance circle with an arm from its centre to the cursor point. Middle, the arm's angle against frequency, an arctangent step. Right, the magnitude of S21. As the cursor runs from omega_r minus kappa over two to omega_r plus kappa over two, the arm turns half a circle; those two points are a quarter turn either side of the resonance point and mark the linewidth kappa on the magnitude plot.",
      "zh-TW": "左：歸一化之後的共振圓，一支手臂從圓心指向游標所在的點。中：手臂的角度對頻率，一個 arctan 的階梯。右：S21 的大小。游標從 ω_r − κ/2 走到 ω_r + κ/2，手臂轉了半圈；這兩點在共振點兩側各差四分之一圈，在幅度圖上標出線寬 κ。"
    },
    angle: { en: "angle from the centre, *θ* − *θ*_0", "zh-TW": "從圓心看的角度 *θ* − *θ*_0" },
    halfTurn: { en: "half a turn", "zh-TW": "半圈" },
    synthetic: { en: "synthetic data", "zh-TW": "合成資料" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);

  // The deck's sweep with its fit, shared by both figures.
  let shared = null;
  const prepared = () => {
    if (shared) return shared;
    const data = model.sweep();
    const fit = model.fitSweep(data.f, data.raw);
    const free = data.raw.map((p, i) => model.removeDelay(data.f[i], p, fit.tau));
    const normalised = free.map((p) => divide(p, fit.sInf));
    shared = { ...data, fit, free, normalised };
    return shared;
  };

  // ---- The circle ----
  const MOVE = 1.8; // seconds for the points to cross to the normalised plane
  window.AskrMotion.define("sl-circle", (host, ctx) => {
    const { free, normalised, fit, f } = prepared();
    const LEFT = 560; // pixels per unit, left plane
    const RIGHT = 280; // pixels per unit, right plane
    const root = kit.canvas(host, 1184, 360, say(ctx, "circleAria"));
    const left = kit.plane(root, { ox: 150, oy: 62, scale: LEFT, extent: { left: 70, right: 290, up: 14, down: 270 } });
    const right = kit.plane(root, { ox: 600, oy: 262, scale: RIGHT, extent: { left: 40, right: RIGHT + 60, up: 196, down: 90 } });
    kit.text(root, 60, 24, say(ctx, "left"), { class: "rf-label rf-title rf-muted" });
    kit.text(root, 600, 24, say(ctx, "right"), { class: "rf-label rf-title rf-muted" });
    kit.text(root, 1180, 352, say(ctx, "synthetic"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });

    // Left: the fitted circle, the far cluster and the arrow to S∞.
    const [lcx, lcy] = left.at(fit.centre);
    kit.svg("circle", { cx: lcx, cy: lcy, r: fit.radius * LEFT, class: "rf-stroke rf-muted", "stroke-width": 1.4, "stroke-dasharray": "4 6" }, root);
    const chain = kit.svg("g", { class: "askr-hl-4" }, root);
    const [x0, y0] = left.at(complex(0));
    const [sx, sy] = left.at(fit.sInf);
    kit.arrow(chain, { "stroke-width": 3 }).to(x0, y0, sx, sy, 12);
    kit.svg("circle", { cx: sx, cy: sy, r: 8, class: "rf-stroke", "stroke-width": 2.6 }, chain);
    kit.text(chain, sx + 16, sy + 22, "*S*_∞", { class: "rf-label" });
    kit.text(chain, (x0 + sx) / 2 - 14, (y0 + sy) / 2 + 4, "*a*_{env}", { class: "rf-label rf-small", "text-anchor": "end" });
    const angle = phase(fit.sInf);
    kit.svg("path", { d: `M${x0 + 46} ${y0} A46 46 0 0 1 ${x0 + 46 * Math.cos(-angle)} ${y0 + 46 * Math.sin(-angle)}`, class: "rf-stroke", "stroke-width": 1.8 }, chain);
    kit.text(chain, x0 + 54, y0 + 40, "−*α*_{env}", { class: "rf-label rf-small" });
    kit.text(root, sx + 16, sy + 48, say(ctx, "far"), { class: "rf-label rf-small rf-muted" });

    // Right: the circle through 1, the resonance point and the diameter.
    const after = kit.svg("g", { "data-askr-from": 1 }, root);
    const normalisedCentre = divide(fit.centre, fit.sInf);
    const [rcx, rcy] = right.at(normalisedCentre);
    kit.svg("circle", { cx: rcx, cy: rcy, r: (fit.radius / abs(fit.sInf)) * RIGHT, class: "rf-stroke rf-muted", "stroke-width": 1.4, "stroke-dasharray": "4 6" }, after);
    const [ux, uy] = right.at(complex(1));
    kit.line(after, ux, uy - 8, ux, uy + 8, { class: "rf-stroke rf-text", "stroke-width": 2 });
    kit.text(after, ux + 6, uy + 26, "1", { class: "rf-label rf-text" });
    const [px, py] = right.at(fit.atResonance);
    const coupling = kit.svg("g", { class: "askr-hl-2" }, after);
    kit.arrow(coupling, { "stroke-width": 3.4 }).to(px, py, ux, uy, 13);
    kit.text(coupling, (px + ux) / 2 + 10, (py + uy) / 2 - 14, "*Q*_{*l*}/*Q̂*_{*c*}", { class: "rf-label" });
    const tilt = Math.PI - fit.phi; // the diameter's direction from 1 back to the resonance point
    kit.svg("path", { d: `M${ux - 52} ${uy} A52 52 0 0 1 ${ux + 52 * Math.cos(-tilt)} ${uy + 52 * Math.sin(-tilt)}`, class: "rf-stroke", "stroke-width": 1.8 }, coupling);
    kit.text(coupling, ux - 64, uy - 10, "*φ*", { class: "rf-label rf-small", "text-anchor": "end" });
    const res = kit.svg("g", { class: "askr-hl-1" }, after);
    kit.svg("circle", { cx: px, cy: py, r: 8, class: "rf-fill" }, res);
    kit.text(res, px - 14, py - 10, say(ctx, "resonance"), { class: "rf-label", "text-anchor": "end" });
    kit.line(root, right.ox, right.oy - 6, right.ox, right.oy + 6, { class: "rf-stroke rf-muted", "stroke-width": 1.6, "data-askr-from": 1 });

    const dots = model.dotSeries(root, "rf-accent", 5.5);
    const fromXY = free.map((p) => left.at(p));
    const toXY = normalised.map((p) => right.at(p));
    const resonanceDot = kit.svg("circle", { r: 7, class: "rf-fill askr-hl-1" }, root);
    const iRes = Math.round((f.length - 1) / 2);

    return kit.timed(ctx, (step, seconds) => {
      const u = step >= 1 ? kit.easeInOut(seconds / MOVE) : 0;
      // A small stagger: points near resonance leave last, so the circle unrolls.
      const points = fromXY.map(([ax, ay], i) => {
        const delay = 0.25 * (1 - Math.abs(i - iRes) / iRes);
        const v = kit.clamp((u - delay) / (1 - delay));
        return [kit.lerp(ax, toXY[i][0], v), kit.lerp(ay, toXY[i][1], v)];
      });
      dots.set(points);
      kit.set(resonanceDot, { cx: points[iRes][0], cy: points[iRes][1], opacity: u >= 1 ? 0 : 1 });
    });
  });

  // ---- Linewidth on the circle ----
  const RUN = 4.2; // seconds for the cursor to cross from ω_r − κ/2 to ω_r + κ/2
  const ZOOM = 0.0016; // GHz either side of f_c shown on the frequency plots
  window.AskrMotion.define("sl-linewidth", (host, ctx) => {
    const { normalised, fit, f } = prepared();
    const keep = f.map((x) => Math.abs(x - model.F_C) <= ZOOM);
    const fz = f.filter((_, i) => keep[i]);
    const zz = normalised.filter((_, i) => keep[i]);
    const centre = divide(fit.centre, fit.sInf);
    const radius = fit.radius / abs(fit.sInf);
    const half = fit.fr / fit.ql / 2; // κ/2 over 2π, in GHz
    const angleOf = (p) => {
      let a = phase(subtract(p, centre)) - fit.theta0 + phase(fit.sInf);
      while (a > Math.PI) a -= kit.TURN;
      while (a < -Math.PI) a += kit.TURN;
      return a;
    };
    const SCALE = 270;
    const root = kit.canvas(host, 1184, 360, say(ctx, "linewidthAria"));
    const plane = kit.plane(root, { ox: 40, oy: 250, scale: SCALE, extent: { left: 20, right: SCALE + 56, up: 210, down: 100 } });
    kit.text(root, 1180, 352, say(ctx, "synthetic"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const [cx, cy] = plane.at(centre);
    kit.svg("circle", { cx, cy, r: radius * SCALE, class: "rf-stroke rf-muted", "stroke-width": 1.4, "stroke-dasharray": "4 6" }, root);
    const [ux, uy] = plane.at(complex(1));
    kit.line(root, ux, uy - 8, ux, uy + 8, { class: "rf-stroke rf-text", "stroke-width": 2 });
    kit.text(root, ux + 6, uy + 26, "1", { class: "rf-label rf-text" });
    const swept = kit.svg("path", { class: "rf-stroke askr-hl-1", "stroke-width": 7, opacity: 0.35 }, root);
    const dots = model.dotSeries(root, "rf-accent", 5.5);
    dots.set(zz.map((p) => plane.at(p)));
    kit.svg("circle", { cx, cy, r: 4, class: "rf-fill rf-text" }, root);
    const arm = kit.line(root, cx, cy, cx, cy, { class: "rf-stroke rf-text", "stroke-width": 2.4 });
    const tip = kit.svg("circle", { r: 7.5, class: "rf-fill rf-accent" }, root);
    const [rx, ry] = plane.at(fit.atResonance);
    kit.svg("circle", { cx: rx, cy: ry, r: 7, class: "rf-fill askr-hl-1" }, root);
    kit.text(root, rx - 12, ry - 12, "*ω*_{*r*}", { class: "rf-label askr-hl-1", "text-anchor": "end" });
    const edges = kit.svg("g", { class: "askr-hl-1", "data-askr-from": 1 }, root);
    const onCircle = (df) => model.device(fit.fr + df, { fr: fit.fr, ql: fit.ql, qcAbs: fit.qcAbs, phi: fit.phi });
    for (const [sign, label] of [[-1, "*ω*_{*r*} − *κ*/2"], [1, "*ω*_{*r*} + *κ*/2"]]) {
      const [ex, ey] = plane.at(onCircle(sign * half));
      kit.svg("circle", { cx: ex, cy: ey, r: 7, class: "rf-stroke", "stroke-width": 2.6 }, edges);
      kit.line(edges, cx, cy, ex, ey, { class: "rf-stroke", "stroke-width": 1.6, "stroke-dasharray": "3 4" });
      kit.text(edges, ex + (sign < 0 ? -12 : 12), ey + (sign < 0 ? 28 : -14), label, { class: "rf-label rf-small", "text-anchor": sign < 0 ? "end" : "start" });
    }

    // Middle: the angle seen from the centre; right: |S₂₁|.
    const span = { span: ZOOM, ticks: [-1, 0, 1].map((t) => model.F_C + t / 1e3) };
    const anglePlot = model.frequencyAxes(root, ctx, { left: 450, right: 760, top: 50, bottom: 270 }, { y: [-Math.PI * 1.1, Math.PI * 1.1], yTicks: [-Math.PI, -Math.PI / 2, 0, Math.PI / 2, Math.PI], yFormat: model.radians, ...span });
    kit.text(root, 450, 26, say(ctx, "angle"), { class: "rf-label rf-small rf-text" });
    const magPlot = model.frequencyAxes(root, ctx, { left: 870, right: 1170, top: 50, bottom: 270 }, { y: [0, 1.1], yTicks: [0, 0.5, 1], yFormat: String, ...span });
    kit.text(root, 860, 26, "|*S*_{21}| / |*S*_∞|", { class: "rf-label rf-small rf-accent" });
    for (const plot of [anglePlot, magPlot]) {
      kit.svg("rect", { x: plot.px(fit.fr - half), y: plot.box.top, width: plot.px(fit.fr + half) - plot.px(fit.fr - half), height: plot.box.bottom - plot.box.top, class: "rf-fill askr-hl-1", opacity: 0.13 }, root);
    }
    const bandMarks = kit.svg("g", { class: "askr-hl-1", "data-askr-from": 1 }, root);
    for (const plot of [anglePlot, magPlot]) {
      for (const sign of [-1, 1]) kit.line(bandMarks, plot.px(fit.fr + sign * half), plot.box.top, plot.px(fit.fr + sign * half), plot.box.bottom, { class: "rf-stroke", "stroke-width": 1.8, "stroke-dasharray": "5 4" });
    }
    kit.text(bandMarks, magPlot.px(fit.fr), magPlot.box.top - 8, "*κ*", { class: "rf-label rf-strong", "text-anchor": "middle" });
    kit.text(bandMarks, anglePlot.px(fit.fr + half) + 14, anglePlot.py(Math.PI / 2) + 4, say(ctx, "halfTurn"), { class: "rf-label rf-small" });
    model.dotSeries(root, "rf-accent", 4.5).set(fz.map((x, i) => [anglePlot.px(x), anglePlot.py(angleOf(zz[i]))]));
    model.dotSeries(root, "rf-accent", 4.5).set(fz.map((x, i) => [magPlot.px(x), magPlot.py(abs(zz[i]))]));
    const guides = kit.svg("g", { class: "rf-text" }, root);
    const guideA = kit.line(guides, 0, anglePlot.box.top, 0, anglePlot.box.bottom, { "stroke-width": 1.4, "stroke-dasharray": "3 5" });
    const guideM = kit.line(guides, 0, magPlot.box.top, 0, magPlot.box.bottom, { "stroke-width": 1.4, "stroke-dasharray": "3 5" });
    const dotA = kit.svg("circle", { r: 7, class: "rf-fill rf-accent" }, root);
    const dotM = kit.svg("circle", { r: 7, class: "rf-fill rf-accent" }, root);

    return kit.timed(ctx, (step, seconds) => {
      // Step 0 runs the cursor across the band and back to rest at ω_r + κ/2;
      // the resting frame keeps it there, a quarter turn past the resonance.
      const u = step === 0 && Number.isFinite(seconds) ? kit.clamp(seconds / RUN) : 1;
      const df = kit.lerp(-half, half, kit.easeInOut(u));
      const p = onCircle(df);
      const [tx, ty] = plane.at(p);
      kit.set(arm, { x2: tx, y2: ty });
      kit.set(tip, { cx: tx, cy: ty });
      const arc = Array.from({ length: 49 }, (_, i) => plane.at(onCircle(kit.lerp(-half, df, i / 48))));
      kit.set(swept, { d: kit.polyline(arc) });
      const x = fit.fr + df;
      kit.set(guideA, { x1: anglePlot.px(x), x2: anglePlot.px(x) });
      kit.set(guideM, { x1: magPlot.px(x), x2: magPlot.px(x) });
      kit.set(dotA, { cx: anglePlot.px(x), cy: anglePlot.py(angleOf(p)) });
      kit.set(dotM, { cx: magPlot.px(x), cy: magPlot.py(abs(p)) });
    });
  });
})();
