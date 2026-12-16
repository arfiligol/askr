// "Height is population, longitude is phase": a Bloch sphere and a P₁ bar.
//
// |0⟩ is the north pole (SCQ Design, microwave-qubit-drive). Step 0 shows the
// poles, step 1 brings the state down to the height z = −0.2 (P₁ = 0.6), and
// step 2 moves it along that circle of latitude: the phase changes, the bar
// does not. Along the latitude it turns clockwise seen from above, the sense
// of free precession at Δ_qd > 0.
(() => {
  const kit = window.FigureKit;
  const Z = -0.2;
  const POLAR = Math.acos(Z);
  const START = (60 * Math.PI) / 180; // longitude, from +x toward +y
  const LOWER = 1.2; // seconds to bring the state down
  const TURN_TIME = 9; // seconds per turn along the latitude
  const REST_SWEEP = Math.PI / 2; // resting frame of step 2: front left
  const BAR = { x: 520, width: 30, top: 92, bottom: 392 };

  const at = (polar, longitude) => [Math.sin(polar) * Math.cos(longitude), Math.sin(polar) * Math.sin(longitude), Math.cos(polar)];

  const LABELS = {
    aria: {
      en: "A Bloch sphere with 0 at the north pole and 1 at the south pole, and a bar for the probability of reading 1. The state moves down to a fixed height, then around its circle of latitude while the bar stays still.",
      "zh-TW": "Bloch 球，北極是 0、南極是 1，旁邊一根長條是讀到 1 的機率。狀態先降到固定高度，再沿緯度圈繞行，長條不動。"
    },
    phase: { en: "phase changes", "zh-TW": "相位改變" },
    unchanged: { en: "unchanged", "zh-TW": "不變" }
  };

  window.AskrMotion.define("qubit-picture", (host, ctx) => {
    const say = (key) => kit.say(ctx, LABELS[key]);
    const root = kit.canvas(host, 640, 440, say("aria"));
    const { view, top } = kit.drawBloch(root, ctx, { cx: 250, cy: 236, r: 168 });

    // The circle of latitude and the height marker (from step 1).
    const latitude = kit.svg("g", { class: "rf-accent", "data-askr-from": 1 }, top);
    const ring = kit.circlePoints((t) => at(POLAR, t));
    kit.svg("path", { d: kit.blochCurve(view, ring, true), class: "rf-stroke", "stroke-width": 1.6, "stroke-dasharray": "5 6", opacity: 0.75 }, latitude);
    kit.svg("path", { d: kit.blochCurve(view, ring, false), class: "rf-stroke", "stroke-width": 1.2, "stroke-dasharray": "2 6", opacity: 0.45 }, latitude);
    const heightLine = kit.line(top, 0, 0, 0, 0, { class: "rf-stroke rf-muted", "stroke-width": 1.4, "stroke-dasharray": "2 4", "data-askr-from": 1 });
    const [axisX, axisY] = view.project([0, 0, Z]);
    const heightMark = kit.svg("g", { class: "rf-accent", "data-askr-from": 1 }, top);
    kit.line(heightMark, axisX - 8, axisY, axisX + 8, axisY, { "stroke-width": 2.4 });

    // The path along the latitude (step 2) and a ghost of where it started.
    const trail = kit.svg("path", { class: "rf-stroke rf-accent", "stroke-width": 3, opacity: 0.55 }, top);
    const ghost = kit.blochArrow(top, view, { className: "rf-muted", width: 2.2, radius: 5 });
    const phaseLabel = kit.text(top, 0, 0, say("phase"), { class: "rf-label rf-accent" });
    const arrow = kit.blochArrow(top, view);

    // P₁ bar.
    const bar = kit.svg("g", {}, root);
    kit.text(bar, BAR.x + BAR.width / 2, BAR.top - 20, "*P*_1", { class: "rf-label rf-text", "text-anchor": "middle" });
    kit.svg("rect", { x: BAR.x, y: BAR.top, width: BAR.width, height: BAR.bottom - BAR.top, rx: 2, class: "rf-stroke rf-line", "stroke-width": 1.5 }, bar);
    for (const p of [0, 0.5, 1]) {
      const yTick = kit.lerp(BAR.bottom, BAR.top, p);
      kit.line(bar, BAR.x + BAR.width, yTick, BAR.x + BAR.width + 8, yTick, { class: "rf-stroke rf-muted", "stroke-width": 1.4 });
      kit.text(bar, BAR.x + BAR.width + 14, yTick + 6, String(p), { class: "rf-label rf-small rf-muted" });
    }
    const fill = kit.svg("rect", { x: BAR.x, width: BAR.width, rx: 2, class: "rf-fill rf-accent" }, bar);
    const value = kit.text(bar, BAR.x + BAR.width / 2, BAR.bottom + 32, "0.00", { class: "rf-label rf-text", "text-anchor": "middle" });
    const same = kit.text(bar, BAR.x + BAR.width / 2, BAR.bottom + 56, say("unchanged"), { class: "rf-label rf-small rf-muted", "text-anchor": "middle", "data-askr-from": 2 });

    return kit.timed(ctx, (step, seconds) => {
      let polar = 0;
      let longitude = START;
      let swept = 0;
      if (step === 1) polar = POLAR * kit.easeInOut(seconds / LOWER);
      if (step >= 2) {
        polar = POLAR;
        swept = Number.isFinite(seconds) ? (kit.TURN * seconds) / TURN_TIME : REST_SWEEP;
        longitude = START - swept; // clockwise from above
      }
      const state = at(polar, longitude);
      const [sx, sy] = arrow.to(state);
      kit.set(heightLine, { x1: sx, y1: sy, x2: axisX, y2: axisY });

      const shown = Math.min(swept, kit.TURN - 0.05);
      const path = Array.from({ length: 49 }, (_, i) => at(POLAR, START - (shown * i) / 48));
      kit.set(trail, { d: step >= 2 && shown > 0.02 ? kit.blochCurve(view, path, true) : "" });
      ghost.to(at(POLAR, START), step >= 2 ? 0.8 : 0);
      // The label sits just outside the ring, beside the middle of the path.
      const middle = START - Math.min(shown, Math.PI) / 2;
      const radius = 1.32 * Math.sin(POLAR);
      const [lx, ly] = view.project([radius * Math.cos(middle), radius * Math.sin(middle), Z]);
      kit.set(phaseLabel, { x: lx, y: ly + 8, opacity: step >= 2 && shown > 0.4 ? 1 : 0, "text-anchor": "middle" });

      const p1 = (1 - state[2]) / 2;
      kit.set(fill, { y: kit.lerp(BAR.bottom, BAR.top, p1), height: (BAR.bottom - BAR.top) * p1 });
      kit.write(value, p1.toFixed(2));
      kit.set(same, { opacity: step >= 2 ? 1 : 0 });
    });
  });
})();
