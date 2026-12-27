// "Two conventions, one circle": a VNA reports S₂₁ in the e^{jωt}
// convention; the KB's formulas use e^{−iωt}. Conjugating the data once, where
// it comes in, mirrors the circle in the real axis and reverses the direction
// it is traced in as the frequency rises (SCQ Design KB · phasor-convention;
// complex-coupling-quality-factor, self-test 3). The fitted Q values do not
// change. The data are the deck's synthetic sweep, normalised.
(() => {
  const kit = window.FigureKit;
  const model = window.S21Kit;
  const { complex, divide } = kit;

  const LABELS = {
    aria: {
      en: "A complex plane with the normalised synthetic resonance circle. First as a VNA reports it, in the e to the j omega t convention: below the real axis, traced clockwise as the frequency rises. Then conjugated into the knowledge base's e to the minus i omega t convention: the circle flips across the real axis and is traced counterclockwise. The fitted Q_l, the magnitude of the complex coupling Q and phi are the same in both.",
      "zh-TW": "一個複數平面，畫著歸一化之後的合成共振圓。先是 VNA 給的樣子，用 e^{jωt} 約定：在實軸下方，頻率增加時順時針走。取共軛換到文件站的 e^{−iωt} 約定：圓對實軸翻過去，改成逆時針走。擬合出的 Q_l、複數耦合 Q 的大小與 φ 兩邊都一樣。"
    },
    vna: { en: "as the VNA reports it, *e*^{*jωt*}: clockwise", "zh-TW": "VNA 給的樣子，*e*^{*jωt*}：順時針" },
    kb: { en: "conjugated, *e*^{−*iωt*}: counterclockwise", "zh-TW": "取共軛，*e*^{−*iωt*}：逆時針" },
    rising: { en: "*f* rising", "zh-TW": "*f* 增加" },
    same: { en: "the same in both", "zh-TW": "兩邊一樣" },
    synthetic: { en: "synthetic data", "zh-TW": "合成資料" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);
  const FLIP = 1.8;

  window.AskrMotion.define("sl-conventions", (host, ctx) => {
    const data = model.sweep();
    const fit = model.fitSweep(data.f, data.raw);
    const kb = data.raw.map((p, i) => divide(model.removeDelay(data.f[i], p, fit.tau), fit.sInf));
    const keep = data.f.map((x) => Math.abs(x - model.F_C) <= (3 * model.F_C) / fit.ql);
    const fk = data.f.filter((_, i) => keep[i]);
    const zk = kb.filter((_, i) => keep[i]);
    const SCALE = 250;
    const root = kit.canvas(host, 1184, 340, say(ctx, "aria"));
    kit.text(root, 1180, 334, say(ctx, "synthetic"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const plane = kit.plane(root, { ox: 80, oy: 172, scale: SCALE, extent: { left: 40, right: SCALE + 60, up: 160, down: 160 } });
    const ring = kit.svg("ellipse", { class: "rf-stroke rf-muted", "stroke-width": 1.4, "stroke-dasharray": "4 6" }, root);
    const ringCentre = divide(fit.centre, fit.sInf);
    const ringRadius = (fit.radius / kit.abs(fit.sInf)) * SCALE;
    const [ux, uy] = plane.at(complex(1));
    kit.line(root, ux, uy - 8, ux, uy + 8, { class: "rf-stroke rf-text", "stroke-width": 2 });
    kit.text(root, ux + 6, uy + 26, "1", { class: "rf-label rf-text" });
    const dots = model.dotSeries(root, "rf-accent", 4.5);
    const direction = kit.arrow(kit.svg("g", { class: "rf-text" }, root), { "stroke-width": 2.6 });
    const directionLabel = kit.text(root, 0, 0, say(ctx, "rising"), { class: "rf-label rf-small rf-text" });
    const caption = kit.text(root, 430, 24, "", { class: "rf-label rf-title rf-text" });

    // The numbers, the same before and after.
    const panel = kit.svg("g", {}, root);
    kit.text(panel, 700, 80, say(ctx, "same"), { class: "rf-label rf-small rf-muted" });
    const rows = [
      ["*Q*_{*l*}", model.q(fit.ql, 3), "askr-hl-1"],
      ["|*Q̂*_{*c*}|", model.q(fit.qcAbs, 3), "askr-hl-2"],
      ["*φ*", fit.phi.toFixed(2), "askr-hl-2"],
      ["*Q*_{*i*}", model.q(fit.qi, 3), "askr-hl-3"]
    ];
    rows.forEach(([label, value, className], k) => {
      const group = kit.svg("g", { class: className }, panel);
      kit.text(group, 700, 124 + 44 * k, label, { class: "rf-label rf-big" });
      kit.text(group, 980, 124 + 44 * k, value, { class: "rf-label rf-big rf-strong", "text-anchor": "end" });
    });

    // Where a rising frequency goes: from just below to just above ω_r,
    // drawn just outside the circle.
    const iBefore = Math.floor(fk.length / 2) - 3;
    const iAfter = Math.floor(fk.length / 2) + 3;
    const centre = divide(fit.centre, fit.sInf);
    return kit.timed(ctx, (step, seconds) => {
      const u = step >= 1 ? kit.easeInOut(Number.isFinite(seconds) ? seconds / FLIP : 1) : 0;
      // Im scales from −1 (the VNA's conjugate) through 0 to +1.
      const s = Math.cos(Math.PI * (1 - u));
      const at = (z) => plane.at(complex(z.re, s * z.im));
      dots.set(zk.map(at));
      const [ex, ey] = at(ringCentre);
      kit.set(ring, { cx: ex, cy: ey, rx: ringRadius, ry: ringRadius * Math.abs(s) });
      const [cx, cy] = at(centre);
      const out = ([x, y]) => [cx + (x - cx) * 1.22, cy + (y - cy) * 1.22];
      const [ax, ay] = out(at(zk[iBefore]));
      const [bx, by] = out(at(zk[iAfter]));
      direction.to(ax, ay, bx, by, 12);
      kit.set(directionLabel, { x: bx + (bx < ax ? -12 : 12), y: by + (s > 0 ? -10 : 24), "text-anchor": bx < ax ? "end" : "start", opacity: Math.abs(s) > 0.3 ? 1 : 0 });
      kit.set(direction.path, { opacity: Math.abs(s) > 0.3 ? 1 : 0 });
      kit.write(caption, say(ctx, u >= 0.5 ? "kb" : "vna"));
    });
  });
})();
