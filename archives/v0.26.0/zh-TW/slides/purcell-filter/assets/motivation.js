// "Faster readout, shorter T₁": turning up the readout linewidth κ_r shortens
// the photon lifetime 1/κ_r (readout gets faster) and the Purcell-limited T₁
// together. The next step adds a bandpass filter: T₁ moves up 101 times at the
// same κ_r.
//
// T₁ = 1/Γ_P with Γ_P ≈ (g/Δ)² κ_r without a filter (the KB's readout takes
// κ(ω_q) ≈ κ_r) and Γ_P ≈ (g/Δ)² κ_r/101 with the KB's bandpass filter
// (κ_f/2π = 200 MHz, ω_f = ω_r, Δ/2π = −1 GHz). SCQ Design KB · purcell-filter.
(() => {
  const kit = window.FigureKit;
  const model = window.PurcellKit;
  const SWEEP = 3.2; // seconds for κ_r to go from START to END
  const START = 0.002; // κ_r/2π in GHz
  const END = model.KAPPA_R;
  const SUPPRESSION = model.kappaBandpass(model.F_Q) / model.KAPPA_R; // 1/101
  const AXIS = { left: 360, right: 1150 };
  const LOG = [-3, 3]; // log₁₀ of µs: 1 ns to 1 ms
  const tx = (micro) => kit.lerp(AXIS.left, AXIS.right, (Math.log10(micro) - LOG[0]) / (LOG[1] - LOG[0]));
  const ROWS = { photon: 118, bare: 212, filter: 306 };
  const BAR = 34;

  const LABELS = {
    aria: {
      en: "Three bars on a logarithmic time axis. As the readout linewidth grows, the photon lifetime and the Purcell-limited T1 shrink together. With a bandpass filter, T1 at the same linewidth is 101 times longer.",
      "zh-TW": "對數時間軸上的三條長條。讀出線寬變大時，光子壽命與 Purcell 限制的 T1 一起變短。接上 bandpass filter，同樣線寬下的 T1 長 101 倍。"
    },
    photon: { en: "photon lifetime 1/*κ*_{*r*}", "zh-TW": "光子壽命 1/*κ*_{*r*}" },
    photonNote: { en: "readout speed", "zh-TW": "讀出速度" },
    bare: { en: "*T*_1, no filter", "zh-TW": "*T*_1，沒有 filter" },
    filter: { en: "*T*_1, bandpass filter", "zh-TW": "*T*_1，接上 bandpass filter" },
    knob: { en: "readout linewidth", "zh-TW": "讀出線寬" },
    start: { en: "dashed: *κ*_{*r*}/2π = 2 MHz", "zh-TW": "虛線：*κ*_{*r*}/2π = 2 MHz" },
    same: { en: "same *κ*_{*r*}, ×101", "zh-TW": "同樣的 *κ*_{*r*}，×101" },
    time: { en: "time (log scale)", "zh-TW": "時間（對數座標）" }
  };

  window.AskrMotion.define("pf-tradeoff", (host, ctx) => {
    const say = (key) => kit.say(ctx, LABELS[key]);
    const root = kit.canvas(host, 1184, 400, say("aria"));

    // Time axis.
    const axis = kit.svg("g", {}, root);
    const ticks = [[1e-3, "1 ns"], [1e-2, "10 ns"], [1e-1, "100 ns"], [1, "1 µs"], [10, "10 µs"], [100, "100 µs"], [1000, "1 ms"]];
    for (const [micro, label] of ticks) {
      kit.line(axis, tx(micro), 70, tx(micro), 340, { class: "rf-stroke rf-line", "stroke-width": 1.1 });
      kit.text(axis, tx(micro), 366, label, { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    }
    kit.text(axis, AXIS.right, 396, say("time"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });

    // The κ_r readout, top left.
    const knob = kit.svg("g", { class: "askr-hl-2" }, root);
    kit.text(knob, 24, 34, say("knob"), { class: "rf-label rf-small" });
    const knobValue = kit.text(knob, 24, 66, "", { class: "rf-label rf-big rf-strong" });

    const row = (y, labelKey, className, noteKey) => {
      const group = kit.svg("g", { class: className }, root);
      kit.text(group, 24, y + 8, say(labelKey), { class: "rf-label" });
      if (noteKey) kit.text(group, 24, y + 32, say(noteKey), { class: "rf-label rf-small rf-muted" });
      const ghost = kit.svg("rect", { x: AXIS.left, y: y - BAR / 2, height: BAR, rx: 3, class: "rf-stroke", "stroke-width": 1.5, "stroke-dasharray": "5 5", opacity: 0.6 }, group);
      const bar = kit.svg("rect", { x: AXIS.left, y: y - BAR / 2, height: BAR, rx: 3, class: "rf-fill" }, group);
      const value = kit.text(group, 0, y + 7, "", { class: "rf-label rf-strong" });
      return { group, ghost, bar, value };
    };
    const photon = row(ROWS.photon, "photon", "askr-hl-2", "photonNote");
    const bare = row(ROWS.bare, "bare", "askr-hl-1");
    const filtered = row(ROWS.filter, "filter", "askr-hl-1");
    kit.set(filtered.group, { "data-askr-from": 1 });
    kit.set(filtered.ghost, { opacity: 0 });
    const frame = kit.svg("rect", { x: AXIS.left, y: ROWS.filter - BAR / 2, height: BAR, rx: 3, class: "rf-stroke askr-hl-3", "stroke-width": 2.4 }, filtered.group);
    const sameNote = kit.text(filtered.group, 0, ROWS.filter - BAR / 2 - 10, say("same"), { class: "rf-label rf-small askr-hl-3", "text-anchor": "end" });
    const startNote = kit.text(root, 0, ROWS.photon - BAR / 2 - 8, say("start"), { class: "rf-label rf-small rf-muted" });

    const place = (parts, micro) => {
      const width = Math.max(tx(micro) - AXIS.left, 2);
      kit.set(parts.bar, { width });
      kit.set(parts.value, { x: AXIS.left + width + 10 });
      kit.write(parts.value, model.time(micro));
    };

    return kit.timed(ctx, (step, seconds) => {
      const u = step === 0 ? kit.easeInOut(seconds / SWEEP) : 1;
      const kappa = 10 ** kit.lerp(Math.log10(START), Math.log10(END), u);
      kit.write(knobValue, `*κ*_{*r*}/2π = ${model.trim(kappa * 1e3, 2)} MHz`);
      const photonLife = model.t1(kappa); // 1/κ_r in µs
      const bareT1 = model.t1(model.purcell(kappa));
      place(photon, photonLife);
      place(bare, bareT1);
      kit.set(photon.ghost, { width: tx(model.t1(START)) - AXIS.left });
      kit.set(bare.ghost, { width: tx(model.t1(model.purcell(START))) - AXIS.left });
      kit.set(startNote, { x: tx(model.t1(START)) + 8, opacity: u > 0.15 ? 1 : 0 });

      // Step 1: the filter lifts T₁ by 101 at the same κ_r.
      const lift = step >= 1 ? kit.easeOut(seconds / 1.6) : 0;
      const filterT1 = model.t1(model.purcell(END * SUPPRESSION));
      const shown = 10 ** kit.lerp(Math.log10(model.t1(model.purcell(END))), Math.log10(filterT1), lift);
      place(filtered, shown);
      kit.set(frame, { width: Math.max(tx(shown) - AXIS.left, 2) });
      kit.set(sameNote, { x: tx(shown), opacity: lift > 0.9 ? 1 : 0 });
    });
  });
})();
