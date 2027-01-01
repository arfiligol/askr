// Cover: a faint Ramsey fringe draws itself once behind the title, then rests.
//
// Quarto builds the title slide from metadata, so this script adds two things
// to it: the speaker notes, written in the deck's include-after-body as
// <aside class="notes" data-rf-notes-for="title-slide">, and the figure host.
// Both run before AskrMotion.define, so the runtime finds the figure.
(() => {
  const kit = window.FigureKit;
  const slide = document.getElementById("title-slide");
  if (!slide) return;
  const notes = document.querySelector('aside.notes[data-rf-notes-for="title-slide"]');
  if (notes) slide.append(notes);
  const host = document.createElement("div");
  host.className = "rf-cover-fringe";
  host.dataset.askrMotion = "cover-fringe";
  host.setAttribute("aria-hidden", "true");
  slide.prepend(host);

  // The same illustrative fringe as "One curve, three readings":
  // P₁ = ½ + (A/2) e^(−τ/T₂*) cos(Δ_qd τ), Δ_qd/2π = 2 MHz, T₂* = 1.2 µs,
  // A = 0.84, τ from 0 to 2 µs. The largest swing is at the left.
  const WIDTH = 1138;
  const HEIGHT = 230;
  const DRAW = 2.6; // seconds to draw the fringe once
  const TAU_MAX = 2; // µs
  const DETUNING = 2 * Math.PI * 2; // rad/µs
  const T2 = 1.2; // µs
  const A = 0.84;
  const fringe = (tau) => 0.5 + (A / 2) * Math.exp(-tau / T2) * Math.cos(DETUNING * tau);
  const x = (tau) => (tau / TAU_MAX) * WIDTH;
  const y = (p) => 8 + (1 - p) * (HEIGHT - 16);

  window.AskrMotion.define("cover-fringe", (element, ctx) => {
    const root = kit.canvas(element, WIDTH, HEIGHT, "");
    kit.set(root, { "aria-hidden": "true", role: null, preserveAspectRatio: "xMinYMid meet" });
    const group = kit.svg("g", { class: "rf-accent", opacity: 0.26 }, root);
    const points = Array.from({ length: 361 }, (_, i) => {
      const tau = (TAU_MAX * i) / 360;
      return [x(tau), y(fringe(tau))];
    });
    // pathLength lets the dash run 0 → 1 without measuring the path.
    const curve = kit.svg("path", { d: kit.polyline(points), pathLength: 1, "stroke-dasharray": "1 1", class: "rf-stroke", "stroke-width": 3 }, group);
    const dots = points.filter((_, i) => i % 9 === 0).map(([cx, cy]) =>
      kit.svg("circle", { cx, cy, r: 3.5, class: "rf-fill", opacity: 0 }, group));

    return kit.timed(ctx, (step, seconds) => {
      const u = kit.easeInOut(seconds / DRAW);
      kit.set(curve, { "stroke-dashoffset": (1 - u).toFixed(4) });
      dots.forEach((dot, i) => kit.set(dot, { opacity: u >= i / (dots.length - 1) ? 1 : 0 }));
    });
  });
})();
