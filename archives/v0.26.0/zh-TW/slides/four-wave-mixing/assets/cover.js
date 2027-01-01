// Cover: behind the title, two pump photons meet and leave as a signal photon
// and an idler photon; under them, the signal's gain along the deck's matched
// line (FwmKit.DEVICE) draws itself once. Then it rests on the pair leaving,
// with the paths of all four photons drawn faintly: the vertex of slide 6.
(() => {
  const kit = window.FigureKit;
  const model = window.FwmKit;
  kit.cover({ notes: 'aside.notes[data-fw-notes-for="title-slide"]', className: "fw-cover", motion: "fw-cover" });

  const WIDTH = 1138;
  const HEIGHT = 500;
  const MEET = 1.4; // seconds for the pump photons to meet
  const SPLIT = 1.4; // seconds for the pair to leave
  const GROW = 3.2; // seconds for the gain curve
  const IN_X = 650; // where the pump photons start: right of the title

  // A photon as a short wave packet: a sine under a Gaussian, centred at (x, y),
  // with `waves` periods across its width.
  const packet = (x, y, waves, width = 70, height = 16) => {
    const points = Array.from({ length: 61 }, (_, i) => {
      const u = i / 60 - 0.5;
      return [x + u * width, y - height * Math.exp(-((u / 0.24) ** 2)) * Math.sin(kit.TURN * waves * u)];
    });
    return kit.polyline(points);
  };

  window.AskrMotion.define("fw-cover", (element, ctx) => {
    const root = kit.canvas(element, WIDTH, HEIGHT, "");
    kit.set(root, { "aria-hidden": "true", role: null, preserveAspectRatio: "xMinYMid meet" });
    const group = kit.svg("g", { opacity: 0.34 }, root);
    const pumpA = kit.svg("path", { class: "rf-stroke askr-hl-1", "stroke-width": 3.2 }, group);
    const pumpB = kit.svg("path", { class: "rf-stroke askr-hl-1", "stroke-width": 3.2 }, group);
    const signal = kit.svg("path", { class: "rf-stroke askr-hl-2", "stroke-width": 3.2 }, group);
    const idler = kit.svg("path", { class: "rf-stroke askr-hl-3", "stroke-width": 3.2 }, group);
    const meet = [860, 150];
    const guide = (x1, y1, x2, y2, className) => kit.line(group, x1, y1, x2, y2, { class: `rf-stroke ${className}`, "stroke-width": 1.6, "stroke-dasharray": "3 7" });
    guide(IN_X, 70, meet[0], meet[1], "askr-hl-1");
    guide(IN_X, 230, meet[0], meet[1], "askr-hl-1");
    guide(meet[0], meet[1], 1080, 80, "askr-hl-2");
    guide(meet[0], meet[1], 1080, 220, "askr-hl-3");
    kit.svg("circle", { cx: meet[0], cy: meet[1], r: 7, class: "rf-fill rf-accent" }, group);

    // The signal's gain along the matched line, in dB, across the canvas.
    const d = model.DEVICE;
    const gain = kit.svg("path", { class: "rf-stroke askr-hl-2", "stroke-width": 4 }, group);
    const base = kit.line(group, 0, 470, WIDTH, 470, { class: "rf-stroke rf-muted", "stroke-width": 1.5 });
    kit.set(base, { opacity: 0.8 });
    const curve = Array.from({ length: 241 }, (_, i) => {
      const x = (model.LENGTH * i) / 240;
      return [(WIDTH * i) / 240, 470 - 9.5 * model.dB(model.signalGain(d.gamma, d.dk, x))];
    });

    return kit.timed(ctx, (step, seconds) => {
      const t = Number.isFinite(seconds) ? seconds : Infinity;
      const u = kit.easeInOut(t / MEET);
      const v = kit.easeOut((t - MEET) / SPLIT);
      // Pump photons come in from the upper and lower left; at the meeting point
      // they are gone and the pair leaves to the right.
      const inA = [kit.lerp(IN_X, meet[0] - 10, u), kit.lerp(70, meet[1], u)];
      const inB = [kit.lerp(IN_X, meet[0] - 10, u), kit.lerp(230, meet[1], u)];
      kit.set(pumpA, { d: packet(...inA, 3), opacity: (1 - v).toFixed(3) });
      kit.set(pumpB, { d: packet(...inB, 3), opacity: (1 - v).toFixed(3) });
      const outS = [kit.lerp(meet[0] + 10, 1080, v), kit.lerp(meet[1], 80, v)];
      const outI = [kit.lerp(meet[0] + 10, 1080, v), kit.lerp(meet[1], 220, v)];
      kit.set(signal, { d: v > 0 ? packet(...outS, 2.4) : "", opacity: v.toFixed(3) });
      kit.set(idler, { d: v > 0 ? packet(...outI, 3.6) : "", opacity: v.toFixed(3) });
      const count = Number.isFinite(t) ? Math.round(240 * kit.clamp((t - 0.6) / GROW)) : 240;
      kit.set(gain, { d: count > 1 ? kit.polyline(curve.slice(0, count + 1)) : "" });
    });
  });
})();
