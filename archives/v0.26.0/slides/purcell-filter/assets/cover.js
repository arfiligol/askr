// Cover: a faint filter response draws itself once behind the title, then
// rests: a passband at ω_r and a deep notch at ω_q.
//
// Quarto builds the title slide from metadata, so this script adds two things
// to it: the speaker notes, written in the deck's include-after-body as
// <aside class="notes" data-pf-notes-for="title-slide">, and the figure host.
// Both run before AskrMotion.define, so the runtime finds the figure.
(() => {
  const kit = window.FigureKit;
  const model = window.PurcellKit;
  const slide = document.getElementById("title-slide");
  if (!slide) return;
  const notes = document.querySelector('aside.notes[data-pf-notes-for="title-slide"]');
  if (notes) slide.append(notes);
  const host = document.createElement("div");
  host.className = "pf-cover-notch";
  host.dataset.askrMotion = "pf-cover";
  host.setAttribute("aria-hidden", "true");
  slide.prepend(host);

  // The curve of "Two layers": κ(ω) with the bandpass filter and the notch at
  // ω_q, on a log scale from 4.5 to 9.5 GHz (KB illustrative values).
  const WIDTH = 1138;
  const HEIGHT = 236;
  const DRAW = 2.6; // seconds to draw the curve once
  const F0 = 4.5;
  const F1 = 9.5;
  const LOW = 5e-9; // GHz, below the notch's floor
  const HIGH = 0.02;
  const x = (f) => ((f - F0) / (F1 - F0)) * WIDTH;
  const y = (kappa) => 8 + (1 - kit.clamp((Math.log10(kappa) - Math.log10(LOW)) / (Math.log10(HIGH) - Math.log10(LOW)))) * (HEIGHT - 16);

  window.AskrMotion.define("pf-cover", (element, ctx) => {
    const root = kit.canvas(element, WIDTH, HEIGHT, "");
    kit.set(root, { "aria-hidden": "true", role: null, preserveAspectRatio: "xMinYMid meet" });
    const group = kit.svg("g", { class: "rf-accent", opacity: 0.28 }, root);
    const points = Array.from({ length: 721 }, (_, i) => {
      const f = F0 + ((F1 - F0) * i) / 720;
      return [x(f), y(model.kappaBoth(f))];
    });
    // pathLength lets the dash run 0 → 1 without measuring the path.
    const curve = kit.svg("path", { d: kit.polyline(points), pathLength: 1, "stroke-dasharray": "1 1", class: "rf-stroke", "stroke-width": 3 }, group);

    return kit.timed(ctx, (step, seconds) => {
      kit.set(curve, { "stroke-dashoffset": (1 - kit.easeInOut(seconds / DRAW)).toFixed(4) });
    });
  });
})();
