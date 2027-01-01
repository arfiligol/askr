// "Same cavity, different question": the measurement steps of an axion
// haloscope as Du et al. (2018, ADMX, arXiv:1804.05750) describe them: a
// network analyser measures the cavity's frequency and loaded Q in
// transmission (S₂₁) and its coupling in reflection (S₁₁); then the receiver
// records the power the cavity puts out, and the search looks for a narrow
// excess inside the cavity's linewidth.
//
// Everything drawn is synthetic and in units of the cavity's linewidth; no
// ADMX number is used.
(() => {
  const kit = window.FigureKit;

  const LABELS = {
    aria: {
      en: "Left, a synthetic transmission sweep of a cavity: a Lorentzian peak whose centre is the cavity frequency and whose width is its linewidth kappa. Right, after the next step, a synthetic power spectrum from the receiver over the same band, averaged over more and more spectra: the noise shrinks and a narrow synthetic excess, much narrower than the cavity's linewidth, stands out inside it.",
      "zh-TW": "左：腔體的合成穿透掃頻，一個 Lorentzian 峰，中心是腔體頻率，寬度是線寬 κ。右：下一步出現同一頻帶的接收鏈合成功率頻譜，平均的頻譜越來越多：雜訊變小，一個遠比腔體線寬窄的合成多餘功率在帶內浮現。"
    },
    sweep: { en: "1 · network analyser: |*S*_{21}|² through the cavity", "zh-TW": "1 · 網路分析儀：穿過腔體的 |*S*_{21}|²" },
    listen: { en: "2 · receiver: power out of the cavity", "zh-TW": "2 · 接收鏈：腔體輸出的功率" },
    detune: { en: "(*f* − *f*_{*c*})/(*κ*/2π)", "zh-TW": "(*f* − *f*_{*c*})/(*κ*/2π)" },
    fc: { en: "*f*_{*c*}", "zh-TW": "*f*_{*c*}" },
    kappa: { en: "*κ* = 2π*f*_{*c*}/*Q*_{*L*}", "zh-TW": "*κ* = 2π*f*_{*c*}/*Q*_{*L*}" },
    reflection: { en: "coupling from |*S*_{11}|, in reflection", "zh-TW": "耦合由反射的 |*S*_{11}| 量" },
    averages: { en: "spectra averaged", "zh-TW": "平均的頻譜數" },
    excess: { en: "synthetic excess, far narrower than *κ*", "zh-TW": "合成的多餘功率，遠比 *κ* 窄" },
    power: { en: "power / noise", "zh-TW": "功率 / 雜訊" },
    synthetic: { en: "synthetic data", "zh-TW": "合成資料" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);
  const AVERAGE = 5; // seconds to average from 1 to 10⁴ spectra
  const MAX_AVERAGES = 1e4;
  const BINS = 321;
  const EXCESS = { at: 0.18, width: 0.03, height: 0.05 }; // in linewidths; height over the noise

  window.AskrMotion.define("sl-haloscope", (host, ctx) => {
    const root = kit.canvas(host, 1184, 380, say(ctx, "aria"));
    kit.text(root, 1180, 374, say(ctx, "synthetic"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const noise = (seed) => {
      const uniform = kit.random(seed);
      return () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(kit.TURN * uniform());
    };

    // Left: the transmission peak, |S₂₁|² = 1/(1 + 4x²) with x in linewidths.
    const left = { left: 70, right: 500, top: 60, bottom: 290 };
    const lplot = kit.axes(root, left, { x: [-3, 3], y: [0, 1.15], xTicks: [-2, -1, 0, 1, 2], yTicks: [0, 0.5, 1], xFormat: (v) => String(v).replace("-", "−"), yFormat: String });
    kit.text(root, left.left - 40, 26, say(ctx, "sweep"), { class: "rf-label rf-small rf-text" });
    kit.text(root, left.right, left.bottom + 50, say(ctx, "detune"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    kit.svg("rect", { x: lplot.px(-0.5), y: left.top, width: lplot.px(0.5) - lplot.px(-0.5), height: left.bottom - left.top, class: "rf-fill askr-hl-1", opacity: 0.13 }, root);
    const peakNoise = noise(14);
    const xs = Array.from({ length: 121 }, (_, i) => -3 + (6 * i) / 120);
    const peak = (x) => 1 / (1 + 4 * x * x);
    kit.svg("path", { d: kit.dots(xs.map((x) => [lplot.px(x), lplot.py(peak(x) + 0.02 * peakNoise())])), class: "rf-stroke rf-accent", "stroke-width": 4.5, "stroke-linecap": "round" }, root);
    kit.svg("path", { d: kit.sample(lplot, peak, -3, 3, 241), class: "rf-stroke askr-hl-1", "stroke-width": 2.4 }, root);
    const kappaMark = kit.svg("g", { class: "askr-hl-1" }, root);
    kit.line(kappaMark, lplot.px(-0.5), lplot.py(0.5), lplot.px(0.5), lplot.py(0.5), { class: "rf-stroke", "stroke-width": 3 });
    kit.text(kappaMark, lplot.px(0.5) + 12, lplot.py(0.5) + 6, say(ctx, "kappa"), { class: "rf-label rf-small" });
    kit.text(kappaMark, lplot.px(0), left.top - 10, say(ctx, "fc"), { class: "rf-label rf-small", "text-anchor": "middle" });
    kit.text(root, left.left, left.bottom + 80, say(ctx, "reflection"), { class: "rf-label rf-small askr-hl-2" });

    // Right: the averaged power spectrum, revealed at step 1.
    const right = kit.svg("g", { "data-askr-from": 1 }, root);
    const rbox = { left: 680, right: 1160, top: 60, bottom: 290 };
    const rplot = kit.axes(right, rbox, { x: [-1, 1], y: [0.8, 1.2], xTicks: [-1, -0.5, 0, 0.5, 1], yTicks: [0.9, 1, 1.1], xFormat: (v) => String(v).replace("-", "−"), yFormat: String });
    kit.text(right, rbox.left - 40, 26, say(ctx, "listen"), { class: "rf-label rf-small rf-text" });
    kit.text(right, rbox.left - 10, rbox.top - 12, say(ctx, "power"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    kit.text(right, rbox.right, rbox.bottom + 50, say(ctx, "detune"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    kit.svg("rect", { x: rplot.px(-0.5), y: rbox.top, width: rplot.px(0.5) - rplot.px(-0.5), height: rbox.bottom - rbox.top, class: "rf-fill askr-hl-1", opacity: 0.13 }, right);
    const bins = Array.from({ length: BINS }, (_, i) => -1 + (2 * i) / (BINS - 1));
    const draws = (() => {
      const g = noise(1804);
      return bins.map(() => g());
    })();
    const excess = (x) => EXCESS.height * Math.exp(-(((x - EXCESS.at) / EXCESS.width) ** 2));
    const spectrum = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 2 }, right);
    const counter = kit.text(right, rbox.right, rbox.top - 18, "", { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const callout = kit.svg("g", { class: "rf-accent", "data-askr-from": 2 }, right);
    kit.svg("circle", { cx: rplot.px(EXCESS.at), cy: rplot.py(1 + EXCESS.height), r: 16, class: "rf-stroke", "stroke-width": 2 }, callout);
    kit.line(callout, rplot.px(EXCESS.at) + 14, rplot.py(1 + EXCESS.height) - 12, rplot.px(EXCESS.at) + 40, rbox.top + 22, { class: "rf-stroke", "stroke-width": 1.4 });
    kit.text(callout, rbox.right, rbox.top + 16, say(ctx, "excess"), { class: "rf-label rf-small", "text-anchor": "end" });

    return kit.timed(ctx, (step, seconds) => {
      const u = step === 1 && Number.isFinite(seconds) ? kit.clamp(seconds / AVERAGE) : step >= 1 ? 1 : 0;
      const averages = 10 ** (Math.log10(MAX_AVERAGES) * u);
      // One fixed draw per bin, scaled as the mean of N spectra: σ/√N.
      const sigma = 0.6 / Math.sqrt(averages);
      kit.set(spectrum, { d: kit.polyline(bins.map((x, i) => [rplot.px(x), rplot.py(1 + excess(x) + sigma * draws[i])])) });
      kit.write(counter, `${say(ctx, "averages")}: ${averages < 10 ? Math.round(averages) : kit.power(10 ** Math.round(Math.log10(averages)))}`);
    });
  });
})();
