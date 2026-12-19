// Solver figures: "The circuit's own tones", "What the port sees" and "Pick a
// solver". The first two are sketches from the SCQ Design KB's models, not
// field solves, and say so on the slide: the quarter-wave mode
// V ∝ sin(πz/2ℓ) e^{−iω̃t} with ω̃ = ω₀ − iκ/2 (quarter-wave-resonator,
// quality-factor) and the notch S₂₁ = 1 − (κ_ext/2)/(κ/2 − i(ω − ω₀))
// (transmission-zero).
(() => {
  const kit = window.FigureKit;

  const LABELS = {
    modeAria: {
      en: "A quarter-wave resonator seen from above, shorted at the left and open at the right, with its voltage along the line: a quarter of a sine wave. Below, the voltage at the open end rings and decays, with its envelope; beside it, the complex frequency plane with the mode's pole below the real axis.",
      "zh-TW": "從上往下看的四分之一波長 resonator，左端短路、右端開路，沿線的電壓是四分之一個正弦波。下方是開路端的電壓隨時間振盪衰減，與它的包絡；旁邊是複數頻率平面，mode 的 pole 在實軸下方。"
    },
    drivenAria: {
      en: "A feedline from port 1 to port 2 with a resonator hanging off it. A drive sweeps the frequency; each point of the transmission magnitude S21 is one solve, and the points trace a dip at the resonance whose width is the linewidth.",
      "zh-TW": "一條從 port 1 到 port 2 的 feedline，旁邊掛著一個 resonator。驅動掃過頻率；穿透係數 S21 的每一點是一次求解，這些點描出共振處的凹陷，寬度就是線寬。"
    },
    pickAria: {
      en: "The layout sketch of the first slide with the three design questions marked on it: the coupling between qubit and resonator, the readout resonator, and the two ports. Beside each, the room's choice of solver and, after the reveal, the answer.",
      "zh-TW": "第一頁的佈局示意，標出三個設計問題：qubit 與 resonator 的耦合、讀出 resonator、兩個 port。每個問題旁是大家選的 solver，揭曉後是答案。"
    },
    short: { en: "short", "zh-TW": "短路" },
    open: { en: "open", "zh-TW": "開路" },
    voltage: { en: "voltage along the line, *V*(*z*)", "zh-TW": "沿線電壓 *V*(*z*)" },
    trace: { en: "*V* at the open end", "zh-TW": "開路端的 *V*" },
    time: { en: "time (ns)", "zh-TW": "時間（ns）" },
    envelope: { en: "*e*^{−*κt*/2}", "zh-TW": "*e*^{−*κt*/2}" },
    plane: { en: "complex frequency", "zh-TW": "複數頻率" },
    pole: { en: "ω̃ = *ω*_0 − *iκ*/2", "zh-TW": "ω̃ = *ω*_0 − *iκ*/2" },
    re: { en: "Re ω̃/2π = 6 GHz", "zh-TW": "Re ω̃/2π = 6 GHz" },
    q: { en: "*Q* = *ω*_0/*κ* = 30", "zh-TW": "*Q* = *ω*_0/*κ* = 30" },
    sketch: { en: "sketch from the KB's model, not a field solve", "zh-TW": "依文件站模型的示意，不是解場" },
    port1: { en: "port 1", "zh-TW": "port 1" },
    port2: { en: "port 2", "zh-TW": "port 2" },
    drive: { en: "drive at *f*", "zh-TW": "驅動頻率 *f*" },
    resonator: { en: "resonator", "zh-TW": "resonator" },
    s21: { en: "|*S*_{21}|", "zh-TW": "|*S*_{21}|" },
    frequency: { en: "drive frequency *f* (GHz)", "zh-TW": "驅動頻率 *f*（GHz）" },
    width: { en: "width *κ*/2π = 2 MHz", "zh-TW": "寬度 *κ*/2π = 2 MHz" },
    depth: { en: "*κ*_{int}/*κ* = 0.25", "zh-TW": "*κ*_{int}/*κ* = 0.25" },
    solves: { en: "solves", "zh-TW": "次求解" },
    room: { en: "the room:", "zh-TW": "大家選：" },
    answer: { en: "answer:", "zh-TW": "答案：" },
    unsure: { en: "?", "zh-TW": "?" },
    static: { en: "electrostatic", "zh-TW": "靜電" },
    mode: { en: "eigenmode", "zh-TW": "模態" },
    driven: { en: "driven", "zh-TW": "驅動" },
    why1: { en: "stored energy between small metal", "zh-TW": "小塊金屬之間存的電能" },
    why2: { en: "a mode of the whole line, ~λ long", "zh-TW": "整條線的 mode，長度約一個 λ" },
    why3: { en: "|*S*_{21}| at each drive frequency", "zh-TW": "每個驅動頻率的 |*S*_{21}|" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);

  // ---- The circuit's own tones ----
  const Q = 30;
  const F0 = 6; // GHz
  const SPAN = 4; // ns of ring-down on the trace
  const RING = 5; // seconds for the trace to draw
  const BEAT = 0.9; // seconds per cycle of the slowed-down standing wave
  window.AskrMotion.define("mx-eigenmode", (host, ctx) => {
    const root = kit.canvas(host, 1184, 330, say(ctx, "modeAria"));
    // The line, top view: ground above and below, centre conductor, short at left.
    const LINE = { left: 90, right: 690, y: 78 };
    const line = kit.svg("g", {}, root);
    kit.svg("rect", { x: LINE.left - 20, y: LINE.y - 44, width: LINE.right - LINE.left + 40, height: 26, class: "rf-fill rf-muted", opacity: 0.45 }, line);
    kit.svg("rect", { x: LINE.left - 20, y: LINE.y + 18, width: LINE.right - LINE.left + 40, height: 26, class: "rf-fill rf-muted", opacity: 0.45 }, line);
    kit.svg("rect", { x: LINE.left - 20, y: LINE.y - 18, width: 20, height: 36, class: "rf-fill rf-muted", opacity: 0.45 }, line);
    kit.svg("rect", { x: LINE.left, y: LINE.y - 6, width: LINE.right - LINE.left, height: 12, class: "rf-fill rf-text" }, line);
    kit.text(line, LINE.left - 10, LINE.y - 56, say(ctx, "short"), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    kit.text(line, LINE.right, LINE.y - 56, say(ctx, "open"), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    // Voltage along the line below it: envelope and the instant.
    const PROFILE = { y: 250, height: 66 };
    const voltage = kit.svg("g", { class: "askr-hl-1" }, root);
    kit.line(root, LINE.left, PROFILE.y, LINE.right, PROFILE.y, { class: "rf-stroke rf-line", "stroke-width": 1.2 });
    const envelopeUp = kit.svg("path", { class: "rf-stroke", "stroke-width": 1.4, "stroke-dasharray": "4 4", opacity: 0.7 }, voltage);
    const envelopeDown = kit.svg("path", { class: "rf-stroke", "stroke-width": 1.4, "stroke-dasharray": "4 4", opacity: 0.7 }, voltage);
    const instant = kit.svg("path", { class: "rf-stroke", "stroke-width": 3 }, voltage);
    kit.text(root, LINE.left, PROFILE.y - PROFILE.height - 12, say(ctx, "voltage"), { class: "rf-label rf-small askr-hl-1" });
    const along = (amplitude) => kit.polyline(Array.from({ length: 121 }, (_, i) => {
      const z = i / 120;
      return [kit.lerp(LINE.left, LINE.right, z), PROFILE.y - amplitude * PROFILE.height * Math.sin((Math.PI / 2) * z)];
    }));
    // The ring-down at the open end, on the right.
    const TRACE = { left: 760, right: 1170, y: 100, height: 70 };
    kit.line(root, TRACE.left, TRACE.y, TRACE.right, TRACE.y, { class: "rf-stroke rf-line", "stroke-width": 1.2 });
    kit.text(root, TRACE.left, TRACE.y - TRACE.height - 10, say(ctx, "trace"), { class: "rf-label rf-small askr-hl-1" });
    kit.text(root, TRACE.right, TRACE.y + TRACE.height + 30, say(ctx, "time"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    for (const t of [0, 1, 2, 3, 4]) kit.text(root, kit.lerp(TRACE.left, TRACE.right, t / SPAN), TRACE.y + TRACE.height + 8, String(t), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    const decay = (t) => Math.exp((-Math.PI * F0 * t) / Q); // e^{−κt/2}, κ = ω₀/Q, t in ns
    const env = kit.svg("g", { class: "rf-text", opacity: 0.8, "data-askr-from": 1 }, root);
    kit.svg("path", { d: kit.polyline(Array.from({ length: 81 }, (_, i) => [kit.lerp(TRACE.left, TRACE.right, i / 80), TRACE.y - TRACE.height * decay((SPAN * i) / 80)])), class: "rf-stroke", "stroke-width": 1.4, "stroke-dasharray": "4 4" }, env);
    kit.text(env, TRACE.left + 80, TRACE.y - TRACE.height * decay(0.5) - 8, say(ctx, "envelope"), { class: "rf-label rf-small" });
    const ring = kit.svg("path", { class: "rf-stroke askr-hl-1", "stroke-width": 1.8 }, root);
    const ringPoints = Array.from({ length: 1201 }, (_, i) => {
      const t = (SPAN * i) / 1200;
      return [kit.lerp(TRACE.left, TRACE.right, t / SPAN), TRACE.y - TRACE.height * decay(t) * Math.cos(2 * Math.PI * F0 * t)];
    });
    // The pole in the complex plane, bottom right.
    const plane = kit.svg("g", { "data-askr-from": 1 }, root);
    const P = { x: 780, y: 240, pole: 960 };
    kit.line(plane, P.x, P.y, 1170, P.y, { class: "rf-stroke rf-muted", "stroke-width": 1.3 });
    kit.line(plane, P.x + 20, P.y - 22, P.x + 20, P.y + 84, { class: "rf-stroke rf-muted", "stroke-width": 1.3 });
    kit.text(plane, P.x + 30, P.y - 10, say(ctx, "plane"), { class: "rf-label rf-small rf-muted" });
    kit.text(plane, 1170, P.y - 10, say(ctx, "re"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const py = P.y + 44;
    kit.svg("path", { d: `M${P.pole - 7} ${py - 7} L${P.pole + 7} ${py + 7} M${P.pole - 7} ${py + 7} L${P.pole + 7} ${py - 7}`, class: "rf-stroke rf-text", "stroke-width": 2.6 }, plane);
    kit.line(plane, P.pole, P.y, P.pole, py - 9, { class: "rf-stroke rf-text", "stroke-width": 1.2, "stroke-dasharray": "3 4" });
    kit.text(plane, P.pole + 16, py + 6, say(ctx, "pole"), { class: "rf-label rf-small rf-strong" });
    kit.text(plane, P.pole + 16, py + 32, say(ctx, "q"), { class: "rf-label rf-small" });
    kit.text(root, LINE.right, LINE.y + 74, say(ctx, "sketch"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });

    return kit.timed(ctx, (step, seconds) => {
      const still = !Number.isFinite(seconds);
      // Step 0: the mode swings at a slowed-down rate; step 1: it rings down.
      if (step < 1) {
        const phase = still ? 0 : (2 * Math.PI * seconds) / BEAT;
        kit.set(instant, { d: along(Math.cos(phase)) });
        kit.set(envelopeUp, { d: along(1) });
        kit.set(envelopeDown, { d: along(-1) });
        kit.set(ring, { d: "" });
        return;
      }
      const u = still ? 1 : kit.clamp(seconds / RING);
      const t = SPAN * u;
      const shown = ringPoints.slice(0, Math.max(2, Math.round(u * (ringPoints.length - 1)) + 1));
      kit.set(ring, { d: kit.polyline(shown) });
      const a = decay(t);
      kit.set(instant, { d: along(still ? 1 : a * Math.cos((2 * Math.PI * (seconds % BEAT)) / BEAT)) });
      kit.set(envelopeUp, { d: along(still ? 1 : a) });
      kit.set(envelopeDown, { d: along(still ? -1 : -a) });
    });
  });

  // ---- What the port sees ----
  const KAPPA_INT = 0.0005; // GHz (κ/2π)
  const KAPPA_EXT = 0.0015;
  const KAPPA = KAPPA_INT + KAPPA_EXT;
  const s21 = (f) => {
    // 1 − (κ_ext/2)/(κ/2 − i(ω − ω₀)), in units where 2π drops out.
    const re = KAPPA / 2;
    const im = -(f - F0);
    const d = re * re + im * im;
    const qr = ((KAPPA_EXT / 2) * re) / d;
    const qi = (-(KAPPA_EXT / 2) * im) / d;
    return Math.hypot(1 - qr, -qi);
  };
  const SWEEP = { from: F0 - 0.008, to: F0 + 0.008, points: 81 };
  const SWEEP_TIME = 5; // seconds for the sweep
  window.AskrMotion.define("mx-driven", (host, ctx) => {
    const root = kit.canvas(host, 1184, 330, say(ctx, "drivenAria"));
    // The device, top view, on the left.
    const dev = kit.svg("g", {}, root);
    kit.line(dev, 40, 70, 440, 70, { class: "rf-stroke rf-text", "stroke-width": 6 });
    kit.svg("rect", { x: 26, y: 60, width: 20, height: 20, class: "rf-fill rf-text" }, dev);
    kit.svg("rect", { x: 434, y: 60, width: 20, height: 20, class: "rf-fill rf-text" }, dev);
    kit.text(dev, 36, 108, say(ctx, "port1"), { class: "rf-label rf-small", "text-anchor": "middle" });
    kit.text(dev, 444, 108, say(ctx, "port2"), { class: "rf-label rf-small", "text-anchor": "middle" });
    kit.svg("path", { d: "M200 92 L320 92 L320 130 L200 130 L200 168 L320 168 L320 206 L262 206", class: "rf-stroke rf-text", "stroke-width": 4 }, dev);
    kit.text(dev, 334, 160, say(ctx, "resonator"), { class: "rf-label rf-small rf-muted" });
    const drive = kit.svg("g", { class: "askr-hl-1" }, dev);
    const wave = kit.svg("path", { class: "rf-stroke", "stroke-width": 2.2 }, drive);
    const driveLabel = kit.text(drive, 36, 40, "", { class: "rf-label rf-small", "text-anchor": "start" });
    // The sweep on the right.
    const BOX = { left: 560, right: 1150, top: 30, bottom: 250 };
    const px = (f) => kit.lerp(BOX.left, BOX.right, (f - SWEEP.from) / (SWEEP.to - SWEEP.from));
    const py = (v) => kit.lerp(BOX.bottom, BOX.top, v);
    for (const v of [0, 0.5, 1]) {
      kit.line(root, BOX.left, py(v), BOX.right, py(v), { class: "rf-stroke rf-line", "stroke-width": 1.1 });
      kit.text(root, BOX.left - 10, py(v) + 6, v.toFixed(1), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    }
    for (const f of [5.992, 5.996, 6, 6.004, 6.008]) kit.text(root, px(f), BOX.bottom + 26, f.toFixed(3), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    kit.text(root, BOX.left - 10, BOX.top - 12, say(ctx, "s21"), { class: "rf-label rf-small" });
    kit.text(root, BOX.right, BOX.bottom + 52, say(ctx, "frequency"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const curve = kit.svg("path", { class: "rf-stroke rf-text", "stroke-width": 1.6, opacity: 0.6 }, root);
    const dots = kit.svg("g", { class: "rf-text" }, root);
    const count = kit.text(root, BOX.right, BOX.top - 12, "", { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    const marks = kit.svg("g", { "data-askr-from": 1 }, root);
    // The full width κ, drawn where |S₂₁| crosses at ω₀ ± κ/2.
    const half = s21(F0 + KAPPA / 2);
    kit.line(marks, px(F0 - KAPPA / 2), py(half), px(F0 + KAPPA / 2), py(half), { class: "rf-stroke rf-text", "stroke-width": 1.6 });
    kit.text(marks, px(F0 + KAPPA / 2) + 10, py(half) + 6, say(ctx, "width"), { class: "rf-label rf-small" });
    kit.text(marks, px(F0) + 12, py(KAPPA_INT / KAPPA) + 6, say(ctx, "depth"), { class: "rf-label rf-small" });
    kit.text(root, 40, 260, say(ctx, "sketch"), { class: "rf-label rf-small rf-muted" });
    const frequencies = Array.from({ length: SWEEP.points }, (_, i) => kit.lerp(SWEEP.from, SWEEP.to, i / (SWEEP.points - 1)));

    return kit.timed(ctx, (step, seconds) => {
      const still = !Number.isFinite(seconds);
      const n = step < 1 ? 8 : still ? SWEEP.points : Math.min(SWEEP.points, 8 + Math.floor(((SWEEP.points - 8) * seconds) / SWEEP_TIME));
      const shown = frequencies.slice(0, n);
      dots.replaceChildren();
      for (const f of shown) kit.svg("circle", { cx: px(f), cy: py(s21(f)), r: 3.6, class: "rf-fill" }, dots);
      kit.set(curve, { d: n >= SWEEP.points ? kit.polyline(Array.from({ length: 401 }, (_, i) => {
        const f = kit.lerp(SWEEP.from, SWEEP.to, i / 400);
        return [px(f), py(s21(f))];
      })) : "" });
      kit.write(count, `${n} ${say(ctx, "solves")}`);
      const f = shown[shown.length - 1];
      kit.write(driveLabel, `${say(ctx, "drive")} = ${f.toFixed(4)} GHz`);
      // A short wave on the feedline that shrinks past port 2 near resonance.
      const amplitude = 8;
      const phase = still ? 0 : seconds * 6;
      kit.set(wave, { d: kit.polyline(Array.from({ length: 81 }, (_, i) => {
        const x = 60 + (380 * i) / 80;
        const a = x > 262 ? amplitude * s21(f) : amplitude;
        return [x, 70 - 18 - a * Math.sin(i / 4 - phase)];
      })) });
    });
  });

  // ---- Pick a solver ----
  const CHOICES = ["unsure", "static", "mode", "driven"];
  window.AskrMotion.define("mx-pick", (host, ctx) => {
    const stage = host.closest(".rf-stage");
    const questions = [
      { id: "pick-coupling", answer: "static", why: "why1", at: [236, 290] },
      { id: "pick-readout", answer: "mode", why: "why2", at: [225, 176] },
      { id: "pick-isolation", answer: "driven", why: "why3", at: [230, 80] }
    ].map((q) => ({ ...q, input: stage?.querySelector(`#${q.id}`) }));
    const root = kit.canvas(host, 776, 400, say(ctx, "pickAria"));
    // The layout of slide 1, smaller.
    const chip = kit.svg("g", { transform: "translate(0 10) scale(0.86)" }, root);
    kit.svg("rect", { x: 10, y: 30, width: 440, height: 340, rx: 6, class: "rf-fill rf-surface" }, chip);
    kit.svg("rect", { x: 10, y: 30, width: 440, height: 340, rx: 6, class: "rf-stroke rf-line", "stroke-width": 1.5 }, chip);
    const metal = kit.svg("g", { class: "rf-text" }, chip);
    kit.line(metal, 40, 80, 420, 80, { "stroke-width": 6 });
    kit.svg("rect", { x: 26, y: 70, width: 20, height: 20, class: "rf-fill" }, metal);
    kit.svg("rect", { x: 414, y: 70, width: 20, height: 20, class: "rf-fill" }, metal);
    kit.svg("path", { d: "M150 96 L300 96 L300 136 L150 136 L150 176 L300 176 L300 216 L150 216 L150 256 L236 256 L236 282", class: "rf-stroke", "stroke-width": 4 }, metal);
    kit.line(metal, 150, 88, 150, 96, { "stroke-width": 4 });
    kit.svg("rect", { x: 196, y: 292, width: 34, height: 54, rx: 3, class: "rf-fill" }, metal);
    kit.svg("rect", { x: 244, y: 292, width: 34, height: 54, rx: 3, class: "rf-fill" }, metal);
    const rows = questions.map((q, index) => {
      const [x, y] = q.at;
      const badge = kit.svg("g", {}, chip);
      kit.svg("circle", { cx: x, cy: y, r: 15, class: "rf-fill rf-accent" }, badge);
      kit.text(badge, x, y + 6, String(index + 1), { class: "rf-label rf-small rf-plain rf-bg rf-strong", "text-anchor": "middle" });
      const top = 70 + 116 * index;
      kit.text(root, 420, top, String(index + 1), { class: "rf-label rf-big rf-accent rf-strong" });
      kit.text(root, 450, top - 4, say(ctx, "room"), { class: "rf-label rf-small rf-muted" });
      const room = kit.text(root, 540, top - 4, "", { class: "rf-label rf-small rf-strong" });
      const answer = kit.svg("g", { "data-askr-from": 1 }, root);
      kit.text(answer, 450, top + 26, say(ctx, "answer"), { class: "rf-label rf-small rf-muted" });
      kit.text(answer, 540, top + 26, say(ctx, q.answer), { class: "rf-label rf-small rf-accent rf-strong" });
      kit.text(answer, 450, top + 52, say(ctx, q.why), { class: "rf-label rf-small" });
      return { ...q, room };
    });
    const render = () => {
      for (const row of rows) kit.write(row.room, say(ctx, CHOICES[Number(row.input?.value ?? 0)]));
    };
    for (const { input } of questions) {
      input?.addEventListener("input", render);
      if (input) kit.keepKeys(input, kit.SLIDER_KEYS);
    }
    render();
    return { step: render, redraw: render, still: render };
  });
})();
