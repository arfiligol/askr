// "The first amplifier sets the noise": a readout chain and the noise it adds,
// referred to its input, with the HEMT first and then with a parametric
// amplifier in front of it.
//
// Noise in photons at the input adds stage by stage, each later stage divided
// by the gain before it: n = n_vac + n₁ + n₂/G₁ (Friis 1944, in noise
// temperature; n = k_B T/ħω). A phase-preserving amplifier adds at least half
// a photon (Caves 1982; Roy & Devoret 2016, after Eq. 74). Illustrative: a
// HEMT of 2 K at 6 GHz, about 7 photons; a parametric amplifier of 20 dB at
// the quantum limit.
(() => {
  const kit = window.FigureKit;

  const LABELS = {
    aria: {
      en: "A readout chain: the resonator's signal goes to a HEMT amplifier at 4 kelvin and on to room temperature. A bar shows the noise referred to the input, in photons: half a photon of vacuum plus about seven from the HEMT. Then a parametric amplifier with 20 dB of gain is put first. The second bar has the vacuum, the parametric amplifier's half photon, and the HEMT's seven photons divided by one hundred: about 1.1 photons in total.",
      "zh-TW": "一條讀出鏈：共振器的訊號先到 4 K 的 HEMT 放大器，再到室溫。長條是換算到輸入端的雜訊，單位是光子：半個光子的真空，加上 HEMT 的約七個光子。接著把增益 20 dB 的 parametric amplifier 放在第一級。第二條長條是真空、parametric amplifier 的半個光子，加上 HEMT 的七個光子除以一百：總共約 1.1 個光子。"
    },
    resonator: { en: "readout", "zh-TW": "讀出" },
    resonatorSub: { en: "resonator", "zh-TW": "共振器" },
    paramp: { en: "parametric", "zh-TW": "parametric" },
    parampSub: { en: "amplifier", "zh-TW": "放大器" },
    hemt: { en: "HEMT", "zh-TW": "HEMT" },
    hemtSub: { en: "at 4 K", "zh-TW": "4 K" },
    room: { en: "room temp.", "zh-TW": "室溫" },
    roomSub: { en: "amplifier", "zh-TW": "放大器" },
    first: { en: "HEMT first", "zh-TW": "HEMT 在第一級" },
    second: { en: "paramp first", "zh-TW": "paramp 在第一級" },
    vacuum: { en: "vacuum ½", "zh-TW": "真空 ½" },
    axis: { en: "noise at the input (photons)", "zh-TW": "換算到輸入端的雜訊（光子）" },
    photons: { en: "photons", "zh-TW": "個光子" },
    illustrative: { en: "illustrative", "zh-TW": "示意" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);

  const N_HEMT = 6.95; // 2 K at 6 GHz: k_B T/ħω
  const N_AMP = 0.5; // the quantum limit
  const GAIN = 100; // 20 dB
  const GROW = 1.2; // seconds for a bar to grow
  const SLIDE = 0.8; // seconds for the amplifier to slide in

  window.AskrMotion.define("fw-noise-chain", (host, ctx) => {
    const root = kit.canvas(host, 1184, 346, say(ctx, "aria"));
    // The chain: boxes on one line.
    const Y = 52;
    const box = (x, width, title, sub, className) => {
      const group = kit.svg("g", { class: className }, root);
      kit.svg("rect", { x, y: Y - 38, width, height: 76, rx: 5, class: "rf-fill rf-surface", opacity: 0.8 }, group);
      kit.svg("rect", { x, y: Y - 38, width, height: 76, rx: 5, class: "rf-stroke", "stroke-width": 2 }, group);
      kit.text(group, x + width / 2, Y - 6, title, { class: "rf-label", "text-anchor": "middle" });
      kit.text(group, x + width / 2, Y + 20, sub, { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
      return group;
    };
    box(40, 150, say(ctx, "resonator"), say(ctx, "resonatorSub"), "rf-text");
    const amp = box(300, 190, say(ctx, "paramp"), say(ctx, "parampSub"), "askr-hl-2");
    box(600, 160, say(ctx, "hemt"), say(ctx, "hemtSub"), "rf-muted");
    box(870, 170, say(ctx, "room"), say(ctx, "roomSub"), "rf-muted");
    const wire = (x1, x2) => kit.arrow(root, { class: "rf-stroke rf-muted", "stroke-width": 2.2 }).to(x1, Y, x2, Y, 10);
    wire(190, 296);
    wire(490, 596);
    wire(760, 866);
    wire(1040, 1140);
    const gainTag = kit.text(root, 395, Y + 64, "*G*_{1} = 20 dB", { class: "rf-label rf-small askr-hl-2", "text-anchor": "middle" });
    // Where the amplifier will go: a dashed slot until it slides in.
    const slot = kit.svg("rect", { x: 300, y: Y - 38, width: 190, height: 76, rx: 5, class: "rf-stroke rf-line", "stroke-width": 2, "stroke-dasharray": "6 6" }, root);

    // The bars: noise referred to the input, in photons.
    const plot = kit.axes(root, { left: 250, right: 1120, top: 150, bottom: 292 }, {
      x: [0, 8], y: [0, 1], xTicks: [0, 1, 2, 3, 4, 5, 6, 7, 8], grid: false
    });
    kit.text(root, 1120, 340, say(ctx, "axis"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const bar = (y, label) => {
      const group = kit.svg("g", {}, root);
      kit.text(group, 236, y + 7, label, { class: "rf-label", "text-anchor": "end" });
      const segment = (className, opacity) => kit.svg("rect", { y: y - 18, height: 36, class: `rf-fill ${className}`, opacity }, group);
      const total = kit.text(group, 0, y + 7, "", { class: "rf-label rf-strong" });
      return { group, vacuum: segment("rf-muted", 0.35), amp: segment("askr-hl-2", 0.85), hemt: segment("rf-muted", 0.75), total };
    };
    const first = bar(182, say(ctx, "first"));
    const second = bar(254, say(ctx, "second"));
    kit.text(root, plot.px(0.25), 182 - 26, say(ctx, "vacuum"), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    kit.text(root, 1176, 132, say(ctx, "illustrative"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });

    // Draw one bar: vacuum, then the amplifier's half photon, then the HEMT's
    // share divided by the gain before it; `u` grows the bar from zero.
    const draw = (target, { amplifier, gain }, u) => {
      const parts = [["vacuum", 0.5], ["amp", amplifier ? N_AMP : 0], ["hemt", N_HEMT / gain]];
      let at = 0;
      const shown = 8 * u;
      for (const [name, value] of parts) {
        const width = Math.max(0, Math.min(value, shown - at));
        kit.set(target[name], { x: plot.px(at), width: Math.max(0, plot.px(at + width) - plot.px(at)) });
        at += value;
      }
      const sum = Math.min(at, shown);
      kit.set(target.total, { x: plot.px(sum) + 12, opacity: u >= 1 ? 1 : 0 });
      kit.write(target.total, `${sum.toFixed(sum < 2 ? 2 : 1)} ${say(ctx, "photons")}`);
    };

    return kit.timed(ctx, (step, seconds) => {
      const t = Number.isFinite(seconds) ? seconds : Infinity;
      if (step === 0) {
        draw(first, { amplifier: false, gain: 1 }, kit.easeOut(t / GROW));
        kit.set(second.group, { opacity: 0 });
        kit.set(amp, { opacity: 0, transform: "translate(0 -60)" });
        kit.set(gainTag, { opacity: 0 });
        kit.set(slot, { opacity: 1 });
        return;
      }
      draw(first, { amplifier: false, gain: 1 }, 1);
      const v = kit.easeInOut(t / SLIDE);
      kit.set(amp, { opacity: v.toFixed(3), transform: `translate(0 ${((1 - v) * -60).toFixed(1)})` });
      kit.set(slot, { opacity: (1 - v).toFixed(3) });
      kit.set(gainTag, { opacity: v.toFixed(3) });
      // The HEMT's share shrinks as the gain in front of it rises to 20 dB.
      const w = kit.easeInOut((t - SLIDE) / GROW);
      kit.set(second.group, { opacity: 1 });
      draw(second, { amplifier: true, gain: GAIN ** w }, Number.isFinite(t) ? kit.clamp((t - SLIDE * 0.5) / (GROW * 0.6)) : 1);
    });
  });
})();
