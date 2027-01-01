// Backup "From the quartic to coupled modes": the three regimes of the
// coupled-mode solution, G = 1 + γ²S(x)² (FwmKit.signalGain, after O'Brien et
// al. 2014, Eqs. 3 and 27), against γx for |Δk|/2γ = 0, 1 and 2.
(() => {
  const kit = window.FigureKit;
  const model = window.FwmKit;

  const LABELS = {
    aria: {
      en: "The signal's gain in dB against gamma times x, for three mismatches. With no mismatch it grows exponentially, as e to the 2 gamma x over 4. When the mismatch equals two gamma it grows only as one plus gamma x squared. When the mismatch is four gamma it oscillates and stays near zero dB.",
      "zh-TW": "三種失配下，訊號增益（dB）對 γx 作圖。沒有失配時指數成長，像 e^{2γx}/4。失配等於 2γ 時，只按 1 + (γx)² 成長。失配是 4γ 時來回振盪，停在 0 dB 附近。"
    },
    gain: { en: "*G* (dB)", "zh-TW": "*G*（dB）" },
    gx: { en: "*γx*", "zh-TW": "*γx*" },
    exp: { en: "Δ*k* = 0: e^{2*γx*}/4", "zh-TW": "Δ*k* = 0：e^{2*γx*}/4" },
    edge: { en: "|Δ*k*| = 2*γ*: 1 + (*γx*)^2", "zh-TW": "|Δ*k*| = 2*γ*：1 + (*γx*)^2" },
    osc: { en: "|Δ*k*| = 4*γ*: sin^2", "zh-TW": "|Δ*k*| = 4*γ*：sin^2" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);
  const DRAW = 1.6;

  window.AskrMotion.define("fw-regimes", (host, ctx) => {
    const root = kit.canvas(host, 470, 420, say(ctx, "aria"));
    const plot = kit.axes(root, { left: 60, right: 450, top: 40, bottom: 366 }, {
      x: [0, 3], y: [0, 22], xTicks: [0, 1, 2, 3], yTicks: [0, 5, 10, 15, 20], yFormat: String
    });
    kit.text(root, 60, 22, say(ctx, "gain"), { class: "rf-label rf-small askr-hl-2", "text-anchor": "middle" });
    kit.text(root, 450, 414, say(ctx, "gx"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const cases = [
      { dk: 0, dash: null, key: "exp", row: 20.5 },
      { dk: 2, dash: "9 6", key: "edge", row: 17.5 },
      { dk: 4, dash: "3 5", key: "osc", row: 14.5 }
    ].map((item) => {
      // A legend at the top left, where every curve is still low: a sample of
      // the curve's dash, then its name.
      const label = kit.svg("g", { class: "askr-hl-2" }, root);
      kit.line(label, plot.px(0.08), plot.py(item.row) - 6, plot.px(0.38), plot.py(item.row) - 6, { class: "rf-stroke", "stroke-width": 3, "stroke-dasharray": item.dash });
      kit.text(label, plot.px(0.46), plot.py(item.row), say(ctx, item.key), { class: "rf-label rf-small" });
      return { ...item, label, path: kit.svg("path", { class: "rf-stroke askr-hl-2", "stroke-width": 3, "stroke-dasharray": item.dash }, root) };
    });
    return kit.timed(ctx, (step, seconds) => {
      const u = step >= 3 ? (step === 3 && Number.isFinite(seconds) ? kit.clamp(seconds / DRAW) : 1) : 0;
      for (const { dk, path, label } of cases) {
        kit.set(path, { d: u > 0 ? model.trace(plot, (x) => model.dB(model.signalGain(1, dk, x)), 0, 3 * u, Math.max(2, Math.round(301 * u))) : "" });
        kit.set(label, { opacity: u >= 1 ? 1 : 0 });
      }
    });
  });
})();
