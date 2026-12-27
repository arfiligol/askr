// Design figures: "Which band keeps transmission?", "Deep, but off target" and
// "Two layers".
//
// SCQ Design KB · purcell-filter: the bandpass Lorentzian (eq-lorentzian), a
// shared filter whose passband holds several readout resonators (Jeffrey et
// al. 2014, Q_F = 30) and one filter per resonator (Heinsoo et al. 2018,
// κ_f/2π = 40 MHz). The notch is the lumped coupling zero of "Capacitive meets
// inductive", 10 MHz below the real axis (illustrative). Protection factors
// compare κ(ω_q) with κ_r, as the KB's suppression factor does, so the share
// (g/Δ)² cancels.
(() => {
  const kit = window.FigureKit;
  const model = window.PurcellKit;

  const LABELS = {
    bandsAria: {
      en: "A frequency axis with the qubit frequency, the readout frequency and a neighbouring qubit's readout frequency. Above each, the room's choice: keep or block. The reveal shows the answer and two filter shapes: one shared filter whose passband holds both readout frequencies, and one filter per resonator that passes only its own.",
      "zh-TW": "頻率軸上標出 qubit 頻率、讀出頻率與鄰近 qubit 的讀出頻率，上方是大家的選擇：保留或擋下。揭曉時顯示答案與兩種 filter 的形狀：一個共用的 filter，通帶容下兩個讀出頻率；每個 resonator 各配一個 filter，只讓自己的通過。"
    },
    neighbour: { en: "neighbour's readout", "zh-TW": "鄰近的讀出" },
    keep: { en: "keep", "zh-TW": "保留" },
    block: { en: "block", "zh-TW": "擋下" },
    unsure: { en: "?", "zh-TW": "?" },
    room: { en: "the room:", "zh-TW": "大家選：" },
    answer: { en: "answer:", "zh-TW": "答案：" },
    depends: { en: "depends", "zh-TW": "看設計" },
    shared: { en: "shared filter, *Q*_{*F*} = 30", "zh-TW": "共用 filter，*Q*_{*F*} = 30" },
    own: { en: "one filter per resonator, *κ*_{*f*}/2π = 40 MHz", "zh-TW": "每個 resonator 一個 filter，*κ*_{*f*}/2π = 40 MHz" },
    passAxis: { en: "filter passband (normalised)", "zh-TW": "filter 通帶（歸一化）" },
    frequency: { en: "*ω*/2π (GHz)", "zh-TW": "*ω*/2π（GHz）" },
    offAria: {
      en: "Protection against Purcell decay, on a logarithmic scale, against the qubit's offset from the notch's zero. The notch protects far more near the zero and falls off as the offset squared; the bandpass filter gives about a hundredfold everywhere, a little more below the zero and a little less above. The notch wins from about 84 MHz below the zero to about 103 MHz above it.",
      "zh-TW": "對 Purcell 衰減的保護倍數（對數座標），對 qubit 偏離零點的距離作圖。凹口在零點附近保護得多得多，隨偏移的平方下降；bandpass filter 到處都是約一百倍，零點以下略多、以上略少。從零點以下約 84 MHz 到以上約 103 MHz，凹口勝。"
    },
    protection: { en: "protection *κ*_{*r*}/*κ*(*ω*_{*q*}) (log)", "zh-TW": "保護倍數 *κ*_{*r*}/*κ*(*ω*_{*q*})（對數）" },
    offset: { en: "qubit offset from the zero *δ*/2π (MHz)", "zh-TW": "qubit 偏離零點 *δ*/2π（MHz）" },
    notch: { en: "notch", "zh-TW": "凹口" },
    bandpass: { en: "bandpass", "zh-TW": "bandpass" },
    notchWins: { en: "notch wins", "zh-TW": "凹口勝" },
    bandpassWins: { en: "bandpass wins", "zh-TW": "bandpass 勝" },
    layersAria: {
      en: "The loss rate kappa against frequency on a logarithmic scale: without a filter, with the bandpass filter, and with the bandpass filter and the notch at the qubit frequency. Readouts give the Purcell-limited T1 for each.",
      "zh-TW": "損耗率 κ 對頻率作圖，縱軸取對數：沒有 filter、接上 bandpass filter、bandpass filter 加上 qubit 頻率的凹口。讀數是各自 Purcell 限制的 T1。"
    },
    kappaAxis: { en: "*κ*(*ω*)/2π (MHz, log)", "zh-TW": "*κ*(*ω*)/2π（MHz，對數）" },
    noFilter: { en: "no filter", "zh-TW": "沒有 filter" },
    bandpassOnly: { en: "bandpass", "zh-TW": "bandpass" },
    both: { en: "bandpass + notch", "zh-TW": "bandpass + 凹口" },
    t1: { en: "Purcell-limited *T*_1 at *ω*_{*q*}", "zh-TW": "*ω*_{*q*} 的 Purcell 限制 *T*_1" },
    otherLoss: { en: "Purcell channel only; other losses set the real *T*_1", "zh-TW": "只算 Purcell 通道；真正的 *T*_1 由其他損耗決定" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);

  // ---- Which band keeps transmission? ----
  const F_NEIGHBOUR = 7.2; // a neighbouring qubit's readout resonator (illustrative)
  const SHARED = { centre: 7.1, width: 7.1 / 30 }; // Q_F = 30 (Jeffrey et al. 2014)
  const OWN = { centre: model.F_R, width: 0.04 }; // κ_f/2π = 40 MHz (Heinsoo et al. 2018)
  const pass = (filter) => (f) => 1 / (1 + (4 * (f - filter.centre) ** 2) / filter.width ** 2);

  window.AskrMotion.define("pf-bands", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const controls = [
      { id: "band-qubit", f: model.F_Q, symbol: "*ω*_{*q*}", className: "askr-hl-1", answer: "block" },
      { id: "band-readout", f: model.F_R, symbol: "*ω*_{*r*}", className: "askr-hl-2", answer: "keep" },
      { id: "band-neighbour", f: F_NEIGHBOUR, symbol: "*ω*_{*r*}′", className: "askr-hl-2", answer: "depends" }
    ].map((band) => ({ ...band, input: stage?.querySelector(`#${band.id}`), output: stage?.querySelector(`#${band.id}-value`) }));
    const root = kit.canvas(host, 720, 430, say(ctx, "bandsAria"));
    const BOX = { left: 70, right: 700, top: 150, bottom: 360 };
    const plot = model.axes(root, BOX, {
      x: [5.6, 7.6], y: [0, 1.1], xTicks: [5.75, 6, 6.25, 6.5, 6.75, 7, 7.25, 7.5].filter((v) => Number.isInteger(v * 2)), yTicks: [0, 1],
      xFormat: (v) => v.toFixed(1)
    });
    kit.text(root, BOX.right, BOX.bottom + 52, say(ctx, "frequency"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });

    const shapes = kit.svg("g", { class: "askr-hl-3", "data-askr-from": 1 }, root);
    kit.svg("path", { d: model.sample(plot, pass(SHARED), 5.6, 7.6, 401), class: "rf-stroke", "stroke-width": 2.6 }, shapes);
    kit.svg("path", { d: model.sample(plot, pass(OWN), 5.6, 7.6, 801), class: "rf-stroke", "stroke-width": 2.2, "stroke-dasharray": "6 5" }, shapes);
    kit.text(shapes, plot.px(6.3), plot.py(0.62), say(ctx, "shared"), { class: "rf-label rf-small", "text-anchor": "end" });
    kit.text(shapes, plot.px(6.3), plot.py(0.62) + 24, say(ctx, "own"), { class: "rf-label rf-small", "text-anchor": "end" });
    kit.text(shapes, BOX.left, BOX.top - 8, say(ctx, "passAxis"), { class: "rf-label rf-small" });

    // Per frequency: the marker, the room's choice, and the answer.
    const rows = controls.map((band, index) => {
      const group = kit.svg("g", { class: band.className }, root);
      kit.line(group, plot.px(band.f), BOX.top - 4, plot.px(band.f), BOX.bottom, { "stroke-width": 1.8, "stroke-dasharray": index === 2 ? "2 4" : "5 4" });
      const x = plot.px(band.f);
      kit.text(group, x, 28, band.symbol, { class: "rf-label rf-strong", "text-anchor": "middle" });
      const room = kit.text(group, x, 60, "", { class: "rf-label rf-small", "text-anchor": "middle" });
      const answer = kit.text(group, x, 92, "", { class: "rf-label rf-small rf-strong", "text-anchor": "middle", "data-askr-from": 1 });
      return { band, room, answer };
    });
    kit.text(root, 0, 60, say(ctx, "room"), { class: "rf-label rf-small rf-muted" });
    kit.text(root, 0, 92, say(ctx, "answer"), { class: "rf-label rf-small rf-muted", "data-askr-from": 1 });
    const choice = (value) => (value === "0" ? "block" : value === "2" ? "keep" : "unsure");

    const render = () => {
      for (const { band, room, answer } of rows) {
        const picked = choice(band.input?.value ?? "1");
        if (band.output) band.output.textContent = say(ctx, picked);
        kit.write(room, say(ctx, picked));
        kit.write(answer, say(ctx, band.answer));
        if (band.answer === "depends") kit.set(answer, { x: plot.px(band.f) - 8, "text-anchor": "start" });
      }
    };
    for (const { input } of controls) {
      input?.addEventListener("input", render);
      if (input) kit.keepKeys(input, kit.SLIDER_KEYS);
    }
    render();
    return { step: render, redraw: render, still: render };
  });

  // ---- Deep, but off target ----
  const protectionNotch = (delta) => 1 / model.notch(model.F_Q + delta, model.F_Q);
  const protectionBandpass = (delta) => model.KAPPA_R / model.kappaBandpass(model.F_Q + delta);
  // Where the notch stops winning, found on each side on its own: neither curve
  // is symmetric about the zero (the bandpass protects more below the qubit,
  // farther from ω_f), so the two edges differ (about −84 and +103 MHz).
  const crossing = (direction) => {
    let inside = 0;
    let outside = 0.5 * direction;
    for (let i = 0; i < 60; i += 1) {
      const middle = (inside + outside) / 2;
      if (protectionNotch(middle) > protectionBandpass(middle)) inside = middle;
      else outside = middle;
    }
    return inside * 1000; // MHz
  };
  const NOTCH_FROM = crossing(-1);
  const NOTCH_TO = crossing(1);
  const signed = (mhz) => `${mhz > 0 ? "+" : mhz < 0 ? "−" : ""}${Math.abs(Math.round(mhz))} MHz`;

  window.AskrMotion.define("pf-off-target", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const slider = stage?.querySelector("#offset");
    const output = stage?.querySelector("#offset-value");
    const notchOut = stage?.querySelector("#offset-notch");
    const bandpassOut = stage?.querySelector("#offset-bandpass");
    const root = kit.canvas(host, 720, 420, say(ctx, "offAria"));
    const BOX = { left: 90, right: 700, top: 50, bottom: 340 };
    const plot = model.axes(root, BOX, {
      x: [-300, 300], y: [1, 1e5], log: true, xTicks: [-300, -200, -100, 0, 100, 200, 300], yTicks: [1, 10, 100, 1e3, 1e4, 1e5],
      xFormat: (v) => String(v).replace("-", "−"), yFormat: model.power
    });
    kit.text(root, BOX.left - 10, BOX.top - 22, say(ctx, "protection"), { class: "rf-label rf-small rf-text" });
    kit.text(root, BOX.right, BOX.bottom + 52, say(ctx, "offset"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });

    const wins = kit.svg("g", { "data-askr-from": 2 }, root);
    kit.svg("rect", { x: plot.px(NOTCH_FROM), y: BOX.top, width: plot.px(NOTCH_TO) - plot.px(NOTCH_FROM), height: BOX.bottom - BOX.top, class: "rf-fill askr-hl-4", opacity: 0.12 }, wins);
    kit.text(wins, plot.px(NOTCH_FROM) - 6, BOX.top + 18, signed(NOTCH_FROM), { class: "rf-label rf-small askr-hl-4", "text-anchor": "end" });
    kit.text(wins, plot.px(NOTCH_TO) + 6, BOX.top + 18, signed(NOTCH_TO), { class: "rf-label rf-small askr-hl-4" });
    kit.text(wins, plot.px(0), BOX.bottom - 12, say(ctx, "notchWins"), { class: "rf-label rf-small askr-hl-4", "text-anchor": "middle" });
    kit.text(wins, plot.px(-220), BOX.bottom - 12, say(ctx, "bandpassWins"), { class: "rf-label rf-small askr-hl-3", "text-anchor": "middle" });
    kit.text(wins, plot.px(220), BOX.bottom - 12, say(ctx, "bandpassWins"), { class: "rf-label rf-small askr-hl-3", "text-anchor": "middle" });

    const curves = kit.svg("g", { "data-askr-from": 1 }, root);
    kit.svg("path", { d: model.sample(plot, (d) => protectionNotch(d / 1000), -300, 300, 601), class: "rf-stroke askr-hl-4", "stroke-width": 3 }, curves);
    kit.svg("path", { d: model.sample(plot, (d) => protectionBandpass(d / 1000), -300, 300, 121), class: "rf-stroke askr-hl-3", "stroke-width": 3 }, curves);
    kit.text(curves, plot.px(40), plot.py(4000), say(ctx, "notch"), { class: "rf-label askr-hl-4" });
    kit.text(curves, plot.px(-290), plot.py(170) - 12, say(ctx, "bandpass"), { class: "rf-label askr-hl-3" });
    const guide = kit.line(root, 0, BOX.top, 0, BOX.bottom, { class: "rf-stroke rf-text", "stroke-width": 1.4, "stroke-dasharray": "3 5" });
    const dots = kit.svg("g", { "data-askr-from": 1 }, root);
    const notchDot = kit.svg("circle", { r: 7, class: "rf-fill askr-hl-4" }, dots);
    const bandpassDot = kit.svg("circle", { r: 7, class: "rf-fill askr-hl-3" }, dots);

    let step = 0;
    const render = () => {
      const delta = Number(slider?.value ?? 100);
      if (output) output.textContent = signed(delta);
      const pn = protectionNotch(delta / 1000);
      const pb = protectionBandpass(delta / 1000);
      if (notchOut) notchOut.textContent = step >= 1 ? model.factor(pn) : "?";
      if (bandpassOut) bandpassOut.textContent = step >= 1 ? model.factor(pb) : "?";
      kit.set(guide, { x1: plot.px(delta), x2: plot.px(delta) });
      kit.set(notchDot, { cx: plot.px(delta), cy: plot.py(pn) });
      kit.set(bandpassDot, { cx: plot.px(delta), cy: plot.py(pb) });
    };
    slider?.addEventListener("input", render);
    if (slider) kit.keepKeys(slider, kit.SLIDER_KEYS);
    render();
    return {
      step(next) {
        step = next;
        render();
      },
      redraw: render,
      still: render
    };
  });

  // ---- Two layers ----
  const LAYER_BOX = { left: 130, right: 790, top: 40, bottom: 300 };
  window.AskrMotion.define("pf-two-layers", (host, ctx) => {
    const root = kit.canvas(host, 1184, 370, say(ctx, "layersAria"));
    const plot = model.axes(root, LAYER_BOX, {
      x: [4.5, 9.5], y: [1e-9, 1e-1], log: true, xTicks: [5, 6, 7, 8, 9], yTicks: [1e-9, 1e-7, 1e-5, 1e-3, 1e-1],
      yFormat: (v) => model.power(v * 1e3)
    });
    kit.text(root, LAYER_BOX.left - 10, LAYER_BOX.top - 22, say(ctx, "kappaAxis"), { class: "rf-label rf-small askr-hl-2" });
    kit.text(root, LAYER_BOX.right, LAYER_BOX.bottom + 52, say(ctx, "frequency"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    kit.svg("rect", { x: plot.px(model.F_F - model.KAPPA_F / 2), y: LAYER_BOX.top, width: plot.px(model.F_F + model.KAPPA_F / 2) - plot.px(model.F_F - model.KAPPA_F / 2), height: LAYER_BOX.bottom - LAYER_BOX.top, class: "rf-fill askr-hl-3", opacity: 0.16 }, root);
    model.marker(root, plot, model.F_Q, "*ω*_{*q*} = *ω*_{*z*}", "askr-hl-1", { above: -14 });
    model.marker(root, plot, model.F_R, "*ω*_{*r*}", "askr-hl-2", { above: -14 });
    kit.svg("path", { d: model.sample(plot, model.kappaBare, 4.5, 9.5), class: "rf-stroke rf-muted", "stroke-width": 2, "stroke-dasharray": "6 6" }, root);
    kit.svg("path", { d: model.sample(plot, model.kappaBandpass, 4.5, 9.5, 501), class: "rf-stroke askr-hl-2", "stroke-width": 2.4 }, root);
    const both = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 3.2 }, root);
    kit.svg("circle", { cx: plot.px(model.F_Q), cy: LAYER_BOX.bottom, r: 8, class: "rf-stroke askr-hl-4", "stroke-width": 3, "data-askr-from": 1 }, root);

    const list = kit.svg("g", {}, root);
    kit.text(list, 840, 40, say(ctx, "t1"), { class: "rf-label rf-small askr-hl-1" });
    const entry = (y, key, className, micro, from) => {
      const group = kit.svg("g", from ? { "data-askr-from": from } : {}, list);
      kit.text(group, 840, y, say(ctx, key), { class: `rf-label rf-small ${className}` });
      return kit.text(group, 840, y + 32, model.time(micro), { class: "rf-label rf-big rf-strong askr-hl-1" });
    };
    const bareT1 = model.t1(model.purcell(model.KAPPA_R)); // the KB's κ(ω_q) ≈ κ_r
    const bandT1 = model.t1(model.purcell(model.kappaBandpass(model.F_Q)));
    const bothT1 = model.t1(model.purcell(model.kappaBoth(model.F_Q)));
    entry(90, "noFilter", "rf-muted", bareT1);
    entry(160, "bandpassOnly", "askr-hl-2", bandT1);
    const bothValue = entry(230, "both", "rf-accent", bothT1, 1);
    kit.text(list, 840, 330, say(ctx, "otherLoss"), { class: "rf-label rf-small rf-muted", "data-askr-from": 1 });

    return kit.timed(ctx, (step, seconds) => {
      const u = step >= 1 ? kit.easeInOut(seconds / 2.4) : 0;
      const kappa = (f) => 10 ** kit.lerp(Math.log10(model.kappaBandpass(f)), Math.log10(model.kappaBoth(f)), u);
      kit.set(both, { d: model.sample(plot, kappa, 4.5, 9.5, 1201), opacity: step >= 1 ? 1 : 0 });
      kit.write(bothValue, model.time(10 ** kit.lerp(Math.log10(bandT1), Math.log10(bothT1), u)));
    });
  });
})();
