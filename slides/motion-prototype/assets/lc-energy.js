// "Energy sloshing": an LC loop, its two energies and its phase-space circle.
//
// Conventions follow the SCQ Design knowledge base (parallel-lc-resonator):
// Q is the charge on the top plate, Φ the node flux with Φ = L·I_L, and
// I_L = −dQ/dt flows from the top node down through the coil. With
// Q = Q₀cos θ and θ = ω_r t, the scaled point (Φ/√(2L), Q/√(2C)) =
// √E (sin θ, cos θ) turns clockwise on a circle of radius √E.
(() => {
  const kit = window.AskrFigureKit;
  const PERIOD = 4; // seconds per LC period on screen
  const REST = Math.PI / 4; // t = T/8: both energies are visible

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

  const drawCircuit = (root) => {
    const group = kit.svg("g", { class: "lc-circuit" }, root);
    kit.text(group, 0, 26, "Circuit", { class: "mf-label mf-muted mf-panel-title" });
    const fields = kit.svg("g", {}, group);
    const magnetic = [40, 66, 92].map((rx, index) => {
      const ry = 92 + index * 18;
      const loop = kit.svg("g", { class: "askr-hl-2" }, fields);
      kit.svg("ellipse", { cx: 330, cy: 190, rx, ry, class: "mf-stroke", "stroke-width": 1.5 }, loop);
      const left = kit.svg("path", { class: "mf-stroke", "stroke-width": 1.5 }, loop);
      const right = kit.svg("path", { class: "mf-stroke", "stroke-width": 1.5 }, loop);
      return { loop, left, right, x: rx };
    });
    const electric = [76, 98, 120, 142, 164].map((x) => {
      const line = kit.svg("g", { class: "askr-hl-1" }, fields);
      kit.svg("line", { x1: x, y1: 171, x2: x, y2: 209, class: "mf-stroke", "stroke-width": 1.5 }, line);
      const head = kit.svg("path", { class: "mf-stroke", "stroke-width": 1.5 }, line);
      return { line, head, x };
    });

    const wires = kit.svg("g", { class: "mf-text" }, group);
    kit.svg("path", {
      d: "M120 163 V50 H330 V110 M330 270 V330 H120 V217",
      class: "mf-stroke", "stroke-width": 2
    }, wires);
    kit.svg("path", { d: "M58 163 H182 M58 217 H182", class: "mf-stroke", "stroke-width": 4 }, wires);
    const bumps = Array.from({ length: 6 }, () => "a13.33 13.33 0 0 1 0 26.67").join(" ");
    kit.svg("path", { d: `M330 110 ${bumps}`, class: "mf-stroke", "stroke-width": 2 }, wires);
    kit.text(group, 44, 197, "*C*", { class: "mf-label mf-text", "text-anchor": "end" });
    kit.text(group, 434, 197, "*L*", { class: "mf-label mf-text" });

    // Marks fill from the middle outwards and leave the wire's own column clear.
    const slots = [102, 138, 84, 156, 66, 174];
    const plate = (y) => slots.map((x) => kit.text(group, x, y, "+", {
      class: "mf-label mf-charge askr-hl-1", "text-anchor": "middle"
    }));
    const charges = { top: plate(154), bottom: plate(239) };

    const dots = kit.svg("g", { class: "askr-hl-2" }, group);
    const carriers = Array.from({ length: Math.floor(LOOP_LENGTH / DOT_SPACING) }, () =>
      kit.svg("circle", { r: 3.5, class: "mf-fill" }, dots));

    const legend = kit.svg("g", {}, group);
    kit.svg("circle", { cx: 6, cy: 346, r: 5, class: "mf-fill askr-hl-1" }, legend);
    kit.text(legend, 20, 352, "*Q*  charge on the top plate", { class: "mf-label mf-text" });
    kit.svg("circle", { cx: 6, cy: 370, r: 5, class: "mf-fill askr-hl-2" }, legend);
    kit.text(legend, 20, 376, "*Φ* = *LI*_L  flux in the coil", { class: "mf-label mf-text" });
    return { magnetic, electric, charges, carriers };
  };

  const drawBars = (root) => {
    const group = kit.svg("g", { class: "lc-bars", "data-askr-from": 1 }, root);
    kit.text(group, 484, 26, "Energy", { class: "mf-label mf-muted mf-panel-title" });
    kit.svg("line", { x1: 494, y1: 330, x2: 676, y2: 330, class: "mf-stroke mf-line", "stroke-width": 1.5 }, group);
    const capacitor = kit.svg("rect", { x: 510, width: 60, class: "mf-fill askr-hl-1" }, group);
    const inductor = kit.svg("rect", { x: 600, width: 60, class: "mf-fill askr-hl-2" }, group);
    kit.svg("line", {
      x1: 494, y1: 90, x2: 676, y2: 90, class: "mf-stroke mf-muted", "stroke-width": 1.5, "stroke-dasharray": "6 6"
    }, group);
    kit.text(group, 684, 96, "*E*", { class: "mf-label mf-muted" });
    kit.text(group, 540, 354, "*E*_C", { class: "mf-label askr-hl-1", "text-anchor": "middle" });
    kit.text(group, 630, 354, "*E*_L", { class: "mf-label askr-hl-2", "text-anchor": "middle" });
    kit.text(group, 585, 378, "*E*_C + *E*_L = *E*", { class: "mf-label mf-muted", "text-anchor": "middle" });
    return { capacitor, inductor };
  };

  const CENTER = [968, 192];
  const RADIUS = 130;
  const TRAIL = 18;

  const drawPhase = (root) => {
    const group = kit.svg("g", { class: "lc-phase", "data-askr-from": 2 }, root);
    kit.text(group, 790, 26, "Phase space", { class: "mf-label mf-muted mf-panel-title" });
    const [cx, cy] = CENTER;
    const axes = kit.svg("g", {}, group);
    const flux = kit.svg("g", { class: "askr-hl-2" }, axes);
    kit.svg("path", { d: `M${cx - 168} ${cy} H${cx + 168} M${cx + 160} ${cy - 6} L${cx + 168} ${cy} L${cx + 160} ${cy + 6}`, class: "mf-stroke", "stroke-width": 1.5 }, flux);
    kit.text(flux, cx + 168, cy + 30, "*Φ* / √2*L*", { class: "mf-label", "text-anchor": "end" });
    const charge = kit.svg("g", { class: "askr-hl-1" }, axes);
    kit.svg("path", { d: `M${cx} ${cy + 160} V${cy - 160} M${cx - 6} ${cy - 152} L${cx} ${cy - 160} L${cx + 6} ${cy - 152}`, class: "mf-stroke", "stroke-width": 1.5 }, charge);
    kit.text(charge, cx + 12, cy - 146, "*Q* / √2*C*", { class: "mf-label" });
    kit.svg("circle", { cx, cy, r: RADIUS, class: "mf-stroke mf-muted", "stroke-width": 1.5, "stroke-dasharray": "5 7" }, group);
    kit.text(group, cx + 104, cy + 132, "radius √*E*", { class: "mf-label mf-muted" });
    kit.text(group, 1184, 378, "Notation: SCQ Design, parallel-lc-resonator", { class: "mf-label mf-small mf-muted", "text-anchor": "end" });
    const projections = kit.svg("g", {}, group);
    const toFlux = kit.svg("line", { class: "mf-stroke askr-hl-2", "stroke-width": 1.5, "stroke-dasharray": "3 5" }, projections);
    const toCharge = kit.svg("line", { class: "mf-stroke askr-hl-1", "stroke-width": 1.5, "stroke-dasharray": "3 5" }, projections);
    const trail = kit.svg("g", { class: "mf-accent" }, group);
    const segments = Array.from({ length: TRAIL }, (_, index) =>
      kit.svg("path", { class: "mf-stroke", "stroke-width": 3, opacity: (0.55 * (TRAIL - index)) / TRAIL }, trail));
    const point = kit.svg("circle", { r: 7, class: "mf-fill mf-accent" }, group);
    return { toFlux, toCharge, segments, point };
  };

  const phasePoint = (theta) => [CENTER[0] + RADIUS * Math.sin(theta), CENTER[1] - RADIUS * Math.cos(theta)];

  window.AskrMotion.define("lc-energy", (host, ctx) => {
    const root = kit.canvas(host, 1184, 372,
      "LC loop with charge on the capacitor plates, current dots and field lines; energy bars for E_C and E_L; and the phase-space point on a circle of constant energy.");
    kit.set(root, { viewBox: "0 8 1184 372" });
    const circuit = drawCircuit(root);
    const bars = drawBars(root);
    const phase = drawPhase(root);
    let theta = REST;

    const render = () => {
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
        kit.set(dot, { cx: spot.x.toFixed(1), cy: spot.y.toFixed(1), opacity: spot.opacity.toFixed(2) });
      });

      const height = 240;
      kit.set(bars.capacitor, { y: (330 - height * q * q).toFixed(1), height: (height * q * q).toFixed(1) });
      kit.set(bars.inductor, { y: (330 - height * current * current).toFixed(1), height: (height * current * current).toFixed(1) });

      const [px, py] = phasePoint(theta);
      kit.set(phase.point, { cx: px.toFixed(1), cy: py.toFixed(1) });
      kit.set(phase.toFlux, { x1: px.toFixed(1), y1: py.toFixed(1), x2: px.toFixed(1), y2: CENTER[1] });
      kit.set(phase.toCharge, { x1: px.toFixed(1), y1: py.toFixed(1), x2: CENTER[0], y2: py.toFixed(1) });
      phase.segments.forEach((segment, index) => {
        const [x1, y1] = phasePoint(theta - index * 0.07);
        const [x2, y2] = phasePoint(theta - (index + 1) * 0.07);
        kit.set(segment, { d: `M${x1.toFixed(1)} ${y1.toFixed(1)} A${RADIUS} ${RADIUS} 0 0 0 ${x2.toFixed(1)} ${y2.toFixed(1)}` });
      });
      host.dataset.phase = theta.toFixed(3);
    };

    render();
    return {
      start() {
        theta = REST;
        render();
        ctx.frame((seconds) => {
          theta = REST + (2 * Math.PI * seconds) / PERIOD;
          render();
        });
      },
      stop() {
        theta = REST;
      },
      redraw: render,
      still() {
        theta = REST;
        render();
      }
    };
  });
})();
