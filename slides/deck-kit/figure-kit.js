// Shared helpers for the figures of the Gallery's flagship motion decks
// (slides/ramsey/, slides/purcell-filter/, slides/s21-linewidth/,
// slides/four-wave-mixing/, slides/maxwell-circuit/). Load it before a deck's
// figure scripts; it defines window.FigureKit.
//
// Colours come from classes that set `color` (rf-text, rf-muted, rf-line,
// rf-accent, rf-surface in deck.css, and Askr's askr-hl-1..4); shapes paint
// with currentColor, so a palette or mode change recolours every SVG figure
// without a redraw. Each deck fixes the meaning of each colour for the whole
// deck and states it at the top of its own stylesheet.
window.FigureKit = (() => {
  const NS = "http://www.w3.org/2000/svg";
  const TURN = 2 * Math.PI;

  // ---- SVG building ----
  const set = (node, attributes = {}) => {
    for (const [name, value] of Object.entries(attributes)) {
      if (value === null || value === undefined || value === false) node.removeAttribute(name);
      else node.setAttribute(name, typeof value === "number" ? String(Math.round(value * 100) / 100) : value);
    }
    return node;
  };

  const svg = (tag, attributes = {}, parent = null) => {
    const node = set(document.createElementNS(NS, tag), attributes);
    parent?.append(node);
    return node;
  };

  const canvas = (host, width, height, label) => {
    host.replaceChildren();
    return svg("svg", {
      viewBox: `0 0 ${width} ${height}`,
      width,
      height,
      class: "rf-canvas",
      role: "img",
      "aria-label": label
    }, host);
  };

  // Figure labels in a tiny notation: *x* is an italic variable, ~x~ a bold
  // vector, _x or _{xy} a subscript and ^x or ^{xy} a superscript. "*E*_C"
  // draws E with subscript C; "*ω*_{*q*}" puts an italic q in the subscript.
  const tokens = (source) => {
    const parts = [];
    let index = 0;
    const group = () => {
      if (source[index] === "{") {
        const end = source.indexOf("}", index);
        const body = source.slice(index + 1, end);
        index = end + 1;
        return body;
      }
      return source[index++];
    };
    while (index < source.length) {
      const char = source[index];
      const close = char === "*" || char === "~" ? source.indexOf(char, index + 1) : -1;
      if (char === "~" && close !== -1) {
        parts.push({ text: source.slice(index + 1, close), bold: true });
        index = close + 1;
      } else if (char === "*" && close === -1) {
        // A lone star is text, as in the superscript of T₂*.
        parts.push({ text: "*" });
        index += 1;
      } else if (char === "*") {
        parts.push({ text: source.slice(index + 1, close), italic: true });
        index = close + 1;
      } else if (char === "_" || char === "^") {
        index += 1;
        parts.push({ text: group(), shift: char === "_" ? "sub" : "super" });
      } else {
        const next = source.slice(index + 1).search(/[*~_^]/);
        const text = next === -1 ? source.slice(index) : source.slice(index, index + 1 + next);
        parts.push({ text });
        index += text.length;
      }
    }
    return parts;
  };

  // Subscripts may themselves hold italic variables: "*ω*_{*q*}".
  const write = (node, source) => {
    node.replaceChildren();
    let shifted = 0;
    for (const part of tokens(String(source))) {
      const target = part.shift === "sub" ? 0.3 : part.shift === "super" ? -0.42 : 0;
      const pieces = part.shift ? tokens(part.text) : [part];
      pieces.forEach((piece, i) => {
        const span = svg("tspan", {}, node);
        span.textContent = piece.text;
        if (piece.italic || part.italic) span.setAttribute("font-style", "italic");
        if (piece.bold || part.bold) span.setAttribute("font-weight", "700");
        if (i === 0 && target !== shifted) span.setAttribute("dy", `${(target - shifted).toFixed(2)}em`);
        if (part.shift) span.setAttribute("font-size", "72%");
      });
      shifted = target;
    }
    return node;
  };

  const text = (parent, x, y, source, attributes = {}) =>
    write(svg("text", { x, y, class: "rf-label", ...attributes }, parent), source);

  // A label in the deck's language: say(ctx, { en: "…", "zh-TW": "…" }).
  const say = (ctx, labels) => (typeof labels === "string" ? labels : labels[ctx.locale] ?? labels.en);

  const line = (parent, x1, y1, x2, y2, attributes = {}) =>
    svg("line", { x1, y1, x2, y2, class: "rf-stroke", ...attributes }, parent);

  const polyline = (points) =>
    points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");

  // An arrow head at (x, y) pointing along the angle (radians, SVG y down).
  const head = (x, y, angle, size = 9) => {
    const a = angle + Math.PI;
    const p1 = [x + size * Math.cos(a - 0.42), y + size * Math.sin(a - 0.42)];
    const p2 = [x + size * Math.cos(a + 0.42), y + size * Math.sin(a + 0.42)];
    return `M${p1[0].toFixed(1)} ${p1[1].toFixed(1)} L${x.toFixed(1)} ${y.toFixed(1)} L${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  };

  // ---- Numbers and time ----
  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
  const lerp = (a, b, u) => a + (b - a) * u;
  const easeOut = (u) => 1 - (1 - clamp(u)) ** 3;
  const easeInOut = (u) => {
    const v = clamp(u);
    return v < 0.5 ? 4 * v ** 3 : 1 - (-2 * v + 2) ** 3 / 2;
  };

  // A CSS time token such as "450ms" in seconds; 0 under print and reduced motion.
  const duration = (name) => {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const number = Number.parseFloat(value);
    if (!Number.isFinite(number)) return 0;
    return value.endsWith("ms") ? number / 1000 : number;
  };

  // A seeded generator (mulberry32), so a simulation replays the same draws.
  const random = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // Keys that belong to a control must not also move the slide.
  const keepKeys = (control, keys) => {
    control.addEventListener("keydown", (event) => {
      if (keys.includes(event.key)) event.stopPropagation();
    });
  };
  const SLIDER_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"];

  // ---- Bloch vectors ----
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const scale = (v, s) => v.map((c) => c * s);
  const norm = (v) => Math.hypot(...v);
  const unit = (v) => scale(v, 1 / (norm(v) || 1));

  // Rotate v by angle about the axis (right-hand rule, Rodrigues).
  const rotate = (v, axis, angle) => {
    const k = unit(axis);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const kv = cross(k, v);
    const kd = dot(k, v) * (1 - c);
    return [0, 1, 2].map((i) => v[i] * c + kv[i] * s + k[i] * kd);
  };

  // H_rot = −(ħ/2)[Δ_qd σ_z + Ω(cos φ_d σ_x + sin φ_d σ_y)] turns the Bloch
  // vector by |𝛀|t about −𝛀, with 𝛀 = (Ω cos φ_d, Ω sin φ_d, Δ_qd)
  // (SCQ Design, microwave-qubit-drive). A resonant pulse with φ_d = 0 turns
  // about −x; free precession at Δ_qd > 0 turns about −z.
  const evolve = (v, field, time) => {
    const rate = norm(field);
    return rate === 0 ? v : rotate(v, scale(field, -1), rate * time);
  };

  // A fixed oblique view of the Bloch sphere: x toward the viewer and to the
  // left, y to the right, z up. |0⟩ is the north pole.
  const blochView = ({ cx, cy, r, azimuth = 24, elevation = 18 }) => {
    const az = (azimuth * Math.PI) / 180;
    const el = (elevation * Math.PI) / 180;
    const right = [-Math.sin(az), Math.cos(az), 0];
    const up = [-Math.sin(el) * Math.cos(az), -Math.sin(el) * Math.sin(az), Math.cos(el)];
    const toward = [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)];
    return {
      cx, cy, r,
      // [screen x, screen y, depth]; depth > 0 is the front hemisphere.
      project: (v) => [cx + r * dot(v, right), cy - r * dot(v, up), dot(v, toward)]
    };
  };

  // A path through Bloch points; segments behind the sphere are skipped when
  // front is true and kept alone when front is false.
  const blochCurve = (view, points, front) => {
    const projected = points.map((v) => view.project(v));
    let d = "";
    projected.forEach(([x, y, depth], i) => {
      const visible = (depth >= -0.02) === front;
      const previous = projected[i - 1];
      const continues = i > 0 && previous && ((previous[2] >= -0.02) === front) && visible;
      if (!visible) return;
      d += `${continues ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)} `;
    });
    return d.trim();
  };

  const circlePoints = (plane, count = 96) => Array.from({ length: count + 1 }, (_, i) => plane((TURN * i) / count));

  // Draws the sphere: outline, equator and the x–z meridian, axes, pole labels.
  // Returns the view and a layer for things drawn on top.
  const drawBloch = (parent, ctx, options) => {
    const view = blochView(options);
    const group = svg("g", { class: "rf-bloch" }, parent);
    const { cx, cy, r } = view;
    svg("circle", { cx, cy, r, class: "rf-fill rf-surface", opacity: 0.6 }, group);
    svg("circle", { cx, cy, r, class: "rf-stroke rf-line", "stroke-width": 1.6 }, group);
    const guides = svg("g", { class: "rf-muted" }, group);
    const planes = [(t) => [Math.cos(t), Math.sin(t), 0]];
    if (options.meridian !== false) planes.push((t) => [Math.cos(t), 0, Math.sin(t)]);
    for (const plane of planes) {
      const points = circlePoints(plane);
      svg("path", { d: blochCurve(view, points, true), class: "rf-stroke", "stroke-width": 1.4, opacity: 0.8 }, guides);
      svg("path", { d: blochCurve(view, points, false), class: "rf-stroke", "stroke-width": 1.1, "stroke-dasharray": "3 5", opacity: 0.55 }, guides);
    }
    const axis = (v, label, dx, dy, dashed = false) => {
      const [x0, y0] = view.project(scale(v, dashed ? -1 : 0));
      const [x1, y1] = view.project(v);
      line(guides, x0, y0, x1, y1, { "stroke-width": 1.3, "stroke-dasharray": dashed ? "3 5" : null, opacity: 0.8 });
      if (label) text(guides, x1 + dx, y1 + dy, label, { "text-anchor": "middle" });
    };
    if (options.axes !== false) {
      axis([1.22, 0, 0], "*x*", -6, 22);
      axis([0, 1.24, 0], "*y*", 16, 7);
      axis([0, 0, 1.0], null, 0, 0);
      axis([0, 0, 1.0], null, 0, 0, true);
    }
    if (options.poles !== false) {
      const [nx, ny] = view.project([0, 0, 1]);
      const [sx, sy] = view.project([0, 0, -1]);
      text(group, nx, ny - 14, "|0⟩", { class: "rf-label rf-text", "text-anchor": "middle" });
      text(group, sx, sy + 30, "|1⟩", { class: "rf-label rf-text", "text-anchor": "middle" });
    }
    const top = svg("g", {}, parent);
    return { view, group, top };
  };

  // A state arrow from the centre with a dot at its tip.
  const blochArrow = (parent, view, { className = "rf-accent", width = 3.2, radius = 6.5 } = {}) => {
    const group = svg("g", { class: className }, parent);
    const shaft = svg("line", { x1: view.cx, y1: view.cy, class: "rf-stroke", "stroke-width": width }, group);
    const tip = svg("circle", { r: radius, class: "rf-fill" }, group);
    return {
      group,
      to(v, opacity = 1) {
        const [x, y, depth] = view.project(v);
        set(shaft, { x2: x, y2: y });
        set(tip, { cx: x, cy: y });
        set(group, { opacity: (opacity * (depth < -0.05 ? 0.6 : 1)).toFixed(3) });
        return [x, y, depth];
      }
    };
  };

  // ---- Figure lifecycle ----
  // A figure whose drawing depends only on the step and the seconds since the
  // step began. draw(step, seconds, still) must accept seconds = Infinity,
  // which is the resting frame of that step. ?askr-time= freezes seconds at
  // that value of the current step.
  const timed = (ctx, draw, { onStep } = {}) => {
    let step = 0;
    let now = 0;
    let since = 0;
    let running = false;
    const elapsed = () => {
      if (ctx.still || !running) return Infinity;
      if (ctx.frozen != null) return ctx.frozen;
      return now - since;
    };
    const render = () => draw(step, elapsed(), ctx.still);
    return {
      start() {
        running = true;
        now = 0;
        since = 0;
        ctx.frame((seconds) => {
          now = seconds;
          render();
        });
      },
      step(next) {
        if (next !== step) {
          onStep?.(next, step);
          since = now;
        }
        step = next;
        render();
      },
      stop() {
        running = false;
        step = 0;
        now = 0;
        since = 0;
      },
      redraw: render,
      still: render,
      render
    };
  };

  // A looping icon: draw(u) with u running 0 → 1 once per period; still views
  // and the resting frame draw u = 1.
  const loop = (ctx, period, draw) => timed(ctx, (step, seconds) => {
    draw(Number.isFinite(seconds) ? (seconds % period) / period : 1);
  });

  // Quarto builds the title slide from metadata. A deck that wants a figure
  // behind its title writes the speaker notes in include-after-body as
  // <aside class="notes" data-…-notes-for="title-slide"> and calls this before
  // AskrMotion.define, so the runtime finds the figure host on the slide.
  const cover = ({ notes, className, motion }) => {
    const slide = document.getElementById("title-slide");
    if (!slide) return null;
    const aside = notes ? document.querySelector(notes) : null;
    if (aside) slide.append(aside);
    const host = document.createElement("div");
    host.className = className;
    host.dataset.askrMotion = motion;
    host.setAttribute("aria-hidden", "true");
    slide.prepend(host);
    return host;
  };

  // ---- Complex numbers ----
  const complex = (re, im = 0) => ({ re, im });
  const add = (a, b) => complex(a.re + b.re, a.im + b.im);
  const subtract = (a, b) => complex(a.re - b.re, a.im - b.im);
  const times = (a, b) => complex(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
  const divide = (a, b) => {
    const d = b.re * b.re + b.im * b.im;
    return complex((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
  };
  const abs = (a) => Math.hypot(a.re, a.im);
  const phase = (a) => Math.atan2(a.im, a.re);
  const polar = (length, angle) => complex(length * Math.cos(angle), length * Math.sin(angle));

  // ---- Plots ----
  // A number with `digits` significant figures and no trailing zeros.
  const trim = (value, digits) => {
    const printed = Number(value.toPrecision(digits)).toString();
    return printed.includes("e") ? value.toFixed(0) : printed;
  };
  // Axes in a box { left, right, top, bottom }. x is linear; y is linear or,
  // with log: true, logarithmic. Returns px and py and draws ticks and labels.
  const axes = (parent, box, { x, y, log = false, xTicks = [], yTicks = [], xFormat = String, yFormat = String, grid = true }) => {
    const group = svg("g", {}, parent);
    const px = (value) => lerp(box.left, box.right, (value - x[0]) / (x[1] - x[0]));
    const toUnit = log
      ? (value) => (Math.log10(Math.max(value, 1e-30)) - Math.log10(y[0])) / (Math.log10(y[1]) - Math.log10(y[0]))
      : (value) => (value - y[0]) / (y[1] - y[0]);
    const py = (value) => lerp(box.bottom, box.top, clamp(toUnit(value), -0.02, 1.02));
    for (const tick of yTicks) {
      if (grid) line(group, box.left, py(tick), box.right, py(tick), { class: "rf-stroke rf-line", "stroke-width": 1.1 });
      text(group, box.left - 10, py(tick) + 6, yFormat(tick), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    }
    line(group, box.left, box.bottom, box.right, box.bottom, { class: "rf-stroke rf-muted", "stroke-width": 1.3 });
    for (const tick of xTicks) {
      line(group, px(tick), box.bottom, px(tick), box.bottom + 5, { class: "rf-stroke rf-muted", "stroke-width": 1.2 });
      text(group, px(tick), box.bottom + 26, xFormat(tick), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    }
    return { px, py, group, box };
  };
  // "10⁻²" style labels for a log axis.
  const SUPERSCRIPT = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
  const power = (value) => {
    const exponent = Math.round(Math.log10(value));
    if (exponent === 0) return "1";
    if (exponent === 1) return "10";
    return `10${String(exponent).split("").map((c) => SUPERSCRIPT[c]).join("")}`;
  };
  // A value as "6.4 × 10⁴" with `digits` significant figures.
  const scientific = (value, digits = 2) => {
    if (!Number.isFinite(value)) return "∞";
    const exponent = Math.floor(Math.log10(Math.abs(value)));
    const mantissa = Number((value / 10 ** exponent).toPrecision(digits));
    if (mantissa >= 10) return scientific(10 ** (exponent + 1), digits);
    return `${mantissa.toFixed(digits - 1)} × ${power(10 ** exponent)}`;
  };
  const sample = (plot, f, from, to, count = 361) => polyline(Array.from({ length: count }, (_, i) => {
    const value = from + ((to - from) * i) / (count - 1);
    return [plot.px(value), plot.py(f(value))];
  }));
  // Path data for round dots at the points: stroke the path with
  // stroke-linecap: round and a stroke width equal to the dot's diameter.
  const dots = (points) => points.map(([x, y]) => `M${x.toFixed(1)} ${y.toFixed(1)}h0`).join("");

  // A complex plane with Re to the right and Im up: the origin at (ox, oy) and
  // `scale` pixels per unit. extent { left, right, up, down } sets the axis
  // lengths in pixels. at(z) gives screen coordinates.
  const plane = (parent, { ox, oy, scale: unitLength, extent, labels = ["Re", "Im"] }) => {
    const group = svg("g", { class: "rf-muted" }, parent);
    line(group, ox - extent.left, oy, ox + extent.right, oy, { "stroke-width": 1.2 });
    line(group, ox, oy + extent.down, ox, oy - extent.up, { "stroke-width": 1.2 });
    if (labels) {
      text(group, ox + extent.right, oy + 24, labels[0], { class: "rf-label rf-small", "text-anchor": "end" });
      text(group, ox + 8, oy - extent.up + 4, labels[1], { class: "rf-label rf-small" });
    }
    const at = (z) => [ox + unitLength * z.re, oy - unitLength * z.im];
    return { at, group, ox, oy, scale: unitLength };
  };

  // An arrow from (x0, y0) to (x1, y1): a shaft and an open head.
  const arrow = (parent, attributes = {}) => {
    const path = svg("path", { class: "rf-stroke", "stroke-width": 3, ...attributes }, parent);
    return {
      path,
      to(x0, y0, x1, y1, size = 11) {
        const length = Math.hypot(x1 - x0, y1 - y0);
        if (length < 1.5) return set(path, { d: "" });
        const angle = Math.atan2(y1 - y0, x1 - x0);
        return set(path, { d: `M${x0.toFixed(1)} ${y0.toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)} ${head(x1, y1, angle, Math.min(size, length * 0.6))}` });
      }
    };
  };

  // A vertical frequency marker with its label on top.
  const marker = (parent, plot, f, label, className, { dash = "4 5", above = 14 } = {}) => {
    const group = svg("g", { class: className }, parent);
    line(group, plot.px(f), plot.box.top - 4, plot.px(f), plot.box.bottom, { "stroke-width": 1.6, "stroke-dasharray": dash });
    text(group, plot.px(f), plot.box.top - above, label, { class: "rf-label", "text-anchor": "middle" });
    return group;
  };

  // Linear mix of two numeric trees. Missing keys keep the value they had.
  const mixState = (from, to, u) => {
    if (typeof to === "number") return lerp(typeof from === "number" ? from : to, to, u);
    if (!to || typeof to !== "object") return u < 1 ? from : to;
    const out = Array.isArray(to) ? [] : {};
    for (const key of Object.keys(to)) out[key] = mixState(from?.[key], to[key], u);
    return out;
  };

  // Step tweening. The author lists one numeric state per step; the tool
  // interpolates from the state on screen. draw(values, pageSeconds, step,
  // stepSeconds) gets page time separately so a periodic motion does not jump
  // when the step changes. Still views snap to the target of that step.
  const scene = (ctx, states, draw, { glide = 0.9, still = 1.1 } = {}) => {
    let step = 0;
    let now = 0;
    let since = 0;
    let moving = false;
    let from = mixState(states[0], states[0], 1);
    const goal = () => states[Math.min(step, states.length - 1)] ?? states[0];
    const pageTime = () => {
      if (ctx.still || !moving) return still;
      if (ctx.frozen != null) return ctx.frozen;
      return now;
    };
    const stepTime = () => {
      if (ctx.still || !moving) return 1e6;
      if (ctx.frozen != null) return ctx.frozen;
      return now - since;
    };
    const value = () => {
      const to = goal();
      if (ctx.still || !moving) return mixState(to, to, 1);
      const span = ctx.frozen != null ? ctx.frozen : now - since;
      return mixState(from, to, easeInOut(span / glide));
    };
    const render = () => draw(value(), pageTime(), step, stepTime());
    return {
      start() {
        moving = true;
        now = since = step = 0;
        from = mixState(states[0], states[0], 1);
        ctx.frame((seconds) => {
          now = seconds;
          render();
        });
      },
      step(next) {
        if (next !== step) {
          from = value();
          since = ctx.frozen != null ? 0 : now;
          step = next;
        }
        render();
      },
      stop() {
        moving = false;
        step = 0;
        now = 0;
        since = 0;
        from = mixState(states[0], states[0], 1);
      },
      still: render,
      redraw: render
    };
  };

  // Regular grid: { nx, ny, x0, y0, x1, y1, ex, ey, scalar? }. Values sit on
  // the nodes, row-major with x running fastest. y increases upward.
  const gridNode = (grid, i, j) => j * grid.nx + i;
  const locate = (grid, x, y) => {
    const u = clamp((x - grid.x0) / (grid.x1 - grid.x0), 0, 1) * (grid.nx - 1);
    const v = clamp((y - grid.y0) / (grid.y1 - grid.y0), 0, 1) * (grid.ny - 1);
    const i = Math.min(grid.nx - 2, Math.floor(u));
    const j = Math.min(grid.ny - 2, Math.floor(v));
    return { i, j, u: u - i, v: v - j };
  };
  const sampleArray = (grid, values, x, y) => {
    if (!values) return 0;
    const { i, j, u, v } = locate(grid, x, y);
    const a = values[gridNode(grid, i, j)];
    const b = values[gridNode(grid, i + 1, j)];
    const c = values[gridNode(grid, i + 1, j + 1)];
    const d = values[gridNode(grid, i, j + 1)];
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * u * v + d * (1 - u) * v;
  };
  const sampleField = (grid, x, y) => {
    const ex = sampleArray(grid, grid.ex, x, y);
    const ey = sampleArray(grid, grid.ey, x, y);
    return { ex, ey, mag: Math.hypot(ex, ey), scalar: sampleArray(grid, grid.scalar, x, y) };
  };

  const insideGrid = (grid, x, y, pad = 0) =>
    x >= grid.x0 + pad && x <= grid.x1 - pad && y >= grid.y0 + pad && y <= grid.y1 - pad;

  // Equal-flux seeds on the boundary, then traces both ways along the field.
  const fieldLines = (grid, { count = 18, step = 0.04, maxSteps = 800 } = {}) => {
    const { x0, y0, x1, y1 } = grid;
    const pieces = [];
    const walk = (ax, ay, bx, by, nx, ny) => {
      const length = Math.hypot(bx - ax, by - ay);
      const parts = Math.max(8, Math.round(length / step));
      for (let p = 0; p < parts; p += 1) {
        const t = (p + 0.5) / parts;
        const x = ax + (bx - ax) * t;
        const y = ay + (by - ay) * t;
        const sample = sampleField(grid, x, y);
        pieces.push({ x, y, flux: Math.max(0, sample.ex * nx + sample.ey * ny) * (length / parts) });
      }
    };
    walk(x0, y0, x1, y0, 0, -1);
    walk(x1, y0, x1, y1, 1, 0);
    walk(x1, y1, x0, y1, 0, 1);
    walk(x0, y1, x0, y0, -1, 0);
    const total = pieces.reduce((sum, piece) => sum + piece.flux, 0);
    const seeds = [];
    if (total > 0) {
      let running = 0;
      let next = total / count / 2;
      for (const piece of pieces) {
        while (running + piece.flux >= next && seeds.length < count) {
          seeds.push(piece);
          next += total / count;
        }
        running += piece.flux;
      }
    }
    const trace = (x, y, sign) => {
      const points = [[x, y]];
      for (let k = 0; k < maxSteps; k += 1) {
        const here = sampleField(grid, x, y);
        if (here.mag < 1e-12) break;
        const hx = x + (sign * step * here.ex) / here.mag / 2;
        const hy = y + (sign * step * here.ey) / here.mag / 2;
        const mid = sampleField(grid, hx, hy);
        const mag = mid.mag || here.mag;
        const nx = x + (sign * step * mid.ex) / mag;
        const ny = y + (sign * step * mid.ey) / mag;
        if (!insideGrid(grid, nx, ny)) {
          points.push([
            clamp(nx, grid.x0, grid.x1),
            clamp(ny, grid.y0, grid.y1)
          ]);
          break;
        }
        x = nx;
        y = ny;
        points.push([x, y]);
      }
      return points;
    };
    return seeds.map((seed) => {
      const back = trace(seed.x, seed.y, -1).reverse();
      const forward = trace(seed.x, seed.y, 1);
      return { points: [...back, ...forward.slice(1)] };
    });
  };

  const parseRgb = (css) => {
    const hex = /^#([0-9a-f]{6})$/i.exec(String(css).trim());
    if (hex) {
      const n = Number.parseInt(hex[1], 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    const rgb = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(css);
    return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : [128, 128, 128];
  };
  const mixRgb = (a, b, u) => a.map((c, i) => Math.round(c + (b[i] - c) * u));

  // Paint a signed scalar field once to a canvas, then keep it as an <image>
  // so a later frame only changes opacity.
  const paintScalar = (grid, ctx, { width = 240, height = 240, strength = 0.55 } = {}) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext("2d");
    const image = g.createImageData(width, height);
    const bg = parseRgb(ctx.color("bg") || "#ffffff");
    const plus = parseRgb(ctx.color("hl-1") || "#357C3A");
    const minus = parseRgb(ctx.color("hl-3") || "#B45309");
    let peak = 1e-12;
    if (grid.scalar) {
      for (const value of grid.scalar) peak = Math.max(peak, Math.abs(value));
    }
    for (let row = 0; row < height; row += 1) {
      const y = grid.y1 - ((row + 0.5) / height) * (grid.y1 - grid.y0);
      for (let col = 0; col < width; col += 1) {
        const x = grid.x0 + ((col + 0.5) / width) * (grid.x1 - grid.x0);
        const value = sampleArray(grid, grid.scalar, x, y) / peak;
        const tone = value >= 0 ? mixRgb(bg, plus, strength * value) : mixRgb(bg, minus, strength * -value);
        const i = (row * width + col) * 4;
        image.data[i] = tone[0];
        image.data[i + 1] = tone[1];
        image.data[i + 2] = tone[2];
        image.data[i + 3] = 255;
      }
    }
    g.putImageData(image, 0, 0);
    return canvas.toDataURL("image/png");
  };

  // A vector-field plot in a box. Call draw(grid, ctx, options) each frame.
  const fieldPlot = (parent, { box, window: view, arrows = 11, lines = 16 } = {}) => {
    const group = svg("g", { class: "rf-field" }, parent);
    const backdrop = svg("image", {
      x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top,
      preserveAspectRatio: "none"
    }, group);
    const lineLayer = svg("g", { class: "rf-text" }, group);
    const arrowLayer = svg("g", { class: "rf-accent" }, group);
    const px = (x) => lerp(box.left, box.right, (x - view.x0) / (view.x1 - view.x0));
    const py = (y) => lerp(box.bottom, box.top, (y - view.y0) / (view.y1 - view.y0));
    let painted = "";
    const draw = (grid, ctx, { opacity = 1, showArrows = true, showLines = true, showScalar = true } = {}) => {
      if (showScalar && grid.scalar) {
        const mid = grid.scalar[(grid.scalar.length / 2) | 0];
        const key = `${ctx.color("bg")}|${ctx.color("hl-1")}|${ctx.color("hl-3")}|${grid.nx}x${grid.ny}|${grid.scalar[0]}|${mid}|${grid.scalar[grid.scalar.length - 1]}`;
        if (key !== painted) {
          painted = key;
          set(backdrop, { href: paintScalar(grid, ctx) });
        }
        set(backdrop, { opacity });
      } else {
        set(backdrop, { opacity: 0 });
      }
      lineLayer.replaceChildren();
      arrowLayer.replaceChildren();
      if (showLines) {
        for (const line of fieldLines(grid, { count: lines })) {
          const d = polyline(line.points.map(([x, y]) => [px(x), py(y)]));
          svg("path", { d, class: "rf-stroke", "stroke-width": 1.4, opacity: 0.78 }, lineLayer);
        }
      }
      if (showArrows) {
        let peak = 1e-12;
        const spots = [];
        for (let j = 0; j < arrows; j += 1) {
          for (let i = 0; i < arrows; i += 1) {
            const x = lerp(view.x0, view.x1, (i + 0.5) / arrows);
            const y = lerp(view.y0, view.y1, (j + 0.5) / arrows);
            const sample = sampleField(grid, x, y);
            peak = Math.max(peak, sample.mag);
            spots.push({ x, y, sample });
          }
        }
        const span = Math.min(box.right - box.left, box.bottom - box.top) / arrows;
        for (const { x, y, sample } of spots) {
          if (sample.mag < 1e-12) continue;
          const length = span * 0.72 * Math.sqrt(sample.mag / peak);
          const angle = Math.atan2(-sample.ey, sample.ex);
          const x1 = px(x) + length * Math.cos(angle);
          const y1 = py(y) + length * Math.sin(angle);
          svg("path", {
            d: `M${px(x).toFixed(1)} ${py(y).toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)} ${head(x1, y1, angle, Math.min(7, length * 0.55))}`,
            class: "rf-stroke",
            "stroke-width": 1.6
          }, arrowLayer);
        }
      }
    };
    return { group, draw, px, py };
  };

  // Build a regular grid from a function of (x, y).
  const makeGrid = (nx, ny, view, field) => {
    const grid = {
      nx, ny, x0: view.x0, y0: view.y0, x1: view.x1, y1: view.y1,
      ex: new Float64Array(nx * ny),
      ey: new Float64Array(nx * ny),
      scalar: new Float64Array(nx * ny)
    };
    for (let j = 0; j < ny; j += 1) {
      const y = lerp(view.y0, view.y1, ny === 1 ? 0 : j / (ny - 1));
      for (let i = 0; i < nx; i += 1) {
        const x = lerp(view.x0, view.x1, nx === 1 ? 0 : i / (nx - 1));
        const sample = field(x, y);
        const k = gridNode(grid, i, j);
        grid.ex[k] = sample.ex;
        grid.ey[k] = sample.ey;
        grid.scalar[k] = sample.scalar ?? 0;
      }
    }
    return grid;
  };

  // Oblique floor: x = cx + S (u cos a − v sin a),
  // y = cy − S · tilt · (u sin a + v cos a) − S z.
  const obliqueView = ({ cx, cy, scale: unit, azimuth = 28, tilt = 0.4 }) => {
    const project = (u, v, z = 0, angle = azimuth) => {
      const a = (angle * Math.PI) / 180;
      return [
        cx + unit * (u * Math.cos(a) - v * Math.sin(a)),
        cy - unit * tilt * (u * Math.sin(a) + v * Math.cos(a)) - unit * z
      ];
    };
    return { cx, cy, scale: unit, azimuth, tilt, project };
  };

  const drawFloor = (parent, view, { u0 = -1.2, u1 = 1.2, v0 = -1.2, v1 = 1.2, step = 0.4, angle } = {}) => {
    const group = svg("g", { class: "rf-muted" }, parent);
    const at = (u, v, z = 0) => view.project(u, v, z, angle ?? view.azimuth);
    for (let u = u0; u <= u1 + 1e-9; u += step) {
      const [x0, y0] = at(u, v0);
      const [x1, y1] = at(u, v1);
      line(group, x0, y0, x1, y1, { "stroke-width": 1.1, opacity: 0.7 });
    }
    for (let v = v0; v <= v1 + 1e-9; v += step) {
      const [x0, y0] = at(u0, v);
      const [x1, y1] = at(u1, v);
      line(group, x0, y0, x1, y1, { "stroke-width": 1.1, opacity: 0.7 });
    }
    const origin = at(0, 0, 0);
    const axis = (u, v, z, label, dx, dy) => {
      const tip = at(u, v, z);
      line(group, origin[0], origin[1], tip[0], tip[1], { class: "rf-stroke rf-text", "stroke-width": 1.4 });
      if (label) text(group, tip[0] + dx, tip[1] + dy, label, { "text-anchor": "middle" });
    };
    axis(u1, 0, 0, "*u*", 12, 14);
    axis(0, v1, 0, "*v*", 14, 6);
    axis(0, 0, 1.15, "*z*", 0, -10);
    return group;
  };

  const obliqueArrow = (parent, view, { className = "rf-accent", width = 3 } = {}) => {
    const shaft = arrow(parent, { class: `rf-stroke ${className}`, "stroke-width": width });
    return {
      to(u, v, z, angle) {
        const [x0, y0] = view.project(0, 0, 0, angle ?? view.azimuth);
        const [x1, y1] = view.project(u, v, z, angle ?? view.azimuth);
        shaft.to(x0, y0, x1, y1);
        return [x1, y1];
      }
    };
  };

  const dropPerp = (parent, view, { className = "rf-muted" } = {}) => {
    const stem = line(parent, 0, 0, 0, 0, { class: `rf-stroke ${className}`, "stroke-width": 1.5, "stroke-dasharray": "4 5" });
    return {
      to(u, v, z, angle) {
        const [x0, y0] = view.project(u, v, z, angle ?? view.azimuth);
        const [x1, y1] = view.project(u, v, 0, angle ?? view.azimuth);
        set(stem, { x1: x0, y1: y0, x2: x1, y2: y1 });
      }
    };
  };

  const rightAngle = (parent, view, { size = 0.16, className = "rf-text" } = {}) => {
    const mark = svg("path", { class: `rf-stroke ${className}`, "stroke-width": 1.6 }, parent);
    return {
      to(u, v, angle) {
        const a = angle ?? view.azimuth;
        const p0 = view.project(u, v, 0, a);
        const pu = view.project(u + size * Math.sign(u || 1), v, 0, a);
        const pz = view.project(u, v, size, a);
        const ux = pu[0] - p0[0];
        const uy = pu[1] - p0[1];
        const zx = pz[0] - p0[0];
        const zy = pz[1] - p0[1];
        const ul = Math.hypot(ux, uy) || 1;
        const zl = Math.hypot(zx, zy) || 1;
        const s = 12;
        set(mark, {
          d: `M${(p0[0] + (s * ux) / ul).toFixed(1)} ${(p0[1] + (s * uy) / ul).toFixed(1)} L${(p0[0] + (s * ux) / ul + (s * zx) / zl).toFixed(1)} ${(p0[1] + (s * uy) / ul + (s * zy) / zl).toFixed(1)} L${(p0[0] + (s * zx) / zl).toFixed(1)} ${(p0[1] + (s * zy) / zl).toFixed(1)}`
        });
      }
    };
  };

  // Gentle azimuth oscillation, frozen at 0 in a still view.
  const obliqueAngle = (ctx, seconds, { base = 28, swing = 6, period = 8 } = {}) => {
    if (ctx.still || !Number.isFinite(seconds)) return base;
    return base + swing * Math.sin((TURN * seconds) / period);
  };

  return {
    TURN, set, svg, canvas, text, write, say, line, polyline, head,
    clamp, lerp, easeOut, easeInOut, duration, random, keepKeys, SLIDER_KEYS,
    dot, cross, scale, norm, unit, rotate, evolve,
    blochView, blochCurve, circlePoints, drawBloch, blochArrow, timed, loop, cover,
    complex, add, subtract, times, divide, abs, phase, polar,
    trim, axes, power, scientific, sample, dots, plane, arrow, marker,
    mixState, scene, sampleField, fieldLines, makeGrid, fieldPlot, paintScalar,
    obliqueView, drawFloor, obliqueArrow, dropPerp, rightAngle, obliqueAngle
  };
})();
