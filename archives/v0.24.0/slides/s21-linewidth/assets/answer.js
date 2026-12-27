// "One sweep, four numbers": the raw synthetic sweep in three views draws
// itself, then settles into the four numbers the fit reads from it (the fit of
// "Fitting in four moves": S21Kit.fitSweep, after SCQ Design KB ·
// resonator-spectroscopy).
(() => {
  const kit = window.FigureKit;
  const model = window.S21Kit;

  const LABELS = {
    aria: {
      en: "Left, one synthetic frequency sweep in three views: the magnitude of S21, its phase, and the IQ plane, drawn point by point. Then the data fade, the resonance and one linewidth are marked, and four numbers appear on the right: the resonance frequency and the loaded Q, the coupling Q and the internal Q.",
      "zh-TW": "左：同一組合成掃頻的三種畫法：S21 的大小、相位與 IQ 平面，一點一點畫出。接著資料淡出，標出共振頻率與一個線寬的範圍，右邊出現四個數：共振頻率與 負載 Q、耦合 Q 與內部 Q。"
    },
    resonance: { en: "resonance", "zh-TW": "共振頻率" },
    loaded: { en: "loaded *Q*, all losses", "zh-TW": "負載 *Q*，所有損耗" },
    coupling: { en: "coupling *Q*, to the line", "zh-TW": "耦合 *Q*，漏到線上" },
    internal: { en: "internal *Q*, the resonator's own", "zh-TW": "內部 *Q*，共振器自己的" },
    synthetic: { en: "synthetic data", "zh-TW": "合成資料" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);
  const DRAW = 3; // seconds to draw the sweep
  const STAGGER = 0.35; // seconds between the cards

  window.AskrMotion.define("sl-four-numbers", (host, ctx) => {
    const data = model.sweep();
    const { f, raw } = data;
    const fit = model.fitSweep(f, raw);
    const root = kit.canvas(host, 1184, 400, say(ctx, "aria"));
    const data3 = kit.svg("g", {}, root);
    const views = model.sweepViews(data3, ctx, f, {
      magnitude: { box: { left: 70, right: 360, top: 40, bottom: 150 }, y: [0, 0.5], ticks: [0, 0.4] },
      phase: { box: { left: 70, right: 360, top: 226, bottom: 336 }, y: [-4.6, 2.6], ticks: [-Math.PI, 0] },
      iq: { ox: 560, oy: 190, scale: 340, extent: { left: 160, right: 160, up: 160, down: 160 } }
    });
    kit.text(root, 720, 392, say(ctx, "synthetic"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });

    // Four cards on the right.
    const cards = [
      { key: "resonance", symbol: "*ω*_{*r*}/2π", value: `${fit.fr.toFixed(4)} GHz`, className: "askr-hl-1" },
      { key: "loaded", symbol: "*Q*_{*l*}", value: model.q(fit.ql, 3), className: "askr-hl-1" },
      { key: "coupling", symbol: "*Q*_{*c*}", value: model.q(fit.qc, 3), className: "askr-hl-2" },
      { key: "internal", symbol: "*Q*_{*i*}", value: model.q(fit.qi, 3), className: "askr-hl-3" }
    ].map((card, k) => {
      const y = 20 + k * 92;
      const group = kit.svg("g", { class: card.className }, root);
      kit.svg("rect", { x: 780, y, width: 396, height: 78, rx: 4, class: "rf-fill rf-surface", opacity: 0.7 }, group);
      kit.svg("rect", { x: 780, y, width: 5, height: 78, class: "rf-fill" }, group);
      kit.text(group, 800, y + 30, say(ctx, card.key), { class: "rf-label rf-small rf-muted" });
      kit.text(group, 800, y + 62, card.symbol, { class: "rf-label rf-big" });
      kit.text(group, 1160, y + 62, card.value, { class: "rf-label rf-big rf-strong", "text-anchor": "end" });
      return group;
    });
    // Where the resonance numbers are read, left undimmed when the data fade:
    // the linewidth band on both frequency plots and the resonance point on the
    // IQ trace. The split into Q_c and Q_i needs the circle, later in the talk.
    const marks = kit.svg("g", { class: "askr-hl-1" }, root);
    const half = fit.fr / fit.ql / 2;
    for (const [plot, box] of [[views.mag, { top: 40, bottom: 150 }], [views.ph, { top: 226, bottom: 336 }]]) {
      const x0 = plot.px(fit.fr - half);
      kit.svg("rect", { x: x0, y: box.top, width: plot.px(fit.fr + half) - x0, height: box.bottom - box.top, class: "rf-fill", opacity: 0.18 }, marks);
      kit.line(marks, plot.px(fit.fr), box.top, plot.px(fit.fr), box.bottom, { class: "rf-stroke", "stroke-width": 1.6 });
    }
    const iRes = Math.round((f.length - 1) / 2);
    const [rx, ry] = views.iq.at(raw[iRes]);
    kit.svg("circle", { cx: rx, cy: ry, r: 6, class: "rf-fill" }, marks);

    return kit.timed(ctx, (step, seconds) => {
      const t = Number.isFinite(seconds) ? seconds : Infinity;
      const drawn = step === 0 ? Math.round(f.length * kit.clamp(t / DRAW)) : f.length;
      views.draw(raw, { shown: f.map((_, i) => i < drawn) });
      views.cursor(null);
      kit.set(data3, { opacity: step >= 1 ? kit.lerp(1, 0.4, kit.easeInOut(t / 0.9)) : 1 });
      cards.forEach((card, k) => {
        const u = step >= 1 ? kit.easeOut((t - 0.3 - k * STAGGER) / 0.5) : 0;
        kit.set(card, { opacity: u.toFixed(3), transform: `translate(${(1 - u) * 24} 0)` });
      });
      kit.set(marks, { opacity: step >= 1 ? kit.easeOut(t / 0.6).toFixed(3) : 0 });
    });
  });
})();
