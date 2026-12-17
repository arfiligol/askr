// "The resonant JPA" and "Gain costs bandwidth": the reflection gain of a
// pumped resonator, from Roy & Devoret (2016) Eqs. (58), (62), (63) and (65)
// (FwmKit.jpaGain). Illustrative: κ/2π = 200 MHz, the pump at the centre.
(() => {
  const kit = window.FigureKit;
  const model = window.FwmKit;

  const LABELS = {
    jpaAria: {
      en: "Top: a resonator with a junction, on the end of a line. A signal and a strong pump go in; the signal comes back amplified, with an idler. Bottom: the reflection gain in dB against the signal's detuning from the pump, in MHz. Raising the pump strength rho makes the peak taller and narrower; at rho near one the gain diverges.",
      "zh-TW": "上：一個帶 junction 的共振器，接在一條線的末端。訊號與很強的 pump 送進去；訊號被放大後反射回來，旁邊多了一個 idler。下：反射增益（dB）對訊號與 pump 的頻率差（MHz）。pump 強度 ρ 越大，峰越高、越窄；ρ 接近 1 時增益發散。"
    },
    detuning: { en: "*f*_s − *f*_p (MHz)", "zh-TW": "*f*_s − *f*_p（MHz）" },
    gain: { en: "*G* (dB)", "zh-TW": "*G*（dB）" },
    line: { en: "line", "zh-TW": "傳輸線" },
    resonator: { en: "resonator + junction", "zh-TW": "共振器 + junction" },
    kappa: { en: "*κ*/2π = 200 MHz", "zh-TW": "*κ*/2π = 200 MHz" },
    // The width readout when the peak is below 3 dB: no half-maximum crossing.
    noWidth: { en: "none (peak < 3 dB)", "zh-TW": "無（峰值 < 3 dB）" },
    bandwidthAria: {
      en: "Left: reflection gain curves for peak gains of 10, 15, 20 and 25 dB: the taller the peak, the narrower the curve. Right: the full width at half maximum divided by kappa, against the peak gain; the points lie on one over the square root of the peak gain.",
      "zh-TW": "左：峰值增益 10、15、20、25 dB 的反射增益曲線：峰越高，曲線越窄。右：半高全寬除以 κ，對峰值增益作圖；各點落在 1/√G₀ 上。"
    },
    widthAxis: { en: "*B*/*κ*", "zh-TW": "*B*/*κ*" },
    peakAxis: { en: "*G*_0 (dB)", "zh-TW": "*G*_0（dB）" },
    tradeoff: { en: "√*G*_0 · *B* = *κ*", "zh-TW": "√*G*_0 · *B* = *κ*" },
    illustrative: { en: "illustrative", "zh-TW": "示意" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);
  const KAPPA = model.JPA.kappa * 1e3; // MHz
  const SPAN = 400; // MHz either side

  // A reflection amplifier: a line from the left ends on a resonator with a
  // junction; signal and pump go in, signal and idler come back.
  const schematic = (root, ctx, x, y) => {
    const group = kit.svg("g", {}, root);
    kit.line(group, x, y, x + 300, y, { class: "rf-stroke rf-muted", "stroke-width": 3 });
    kit.line(group, x, y + 14, x + 300, y + 14, { class: "rf-stroke rf-muted", "stroke-width": 3 });
    kit.text(group, x - 14, y + 13, say(ctx, "line"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    kit.svg("rect", { x: x + 300, y: y - 28, width: 110, height: 70, rx: 6, class: "rf-stroke rf-accent", "stroke-width": 2.4 }, group);
    // The junction's cross inside the resonator box.
    kit.line(group, x + 343, y - 6, x + 367, y + 20, { class: "rf-stroke rf-accent", "stroke-width": 3 });
    kit.line(group, x + 367, y - 6, x + 343, y + 20, { class: "rf-stroke rf-accent", "stroke-width": 3 });
    kit.text(group, x + 355, y + 66, say(ctx, "resonator"), { class: "rf-label rf-small rf-accent", "text-anchor": "middle" });
    const arrow = (y0, length, className, label, out) => {
      const a = kit.arrow(group, { class: `rf-stroke ${className}`, "stroke-width": out ? 4 : 2.6 });
      if (out) a.to(x + 270, y0, x + 270 - length, y0, 11);
      else a.to(x + 40, y0, x + 40 + length, y0, 11);
      kit.text(group, out ? x + 270 - length - 8 : x + 40 + length + 8, y0 + 6, label, { class: `rf-label rf-small ${className}`, "text-anchor": out ? "end" : "start" });
    };
    arrow(y - 20, 70, "askr-hl-1", "*ω*_p", false);
    arrow(y - 44, 70, "askr-hl-2", "*ω*_s", false);
    arrow(y + 38, 110, "askr-hl-2", "*G* · *ω*_s", true);
    arrow(y + 58, 70, "askr-hl-3", "*ω*_i", true);
    return group;
  };

  // ---- The resonant JPA ----
  const GLIDE = 1.6; // seconds for ρ to glide to 20 dB
  const TARGET = model.rhoFor(100);
  window.AskrMotion.define("fw-jpa", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const slider = stage?.querySelector("#jpa-rho");
    const output = stage?.querySelector("#jpa-rho-value");
    const peakOut = stage?.querySelector("#jpa-peak");
    const widthOut = stage?.querySelector("#jpa-width");
    const root = kit.canvas(host, 760, 420, say(ctx, "jpaAria"));
    schematic(root, ctx, 150, 60);
    const plot = kit.axes(root, { left: 80, right: 730, top: 182, bottom: 366 }, {
      x: [-SPAN, SPAN], y: [0, 32], xTicks: [-400, -200, 0, 200, 400], yTicks: [0, 10, 20, 30],
      xFormat: (v) => model.minus(v), yFormat: String
    });
    kit.text(root, 70, 170, say(ctx, "gain"), { class: "rf-label rf-small askr-hl-2", "text-anchor": "end" });
    kit.text(root, 730, 414, say(ctx, "detuning"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    kit.text(root, 730, 170, say(ctx, "kappa"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const curve = kit.svg("path", { class: "rf-stroke askr-hl-2", "stroke-width": 3.4 }, root);
    const width = kit.svg("g", { class: "rf-text" }, root);
    const widthBar = kit.line(width, 0, 0, 0, 0, { class: "rf-stroke", "stroke-width": 2, "stroke-dasharray": "4 4" });
    const widthText = kit.text(width, 0, 0, "*B*", { class: "rf-label rf-small", "text-anchor": "start" });

    let from = null;
    let gliding = false;
    const read = () => Number(slider?.value ?? 0.5);
    const show = (rho) => {
      const g = (f) => model.dB(model.jpaGain((2 * f) / KAPPA, rho));
      kit.set(curve, { d: model.trace(plot, g, -SPAN, SPAN, 801) });
      const peak = model.jpaPeak(rho);
      const half = (model.jpaWidth(rho) * KAPPA) / 2; // MHz either side; NaN when there is no half maximum
      const level = model.dB(peak / 2);
      const shown = Number.isFinite(half);
      // The bar stays inside the plot when the width is wider than its span.
      const edge = Math.min(half, SPAN);
      kit.set(width, { opacity: shown ? 1 : 0 });
      if (shown) {
        kit.set(widthBar, { x1: plot.px(-edge), x2: plot.px(edge), y1: plot.py(level), y2: plot.py(level) });
        const inside = edge < SPAN;
        kit.set(widthText, { x: plot.px(edge) + (inside ? 8 : -8), y: plot.py(level) + 6, "text-anchor": inside ? "start" : "end" });
      }
      if (output) output.textContent = rho.toFixed(3);
      if (peakOut) peakOut.textContent = `${model.dB(peak).toFixed(1)} dB`;
      if (widthOut) widthOut.textContent = shown ? `${Math.round(2 * half)} MHz` : say(ctx, "noWidth");
    };
    const timer = kit.timed(ctx, (step, seconds) => {
      let rho = read();
      if (gliding) {
        const u = kit.easeInOut(seconds / GLIDE);
        rho = kit.lerp(from, TARGET, u);
        if (slider) slider.value = rho.toFixed(3);
        if (u >= 1) gliding = false;
      }
      show(rho);
    }, {
      onStep(next, previous) {
        if (next >= 1 && previous < 1) {
          from = read();
          gliding = true;
        } else if (next < 1 && previous >= 1 && from !== null) {
          gliding = false;
          if (slider) slider.value = from.toFixed(3);
          from = null;
        }
      }
    });
    slider?.addEventListener("input", () => {
      gliding = false;
      timer.render();
    });
    if (slider) kit.keepKeys(slider, kit.SLIDER_KEYS);
    return {
      ...timer,
      stop() {
        if (from !== null && slider) slider.value = from.toFixed(3);
        from = null;
        gliding = false;
        timer.stop();
      }
    };
  });

  // ---- Gain costs bandwidth ----
  const PEAKS = [10, 15, 20, 25]; // dB
  const DRAW = 0.7; // seconds per curve
  window.AskrMotion.define("fw-bandwidth", (host, ctx) => {
    const root = kit.canvas(host, 1184, 354, say(ctx, "bandwidthAria"));
    const left = kit.axes(root, { left: 80, right: 620, top: 30, bottom: 300 }, {
      x: [-SPAN, SPAN], y: [0, 27], xTicks: [-400, -200, 0, 200, 400], yTicks: [0, 10, 20], xFormat: (v) => model.minus(v), yFormat: String
    });
    kit.text(root, 80, 16, say(ctx, "gain"), { class: "rf-label rf-small askr-hl-2", "text-anchor": "middle" });
    kit.text(root, 620, 348, say(ctx, "detuning"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const curves = PEAKS.map((peak, k) => {
      const rho = model.rhoFor(10 ** (peak / 10));
      const path = kit.svg("path", { class: "rf-stroke askr-hl-2", "stroke-width": 3, opacity: 0.4 + 0.2 * k }, root);
      // Each label sits level with its peak, 60 MHz out, where every curve is
      // already low, with a dotted leader back to the peak.
      const label = kit.svg("g", { class: "askr-hl-2" }, root);
      kit.line(label, left.px(0) + 6, left.py(peak), left.px(52), left.py(peak), { class: "rf-stroke", "stroke-width": 1.4, "stroke-dasharray": "2 4" });
      kit.text(label, left.px(58), left.py(peak) + 6, `${peak} dB`, { class: "rf-label rf-small" });
      return { rho, path, label, peak };
    });

    // Right: B/κ against G₀, the trade-off √G₀ · B = κ, and the exact widths.
    const panel = kit.svg("g", { "data-askr-from": 1 }, root);
    const right = kit.axes(panel, { left: 760, right: 1150, top: 30, bottom: 300 }, {
      x: [5, 30], y: [0, 0.6], xTicks: [10, 20, 30], yTicks: [0, 0.2, 0.4, 0.6], yFormat: String
    });
    kit.text(panel, 760, 16, say(ctx, "widthAxis"), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    kit.text(panel, 1150, 348, say(ctx, "peakAxis"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    kit.svg("path", { d: model.trace(right, (g) => 1 / Math.sqrt(10 ** (g / 10)), 5, 30), class: "rf-stroke rf-accent", "stroke-width": 3 }, panel);
    kit.text(panel, right.px(13), right.py(0.42), say(ctx, "tradeoff"), { class: "rf-label rf-accent" });
    // The exact widths of the four curves on the left, one dot each.
    kit.svg("path", {
      d: kit.dots(PEAKS.map((peak) => [right.px(peak), right.py(model.jpaWidth(model.rhoFor(10 ** (peak / 10))))])),
      class: "rf-stroke askr-hl-2", "stroke-width": 11, "stroke-linecap": "round"
    }, panel);
    kit.text(root, 1150, 16, say(ctx, "illustrative"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });

    return kit.timed(ctx, (step, seconds) => {
      const t = step === 0 && Number.isFinite(seconds) ? seconds : Infinity;
      curves.forEach(({ rho, path, label }, k) => {
        const u = kit.clamp((t - k * DRAW) / DRAW);
        kit.set(path, { d: u > 0 ? model.trace(left, (f) => model.dB(model.jpaGain((2 * f) / KAPPA, rho)), -SPAN, -SPAN + 2 * SPAN * u, Math.max(2, Math.round(601 * u))) : "" });
        kit.set(label, { opacity: u >= 1 ? 1 : 0 });
      });
    });
  });
})();
