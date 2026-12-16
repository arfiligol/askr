// "What to remember": small looping icons, one per idea, each the resting
// frame of the slide it came from. data-glyph names the icon: share, shape,
// cancel or layers. The motion is slow and quiet; still views show the
// resting icon.
(() => {
  const kit = window.FigureKit;
  const model = window.PurcellKit;
  const PERIOD = 5; // seconds per loop
  const W = 112;
  const H = 92;

  // A κ(ω) icon on a log scale from 4.5 to 9.5 GHz.
  const curveIcon = (root, low, high) => {
    const x = (f) => 6 + ((f - 4.5) / 5) * (W - 12);
    const y = (kappa) => 8 + (1 - kit.clamp((Math.log10(kappa) - Math.log10(low)) / (Math.log10(high) - Math.log10(low)))) * (H - 20);
    kit.line(root, 4, H - 10, W - 4, H - 10, { class: "rf-stroke rf-line", "stroke-width": 1.2 });
    return (kappa) => kit.polyline(Array.from({ length: 241 }, (_, i) => {
      const f = 4.5 + (5 * i) / 240;
      return [x(f), y(kappa(f))];
    }));
  };

  const glyphs = {
    // The qubit's share in the resonator falls to a quarter when Δ doubles.
    share(root) {
      kit.svg("rect", { x: 40, y: 10, width: 30, height: 72, rx: 2, class: "rf-stroke askr-hl-1", "stroke-width": 1.4, "stroke-dasharray": "3 3", opacity: 0.7 }, root);
      const fill = kit.svg("rect", { x: 40, width: 30, rx: 2, class: "rf-fill askr-hl-1" }, root);
      return (u) => {
        const h = 72 * kit.lerp(1, 0.25, kit.easeInOut(u * 1.6));
        kit.set(fill, { y: 82 - h, height: h });
      };
    },
    // The bandpass filter keeps κ at ω_r and pulls it down at ω_q.
    shape(root) {
      const path = curveIcon(root, 1e-5, 0.03);
      const curve = kit.svg("path", { class: "rf-stroke askr-hl-2", "stroke-width": 2.4 }, root);
      const dot = kit.svg("circle", { r: 4.5, class: "rf-fill askr-hl-2" }, root);
      const x = 6 + ((model.F_Q - 4.5) / 5) * (W - 12);
      return (u) => {
        const v = kit.easeInOut(u * 1.6);
        const kappa = (f) => 10 ** kit.lerp(Math.log10(model.kappaBare(f)), Math.log10(model.kappaBandpass(f)), v);
        kit.set(curve, { d: path(kappa) });
        const y = 8 + (1 - (Math.log10(kappa(model.F_Q)) - Math.log10(1e-5)) / (Math.log10(0.03) - Math.log10(1e-5))) * (H - 20);
        kit.set(dot, { cx: x, cy: y });
      };
    },
    // Two equal arrows turn to opposite and the sum shrinks to a point.
    cancel(root) {
      const ox = 14;
      const oy = 52;
      const unit = 46;
      const direct = model.arrow(kit.svg("g", { class: "rf-text" }, root), { "stroke-width": 2.4 });
      const path = model.arrow(kit.svg("g", { class: "askr-hl-4" }, root), { "stroke-width": 2.4 });
      const sum = model.arrow(kit.svg("g", { class: "rf-accent" }, root), { "stroke-width": 3 });
      return (u) => {
        const angle = kit.lerp(Math.PI / 3, Math.PI, kit.easeInOut(u * 1.4));
        const x1 = ox + unit;
        const x2 = x1 + unit * Math.cos(angle);
        const y2 = oy - unit * Math.sin(angle);
        direct.to(ox, oy, x1, oy, 7);
        path.to(x1, oy, x2, y2, 7);
        sum.to(ox, oy, x2, y2, 7);
      };
    },
    // The notch stacks on the bandpass curve.
    layers(root) {
      const path = curveIcon(root, 1e-9, 0.03);
      kit.svg("path", { d: path(model.kappaBandpass), class: "rf-stroke askr-hl-2", "stroke-width": 1.6, opacity: 0.6 }, root);
      const curve = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 2.4 }, root);
      return (u) => {
        const v = kit.easeInOut(u * 1.6);
        kit.set(curve, { d: path((f) => 10 ** kit.lerp(Math.log10(model.kappaBandpass(f)), Math.log10(model.kappaBoth(f)), v)) });
      };
    }
  };

  window.AskrMotion.define("pf-glyph", (host, ctx) => {
    const kind = host.dataset.glyph;
    const root = kit.canvas(host, W, H, "");
    kit.set(root, { "aria-hidden": "true", role: null });
    const draw = glyphs[kind](root, ctx);
    return kit.timed(ctx, (step, seconds) => {
      draw(Number.isFinite(seconds) ? (seconds % PERIOD) / PERIOD : 1);
    });
  });
})();
