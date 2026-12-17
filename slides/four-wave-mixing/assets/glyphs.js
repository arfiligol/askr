// "What to remember": small looping icons, one per idea, each the resting
// frame of the slide it came from. data-glyph names the icon: pair, bandwidth,
// chain or match. Still views show the resting icon.
(() => {
  const kit = window.FigureKit;
  const model = window.FwmKit;
  const PERIOD = 5; // seconds per loop
  const W = 120;
  const H = 96;

  const glyphs = {
    // Two pump photons meet and leave as a signal and an idler.
    pair(root) {
      // The vertex's four legs stay drawn, so the resting frame reads as the
      // diagram of the pair-creation slide; the photons run along them.
      const leg = (x1, y1, x2, y2, className) => kit.line(root, x1, y1, x2, y2, { class: `rf-stroke ${className}`, "stroke-width": 2, opacity: 0.45 });
      leg(8, 14, 56, 46, "askr-hl-1");
      leg(8, 82, 56, 50, "askr-hl-1");
      leg(64, 46, 112, 14, "askr-hl-2");
      leg(64, 50, 112, 82, "askr-hl-3");
      const dot = (className) => kit.svg("circle", { r: 7, class: `rf-fill ${className}` }, root);
      const p1 = dot("askr-hl-1");
      const p2 = dot("askr-hl-1");
      const s = dot("askr-hl-2");
      const i = dot("askr-hl-3");
      kit.svg("circle", { cx: 60, cy: 48, r: 5, class: "rf-fill rf-accent" }, root);
      return (u) => {
        const a = kit.easeInOut(kit.clamp(u * 2.2));
        const b = kit.easeOut(kit.clamp(u * 2.2 - 1));
        kit.set(p1, { cx: kit.lerp(8, 56, a), cy: kit.lerp(14, 46, a), opacity: 1 - b });
        kit.set(p2, { cx: kit.lerp(8, 56, a), cy: kit.lerp(82, 50, a), opacity: 1 - b });
        kit.set(s, { cx: kit.lerp(64, 112, b), cy: kit.lerp(46, 14, b), opacity: b });
        kit.set(i, { cx: kit.lerp(64, 112, b), cy: kit.lerp(50, 82, b), opacity: b });
      };
    },
    // A resonant gain curve: taller means narrower.
    bandwidth(root) {
      const plot = { px: (x) => 60 + 55 * x, py: (y) => 88 - 2.6 * y };
      kit.line(root, 4, 88, 116, 88, { class: "rf-stroke rf-line", "stroke-width": 1.4 });
      const curve = kit.svg("path", { class: "rf-stroke askr-hl-2", "stroke-width": 2.6 }, root);
      return (u) => {
        const rho = kit.lerp(0.55, 0.93, kit.easeInOut(kit.clamp(u * 1.4)));
        kit.set(curve, { d: model.trace(plot, (x) => model.dB(model.jpaGain(2 * x, rho)), -1, 1, 161) });
      };
    },
    // The idler's phasor chain: in phase it runs straight, drifting it curls.
    chain(root) {
      const links = (dk) => {
        const pts = Array.from({ length: 13 }, (_, n) => model.amplitudes(1, dk, (Math.PI / Math.sqrt(3) * n) / 12).i);
        return pts.map((z) => [10 + 34 * z.im, 70 + 34 * z.re]);
      };
      const straight = links(0);
      kit.svg("path", { d: kit.polyline(straight), class: "rf-stroke askr-hl-3", "stroke-width": 1.4, opacity: 0.35 }, root);
      const path = kit.svg("path", { class: "rf-stroke askr-hl-3", "stroke-width": 2.6 }, root);
      return (u) => {
        const dk = 4 * kit.easeInOut(kit.clamp(u * 1.4));
        kit.set(path, { d: kit.polyline(links(dk)) });
      };
    },
    // The resonators lift the pump's point until it meets the chord's middle.
    match(root) {
      kit.line(root, 10, 70, 110, 30, { class: "rf-stroke rf-muted", "stroke-width": 1.4, "stroke-dasharray": "4 4" });
      kit.svg("circle", { cx: 10, cy: 70, r: 6, class: "rf-fill askr-hl-2" }, root);
      kit.svg("circle", { cx: 110, cy: 30, r: 6, class: "rf-fill askr-hl-3" }, root);
      const gap = kit.line(root, 66, 50, 66, 50, { class: "rf-stroke askr-hl-4", "stroke-width": 4, "stroke-linecap": "butt" });
      const pump = kit.svg("circle", { cx: 60, r: 6, class: "rf-fill askr-hl-1" }, root);
      return (u) => {
        const y = kit.lerp(84, 50, kit.easeInOut(kit.clamp(u * 1.4)));
        kit.set(pump, { cy: y });
        kit.set(gap, { y1: 50, y2: y });
      };
    }
  };

  window.AskrMotion.define("fw-glyph", (host, ctx) => {
    const root = kit.canvas(host, W, H, "");
    kit.set(root, { "aria-hidden": "true", role: null });
    return kit.loop(ctx, PERIOD, glyphs[host.dataset.glyph](root, ctx));
  });
})();
