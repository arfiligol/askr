// "Energy sloshing": an LC loop, one stacked energy bar and the phase-space
// circle.
//
// Conventions follow SCQ Design, parallel-lc-resonator: Q is the charge on the
// top plate, Φ the node flux with dΦ/dt = Q/C, and the current I_L = Φ/L runs
// from the top node down through the coil, so dQ/dt = −I_L. With
// Q = Q₀ cos θ and θ = ω₀t, the point (Φ/√(2L), Q/√(2C)) = √E (sin θ, cos θ):
// A = Φ/√(2L) + iQ/√(2C) = A(0) e^(−iω₀t) turns clockwise, and E = |A|².
(() => {
  const kit = window.FigureKit;
  const PERIOD = 4; // seconds per LC period on screen
  const REST = Math.PI / 4; // t = T/8: both energies are visible

  const LABELS = {
    aria: {
      en: "An LC loop with charge on the capacitor plates, current dots and field lines; one energy bar split into the capacitor and coil parts with a fixed total; and the phase-space point turning clockwise on a circle of constant energy.",
      "zh-TW": "LC 迴路：電容板上的電荷、電流點與場線；一根能量長條分成電容與線圈兩段，總長不變；相空間上的點在等能量圓上順時針轉。"
    },
    circuit: { en: "Circuit", "zh-TW": "電路" },
    energy: { en: "Energy", "zh-TW": "能量" },
    phase: { en: "Phase space", "zh-TW": "相空間" },
    charge: { en: "*Q*  top-plate charge", "zh-TW": "*Q*  上板電荷" },
    flux: { en: "*Φ*/*L*  coil current", "zh-TW": "*Φ*/*L*  線圈電流" },
    total: { en: "total *E*", "zh-TW": "總能量 *E*" },
    radius: { en: "radius √*E*", "zh-TW": "半徑 √*E*" },
    clockwise: { en: "clockwise at *ω*_0", "zh-TW": "以 *ω*_0 順時針" }
  };

  // Circuit loop, clockwise from the top plate. The coil and the gap between
  // the plates carry no drawn charge dots.
  const LOOP = [
    { from: [120, 163], to: [120, 50] },
    { from: [120, 50], to: [330, 50] },
    { from: [330, 50], to: [330, 110] },
    { from: [330, 110], to: [330, 270], hidden: true },
    { from: [330, 270], to: [330, 330] },
    { from: [330, 330], to: [120, 330] },
    { from: [120, 330], to: [120, 217] },
    { from: [120, 217], to: [120, 163], hidden: true }
  ].map((segment) => ({ ...segment, length: Math.hypot(segment.to[0] - segment.from[0], segment.to[1] - segment.from[1]) }));
  const LOOP_LENGTH = LOOP.reduce((sum, segment) => sum + segment.length, 0);
  const DOT_SPACING = 28;
  const DOT_TRAVEL = 40; // px of carrier travel for a full plate charge

  const pointOnLoop = (distance) => {
    let s = ((distance % LOOP_LENGTH) + LOOP_LENGTH) % LOOP_LENGTH;
    for (const segment of LOOP) {
      if (s <= segment.length) {
        const u = s / segment.length;
        const edge = Math.min(s, segment.length - s);
        return {
          x: kit.lerp(segment.from[0], segment.to[0], u),
          y: kit.lerp(segment.from[1], segment.to[1], u),
          opacity: segment.hidden ? 0 : kit.clamp(edge / 14)
        };
      }
      s -= segment.length;
    }
    return { x: 0, y: 0, opacity: 0 };
  };

  const chevron = (x, y, up) => up
    ? `M${x - 6} ${y + 4} L${x} ${y - 4} L${x + 6} ${y + 4}`
    : `M${x - 6} ${y - 4} L${x} ${y + 4} L${x + 6} ${y - 4}`;

  const drawCircuit = (root, say) => {
    const group = kit.svg("g", {}, root);
    kit.text(group, 0, 22, say("circuit"), { class: "rf-label rf-muted rf-title" });
    const fields = kit.svg("g", {}, group);
    const magnetic = [40, 66, 92].map((rx, index) => {
      const ry = 92 + index * 18;
      const loop = kit.svg("g", { class: "askr-hl-2" }, fields);
      kit.svg("ellipse", { cx: 330, cy: 190, rx, ry, class: "rf-stroke", "stroke-width": 1.5 }, loop);
      const left = kit.svg("path", { class: "rf-stroke", "stroke-width": 1.5 }, loop);
      const right = kit.svg("path", { class: "rf-stroke", "stroke-width": 1.5 }, loop);
      return { loop, left, right, x: rx };
    });
    const electric = [76, 98, 120, 142, 164].map((x) => {
      const line = kit.svg("g", { class: "askr-hl-1" }, fields);
      kit.line(line, x, 171, x, 209, { "stroke-width": 1.5 });
      const head = kit.svg("path", { class: "rf-stroke", "stroke-width": 1.5 }, line);
      return { line, head, x };
    });

    const wires = kit.svg("g", { class: "rf-text" }, group);
    kit.svg("path", { d: "M120 163 V50 H330 V110 M330 270 V330 H120 V217", class: "rf-stroke", "stroke-width": 2 }, wires);
    kit.svg("path", { d: "M58 163 H182 M58 217 H182", class: "rf-stroke", "stroke-width": 4 }, wires);
    const bumps = Array.from({ length: 6 }, () => "a13.33 13.33 0 0 1 0 26.67").join(" ");
    kit.svg("path", { d: `M330 110 ${bumps}`, class: "rf-stroke", "stroke-width": 2 }, wires);
    kit.text(group, 44, 197, "*C*", { class: "rf-label rf-text", "text-anchor": "end" });
    kit.text(group, 438, 197, "*L*", { class: "rf-label rf-text" });

    // Marks fill from the middle outwards and leave the wire's own column clear.
    const slots = [102, 138, 84, 156, 66, 174];
    const plate = (y) => slots.map((x) => kit.text(group, x, y, "+", { class: "rf-label rf-charge askr-hl-1", "text-anchor": "middle" }));
    const charges = { top: plate(154), bottom: plate(239) };

    const dots = kit.svg("g", { class: "askr-hl-2" }, group);
    const carriers = Array.from({ length: Math.floor(LOOP_LENGTH / DOT_SPACING) }, () => kit.svg("circle", { r: 3.5, class: "rf-fill" }, dots));

    const legend = kit.svg("g", {}, group);
    kit.svg("circle", { cx: 6, cy: 362, r: 5, class: "rf-fill askr-hl-1" }, legend);
    kit.text(legend, 20, 368, say("charge"), { class: "rf-label rf-text" });
    kit.svg("circle", { cx: 226, cy: 362, r: 5, class: "rf-fill askr-hl-2" }, legend);
    kit.text(legend, 240, 368, say("flux"), { class: "rf-label rf-text" });
    return { magnetic, electric, charges, carriers };
  };

  // One bar for the total: the capacitor part at the bottom, the coil part on
  // top. The boundary moves; the top never does.
  const BAR = { x: 560, width: 64, top: 92, bottom: 332 };
  const drawBar = (root, say) => {
    const group = kit.svg("g", { "data-askr-from": 1 }, root);
    kit.text(group, 520, 22, say("energy"), { class: "rf-label rf-muted rf-title" });
    kit.svg("rect", { x: BAR.x, y: BAR.top, width: BAR.width, height: BAR.bottom - BAR.top, class: "rf-stroke rf-line", "stroke-width": 1.5 }, group);
    const capacitor = kit.svg("rect", { x: BAR.x, width: BAR.width, class: "rf-fill askr-hl-1" }, group);
    const inductor = kit.svg("rect", { x: BAR.x, width: BAR.width, class: "rf-fill askr-hl-2" }, group);
    const boundary = kit.line(group, BAR.x - 8, 0, BAR.x + BAR.width + 8, 0, { class: "rf-stroke rf-text", "stroke-width": 2 });
    kit.line(group, BAR.x - 14, BAR.top, BAR.x + BAR.width + 14, BAR.top, { class: "rf-stroke rf-muted", "stroke-width": 1.5, "stroke-dasharray": "6 5" });
    kit.text(group, BAR.x + BAR.width / 2, BAR.top - 14, say("total"), { class: "rf-label rf-muted", "text-anchor": "middle" });
    kit.text(group, BAR.x + BAR.width + 14, BAR.top + 22, "*Φ*^2/2*L*", { class: "rf-label askr-hl-2" });
    kit.text(group, BAR.x + BAR.width + 14, BAR.bottom - 6, "*Q*^2/2*C*", { class: "rf-label askr-hl-1" });
    kit.line(group, BAR.x - 14, BAR.bottom, BAR.x + BAR.width + 14, BAR.bottom, { class: "rf-stroke rf-line", "stroke-width": 1.5 });
    return { capacitor, inductor, boundary };
  };

  const CENTER = [1000, 196];
  const RADIUS = 128;
  const TRAIL = 18;
  const phasePoint = (theta) => [CENTER[0] + RADIUS * Math.sin(theta), CENTER[1] - RADIUS * Math.cos(theta)];

  const drawPhase = (root, say) => {
    const group = kit.svg("g", { "data-askr-from": 2 }, root);
    kit.text(group, 790, 22, say("phase"), { class: "rf-label rf-muted rf-title" });
    const [cx, cy] = CENTER;
    const flux = kit.svg("g", { class: "askr-hl-2" }, group);
    kit.svg("path", { d: `M${cx - 168} ${cy} H${cx + 168} ${kit.head(cx + 168, cy, 0, 9)}`, class: "rf-stroke", "stroke-width": 1.6 }, flux);
    kit.text(flux, cx + 172, cy + 34, "*Φ*/√2*L*", { class: "rf-label", "text-anchor": "end" });
    const charge = kit.svg("g", { class: "askr-hl-1" }, group);
    kit.svg("path", { d: `M${cx} ${cy + 160} V${cy - 160} ${kit.head(cx, cy - 160, -Math.PI / 2, 9)}`, class: "rf-stroke", "stroke-width": 1.6 }, charge);
    kit.text(charge, cx + 12, cy - 148, "*Q*/√2*C*", { class: "rf-label" });
    kit.svg("circle", { cx, cy, r: RADIUS, class: "rf-stroke rf-muted", "stroke-width": 1.5, "stroke-dasharray": "5 7" }, group);
    kit.text(group, cx - 176, cy + 156, say("radius"), { class: "rf-label rf-muted" });
    // A clockwise arrow on the circle, at the upper left.
    const sense = kit.svg("g", { class: "rf-muted" }, group);
    const arc = Array.from({ length: 21 }, (_, i) => {
      const a = -Math.PI * 0.42 + (Math.PI * 0.2 * i) / 20;
      return [cx + (RADIUS + 18) * Math.sin(a), cy - (RADIUS + 18) * Math.cos(a)];
    });
    const [ex, ey] = arc.at(-1);
    const [px, py] = arc.at(-2);
    kit.svg("path", { d: `${kit.polyline(arc)} ${kit.head(ex, ey, Math.atan2(ey - py, ex - px), 9)}`, class: "rf-stroke", "stroke-width": 1.8 }, sense);
    kit.text(sense, cx - 176, cy - 140, say("clockwise"), { class: "rf-label" });

    const projections = kit.svg("g", {}, group);
    const toFlux = kit.line(projections, 0, 0, 0, 0, { class: "rf-stroke askr-hl-2", "stroke-width": 1.5, "stroke-dasharray": "3 5" });
    const toCharge = kit.line(projections, 0, 0, 0, 0, { class: "rf-stroke askr-hl-1", "stroke-width": 1.5, "stroke-dasharray": "3 5" });
    const trail = kit.svg("g", { class: "rf-accent" }, group);
    const segments = Array.from({ length: TRAIL }, (_, index) =>
      kit.svg("path", { class: "rf-stroke", "stroke-width": 3, opacity: (0.55 * (TRAIL - index)) / TRAIL }, trail));
    const point = kit.svg("circle", { r: 7.5, class: "rf-fill rf-accent" }, group);
    return { toFlux, toCharge, segments, point };
  };

  window.AskrMotion.define("lc-energy", (host, ctx) => {
    const say = (key) => kit.say(ctx, LABELS[key]);
    const root = kit.canvas(host, 1184, 376, say("aria"));
    const circuit = drawCircuit(root, say);
    const bar = drawBar(root, say);
    const phase = drawPhase(root, say);

    const render = (theta) => {
      const q = Math.cos(theta); // Q / Q₀ on the top plate
      const current = Math.sin(theta); // I_L / I₀, down through the coil

      circuit.charges.top.forEach((mark, slot) => {
        kit.write(mark, q >= 0 ? "+" : "−");
        kit.set(mark, { opacity: kit.clamp(Math.abs(q) * 6 - slot).toFixed(3) });
      });
      circuit.charges.bottom.forEach((mark, slot) => {
        kit.write(mark, q >= 0 ? "−" : "+");
        kit.set(mark, { opacity: kit.clamp(Math.abs(q) * 6 - slot).toFixed(3) });
      });
      for (const field of circuit.electric) {
        const tip = q >= 0 ? 209 : 171;
        const back = q >= 0 ? -7 : 7;
        kit.set(field.line, { opacity: (0.9 * q * q).toFixed(3) });
        kit.set(field.head, { d: `M${field.x - 5} ${tip + back} L${field.x} ${tip} L${field.x + 5} ${tip + back}` });
      }
      for (const field of circuit.magnetic) {
        kit.set(field.loop, { opacity: (0.85 * current * current).toFixed(3) });
        // Inside the coil the field runs along the axis; it closes outside.
        kit.set(field.left, { d: chevron(330 - field.x, 190, current < 0) });
        kit.set(field.right, { d: chevron(330 + field.x, 190, current >= 0) });
      }
      const shift = -DOT_TRAVEL * q;
      circuit.carriers.forEach((dot, index) => {
        const spot = pointOnLoop(index * DOT_SPACING + shift);
        kit.set(dot, { cx: spot.x, cy: spot.y, opacity: spot.opacity.toFixed(2) });
      });

      const height = BAR.bottom - BAR.top;
      const split = BAR.bottom - height * q * q;
      kit.set(bar.capacitor, { y: split, height: BAR.bottom - split });
      kit.set(bar.inductor, { y: BAR.top, height: split - BAR.top });
      kit.set(bar.boundary, { y1: split, y2: split });

      const [x, y] = phasePoint(theta);
      kit.set(phase.point, { cx: x, cy: y });
      kit.set(phase.toFlux, { x1: x, y1: y, x2: x, y2: CENTER[1] });
      kit.set(phase.toCharge, { x1: x, y1: y, x2: CENTER[0], y2: y });
      phase.segments.forEach((segment, index) => {
        const [x1, y1] = phasePoint(theta - index * 0.07);
        const [x2, y2] = phasePoint(theta - (index + 1) * 0.07);
        kit.set(segment, { d: `M${x1.toFixed(1)} ${y1.toFixed(1)} A${RADIUS} ${RADIUS} 0 0 0 ${x2.toFixed(1)} ${y2.toFixed(1)}` });
      });
      host.dataset.phase = theta.toFixed(3);
    };

    // The phase runs continuously across steps; the resting frame is t = T/8.
    let theta = REST;
    render(theta);
    return {
      start() {
        ctx.frame((seconds) => {
          theta = REST + (kit.TURN * seconds) / PERIOD;
          render(theta);
        });
      },
      stop() {
        theta = REST;
      },
      redraw: () => render(theta),
      still() {
        theta = REST;
        render(theta);
      }
    };
  });
})();
