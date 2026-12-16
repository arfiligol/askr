// "What to remember": small looping icons, one per idea, each the motion of
// the slide it came from. data-glyph names the icon: column, read, fringe or
// mesh. The motion is slow and quiet; still views show the resting icon.
(() => {
  const kit = window.FigureKit;
  const PERIOD = 5; // seconds per loop
  const W = 112;
  const H = 92;

  const glyphs = {
    // One solve fills one column of the matrix, then the next.
    column(root) {
      kit.svg("path", { d: "M26 14 h-6 v64 h6 M86 14 h6 v64 h-6", class: "rf-stroke rf-text", "stroke-width": 2 }, root);
      const cells = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([m, n]) =>
        kit.svg("rect", { x: 28 + 30 * n, y: 18 + 30 * m, width: 26, height: 26, rx: 3, class: `rf-fill ${m === n ? "rf-text" : "rf-accent"}` }, root));
      return (u) => {
        const first = kit.clamp(u * 3);
        const second = kit.clamp(u * 3 - 1.2);
        cells.forEach((cell, k) => kit.set(cell, { opacity: (0.15 + 0.85 * (k < 2 ? first : second)).toFixed(3) }));
      };
    },
    // An off-diagonal entry becomes the capacitor between two nodes; the row sum, the one to ground.
    read(root) {
      const between = kit.svg("g", { class: "rf-accent" }, root);
      kit.line(between, 14, 30, 50, 30, { class: "rf-stroke", "stroke-width": 2 });
      kit.line(between, 62, 30, 98, 30, { class: "rf-stroke", "stroke-width": 2 });
      kit.line(between, 50, 16, 50, 44, { class: "rf-stroke", "stroke-width": 3 });
      kit.line(between, 62, 16, 62, 44, { class: "rf-stroke", "stroke-width": 3 });
      const ground = kit.svg("g", { class: "askr-hl-2" }, root);
      kit.line(ground, 14, 30, 14, 56, { class: "rf-stroke", "stroke-width": 2 });
      kit.line(ground, 2, 56, 26, 56, { class: "rf-stroke", "stroke-width": 3 });
      kit.line(ground, 2, 64, 26, 64, { class: "rf-stroke", "stroke-width": 3 });
      kit.line(ground, 14, 64, 14, 84, { class: "rf-stroke", "stroke-width": 2 });
      kit.line(root, 4, 86, 24, 86, { class: "rf-stroke rf-muted", "stroke-width": 2 });
      for (const x of [14, 98]) kit.svg("circle", { cx: x, cy: 30, r: 4.5, class: "rf-fill rf-text" }, root);
      return (u) => {
        kit.set(between, { opacity: (0.2 + 0.8 * kit.clamp(u * 3)).toFixed(3) });
        kit.set(ground, { opacity: (0.2 + 0.8 * kit.clamp(u * 3 - 1.2)).toFixed(3) });
      };
    },
    // Field lines bulge out of narrow plates, and the substrate pulls them down.
    fringe(root) {
      kit.svg("rect", { x: 0, y: 50, width: W, height: H - 50, class: "rf-fill askr-hl-3", opacity: 0.14 }, root);
      const lines = kit.svg("g", { class: "rf-text", opacity: 0.8 }, root);
      const arcs = [0, 1, 2, 3].map(() => kit.svg("path", { class: "rf-stroke", "stroke-width": 1.6 }, lines));
      kit.svg("rect", { x: 18, y: 47, width: 30, height: 6, class: "rf-fill askr-hl-1" }, root);
      kit.svg("rect", { x: 64, y: 47, width: 30, height: 6, class: "rf-fill rf-muted" }, root);
      return (u) => {
        const v = kit.easeInOut(kit.clamp(u * 1.6));
        arcs.forEach((arc, k) => {
          const r = 10 + 9 * k;
          const below = k > 0;
          const depth = below ? kit.lerp(r * 0.6, r * 1.3, v) : kit.lerp(r * 0.6, r * 0.4, v);
          const y = below ? 53 + depth : 47 - depth;
          kit.set(arc, { d: `M${56 - r} ${below ? 53 : 47} Q 56 ${2 * y - (below ? 53 : 47)} ${56 + r} ${below ? 53 : 47}` });
        });
      };
    },
    // Triangles split again and again, only at a pad edge.
    mesh(root) {
      const group = kit.svg("g", { class: "askr-hl-4" }, root);
      const edges = [[36, 46], [76, 46]];
      let triangles = [[[6, 6], [106, 6], [106, 86]], [[6, 6], [106, 86], [6, 86]]];
      const levels = [triangles];
      const near = (t, radius) => {
        // A triangle is refined when a pad edge lies within radius of its centroid.
        const x = (t[0][0] + t[1][0] + t[2][0]) / 3;
        const y = (t[0][1] + t[1][1] + t[2][1]) / 3;
        return edges.some(([ex, ey]) => Math.hypot(x - ex, y - ey) < radius);
      };
      for (let k = 0; k < 7; k += 1) {
        triangles = triangles.flatMap((t) => {
          if (!near(t, 46 * 0.72 ** k)) return [t];
          const [a, b, c] = t;
          const sides = [[a, b, c], [b, c, a], [c, a, b]].map(([p, q, r]) => ({ p, q, r, l: Math.hypot(p[0] - q[0], p[1] - q[1]) }));
          const { p, q, r } = sides.sort((x, y) => y.l - x.l)[0];
          const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
          return [[p, m, r], [m, q, r]];
        });
        levels.push(triangles);
      }
      kit.svg("rect", { x: 36, y: 43, width: 40, height: 6, class: "rf-fill askr-hl-1" }, root);
      const path = kit.svg("path", { class: "rf-stroke", "stroke-width": 0.9 }, group);
      return (u) => {
        const level = levels[Math.min(levels.length - 1, Math.floor(kit.clamp(u * 1.4) * (levels.length - 1)))];
        kit.set(path, { d: level.map(([a, b, c]) => `M${a[0]} ${a[1]} L${b[0]} ${b[1]} L${c[0]} ${c[1]} Z`).join(" ") });
      };
    }
  };

  window.AskrMotion.define("mx-glyph", (host, ctx) => {
    const kind = host.dataset.glyph;
    const root = kit.canvas(host, W, H, "");
    kit.set(root, { "aria-hidden": "true", role: null });
    const draw = glyphs[kind](root, ctx);
    return kit.timed(ctx, (step, seconds) => {
      draw(Number.isFinite(seconds) ? (seconds % PERIOD) / PERIOD : 1);
    });
  });
})();
