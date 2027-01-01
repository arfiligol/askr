// A single variable drives both views. Labels stay in screen coordinates.
(() => {
  const { canvas, svg, line, text, set, axes, sample, scene } = FigureKit;
  const label = (root, x, y, value, style = "") =>
    text(root, x, y, value, { class: "rf-label " + style, "text-anchor": "middle" });
  const path = (root, d) => svg("path", { class: "rf-stroke", "stroke-width": 3, d }, root);
  const dot = (root) => svg("circle", { r: 8, class: "rf-fill askr-hl-1" }, root);
  const number = (x) => String(Math.round(x * 100) / 100);

  function example(name, steps, build) {
    AskrMotion.define("garden-" + name, (host, ctx) => {
      const local = (en, zh) => ctx.locale === "zh-TW" ? zh : en;
      const root = canvas(host, 1000, 376, "");
      const draw = build(root, local);
      const caption = label(root, 500, 359, "", "rf-big rf-strong");
      return scene(ctx, steps.map(x => ({ x })), ({ x }) => {
        const message = draw(x);
        caption.textContent = message;
        root.setAttribute("aria-label", message);
      }, { glide: 2 });
    });
  }

  example("minimum", [3, 12, 6], (root, local) => {
    const perimeter = x => 2 * (x + 36 / x);
    const garden = svg("rect", { class: "rf-stroke askr-hl-1", "stroke-width": 4 }, root);
    label(root, 210, 178, "36 m²", "rf-strong");
    const size = label(root, 210, 312, "");
    label(root, 716, 29, local("Perimeter (m)", "周長（公尺）"));
    const plot = axes(root, { left: 493, right: 938, top: 57, bottom: 250 },
      { x: [3, 12], y: [23, 30], xTicks: [3, 6, 9, 12], yTicks: [24, 26, 28, 30] });
    path(root, sample(plot, perimeter, 3, 12));
    const cursor = dot(root);
    label(root, 716, 312, local("Width (m)", "寬度（公尺）"));
    return x => {
      const h = 36 / x;
      set(garden, { x: 210 - 10 * x, y: 171 - 10 * h, width: 20 * x, height: 20 * h });
      set(cursor, { cx: plot.px(x), cy: plot.py(perimeter(x)) });
      size.textContent = number(x) + " m × " + number(h) + " m";
      if (x === 6) return local("The 6 m square needs the least fencing, 24 m.", "正方形邊長 6 公尺，圍籬最短，只要 24 公尺。");
      const p = number(perimeter(x));
      return local("At " + number(x) + " m wide, the garden needs " + p + " m of fencing.",
        "寬 " + number(x) + " 公尺時，要用 " + p + " 公尺圍籬。");
    };
  });

  example("parts", [0, 1, 2], (root, local) => {
    label(root, 500, 65, local("One roll · 24 m", "一卷 · 24 公尺"), "rf-big");
    const pieces = Array.from({ length: 4 }, (_, i) => {
      const x = 92 + i * 205;
      const bar = { x, y: 107, width: 201, height: 64, rx: 4 };
      svg("rect", { ...bar, class: "rf-fill rf-line" }, root);
      const piece = svg("rect", { ...bar, class: "rf-fill rf-accent" }, root);
      label(root, x + 100, 210, "6 m");
      return piece;
    });
    return x => {
      pieces.forEach((piece, i) => set(piece, { width: 201 * FigureKit.clamp(x - i) }));
      const used = number(6 * x);
      const left = number(24 - Number(used));
      return local("24 m = " + used + " m installed + " + left + " m left",
        "24 公尺 ＝ 已圍 " + used + " 公尺 ＋ 剩下 " + left + " 公尺");
    };
  });

  // An illustrative one-metre gate follows a cubic easing over two seconds.
  example("slope", [0, 1, 2], (root, local) => {
    const opening = t => t * t * (3 - t) / 4;
    const speed = t => 0.75 * t * (2 - t);
    const plots = [opening, speed].map((f, i) => {
      const top = 28 + 135 * i;
      const plot = axes(root, { left: 280, right: 924, top, bottom: top + 98 },
        { x: [0, 2], y: [0, 1], yTicks: i ? [0, 0.75] : [0, 1], xTicks: i ? [0, 1, 2] : [] });
      label(root, 121, top + 57, i ? local("Speed (m/s)", "速率（公尺／秒）") : local("Opening (m)", "開啟幅度（公尺）"));
      path(root, sample(plot, f, 0, 2));
      const cursor = dot(root);
      return t => set(cursor, { cx: plot.px(t), cy: plot.py(f(t)) });
    });
    label(root, 602, 317, local("Time (s)", "時間（秒）"));
    const guide = line(root, 0, 28, 0, 261, { class: "rf-stroke askr-hl-1", "stroke-dasharray": "5 5" });
    return t => {
      plots.forEach(draw => draw(t));
      set(guide, { x1: 280 + 322 * t, x2: 280 + 322 * t });
      if (t === 1) return local("Half open, the gate moves fastest at 0.75 m/s.", "開到一半時最快，每秒移動 0.75 公尺。");
      return local("At " + number(t) + " s the gate moves at " + number(speed(t)) + " m/s.",
        "第 " + number(t) + " 秒，閘門每秒移動 " + number(speed(t)) + " 公尺。");
    };
  });

  example("scale", [1, 50, 1], (root, local) => {
    const jaws = [-1, 1].map(() => svg("rect", { y: 96, height: 88, class: "rf-fill rf-muted" }, root));
    const zoom = label(root, 500, 53, "", "rf-big");
    const ticks = [-2, -1, 0, 1, 2].map(i => {
      const x = 500 + i * 205;
      line(root, x, 200, x, 221);
      return label(root, x, 255, "");
    });
    line(root, 90, 200, 910, 200);
    label(root, 500, 295, local("Position (mm)", "位置（毫米）"));
    return factor => {
      const half = 5 * 0.82 * factor;
      set(jaws[0], { x: 90, width: 410 - half });
      set(jaws[1], { x: 500 + half, width: 410 - half });
      ticks.forEach((tick, i) => tick.textContent = number(500 + (i - 2) * 250 / factor));
      zoom.textContent = "× " + number(factor);
      return local("At any zoom the gap runs from 495 to 505 mm, a width of 10 mm.",
        "不論放大幾倍，縫隙都從 495 到 505 毫米，寬 10 毫米。");
    };
  });
})();
