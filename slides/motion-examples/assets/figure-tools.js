// Examples of the FigureKit tools on the motion examples deck: step windows,
// tweening, a vector field, an oblique vector view, and frozen time.
(() => {
  const kit = window.FigureKit;

  AskrMotion.define("tween-wave", (host, ctx) => {
    const root = kit.canvas(host, 720, 280, kit.say(ctx, {
      en: "A wave whose amplitude and phase tween from step to step",
      "zh-TW": "振幅與相位隨步驟補間的波"
    }));
    const plot = kit.axes(root, { left: 56, right: 690, top: 24, bottom: 230 }, {
      x: [0, 1], y: [-1.3, 1.3], xTicks: [0, 0.5, 1], yTicks: [-1, 0, 1]
    });
    const path = kit.svg("path", { class: "rf-stroke askr-hl-1", "stroke-width": 3 }, root);
    return kit.scene(ctx, [
      { amp: 0.25, phase: 0 },
      { amp: 1, phase: 0 },
      { amp: 1, phase: Math.PI / 2 }
    ], (state, pageTime) => {
      const wobble = ctx.still ? 0 : 0.08 * Math.sin(pageTime * 2);
      kit.set(path, { d: kit.sample(plot, (x) => (state.amp + wobble) * Math.sin(2 * Math.PI * x + state.phase), 0, 1) });
    });
  });

  const VIEW = { x0: -1.5, x1: 1.5, y0: -1.05, y1: 1.05 };
  const charge = (x, y, q, px) => {
    const dx = x - px;
    const r2 = dx * dx + y * y + 0.045;
    const r = Math.sqrt(r2);
    return { ex: q * dx / (r2 * r), ey: q * y / (r2 * r), scalar: q / r };
  };

  AskrMotion.define("field-pair", (host, ctx) => {
    const root = kit.canvas(host, 860, 400, kit.say(ctx, {
      en: "Field lines and arrows of one charge, then of a dipole",
      "zh-TW": "一個電荷、再來是電偶極的場線與箭頭"
    }));
    const plot = kit.fieldPlot(root, {
      box: { left: 24, right: 836, top: 12, bottom: 388 },
      window: VIEW,
      arrows: 12,
      lines: 18
    });
    return kit.scene(ctx, [
      { qa: 1, qb: 0, xa: 0, xb: 0.6 },
      { qa: 1, qb: -1, xa: -0.5, xb: 0.5 },
      { qa: 1, qb: -1, xa: -0.8, xb: 0.8 }
    ], (state) => {
      const grid = kit.makeGrid(41, 31, VIEW, (x, y) => {
        const a = charge(x, y, state.qa, state.xa);
        const b = charge(x, y, state.qb, state.xb);
        return { ex: a.ex + b.ex, ey: a.ey + b.ey, scalar: a.scalar + b.scalar };
      });
      plot.draw(grid, ctx, { opacity: 0.9 });
    });
  });

  AskrMotion.define("oblique-split", (host, ctx) => {
    const root = kit.canvas(host, 720, 400, kit.say(ctx, {
      en: "A vector, its drop to the floor, and the right angle of the projection",
      "zh-TW": "一個向量、落到地板的垂線，以及投影的直角記號"
    }));
    const view = kit.obliqueView({ cx: 360, cy: 268, scale: 118, azimuth: 28, tilt: 0.4 });
    kit.drawFloor(root, view, { u0: -1.4, u1: 1.4, v0: -1.4, v1: 1.4, step: 0.35 });
    const vector = kit.obliqueArrow(root, view, { className: "askr-hl-1", width: 3.2 });
    const shadow = kit.obliqueArrow(root, view, { className: "askr-hl-2", width: 2.4 });
    const drop = kit.dropPerp(root, view);
    const corner = kit.rightAngle(root, view);
    return kit.scene(ctx, [
      { u: 0.95, v: 0.25, z: 0.85 },
      { u: 0.95, v: 0.25, z: 1.15 },
      { u: 0.35, v: 1.05, z: 1.15 }
    ], (state, pageTime) => {
      const angle = kit.obliqueAngle(ctx, pageTime);
      vector.to(state.u, state.v, state.z, angle);
      shadow.to(state.u, state.v, 0, angle);
      drop.to(state.u, state.v, state.z, angle);
      corner.to(state.u, state.v, angle);
    });
  });
})();
