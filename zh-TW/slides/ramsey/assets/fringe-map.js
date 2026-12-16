// "Reading the fringe map": P₁(Δ_qd, τ) = ½(1 + cos Δ_qd τ), built row by
// row, then two cuts. The cosine is even in Δ_qd, so the cuts at +1.5 MHz and
// −1.5 MHz are the same fringe: one fringe gives |Δ_qd|, not its sign.
(() => {
  const kit = window.RamseyKit;
  const TAU_MAX = 2; // µs
  const DELTA_MAX = 3; // MHz
  const ROWS = 49;
  const COLUMNS = 81;
  const SCAN = 3.6; // seconds to build the map
  const CUT = 1.5; // MHz
  const MAP = { left: 100, right: 560, top: 24, bottom: 364 };
  const mx = (tau) => kit.lerp(MAP.left, MAP.right, tau / TAU_MAX);
  const my = (delta) => kit.lerp(MAP.bottom, MAP.top, (delta + DELTA_MAX) / (2 * DELTA_MAX));
  const CUTS = [{ top: 34, bottom: 170 }, { top: 228, bottom: 364 }];
  const CUT_X = { left: 760, right: 1160 };
  const cx = (tau) => kit.lerp(CUT_X.left, CUT_X.right, tau / TAU_MAX);
  const population = (deltaMHz, tau) => 0.5 + 0.5 * Math.cos(kit.TURN * deltaMHz * tau);

  const LABELS = {
    aria: {
      en: "A map of the probability of reading 1 against the wait and the detuning, built row by row. Two horizontal cuts at plus and minus 1.5 megahertz give identical fringes.",
      "zh-TW": "讀到 1 的機率對等待時間與失諧的二維圖，一列一列掃出來。在正負 1.5 MHz 的兩條水平切線給出完全相同的條紋。"
    },
    delta: { en: "*Δ*_{*qd*}/2π (MHz)", "zh-TW": "*Δ*_{*qd*}/2π（MHz）" },
    tau: { en: "wait *τ* (µs)", "zh-TW": "等待 *τ*（µs）" },
    plus: { en: "cut at +1.5 MHz", "zh-TW": "切在 +1.5 MHz" },
    minus: { en: "cut at −1.5 MHz: the same fringe", "zh-TW": "切在 −1.5 MHz：同一條條紋" },
    legend: { en: "*P*_1", "zh-TW": "*P*_1" }
  };

  window.AskrMotion.define("fringe-map", (host, ctx) => {
    const say = (key) => kit.say(ctx, LABELS[key]);
    const root = kit.canvas(host, 1184, 420, say("aria"));
    const defs = kit.svg("defs", {}, root);
    const clip = kit.svg("clipPath", { id: "fringe-map-scan" }, defs);
    const scanRect = kit.svg("rect", { x: MAP.left, y: MAP.top, width: MAP.right - MAP.left, height: 0 }, clip);

    // Cells: the accent colour at opacity P₁ over the slide background.
    const cells = kit.svg("g", { class: "rf-accent", "clip-path": "url(#fringe-map-scan)" }, root);
    const cellW = (MAP.right - MAP.left) / COLUMNS;
    const cellH = (MAP.bottom - MAP.top) / ROWS;
    for (let r = 0; r < ROWS; r += 1) {
      const delta = DELTA_MAX - ((r + 0.5) * 2 * DELTA_MAX) / ROWS;
      for (let c = 0; c < COLUMNS; c += 1) {
        const tau = ((c + 0.5) * TAU_MAX) / COLUMNS;
        kit.svg("rect", { x: MAP.left + c * cellW, y: MAP.top + r * cellH, width: cellW + 0.4, height: cellH + 0.4, class: "rf-fill", opacity: population(delta, tau).toFixed(3) }, cells);
      }
    }
    kit.svg("rect", { x: MAP.left, y: MAP.top, width: MAP.right - MAP.left, height: MAP.bottom - MAP.top, class: "rf-stroke rf-line", "stroke-width": 1.5 }, root);
    const scanLine = kit.line(root, MAP.left, 0, MAP.right, 0, { class: "rf-stroke rf-text", "stroke-width": 2 });

    // Axes.
    const axes = kit.svg("g", { class: "rf-muted" }, root);
    for (const delta of [-3, -1.5, 0, 1.5, 3]) {
      kit.text(axes, MAP.left - 10, my(delta) + 6, delta > 0 ? `+${delta}` : String(delta).replace("-", "−"), { class: "rf-label rf-small", "text-anchor": "end" });
    }
    for (const tau of [0, 0.5, 1, 1.5, 2]) kit.text(axes, mx(tau), MAP.bottom + 26, String(tau), { class: "rf-label rf-small", "text-anchor": "middle" });
    kit.text(root, MAP.left - 60, MAP.top + 10, say("delta"), { class: "rf-label askr-hl-1", transform: `rotate(-90 ${MAP.left - 60} ${MAP.top + 10})`, "text-anchor": "end" });
    kit.text(root, MAP.right, MAP.bottom + 52, say("tau"), { class: "rf-label rf-text", "text-anchor": "end" });

    // Colour legend.
    const legend = kit.svg("g", {}, root);
    const gradient = kit.svg("linearGradient", { id: "fringe-map-legend", x1: 0, y1: 1, x2: 0, y2: 0 }, defs);
    kit.svg("stop", { offset: 0, "stop-color": "currentColor", "stop-opacity": 0, class: "rf-accent" }, gradient);
    kit.svg("stop", { offset: 1, "stop-color": "currentColor", "stop-opacity": 1, class: "rf-accent" }, gradient);
    kit.svg("rect", { x: 584, y: 60, width: 18, height: 160, fill: "url(#fringe-map-legend)", class: "rf-accent" }, legend);
    kit.svg("rect", { x: 584, y: 60, width: 18, height: 160, class: "rf-stroke rf-line", "stroke-width": 1.2 }, legend);
    kit.text(legend, 593, 44, say("legend"), { class: "rf-label rf-text", "text-anchor": "middle" });
    kit.text(legend, 610, 66, "1", { class: "rf-label rf-small rf-muted" });
    kit.text(legend, 610, 224, "0", { class: "rf-label rf-small rf-muted" });

    // Cuts and their fringes.
    const cutPlot = (index, delta, label, dashed) => {
      const group = kit.svg("g", { "data-askr-from": index + 1 }, root);
      const line = kit.svg("g", { class: "askr-hl-1" }, group);
      kit.line(line, MAP.left, my(delta), MAP.right + 8, my(delta), { "stroke-width": 3, "stroke-dasharray": dashed ? "8 6" : null });
      const { top, bottom } = CUTS[index];
      const py = (p) => kit.lerp(bottom, top, p);
      kit.svg("path", { d: `M${MAP.right + 10} ${my(delta)} C${MAP.right + 90} ${my(delta)} ${CUT_X.left - 90} ${(top + bottom) / 2} ${CUT_X.left - 14} ${(top + bottom) / 2}`, class: "rf-stroke", "stroke-width": 1.4, "stroke-dasharray": "2 5" }, line);
      for (const p of [0, 1]) {
        kit.line(group, CUT_X.left, py(p), CUT_X.right, py(p), { class: "rf-stroke rf-line", "stroke-width": 1.2 });
        kit.text(group, CUT_X.left - 10, py(p) + 6, String(p), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
      }
      const points = Array.from({ length: 161 }, (_, i) => {
        const tau = (TAU_MAX * i) / 160;
        return [cx(tau), py(population(delta, tau))];
      });
      kit.svg("path", { d: kit.polyline(points), class: "rf-stroke rf-accent", "stroke-width": 2.4, "stroke-dasharray": dashed ? "8 6" : null }, group);
      kit.text(group, CUT_X.right, top - 10, label, { class: "rf-label askr-hl-1", "text-anchor": "end" });
    };
    cutPlot(0, CUT, say("plus"), false);
    cutPlot(1, -CUT, say("minus"), true);
    kit.text(root, CUT_X.right, 404, say("tau"), { class: "rf-label rf-text", "text-anchor": "end", "data-askr-from": 1 });

    return kit.timed(ctx, (step, seconds) => {
      // The scan builds once on entering the slide (step 0) and stays built.
      const u = step === 0 && Number.isFinite(seconds) ? kit.clamp(seconds / SCAN) : 1;
      const rows = Math.round(u * ROWS);
      const height = rows * cellH;
      kit.set(scanRect, { height });
      kit.set(scanLine, { y1: MAP.top + height, y2: MAP.top + height, opacity: u < 1 ? 1 : 0 });
    });
  });
})();
