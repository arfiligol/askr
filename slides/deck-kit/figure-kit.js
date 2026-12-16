// Shared helpers for the figures of the Gallery's flagship motion decks
// (slides/ramsey/, slides/purcell-filter/, slides/s21-linewidth/). Load it
// before a deck's figure scripts; it defines window.FigureKit.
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
  // which is the resting frame of that step.
  const timed = (ctx, draw, { onStep } = {}) => {
    let step = 0;
    let now = 0;
    let since = 0;
    let running = false;
    const render = () => draw(step, ctx.still || !running ? Infinity : now - since, ctx.still);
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
  const conjugate = (a) => complex(a.re, -a.im);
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

  // ---- Linked views ----
  // One value that several views follow, such as a frequency cursor shared by a
  // magnitude plot, a phase plot and the IQ plane. set(value) calls every
  // watcher in the order they were added.
  const link = (initial) => {
    let value = initial;
    const watchers = [];
    return {
      get value() { return value; },
      set(next) {
        value = next;
        for (const watcher of watchers) watcher(value);
      },
      watch(watcher) {
        watchers.push(watcher);
        return watcher;
      }
    };
  };

  // Drag across an SVG element to set a value: toValue(x, y) receives the
  // pointer in the SVG's own coordinates. The element gets data-prevent-swipe,
  // so a touch drag does not also change the slide. onStart runs when a drag
  // begins, so a figure can stop an animation that was moving the value.
  const scrub = (element, toValue, onStart) => {
    const root = element.ownerSVGElement ?? element;
    element.setAttribute("data-prevent-swipe", "");
    element.style.cursor = "ew-resize";
    element.style.touchAction = "none";
    const point = (event) => {
      const matrix = root.getScreenCTM();
      if (!matrix) return null;
      const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      return [p.x, p.y];
    };
    let dragging = false;
    element.addEventListener("pointerdown", (event) => {
      dragging = true;
      element.setPointerCapture?.(event.pointerId);
      onStart?.();
      const p = point(event);
      if (p) toValue(...p);
      event.preventDefault();
    });
    element.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      const p = point(event);
      if (p) toValue(...p);
    });
    const end = () => { dragging = false; };
    element.addEventListener("pointerup", end);
    element.addEventListener("pointercancel", end);
  };

  return {
    TURN, set, svg, canvas, text, write, say, line, polyline, head,
    clamp, lerp, easeOut, easeInOut, duration, random, keepKeys, SLIDER_KEYS,
    dot, cross, scale, norm, unit, rotate, evolve,
    blochView, blochCurve, circlePoints, drawBloch, blochArrow, timed, loop, cover,
    complex, add, subtract, times, divide, conjugate, abs, phase, polar,
    trim, axes, power, scientific, sample, dots, plane, arrow, marker,
    link, scrub
  };
})();
