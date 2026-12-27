// "What the VNA compares": the measurement chain of SCQ Design KB ·
// resonator-spectroscopy (its measurement-chain figure). A wave packet leaves
// VNA port 1, loses amplitude and gains delay in the input chain, passes the
// device between reference planes 1 and 2, is amplified in the output chain,
// and arrives at VNA port 2. S₂₁ is the ratio of what arrives to what left.
(() => {
  const kit = window.FigureKit;

  const LABELS = {
    aria: {
      en: "A horizontal signal path. VNA port 1, the input chain of cables and attenuators, reference plane 1, the chip with a feedline and a notch resonator hanging off it, reference plane 2, the output chain of amplifiers and cables, and VNA port 2. A wave packet travels along it: the attenuators shrink it, the amplifiers grow it, and both chains delay it. S21 compares the packet that arrives at port 2 with the one that left port 1.",
      "zh-TW": "一條水平的訊號路徑：VNA port 1、輸入端的電纜與衰減器、參考面 1、晶片（一條 feedline，旁邊掛著一個 notch 型共振器）、參考面 2、輸出端的放大器與電纜、VNA port 2。一個波包沿線走：衰減器讓它變小，放大器讓它變大，兩段量測鏈都讓它晚到。S21 比的是到達 port 2 的波包和離開 port 1 的波包。"
    },
    port1: { en: "VNA port 1", "zh-TW": "VNA port 1" },
    port2: { en: "VNA port 2", "zh-TW": "VNA port 2" },
    input: { en: "cables, attenuators", "zh-TW": "電纜、衰減器" },
    output: { en: "amplifiers, cables", "zh-TW": "放大器、電纜" },
    chip: { en: "chip", "zh-TW": "晶片" },
    plane1: { en: "plane 1", "zh-TW": "參考面 1" },
    plane2: { en: "plane 2", "zh-TW": "參考面 2" },
    feedline: { en: "feedline", "zh-TW": "feedline" },
    resonator: { en: "resonator", "zh-TW": "共振器" },
    gainDelay: { en: "gain, delay", "zh-TW": "增益、延遲" },
    chainFactor: { en: "both chains together: *a*_{env} exp(−*iα*_{env} + *iωτ*)", "zh-TW": "兩段量測鏈合起來：*a*_{env} exp(−*iα*_{env} + *iωτ*)" },
    device: { en: "device: *S*_{21}^{dev}(*ω*)", "zh-TW": "元件：*S*_{21}^{dev}(*ω*)" },
    sent: { en: "sent, *a*_1", "zh-TW": "送出 *a*_1" },
    received: { en: "received, *b*_2", "zh-TW": "收到 *b*_2" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);
  const LINE = 120;
  const TRAVEL = 5.5; // seconds from port 1 to port 2
  const START = 88;
  const END = 1100;
  // The packet's amplitude along the path: down in the attenuators, up in the
  // amplifiers (illustrative); a_env = 0.42 overall, the deck's value.
  const amplitude = (x) => {
    if (x < 150) return 1;
    if (x < 370) return kit.lerp(1, 0.18, (x - 150) / 220);
    if (x < 820) return 0.18;
    if (x < 1040) return kit.lerp(0.18, 0.42, (x - 820) / 220);
    return 0.42;
  };

  window.AskrMotion.define("sl-chain", (host, ctx) => {
    const root = kit.canvas(host, 1184, 330, say(ctx, "aria"));
    const box = (x, w, label, className = "rf-text", below = false) => {
      const group = kit.svg("g", { class: className }, root);
      kit.svg("rect", { x, y: LINE - 34, width: w, height: 68, rx: 4, class: "rf-fill rf-surface" }, group);
      kit.svg("rect", { x, y: LINE - 34, width: w, height: 68, rx: 4, class: "rf-stroke", "stroke-width": 1.6 }, group);
      kit.text(group, x + w / 2, below ? LINE + 60 : LINE + 7, label, { class: "rf-label rf-small", "text-anchor": "middle" });
      return group;
    };
    kit.line(root, 60, LINE, 1124, LINE, { class: "rf-stroke rf-muted", "stroke-width": 2 });
    box(10, 100, say(ctx, "port1"), "rf-text", true);
    box(1074, 100, say(ctx, "port2"), "rf-text", true);
    box(150, 220, say(ctx, "input"), "askr-hl-4");
    box(820, 220, say(ctx, "output"), "askr-hl-4");
    // The chip: feedline through, a capacitor and a resonator below it.
    const chip = kit.svg("g", {}, root);
    kit.svg("rect", { x: 440, y: LINE - 46, width: 330, height: 172, rx: 6, class: "rf-stroke rf-muted", "stroke-width": 1.6 }, chip);
    kit.text(chip, 456, LINE - 54, say(ctx, "chip"), { class: "rf-label rf-small rf-muted" });
    kit.line(chip, 440, LINE, 770, LINE, { class: "rf-stroke rf-text", "stroke-width": 3 });
    kit.text(chip, 470, LINE - 12, say(ctx, "feedline"), { class: "rf-label rf-small rf-muted" });
    const res = kit.svg("g", { class: "askr-hl-1" }, chip);
    kit.line(res, 605, LINE, 605, LINE + 26, { class: "rf-stroke", "stroke-width": 2 });
    kit.line(res, 590, LINE + 26, 620, LINE + 26, { class: "rf-stroke", "stroke-width": 2.4 });
    kit.line(res, 590, LINE + 34, 620, LINE + 34, { class: "rf-stroke", "stroke-width": 2.4 });
    kit.line(res, 605, LINE + 34, 605, LINE + 50, { class: "rf-stroke", "stroke-width": 2 });
    const glow = kit.svg("rect", { x: 565, y: LINE + 50, width: 80, height: 48, rx: 4, class: "rf-fill", opacity: 0.12 }, res);
    kit.svg("rect", { x: 565, y: LINE + 50, width: 80, height: 48, rx: 4, class: "rf-stroke", "stroke-width": 2 }, res);
    kit.text(res, 605, LINE + 80, say(ctx, "resonator"), { class: "rf-label rf-small", "text-anchor": "middle" });
    // Reference planes.
    for (const [x, key] of [[410, "plane1"], [800, "plane2"]]) {
      const plane = kit.svg("g", { class: "rf-text" }, root);
      kit.line(plane, x, LINE - 70, x, LINE + 70, { class: "rf-stroke", "stroke-width": 2, "stroke-dasharray": "6 5" });
      kit.text(plane, x, LINE - 78, say(ctx, key), { class: "rf-label rf-small", "text-anchor": "middle" });
    }
    // What happens in each part, appearing as the packet passes.
    const notes = [
      { x: 260, after: 260, text: say(ctx, "gainDelay"), className: "askr-hl-4" },
      { x: 930, after: 930, text: say(ctx, "gainDelay"), className: "askr-hl-4" }
    ].map((n) => ({ ...n, node: kit.text(root, n.x, LINE + 62, n.text, { class: `rf-label rf-small ${n.className}`, "text-anchor": "middle" }) }));
    // Brackets for the factorisation, shown at step 1: one factor for both
    // chains together, and the device between the planes.
    const brackets = kit.svg("g", { "data-askr-from": 1 }, root);
    const bracket = (x1, x2, y, className) => {
      const group = kit.svg("g", { class: className }, brackets);
      kit.svg("path", { d: `M${x1} ${y - 8} L${x1} ${y} L${x2} ${y} L${x2} ${y - 8}`, class: "rf-stroke", "stroke-width": 2 }, group);
      return group;
    };
    const chainGroup = bracket(150, 370, 256, "askr-hl-4");
    bracket(820, 1040, 256, "askr-hl-4");
    kit.line(chainGroup, 260, 256, 400, 296, { class: "rf-stroke", "stroke-width": 1.4, "stroke-dasharray": "3 4" });
    kit.line(chainGroup, 930, 256, 790, 296, { class: "rf-stroke", "stroke-width": 1.4, "stroke-dasharray": "3 4" });
    kit.text(chainGroup, 595, 318, say(ctx, "chainFactor"), { class: "rf-label", "text-anchor": "middle" });
    const deviceGroup = bracket(420, 790, 256, "rf-text");
    kit.text(deviceGroup, 605, 282, say(ctx, "device"), { class: "rf-label", "text-anchor": "middle" });

    // The packet: a short burst of carrier under a Gaussian envelope.
    const packetAt = (centre, scale, className, opacity = 1) => {
      const path = kit.svg("path", { class: `rf-stroke ${className}`, "stroke-width": 2.6, opacity }, root);
      const draw = (x, a) => {
        const points = Array.from({ length: 61 }, (_, i) => {
          const dx = (i - 30) * 1.6;
          return [x + dx, LINE - 26 * a * Math.exp(-((dx / 22) ** 2)) * Math.cos(dx / 5.2)];
        });
        kit.set(path, { d: kit.polyline(points) });
      };
      draw(centre, scale);
      return { path, draw };
    };
    const ghost = packetAt(START, 1, "rf-accent", 0.35);
    const packet = packetAt(START, 1, "rf-accent");
    const sent = kit.text(root, START, LINE - 46, say(ctx, "sent"), { class: "rf-label rf-small rf-accent", "text-anchor": "middle" });
    const received = kit.text(root, END, LINE - 46, say(ctx, "received"), { class: "rf-label rf-small rf-accent", "text-anchor": "middle" });

    return kit.timed(ctx, (step, seconds) => {
      const u = step === 0 && Number.isFinite(seconds) ? kit.clamp(seconds / TRAVEL) : 1;
      const x = kit.lerp(START, END, kit.easeInOut(u));
      packet.draw(x, amplitude(x));
      kit.set(ghost.path, { opacity: u > 0.08 ? 0.35 : 0 });
      kit.set(sent, { opacity: u > 0.08 ? 1 : 0 });
      kit.set(received, { opacity: u >= 1 ? 1 : 0 });
      kit.set(glow, { opacity: x > 560 && x < 650 ? 0.4 : 0.12 });
      for (const n of notes) kit.set(n.node, { opacity: x > n.after ? 1 : 0 });
    });
  });
})();
