// "What to remember": small looping icons, one per idea, each the resting
// frame of the slide it came from. data-glyph names the icon: latitude,
// ramsey, fan or echo. The motion is slow and quiet; still views show the
// resting icon.
(() => {
  const kit = window.RamseyKit;
  const PERIOD = 5; // seconds per loop

  const sphere = (root, ctx) => kit.drawBloch(root, ctx, { cx: 44, cy: 48, r: 34, axes: false, poles: false, meridian: false });

  const glyphs = {
    latitude(root, ctx) {
      const { view, top } = sphere(root, ctx);
      const ring = kit.circlePoints((t) => [0.8 * Math.cos(t), 0.8 * Math.sin(t), -0.6]);
      kit.svg("path", { d: kit.blochCurve(view, ring, true), class: "rf-stroke rf-accent", "stroke-width": 1.4, "stroke-dasharray": "3 4", opacity: 0.8 }, top);
      const arrow = kit.blochArrow(top, view, { width: 2.4, radius: 4 });
      kit.svg("rect", { x: 94, y: 14, width: 10, height: 68, rx: 1.5, class: "rf-stroke rf-line", "stroke-width": 1.2 }, root);
      kit.svg("rect", { x: 94, y: 82 - 68 * 0.8, width: 10, height: 68 * 0.8, rx: 1.5, class: "rf-fill rf-accent" }, root);
      return (u) => arrow.to([0.8 * Math.cos(1 - kit.TURN * u), 0.8 * Math.sin(1 - kit.TURN * u), -0.6]);
    },
    ramsey(root) {
      const x = (tau) => 6 + tau * 50;
      const y = (p) => 84 - p * 74;
      const points = Array.from({ length: 121 }, (_, i) => {
        const tau = (2 * i) / 120;
        return [x(tau), y(0.5 + 0.5 * Math.cos(kit.TURN * 1.5 * tau))];
      });
      kit.line(root, 4, 84, 108, 84, { class: "rf-stroke rf-line", "stroke-width": 1.2 });
      const curve = kit.svg("path", { d: kit.polyline(points), pathLength: 1, "stroke-dasharray": "1 1", class: "rf-stroke rf-accent", "stroke-width": 2.6 }, root);
      const dot = kit.svg("circle", { r: 4.5, class: "rf-fill rf-accent" }, root);
      return (u) => {
        const shown = kit.clamp(u * 1.25);
        kit.set(curve, { "stroke-dashoffset": (1 - shown).toFixed(4) });
        const [cx, cy] = points[Math.round(shown * 120)];
        kit.set(dot, { cx, cy });
      };
    },
    fan(root) {
      return fanIcon(root, (u, delta) => delta * 2.4 * u, (u) => Math.exp(-2.2 * u), () => 0);
    },
    echo(root) {
      // Opens for the first half, closes on the mirror side for the second.
      return fanIcon(root, (u, delta) => (u < 0.5 ? delta * 2.4 * u : Math.PI - delta * 2.4 * (1 - u)), (u) => Math.exp(-2.2 * (u < 0.5 ? u : 1 - u)), (u) => (u < 0.5 ? 0 : Math.PI));
    }
  };

  // `centre(u)` is the direction of the mean arrow: it stays on the unflipped axis
  // for a plain fan and mirrors to π after the refocusing pulse for the echo.
  const fanIcon = (root, angle, length, centre) => {
    const cx = 56;
    const cy = 46;
    const r = 38;
    kit.svg("circle", { cx, cy, r, class: "rf-fill rf-surface", opacity: 0.6 }, root);
    kit.svg("circle", { cx, cy, r, class: "rf-stroke rf-line", "stroke-width": 1.2 }, root);
    const spread = Array.from({ length: 9 }, (_, k) => Math.tan(Math.PI * ((k + 0.5) / 9 - 0.5)) * 0.9);
    const faint = spread.map(() => kit.line(root, cx, cy, cx, cy, { class: "rf-stroke rf-accent", "stroke-width": 1.4, opacity: 0.4 }));
    const mean = kit.line(root, cx, cy, cx, cy, { class: "rf-stroke rf-accent", "stroke-width": 3.6 });
    return (u) => {
      spread.forEach((delta, k) => {
        const theta = angle(u, delta);
        kit.set(faint[k], { x2: cx + r * Math.cos(theta), y2: cy + r * Math.sin(theta) });
      });
      const direction = centre(u);
      const l = length(u);
      kit.set(mean, { x2: cx + r * l * Math.cos(direction), y2: cy + r * l * Math.sin(direction) });
    };
  };

  // The resting phase of each icon within its loop.
  const REST = { latitude: 0.3, ramsey: 1, fan: 0.35, echo: 0.999 };

  window.AskrMotion.define("glyph", (host, ctx) => {
    const kind = host.dataset.glyph;
    const root = kit.canvas(host, 112, 92, "");
    kit.set(root, { "aria-hidden": "true", role: null });
    const draw = glyphs[kind](root, ctx);
    return kit.timed(ctx, (step, seconds) => {
      draw(Number.isFinite(seconds) ? (seconds % PERIOD) / PERIOD : REST[kind]);
    });
  });
})();
