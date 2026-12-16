// Cover: the computed field of two coplanar pads fades in beside the title,
// then gathers into a capacitor symbol: the pads turn into its plates and the
// arcs flatten into the straight lines between them. It rests on the symbol.
//
// Quarto builds the title slide from metadata, so this script adds two things
// to it: the speaker notes, written in the deck's include-after-body as
// <aside class="notes" data-mx-notes-for="title-slide">, and the figure host.
// Both run before AskrMotion.define, so the runtime finds the figure.
(() => {
  const kit = window.FigureKit;
  const model = window.MaxwellModel;
  const solver = window.FieldSolver;
  const slide = document.getElementById("title-slide");
  if (!slide) return;
  const notes = document.querySelector('aside.notes[data-mx-notes-for="title-slide"]');
  if (notes) slide.append(notes);
  const host = document.createElement("div");
  host.className = "mx-cover";
  host.dataset.askrMotion = "mx-cover";
  host.setAttribute("aria-hidden", "true");
  slide.prepend(host);

  const WIDTH = 620;
  const HEIGHT = 300;
  const FADE = 1.4; // seconds for the field to appear
  const GATHER = 1.8; // seconds for it to become the symbol
  const SCALE = 1.9; // figure units per µm
  const CX = WIDTH / 2;
  const CY = HEIGHT / 2;
  const POINTS = 48; // samples per line, so lines and their targets match
  // The symbol: two vertical plates 44 apart, 120 tall, with leads.
  const PLATE = { gap: 44, height: 120 };

  const resample = (points, count) => {
    const lengths = [0];
    for (let i = 1; i < points.length; i += 1) lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    const total = lengths[lengths.length - 1] || 1;
    let j = 1;
    return Array.from({ length: count }, (_, i) => {
      const target = (total * i) / (count - 1);
      while (j < lengths.length - 1 && lengths[j] < target) j += 1;
      const u = (target - lengths[j - 1]) / (lengths[j] - lengths[j - 1] || 1);
      return [kit.lerp(points[j - 1][0], points[j][0], u), kit.lerp(points[j - 1][1], points[j][1], u)];
    });
  };

  window.AskrMotion.define("mx-cover", (element, ctx) => {
    const root = kit.canvas(element, WIDTH, HEIGHT, "");
    kit.set(root, { "aria-hidden": "true", role: null, preserveAspectRatio: "xMidYMid meet" });
    const group = kit.svg("g", { opacity: 0.34 }, root);
    // The vacuum pads of "Why not Q = CV", on their coarse mesh.
    const result = model.pads(1, { coarse: true });
    const lines = solver.fieldLines(result.problem, result.solution.phi, {
      conductor: 1, count: 12, margin: 2, step: (x, y) => 1 + 0.06 * Math.hypot(x, y), bounds: { x0: -170, x1: 170, y0: -80, y1: 80 }
    }).filter((line) => line.end === 0);
    // Arcs from pad 1 to pad 2, sorted from the top one down, and the
    // straight line each becomes between the symbol's plates.
    const arcs = lines
      .map((line) => resample(line.points.map(([x, y]) => [CX + x * SCALE, CY - y * SCALE]), POINTS))
      .sort((a, b) => Math.min(...a.map((p) => p[1])) - Math.min(...b.map((p) => p[1])));
    const targets = arcs.map((_, i) => {
      const y = CY - PLATE.height / 2 + 12 + ((PLATE.height - 24) * i) / Math.max(1, arcs.length - 1);
      return Array.from({ length: POINTS }, (_, k) => [CX - PLATE.gap / 2 + (PLATE.gap * k) / (POINTS - 1), y]);
    });
    const field = kit.svg("g", { class: "rf-text" }, group);
    const paths = arcs.map(() => kit.svg("path", { class: "rf-stroke", "stroke-width": 2 }, field));
    const pad = (x0, x1, className) => kit.svg("rect", { class: `rf-fill ${className}`, rx: 2 }, group);
    const pad1 = pad(0, 0, "askr-hl-1");
    const pad2 = pad(0, 0, "rf-muted");
    const leads = kit.svg("g", { class: "rf-text" }, group);
    const leadLeft = kit.line(leads, 0, CY, 0, CY, { "stroke-width": 3 });
    const leadRight = kit.line(leads, 0, CY, 0, CY, { "stroke-width": 3 });
    const [padRight, padLeft] = result.geometry.conductors.map((c) => c.rects[0]);
    // A pad as a bar on the surface, or as a plate of the symbol.
    const place = (node, rect, side, u) => {
      const flat = { x: CX + rect.x0 * SCALE, y: CY - 4, w: (rect.x1 - rect.x0) * SCALE, h: 8 };
      const plate = { x: CX + side * PLATE.gap / 2 - 4, y: CY - PLATE.height / 2, w: 8, h: PLATE.height };
      kit.set(node, {
        x: kit.lerp(flat.x, plate.x, u), y: kit.lerp(flat.y, plate.y, u),
        width: kit.lerp(flat.w, plate.w, u), height: kit.lerp(flat.h, plate.h, u)
      });
    };

    return kit.timed(ctx, (step, seconds) => {
      const t = Number.isFinite(seconds) ? seconds : Infinity;
      const shown = kit.easeOut(t / FADE);
      const u = kit.easeInOut((t - FADE) / GATHER);
      kit.set(field, { opacity: (shown * (1 - 0.55 * u)).toFixed(3) });
      arcs.forEach((arc, i) => {
        kit.set(paths[i], { d: kit.polyline(arc.map(([x, y], k) => [kit.lerp(x, targets[i][k][0], u), kit.lerp(y, targets[i][k][1], u)])) });
      });
      place(pad1, padLeft, -1, u);
      place(pad2, padRight, 1, u);
      const reach = 150 * u;
      kit.set(leadLeft, { x1: CX - PLATE.gap / 2 - reach, x2: CX - PLATE.gap / 2, opacity: u.toFixed(3) });
      kit.set(leadRight, { x1: CX + PLATE.gap / 2, x2: CX + PLATE.gap / 2 + reach, opacity: u.toFixed(3) });
    });
  });
})();
