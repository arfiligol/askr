// Shared helpers for the figures of the Ramsey deck.
//
// Colours come from classes that set `color` (rf-text, rf-muted, rf-line,
// rf-accent, rf-surface and Askr's askr-hl-1..4); shapes paint with
// currentColor, so a palette or mode change recolours every SVG figure without
// a redraw. The colour of each quantity is fixed for the whole deck:
//   askr-hl-1  Q, E_C and the detuning Δ_qd
//   askr-hl-2  Φ, E_L, E_J and the drive Ω (pulses)
//   askr-hl-3  the anharmonicity α
//   askr-hl-4  decoherence: envelopes, T₂, Γ₂, noise
//   rf-accent  the state or subject of the slide
window.RamseyKit = (() => {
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

  return {
    TURN, set, svg, canvas, text, write, say, line, polyline, head,
    clamp, lerp, easeOut, easeInOut, duration, random, keepKeys, SLIDER_KEYS,
    dot, cross, scale, norm, unit, rotate, evolve,
    blochView, blochCurve, circlePoints, drawBloch, blochArrow, timed
  };
})();
