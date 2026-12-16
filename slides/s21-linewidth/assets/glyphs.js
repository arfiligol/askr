// "What to remember": small looping icons, one per idea, each the resting
// frame of the slide it came from. data-glyph names the icon: unwind,
// normalise, halfturn or split. Still views show the resting icon.
(() => {
  const kit = window.FigureKit;
  const model = window.S21Kit;
  const { complex, divide, abs } = kit;
  const PERIOD = 5; // seconds per loop
  const W = 112;
  const H = 92;

  let shared = null;
  const prepared = () => {
    if (shared) return shared;
    const data = model.sweep({ snr: 1e6 });
    const fit = model.fitSweep(data.f, data.raw);
    const every = data.f.map((_, i) => i).filter((i) => i % 3 === 0 || Math.abs(i - 320) < 60);
    shared = { ...data, fit, every };
    return shared;
  };
  const dotsOf = (root, className = "rf-accent", size = 3) => model.dotSeries(root, className, size);

  const glyphs = {
    // The winding closes into a circle as the delay comes off.
    unwind(root) {
      const { f, raw, fit, every } = prepared();
      const at = (z) => [W / 2 + 100 * z.re, H / 2 - 100 * z.im];
      const dots = dotsOf(root);
      return (u) => {
        const v = kit.easeInOut(u * 1.5);
        dots.set(every.map((i) => at(model.removeDelay(f[i], raw[i], fit.tau, v))));
      };
    },
    // Divided by S∞, the circle moves to pass through 1.
    normalise(root) {
      const { f, raw, fit, every } = prepared();
      kit.line(root, 2, 58, W - 2, 58, { class: "rf-stroke rf-line", "stroke-width": 1.2 });
      kit.line(root, 94, 52, 94, 64, { class: "rf-stroke rf-text", "stroke-width": 1.6 });
      const dots = dotsOf(root);
      const free = every.map((i) => model.removeDelay(f[i], raw[i], fit.tau));
      const a = free.map((z) => [30 + 120 * z.re, 30 - 120 * z.im]);
      const b = free.map((z) => {
        const n = divide(z, fit.sInf);
        return [4 + 90 * n.re, 58 - 90 * n.im];
      });
      return (u) => {
        const v = kit.easeInOut(u * 1.5);
        dots.set(a.map(([x, y], k) => [kit.lerp(x, b[k][0], v), kit.lerp(y, b[k][1], v)]));
      };
    },
    // From ω_r − κ/2 to ω_r + κ/2, the arm from the centre turns half a circle.
    halfturn(root) {
      const { fit } = prepared();
      const d = { fr: fit.fr, ql: fit.ql, qcAbs: fit.qcAbs, phi: fit.phi };
      const centre = kit.subtract(complex(1), kit.polar(fit.ql / fit.qcAbs / 2, -fit.phi));
      const at = (z) => [W / 2 + 80 * (z.re - centre.re), H / 2 - 80 * (z.im - centre.im)];
      const [cx, cy] = at(centre);
      kit.svg("circle", { cx, cy, r: 80 * abs(kit.subtract(complex(1), centre)), class: "rf-stroke rf-line", "stroke-width": 1.4 }, root);
      const swept = kit.svg("path", { class: "rf-stroke askr-hl-1", "stroke-width": 5, opacity: 0.5 }, root);
      const arm = kit.line(root, cx, cy, cx, cy, { class: "rf-stroke rf-text", "stroke-width": 2 });
      const tip = kit.svg("circle", { r: 4.5, class: "rf-fill rf-accent" }, root);
      const half = fit.fr / fit.ql / 2;
      const point = (df) => at(model.device(fit.fr + df, d));
      return (u) => {
        const df = kit.lerp(-half, half, kit.easeInOut(u * 1.5));
        const [x, y] = point(df);
        kit.set(arm, { x2: x, y2: y });
        kit.set(tip, { cx: x, cy: y });
        kit.set(swept, { d: kit.polyline(Array.from({ length: 33 }, (_, i) => point(kit.lerp(-half, df, i / 32)))) });
      };
    },
    // The tilted diameter's shadow on the real axis is the coupling loss; the
    // rest of the way to 0 is the internal loss.
    split(root) {
      const { fit } = prepared();
      const at = (z) => [6 + 100 * z.re, 64 - 100 * z.im];
      const [ux, uy] = at(complex(1));
      const [rx, ry] = at(fit.atResonance);
      const [ox] = at(complex(0));
      kit.line(root, 2, uy, W - 2, uy, { class: "rf-stroke rf-line", "stroke-width": 1.2 });
      const coupling = kit.svg("g", { class: "askr-hl-2" }, root);
      kit.line(coupling, rx, ry, ux, uy, { class: "rf-stroke", "stroke-width": 2.4 });
      const shadow = kit.line(coupling, ux, uy, ux, uy, { class: "rf-stroke", "stroke-width": 5, opacity: 0.6 });
      const drop = kit.line(coupling, rx, ry, rx, ry, { class: "rf-stroke", "stroke-width": 1.2, "stroke-dasharray": "2 3" });
      const internal = kit.line(root, rx, uy, rx, uy, { class: "rf-stroke askr-hl-3", "stroke-width": 5, opacity: 0.8 });
      kit.svg("circle", { cx: rx, cy: ry, r: 4, class: "rf-fill askr-hl-1" }, root);
      return (u) => {
        const v = kit.easeInOut(u * 1.6);
        kit.set(drop, { y2: kit.lerp(ry, uy, kit.clamp(v * 2)) });
        kit.set(shadow, { x2: kit.lerp(ux, rx, kit.clamp(v * 2 - 0.5)) });
        kit.set(internal, { x2: kit.lerp(rx, ox, kit.clamp(v * 2 - 1)) });
      };
    }
  };

  window.AskrMotion.define("sl-glyph", (host, ctx) => {
    const root = kit.canvas(host, W, H, "");
    kit.set(root, { "aria-hidden": "true", role: null });
    return kit.loop(ctx, PERIOD, glyphs[host.dataset.glyph](root, ctx));
  });
})();
