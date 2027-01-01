// "Fitting in four moves" and "How much noise is too much?".
//
// The four moves are SCQ Design KB · resonator-spectroscopy, steps 2 to 5, run
// on the deck's synthetic sweep by S21Kit.fitSweep. The noise figure fits many
// synthetic sweeps whose chain is already divided out, as the KB recommends
// for low power (validity: SNR), and plots the spread of the fitted Q_i. SNR
// is the circle's radius over the noise per quadrature (Probst et al. 2015,
// Eq. 14).
(() => {
  const kit = window.FigureKit;
  const model = window.S21Kit;
  const { complex, abs, divide, times, subtract, polar } = kit;

  const LABELS = {
    movesAria: {
      en: "One synthetic sweep transformed in four steps. First the cable delay is removed and the winding closes into a circle. Second, a circle is fitted and the angle seen from its centre gives the resonance frequency and Q_l. Third, the far-off point S-infinity is found and every point divided by it, so the circle passes through 1. Fourth, the diameter from the resonance point to 1 gives the complex coupling Q, and with it Q_c and Q_i. The fitted numbers appear on the right.",
      "zh-TW": "同一組合成掃頻依序變形四次。第一，扣掉電纜延遲，繞圈收成一個圓。第二，擬合圓，從圓心看的角度給出共振頻率與 Q_l。第三，找出遠離共振的點 S∞，所有點除以它，圓通過 1。第四，從共振點到 1 的直徑給出複數耦合 Q，再算出 Q_c 與 Q_i。右邊列出擬合出的數字。"
    },
    angle: { en: "angle from the centre", "zh-TW": "從圓心看的角度" },
    synthetic: { en: "synthetic data", "zh-TW": "合成資料" },
    noiseAria: {
      en: "Left, one synthetic sweep at the chosen signal-to-noise ratio with its fitted circle. Right, after the reveal, the spread of the internal Q from many such sweeps against the signal-to-noise ratio: the shaded band holds the middle 68 percent of fits. It widens as the ratio falls, and widens further with fewer points per linewidth.",
      "zh-TW": "左：所選訊雜比下的一組合成掃頻與擬合的圓。右：揭曉後，許多組這樣的掃頻擬合出的 Q_i 分布對訊雜比作圖：陰影帶包住中間 68% 的擬合。訊雜比越低，帶子越寬；線寬內的點越少，也越寬。"
    },
    band: { en: "fitted *Q*_{*i*} / true *Q*_{*i*}, middle 68 %", "zh-TW": "擬合的 *Q*_{*i*} / 真正的 *Q*_{*i*}，中間 68%" },
    snrAxis: { en: "SNR (log scale)", "zh-TW": "訊雜比（對數座標）" },
    truth: { en: "true circle", "zh-TW": "真正的圓" },
    stable: { en: "stable", "zh-TW": "穩定" },
    reliable: { en: "reliable", "zh-TW": "可靠" },
    hidden: { en: "?", "zh-TW": "?" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);

  // ---- Fitting in four moves ----
  const MOVE = 1.8; // seconds per transformation
  window.AskrMotion.define("sl-four-moves", (host, ctx) => {
    const data = model.sweep();
    const { f, raw } = data;
    const fit = model.fitSweep(f, raw);
    const free = raw.map((p, i) => model.removeDelay(f[i], p, fit.tau));
    const normalised = free.map((p) => divide(p, fit.sInf));
    const root = kit.canvas(host, 760, 470, say(ctx, "movesAria"));
    kit.text(root, 756, 462, say(ctx, "synthetic"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    // Two frames of one plane: the raw frame around the origin, and the
    // normalised frame with 1 to the right; screen points glide between them.
    const RAW = { ox: 250, oy: 235, scale: 470 };
    const NORM = { ox: 40, oy: 300, scale: 400 };
    const toScreen = (frame, z) => [frame.ox + frame.scale * z.re, frame.oy - frame.scale * z.im];
    const axes = kit.svg("g", { class: "rf-muted" }, root);
    const reAxis = kit.line(axes, 0, 0, 0, 0, { "stroke-width": 1.2 });
    const imAxis = kit.line(axes, 0, 0, 0, 0, { "stroke-width": 1.2 });
    const oneTick = kit.svg("g", {}, root);
    kit.line(oneTick, 0, -8, 0, 8, { class: "rf-stroke rf-text", "stroke-width": 2 });
    kit.text(oneTick, 6, 26, "1", { class: "rf-label rf-text" });
    const circle = kit.svg("circle", { class: "rf-stroke rf-text", "stroke-width": 2, "stroke-dasharray": "6 5" }, root);
    const centreDot = kit.svg("circle", { r: 5, class: "rf-fill rf-text" }, root);
    const chain = kit.svg("g", { class: "askr-hl-4" }, root);
    const sInfArrow = kit.arrow(chain, { "stroke-width": 3 });
    const sInfRing = kit.svg("circle", { r: 8, class: "rf-stroke", "stroke-width": 2.6 }, chain);
    const sInfLabel = kit.text(chain, 0, 0, "*S*_∞", { class: "rf-label" });
    const dots = model.dotSeries(root, "rf-accent", 4);
    const coupling = kit.svg("g", { class: "askr-hl-2" }, root);
    const diameter = kit.arrow(coupling, { "stroke-width": 3.4 });
    const diameterLabel = kit.text(coupling, 0, 0, "*Q*_{*l*}/*Q̂*_{*c*}", { class: "rf-label" });
    const resonance = kit.svg("circle", { r: 7.5, class: "rf-fill askr-hl-1" }, root);

    // The numbers column, filled step by step.
    const column = kit.svg("g", {}, root);
    const X = 548;
    const row = (y, from, label, value, className) => {
      const group = kit.svg("g", { class: className, "data-askr-from": from }, column);
      kit.text(group, X, y, label, { class: "rf-label rf-small" });
      kit.text(group, 750, y, value, { class: "rf-label rf-strong", "text-anchor": "end" });
    };
    row(40, 0, "*τ*", `${fit.tau.toFixed(1)} ns`, "askr-hl-4");
    // The angle fit, small, under the delay.
    const inset = kit.svg("g", { "data-askr-from": 1 }, column);
    const ibox = { left: X + 4, right: 750, top: 78, bottom: 168 };
    kit.text(inset, X, 66, say(ctx, "angle"), { class: "rf-label rf-small rf-muted" });
    kit.line(inset, ibox.left, ibox.bottom, ibox.right, ibox.bottom, { class: "rf-stroke rf-muted", "stroke-width": 1.2 });
    const fw = f.filter((_, i) => fit.inside[i]);
    const zw = free.filter((_, i) => fit.inside[i]);
    const th = model.unwrap(zw.map((p) => kit.phase(subtract(p, fit.centre))));
    const t0 = th[Math.floor(th.length / 2)];
    const ipx = (x) => kit.lerp(ibox.left, ibox.right, (x - fw[0]) / (fw[fw.length - 1] - fw[0]));
    const ipy = (t) => kit.lerp(ibox.bottom, ibox.top, (t - t0 + Math.PI) / kit.TURN);
    model.dotSeries(inset, "rf-accent", 3.5).set(fw.map((x, i) => [ipx(x), ipy(th[i])]));
    // The fitted θ₀ + 2 arctan(2Q_l(f − f_r)/f_r), on the data's branch of the angle.
    const branch = fit.theta0 + kit.TURN * Math.round((t0 - fit.theta0) / kit.TURN);
    const curve = fw.map((x) => [ipx(x), ipy(branch + 2 * Math.atan((2 * fit.ql * (x - fit.fr)) / fit.fr))]);
    kit.svg("path", { d: kit.polyline(curve), class: "rf-stroke askr-hl-1", "stroke-width": 2.2 }, inset);
    row(196, 1, "*ω*_{*r*}/2π", `${fit.fr.toFixed(5)} GHz`, "askr-hl-1");
    row(226, 1, "*Q*_{*l*}", model.q(fit.ql, 3), "askr-hl-1");
    row(266, 2, "|*S*_∞| = *a*_{env}", abs(fit.sInf).toFixed(3), "askr-hl-4");
    row(306, 3, "|*Q̂*_{*c*}|", model.q(fit.qcAbs, 3), "askr-hl-2");
    row(336, 3, "*φ*", `${fit.phi.toFixed(2)} rad`, "askr-hl-2");
    row(366, 3, "*Q*_{*c*}", model.q(fit.qc, 3), "askr-hl-2");
    row(406, 3, "*Q*_{*i*}", model.q(fit.qi, 3), "askr-hl-3");

    const resonanceFree = times(fit.sInf, fit.atResonance);
    return kit.timed(ctx, (step, seconds) => {
      const u = Number.isFinite(seconds) ? kit.easeInOut(seconds / MOVE) : 1;
      // Move 1: the delay comes off; move 3: the frame changes.
      const delay = step === 0 ? u : 1;
      const frameU = step < 2 ? 0 : step === 2 ? kit.easeInOut(Number.isFinite(seconds) ? (seconds - 0.8) / MOVE : 1) : 1;
      const points = raw.map((p, i) => {
        const z = model.removeDelay(f[i], p, fit.tau, delay);
        const a = toScreen(RAW, z);
        const b = toScreen(NORM, divide(z, fit.sInf));
        return [kit.lerp(a[0], b[0], frameU), kit.lerp(a[1], b[1], frameU)];
      });
      dots.set(points);
      const frame = { ox: kit.lerp(RAW.ox, NORM.ox, frameU), oy: kit.lerp(RAW.oy, NORM.oy, frameU) };
      const reach = { left: kit.lerp(220, 20, frameU), right: kit.lerp(230, 470, frameU), down: kit.lerp(220, 140, frameU), up: kit.lerp(220, 260, frameU) };
      kit.set(reAxis, { x1: frame.ox - reach.left, y1: frame.oy, x2: frame.ox + reach.right, y2: frame.oy });
      kit.set(imAxis, { x1: frame.ox, y1: frame.oy + reach.down, x2: frame.ox, y2: frame.oy - reach.up });
      kit.set(oneTick, { transform: `translate(${NORM.ox + NORM.scale} ${NORM.oy})`, opacity: frameU });
      // The fitted circle and centre, in whichever frame is showing.
      const cRaw = toScreen(RAW, fit.centre);
      const cNorm = toScreen(NORM, divide(fit.centre, fit.sInf));
      const radius = kit.lerp(fit.radius * RAW.scale, (fit.radius / abs(fit.sInf)) * NORM.scale, frameU);
      const showCircle = step >= 1;
      kit.set(circle, { cx: kit.lerp(cRaw[0], cNorm[0], frameU), cy: kit.lerp(cRaw[1], cNorm[1], frameU), r: radius, opacity: showCircle ? 1 : 0 });
      kit.set(centreDot, { cx: kit.lerp(cRaw[0], cNorm[0], frameU), cy: kit.lerp(cRaw[1], cNorm[1], frameU), opacity: showCircle ? 1 : 0 });
      // S∞ in the raw frame becomes the point 1 in the normalised frame.
      const sRaw = toScreen(RAW, fit.sInf);
      const sNorm = toScreen(NORM, complex(1));
      const sx = kit.lerp(sRaw[0], sNorm[0], frameU);
      const sy = kit.lerp(sRaw[1], sNorm[1], frameU);
      chain.setAttribute("opacity", step >= 2 ? String(1 - frameU) : "0");
      sInfArrow.to(frame.ox, frame.oy, sx, sy, 12);
      kit.set(sInfRing, { cx: sx, cy: sy });
      kit.set(sInfLabel, { x: sx + 14, y: sy + 26 });
      // The resonance point and, at the last move, the diameter.
      const rRaw = toScreen(RAW, resonanceFree);
      const rNorm = toScreen(NORM, fit.atResonance);
      const rx = kit.lerp(rRaw[0], rNorm[0], frameU);
      const ry = kit.lerp(rRaw[1], rNorm[1], frameU);
      kit.set(resonance, { cx: rx, cy: ry, opacity: step >= 1 ? 1 : 0 });
      if (step >= 3) {
        diameter.to(rx, ry, sNorm[0], sNorm[1], 13);
        kit.set(diameterLabel, { x: (rx + sNorm[0]) / 2 + 8, y: (ry + sNorm[1]) / 2 - 14, opacity: 1 });
      } else {
        diameter.to(0, 0, 0, 0);
        kit.set(diameterLabel, { opacity: 0 });
      }
    });
  });

  // ---- How much noise is too much? ----
  const D = model.DEVICE;
  const QI = model.lossOf(D).qi;
  const SNRS = [5, 7, 10, 14, 20, 28, 40, 57, 80, 113, 160, 226, 300];
  const REPEATS = 120;
  const bandCache = new Map();
  const frequenciesFor = (perLinewidth) => model.frequencies(4 * perLinewidth + 1, (2 * model.F_C) / D.ql);
  const quantile = (sorted, p) => {
    const x = p * (sorted.length - 1);
    const i = Math.floor(x);
    return sorted[i] + (sorted[Math.min(i + 1, sorted.length - 1)] - sorted[i]) * (x - i);
  };
  const spread = (perLinewidth, snr) => {
    const f = frequenciesFor(perLinewidth);
    const values = [];
    for (let k = 0; k < REPEATS; k += 1) {
      const z = model.normalisedSweep({ f, snr, seed: 7000 + 131 * k + Math.round(snr * 10) });
      const qi = model.fitCircle(f, z).qi;
      values.push(Number.isFinite(qi) && qi > 0 ? qi / QI : Infinity);
    }
    values.sort((a, b) => a - b);
    return { low: quantile(values, 0.16), middle: quantile(values, 0.5), high: quantile(values, 0.84) };
  };
  const bandFor = (perLinewidth) => {
    if (!bandCache.has(perLinewidth)) bandCache.set(perLinewidth, SNRS.map((snr) => ({ snr, ...spread(perLinewidth, snr) })));
    return bandCache.get(perLinewidth);
  };

  window.AskrMotion.define("sl-noise", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const snrInput = stage?.querySelector("#noise-snr");
    const pointsInput = stage?.querySelector("#noise-points");
    const snrOut = stage?.querySelector("#noise-snr-value");
    const pointsOut = stage?.querySelector("#noise-points-value");
    const fitOut = stage?.querySelector("#noise-fit");
    const spreadOut = stage?.querySelector("#noise-spread");
    const root = kit.canvas(host, 760, 460, say(ctx, "noiseAria"));
    kit.text(root, 756, 452, say(ctx, "synthetic"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const plane = kit.plane(root, { ox: 30, oy: 230, scale: 270, extent: { left: 10, right: 300, up: 200, down: 150 } });
    const ratio = D.ql / D.qcAbs / 2;
    const trueCentre = subtract(complex(1), polar(ratio, -D.phi));
    const [tcx, tcy] = plane.at(trueCentre);
    kit.svg("circle", { cx: tcx, cy: tcy, r: ratio * 270, class: "rf-stroke rf-muted", "stroke-width": 1.4 }, root);
    const [ux, uy] = plane.at(complex(1));
    kit.line(root, ux, uy - 7, ux, uy + 7, { class: "rf-stroke rf-text", "stroke-width": 2 });
    kit.text(root, ux + 4, uy + 24, "1", { class: "rf-label rf-small rf-text" });
    const fitted = kit.svg("circle", { class: "rf-stroke rf-text", "stroke-width": 2.2, "stroke-dasharray": "6 5" }, root);
    const dots = model.dotSeries(root, "rf-accent", 5);

    const chart = kit.svg("g", { "data-askr-from": 1 }, root);
    const box = { left: 420, right: 740, top: 60, bottom: 330 };
    const logX = (snr) => kit.lerp(box.left, box.right, (Math.log10(snr) - Math.log10(5)) / (Math.log10(300) - Math.log10(5)));
    const plot = kit.axes(chart, box, { x: [0, 1], y: [0.5, 2], yTicks: [0.5, 1, 1.5, 2], yFormat: String });
    for (const tick of [5, 10, 20, 40, 100, 300]) {
      kit.line(chart, logX(tick), box.bottom, logX(tick), box.bottom + 5, { class: "rf-stroke rf-muted", "stroke-width": 1.2 });
      kit.text(chart, logX(tick), box.bottom + 26, String(tick), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    }
    kit.text(chart, box.right, box.bottom + 50, say(ctx, "snrAxis"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    kit.text(chart, box.left - 50, box.top - 26, say(ctx, "band"), { class: "rf-label rf-small askr-hl-3" });
    const references = kit.svg("g", { class: "rf-muted" }, chart);
    // 20 labelled on its left, 40 on its right, so neither crosses a line;
    // the source line under the slide names the two thresholds.
    for (const [snr, key, side] of [[20, "reliable", -1], [40, "stable", 1]]) {
      kit.line(references, logX(snr), box.top, logX(snr), box.bottom, { class: "rf-stroke", "stroke-width": 1.3, "stroke-dasharray": "2 5" });
      kit.text(references, logX(snr) + 6 * side, box.top + 16, say(ctx, key), { class: "rf-label rf-small", "text-anchor": side < 0 ? "end" : "start" });
    }
    const area = kit.svg("path", { class: "rf-fill askr-hl-3", opacity: 0.22 }, chart);
    const median = kit.svg("path", { class: "rf-stroke askr-hl-3", "stroke-width": 2.6 }, chart);
    const cursor = kit.line(chart, 0, box.top, 0, box.bottom, { class: "rf-stroke rf-text", "stroke-width": 1.8 });

    let step = 0;
    const show = () => {
      // Two significant figures, so the slider lands on 5, 10, 20, 40, 300 exactly.
      const snr = Number((10 ** Number(snrInput?.value ?? 1.6)).toPrecision(2));
      const perLinewidth = Number(pointsInput?.value ?? 10);
      if (snrOut) snrOut.textContent = snr.toFixed(0);
      if (pointsOut) pointsOut.textContent = String(perLinewidth);
      const f = frequenciesFor(perLinewidth);
      const z = model.normalisedSweep({ f, snr, seed: 4242 });
      const fit = model.fitCircle(f, z);
      dots.set(z.map((p) => plane.at(p)));
      const [cx, cy] = plane.at(fit.centre);
      kit.set(fitted, { cx, cy, r: Math.max(0, fit.radius * 270) });
      if (fitOut) fitOut.textContent = Number.isFinite(fit.qi) && fit.qi > 0 ? model.q(fit.qi, 2) : "—";
      const band = bandFor(perLinewidth);
      const clip = (v) => Math.min(v, 2.1);
      const upper = band.map((b) => [logX(b.snr), plot.py(clip(b.high))]);
      const lower = band.map((b) => [logX(b.snr), plot.py(clip(b.low))]).reverse();
      kit.set(area, { d: `${kit.polyline([...upper, ...lower])} Z` });
      kit.set(median, { d: kit.polyline(band.map((b) => [logX(b.snr), plot.py(clip(b.middle))])) });
      kit.set(cursor, { x1: logX(snr), x2: logX(snr) });
      if (spreadOut) {
        if (step >= 1) {
          const here = spread(perLinewidth, snr);
          spreadOut.textContent = `${model.percent(here.low)} … ${model.percent(here.high)}`;
        } else {
          spreadOut.textContent = say(ctx, "hidden");
        }
      }
    };
    for (const control of [snrInput, pointsInput]) {
      control?.addEventListener("input", show);
      if (control) kit.keepKeys(control, kit.SLIDER_KEYS);
    }
    show();
    const draw = (k) => {
      step = k;
      show();
    };
    return { step: draw, still: show, redraw: show, stop: () => { step = 0; } };
  });
})();
