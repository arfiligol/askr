// Cover: behind the title, the deck's synthetic sweep draws itself once, point
// by point, as a resonance circle in the IQ plane and, in step below it, as
// the |S₂₁| dip; then it rests.
(() => {
  const kit = window.FigureKit;
  const model = window.S21Kit;
  kit.cover({ notes: 'aside.notes[data-sl-notes-for="title-slide"]', className: "sl-cover", motion: "sl-cover" });

  const WIDTH = 1138;
  const HEIGHT = 500;
  const DRAW = 3.2; // seconds to draw every point once

  window.AskrMotion.define("sl-cover", (element, ctx) => {
    const root = kit.canvas(element, WIDTH, HEIGHT, "");
    kit.set(root, { "aria-hidden": "true", role: null, preserveAspectRatio: "xMinYMid meet" });
    const group = kit.svg("g", { class: "rf-accent", opacity: 0.3 }, root);
    // The deck's device, normalised, with a little synthetic noise. On the
    // circle the points are even in the angle seen from its centre
    // (η = tan(t/2)); on the dip, even in frequency over ±3 linewidths.
    const d = model.DEVICE;
    const COUNT = 120;
    const noise = model.gaussian(model.SEED);
    const jitter = () => kit.complex(0.004 * noise(), 0.004 * noise());
    const onCircle = Array.from({ length: COUNT }, (_, i) => {
      const t = -Math.PI * 0.96 + (kit.TURN * 0.96 * i) / (COUNT - 1);
      return kit.add(model.device(model.F_C * (1 + Math.tan(t / 2) / (2 * d.ql)), d), jitter());
    });
    const half = (3 * model.F_C) / d.ql;
    const onDip = Array.from({ length: COUNT }, (_, i) => {
      const f = model.F_C - half + (2 * half * i) / (COUNT - 1);
      return [kit.lerp(0, WIDTH, i / (COUNT - 1)), 330 + 140 * (1 - kit.abs(kit.add(model.device(f, d), jitter())))];
    });
    const circleAt = (z) => [620 + 300 * z.re, 210 - 300 * z.im];
    const circle = model.dotSeries(group, "", 6);
    const dip = model.dotSeries(group, "", 6);
    return kit.timed(ctx, (step, seconds) => {
      const count = Number.isFinite(seconds) ? Math.round(COUNT * kit.clamp(seconds / DRAW)) : COUNT;
      circle.set(onCircle.slice(0, count).map(circleAt));
      dip.set(onDip.slice(0, count));
    });
  });
})();
