// Drawing helpers for the Maxwell deck's field figures. Load it after
// ../../deck-kit/figure-kit.js, field-solver.js and maxwell-model.js; it
// defines window.MaxwellKit.
//
// A field figure is an SVG over a canvas: the canvas holds the computed
// potential as a tint, the SVG the conductors, field lines, labels and axes.
// Colours follow maxwell-deck.css: the conductor at 1 V and its potential in
// hl-1, capacitance to ground in hl-2, the dielectric in hl-3, the mesh and
// its error in hl-4, capacitance between conductors in the accent, ground in
// the muted colour.
window.MaxwellKit = (() => {
  const kit = window.FigureKit;
  const model = window.MaxwellModel;
  const solver = window.FieldSolver;

  // ---- Colours for the canvas ----
  const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgb = (css) => {
    const hex = /^#([0-9a-f]{6})$/i.exec(css.trim());
    if (hex) return [0, 2, 4].map((i) => Number.parseInt(hex[1].slice(i, i + 2), 16));
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = css;
    probe.fillRect(0, 0, 1, 1);
    return [...probe.getImageData(0, 0, 1, 1).data.slice(0, 3)];
  };
  const tone = (ctx, name) => rgb(ctx.color(name) || "#808080");
  const mix = (a, b, u) => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * u));
  const css = ([r, g, b], alpha = 1) => `rgba(${r}, ${g}, ${b}, ${alpha})`;

  // ---- Figure: an SVG over a canvas ----
  const figure = (host, width, height, label) => {
    host.replaceChildren();
    const frame = document.createElement("div");
    frame.className = "mx-frame";
    host.append(frame);
    const root = kit.canvas(frame, width, height, label);
    return { host, frame, root, width, height, rasters: [] };
  };

  // A plot of a cross-section window { x0, x1, y0, y1 } in µm inside the box
  // { left, top, width } of the figure, with the same scale in x and y. Its
  // shapes are clipped to the window by a nested SVG.
  const fieldView = (fig, box, window, { raster = true } = {}) => {
    const scale = box.width / (window.x1 - window.x0);
    const height = (window.y1 - window.y0) * scale;
    const plot = kit.svg("svg", {
      x: box.left, y: box.top, width: box.width, height, viewBox: `0 0 ${box.width} ${height}`, overflow: "hidden"
    }, fig.root);
    const px = (x) => (x - window.x0) * scale;
    const py = (y) => (window.y1 - y) * scale;
    let canvas = null;
    if (raster) {
      canvas = document.createElement("canvas");
      canvas.className = "mx-raster";
      Object.assign(canvas.style, {
        left: `${(100 * box.left) / fig.width}%`,
        top: `${(100 * box.top) / fig.height}%`,
        width: `${(100 * box.width) / fig.width}%`,
        height: `${(100 * height) / fig.height}%`
      });
      const density = 2; // backing pixels per figure unit
      canvas.width = Math.round(box.width * density);
      canvas.height = Math.round(height * density);
      fig.frame.prepend(canvas);
    }
    // Outer coordinates (figure units) for labels drawn outside the clip.
    const ox = (x) => box.left + px(x);
    const oy = (y) => box.top + py(y);
    return { fig, box, window, scale, height, plot, canvas, px, py, ox, oy };
  };

  // The potential as a tint from the background (0 V) to `tint` at 1 V,
  // sampled bilinearly from the grid mesh's nodes.
  const paintPotential = (view, problem, phi, ctx, { tint = "hl-1", strength = 0.5 } = {}) => {
    const { canvas, window } = view;
    const { xs, ys } = problem.mesh.grid;
    const nx = xs.length;
    const width = canvas.width;
    const height = canvas.height;
    const bg = tone(ctx, "bg");
    const top = mix(bg, tone(ctx, tint), strength);
    const g = canvas.getContext("2d");
    const image = g.createImageData(width, height);
    const column = (sorted, value) => {
      let lo = 0;
      let hi = sorted.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (sorted[mid] <= value) lo = mid;
        else hi = mid;
      }
      return [lo, (value - sorted[lo]) / (sorted[lo + 1] - sorted[lo])];
    };
    const cols = Array.from({ length: width }, (_, c) => column(xs, window.x0 + ((c + 0.5) / width) * (window.x1 - window.x0)));
    const rows = Array.from({ length: height }, (_, r) => column(ys, window.y1 - ((r + 0.5) / height) * (window.y1 - window.y0)));
    let k = 0;
    for (let r = 0; r < height; r += 1) {
      const [j, v] = rows[r];
      for (let c = 0; c < width; c += 1) {
        const [i, u] = cols[c];
        const a = phi[j * nx + i];
        const b = phi[j * nx + i + 1];
        const cc = phi[(j + 1) * nx + i + 1];
        const d = phi[(j + 1) * nx + i];
        const value = kit.clamp(a * (1 - u) * (1 - v) + b * u * (1 - v) + cc * u * v + d * (1 - u) * v);
        image.data[k] = bg[0] + (top[0] - bg[0]) * value;
        image.data[k + 1] = bg[1] + (top[1] - bg[1]) * value;
        image.data[k + 2] = bg[2] + (top[2] - bg[2]) * value;
        image.data[k + 3] = 255;
        k += 4;
      }
    }
    g.putImageData(image, 0, 0);
  };

  // A triangle mesh on the canvas: each triangle filled with its mean
  // potential (the piecewise-linear field, flat-shaded) or with an error
  // weight, and its edges in hl-4.
  const paintMesh = (view, mesh, ctx, { phi = null, weight = null, tint = "hl-1", strength = 0.5, edges = 0.55, width = 0.6 } = {}) => {
    const { canvas } = view;
    const g = canvas.getContext("2d");
    const density = canvas.width / view.box.width;
    const bg = tone(ctx, "bg");
    const potential = mix(bg, tone(ctx, tint), strength);
    const error = tone(ctx, "hl-4");
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = css(bg);
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.setTransform(density, 0, 0, density, 0, 0);
    const triangles = mesh.tri.length / 3;
    const path = (t) => {
      g.beginPath();
      for (let p = 0; p < 3; p += 1) {
        const n = mesh.tri[3 * t + p];
        const x = view.px(mesh.x[n]);
        const y = view.py(mesh.y[n]);
        if (p) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.closePath();
    };
    if (phi || weight) {
      for (let t = 0; t < triangles; t += 1) {
        let fill = null;
        if (weight) {
          fill = css(mix(bg, error, kit.clamp(weight[t])));
        } else {
          const value = (phi[mesh.tri[3 * t]] + phi[mesh.tri[3 * t + 1]] + phi[mesh.tri[3 * t + 2]]) / 3;
          fill = css(mix(bg, potential, kit.clamp(value)));
        }
        path(t);
        g.fillStyle = fill;
        g.fill();
        // A hairline in the same colour hides the seams between triangles.
        g.strokeStyle = fill;
        g.lineWidth = 0.6;
        g.stroke();
      }
    }
    if (edges > 0) {
      g.strokeStyle = css(error, edges);
      g.lineWidth = width;
      g.beginPath();
      for (let t = 0; t < triangles; t += 1) {
        for (let p = 0; p < 3; p += 1) {
          const n = mesh.tri[3 * t + p];
          const x = view.px(mesh.x[n]);
          const y = view.py(mesh.y[n]);
          if (p) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.closePath();
      }
      g.stroke();
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  };

  // ---- Shapes over the field ----
  // Conductors as bars: a strip of zero thickness is drawn `bar` units thick.
  // role: "driven" (1 V, hl-1), "zero" (another conductor at 0 V), "ground"
  // (muted), "floating" (dashed outline).
  const ROLE_CLASS = { driven: "askr-hl-1", zero: "rf-text", ground: "rf-muted", floating: "rf-text" };
  const conductor = (view, parent, rect, role, { bar = 7 } = {}) => {
    const x = view.px(rect.x0);
    const w = Math.max(2, view.px(rect.x1) - x);
    const top = view.py(rect.y1);
    const h = Math.max(bar, view.py(rect.y0) - top);
    const y = rect.y0 === rect.y1 ? top - bar / 2 : top;
    const group = kit.svg("g", { class: ROLE_CLASS[role] }, parent);
    if (role === "zero") {
      kit.svg("rect", { x, y, width: w, height: h, rx: 1.5, class: "rf-fill rf-surface" }, group);
      kit.svg("rect", { x, y, width: w, height: h, rx: 1.5, class: "rf-stroke", "stroke-width": 1.6 }, group);
    } else if (role === "floating") {
      kit.svg("rect", { x, y, width: w, height: h, rx: 1.5, class: "rf-fill rf-bg" }, group);
      kit.svg("rect", { x, y, width: w, height: h, rx: 1.5, class: "rf-stroke", "stroke-width": 1.6, "stroke-dasharray": "4 3" }, group);
    } else {
      kit.svg("rect", { x, y, width: w, height: h, rx: 1.5, class: "rf-fill" }, group);
    }
    return group;
  };

  // The substrate as a light hl-3 band with its top edge drawn.
  const substrate = (view, parent, { y0, y1 = 0, opacity = 0.1 }) => {
    const group = kit.svg("g", { class: "askr-hl-3" }, parent);
    const top = view.py(y1);
    const bottom = Math.min(view.height, view.py(y0));
    kit.svg("rect", { x: 0, y: top, width: view.box.width, height: Math.max(0, bottom - top), class: "rf-fill", opacity }, group);
    kit.line(group, 0, top, view.box.width, top, { "stroke-width": 1.4, opacity: 0.7 });
    return group;
  };

  // Field lines as paths, with one small arrowhead each where the line is
  // halfway through the window, pointing along E.
  const fieldLinePaths = (view, parent, lines, { className = "rf-text", width = 1.5, opacity = 0.78, arrows = true } = {}) => {
    const group = kit.svg("g", { class: className, opacity }, parent);
    for (const line of lines) {
      const points = line.points.map(([x, y]) => [view.px(x), view.py(y)]);
      const kept = points.filter((_, i) => i % 2 === 0 || i === points.length - 1);
      kit.svg("path", { d: kit.polyline(kept), class: "rf-stroke", "stroke-width": width }, group);
      if (!arrows) continue;
      const visible = points.filter(([x, y]) => x >= 0 && x <= view.box.width && y >= 0 && y <= view.height);
      if (visible.length < 6) continue;
      let length = 0;
      for (let i = 1; i < visible.length; i += 1) length += Math.hypot(visible[i][0] - visible[i - 1][0], visible[i][1] - visible[i - 1][1]);
      if (length < 36) continue; // too short for a head to read as a direction
      let run = 0;
      for (let i = 1; i < visible.length; i += 1) {
        run += Math.hypot(visible[i][0] - visible[i - 1][0], visible[i][1] - visible[i - 1][1]);
        if (run >= length / 2) {
          const [x, y] = visible[i];
          const angle = Math.atan2(y - visible[i - 1][1], x - visible[i - 1][0]);
          kit.svg("path", { d: kit.head(x, y, angle, 7), class: "rf-stroke", "stroke-width": width }, group);
          break;
        }
      }
    }
    return group;
  };

  // ---- Plots ----
  // Axes in a box { left, right, top, bottom }; x and y are linear or, with
  // xLog / yLog, logarithmic. Returns px and py.
  const axes = (parent, box, { x, y, xLog = false, yLog = false, xTicks = [], yTicks = [], xFormat = String, yFormat = String, grid = true }) => {
    const group = kit.svg("g", {}, parent);
    const unit = (range, log) => (log
      ? (value) => (Math.log10(value) - Math.log10(range[0])) / (Math.log10(range[1]) - Math.log10(range[0]))
      : (value) => (value - range[0]) / (range[1] - range[0]));
    const ux = unit(x, xLog);
    const uy = unit(y, yLog);
    const px = (value) => kit.lerp(box.left, box.right, ux(value));
    const py = (value) => kit.lerp(box.bottom, box.top, kit.clamp(uy(value), -0.03, 1.03));
    for (const tick of yTicks) {
      if (grid) kit.line(group, box.left, py(tick), box.right, py(tick), { class: "rf-stroke rf-line", "stroke-width": 1.1 });
      kit.text(group, box.left - 10, py(tick) + 6, yFormat(tick), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    }
    kit.line(group, box.left, box.bottom, box.right, box.bottom, { class: "rf-stroke rf-muted", "stroke-width": 1.3 });
    for (const tick of xTicks) {
      kit.line(group, px(tick), box.bottom, px(tick), box.bottom + 5, { class: "rf-stroke rf-muted", "stroke-width": 1.2 });
      kit.text(group, px(tick), box.bottom + 26, xFormat(tick), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    }
    return { px, py, group, box };
  };

  // ---- Numbers ----
  const trim = (value, digits = 3) => {
    const text = Number(value.toPrecision(digits)).toString();
    return text.includes("e") ? value.toFixed(0) : text;
  };
  const minus = (text) => String(text).replace("-", "−");
  // A capacitance in ε₀ units as fF per mm of length.
  const capacitance = (c, digits = 3) => `${minus(trim(model.fF(c), digits))} fF/mm`;
  const number = (value, digits = 3) => minus(trim(value, digits));
  const percent = (value, digits = 2) => `${trim(100 * value, digits)} %`;
  const grouped = (value) => String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

  // Field lines of a solution, kept with it so a copy of a slide does not trace again.
  const linesOf = (problem, solution, options) => {
    const key = JSON.stringify(options);
    solution.lines ??= new Map();
    if (!solution.lines.has(key)) solution.lines.set(key, solver.fieldLines(problem, solution.phi, options));
    return solution.lines.get(key);
  };

  return {
    rgb, tone, mix, css, figure, fieldView, paintPotential, paintMesh, conductor, substrate, fieldLinePaths,
    axes, trim, minus, capacitance, number, percent, grouped, linesOf
  };
})();
