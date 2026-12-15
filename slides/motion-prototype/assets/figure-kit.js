// Small SVG helpers shared by the motion prototype's figures. Colours come from
// classes that set `color` (mf-text, mf-muted, mf-line, mf-accent, mf-surface
// and Askr's askr-hl-1..4); shapes paint with currentColor, so a palette or
// mode change recolours every figure without a redraw.
window.AskrFigureKit = (() => {
  const NS = "http://www.w3.org/2000/svg";

  const set = (node, attributes = {}) => {
    for (const [name, value] of Object.entries(attributes)) {
      if (value === null || value === undefined || value === false) node.removeAttribute(name);
      else node.setAttribute(name, value);
    }
    return node;
  };

  const svg = (tag, attributes = {}, parent = null) => {
    const node = set(document.createElementNS(NS, tag), attributes);
    parent?.append(node);
    return node;
  };

  const canvas = (host, width, height, label) => {
    const root = svg("svg", {
      viewBox: `0 0 ${width} ${height}`,
      width,
      height,
      class: "mf-canvas",
      role: "img",
      "aria-label": label
    }, host);
    return root;
  };

  // Figure labels in a tiny notation: *x* is an italic variable, _x or _{xy} a
  // subscript and ^x or ^{xy} a superscript. "*E*_C" draws E with subscript C.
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
      if (char === "*") {
        const end = source.indexOf("*", index + 1);
        parts.push({ text: source.slice(index + 1, end), italic: true });
        index = end + 1;
      } else if (char === "_" || char === "^") {
        index += 1;
        parts.push({ text: group(), shift: char === "_" ? "sub" : "super" });
      } else {
        const next = source.slice(index).search(/[*_^]/);
        const text = next === -1 ? source.slice(index) : source.slice(index, index + next);
        parts.push({ text });
        index += text.length;
      }
    }
    return parts;
  };

  const write = (node, source) => {
    node.replaceChildren();
    let shifted = 0;
    for (const part of tokens(source)) {
      const span = svg("tspan", {}, node);
      span.textContent = part.text;
      if (part.italic) span.setAttribute("font-style", "italic");
      const target = part.shift === "sub" ? 0.32 : part.shift === "super" ? -0.42 : 0;
      if (target !== shifted) span.setAttribute("dy", `${target - shifted}em`);
      if (part.shift) span.setAttribute("font-size", "72%");
      shifted = target;
    }
    return node;
  };

  const text = (parent, x, y, source, attributes = {}) =>
    write(svg("text", { x, y, class: "mf-label", ...attributes }, parent), source);

  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
  const lerp = (a, b, u) => a + (b - a) * u;
  const easeOut = (u) => 1 - (1 - clamp(u)) ** 3;
  const easeInOut = (u) => {
    const v = clamp(u);
    return v < 0.5 ? 4 * v ** 3 : 1 - (-2 * v + 2) ** 3 / 2;
  };

  // A CSS time token such as "450ms" in seconds; 0 under reduced motion.
  const duration = (name) => {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const number = Number.parseFloat(value);
    if (!Number.isFinite(number)) return 0;
    return value.endsWith("ms") ? number / 1000 : number;
  };

  // Keys that belong to a control must not also move the slide.
  const keepKeys = (control, keys) => {
    control.addEventListener("keydown", (event) => {
      if (keys.includes(event.key)) event.stopPropagation();
    });
  };

  return { svg, set, canvas, text, write, clamp, lerp, easeOut, easeInOut, duration, keepKeys };
})();
