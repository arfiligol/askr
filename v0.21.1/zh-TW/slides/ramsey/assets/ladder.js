// "Equal steps" and "Unequal steps": one ladder figure on two slides.
//
// data-well="harmonic" (Equal steps) draws the LC ladder ħω₀(n + ½) in the
// quadratic well. data-well="josephson" (Unequal steps) starts from that same
// frame and morphs into the transmon's cosine well.
//
// Energies are in units of E_C, measured from the bottom of the well, with an
// illustrative E_J/E_C = 50 (SCQ Design, transmon). The quadratic well
// E_J φ²/2 has levels ω_p(n + ½), ħω_p = √(8 E_J E_C) = 20 E_C. The cosine
// well E_J(1 − cos φ) uses the exact levels of H = 4E_C n² − E_J cos φ
// (n_g = 0), found below by diagonalizing H in the charge basis.
(() => {
  const kit = window.FigureKit;
  const EJ = 50;
  const OMEGA_P = Math.sqrt(8 * EJ);
  const LEVELS = [0, 1, 2, 3, 4];
  const CASCADE = 3.6; // seconds per cascade cycle

  // Eigenvalues of the tridiagonal H (diagonal 4n², off-diagonal −E_J/2,
  // |n| ≤ 20) by Sturm-sequence bisection; the k-th lowest, in E_C.
  const chargeLevels = (count) => {
    const diagonal = Array.from({ length: 41 }, (_, i) => 4 * (i - 20) ** 2);
    const b2 = (EJ / 2) ** 2;
    const below = (x) => {
      let negatives = 0;
      let q = 1;
      diagonal.forEach((d, i) => {
        q = d - x - (i ? b2 / (q || 1e-300) : 0);
        if (q < 0) negatives += 1;
      });
      return negatives;
    };
    return Array.from({ length: count }, (_, k) => {
      let low = -EJ - 1;
      let high = EJ * 3;
      for (let i = 0; i < 60; i += 1) {
        const mid = (low + high) / 2;
        if (below(mid) > k) high = mid;
        else low = mid;
      }
      return (low + high) / 2 + EJ; // from the bottom of the well
    });
  };
  const HARMONIC = LEVELS.map((n) => OMEGA_P * (n + 0.5));
  const TRANSMON = chargeLevels(LEVELS.length);

  // Geometry: φ = ±π at x = 90 and 570; 3.6 px per E_C. The zoom sits to the right.
  const x = (phi) => 330 + (phi * 240) / Math.PI;
  const y = (energy) => 432 - energy * 3.6;
  const ARROW_X = [312, 342, 372, 402];
  const ZOOM = 12;

  const potential = (phi, s) => (1 - s) * (EJ * phi * phi) / 2 + s * EJ * (1 - Math.cos(phi));
  const turningPoint = (energy, s) => {
    if (potential(Math.PI, s) <= energy) return Math.PI;
    let low = 0;
    let high = Math.PI;
    for (let i = 0; i < 40; i += 1) {
      const mid = (low + high) / 2;
      if (potential(mid, s) < energy) low = mid;
      else high = mid;
    }
    return low;
  };
  const levelEnergy = (n, s) => kit.lerp(HARMONIC[n], TRANSMON[n], s);

  const arrowPath = (ax, from, to) => {
    const bottom = y(from) - 3;
    const top = y(to) + 3;
    return `M${ax} ${bottom.toFixed(1)} V${top.toFixed(1)} ${kit.head(ax, top, -Math.PI / 2, 8)}`;
  };

  const LABELS = {
    aria: {
      harmonic: {
        en: "A quadratic well with five equally spaced levels. The lowest level sits half a step above the bottom. A drive at the step frequency lights every transition in turn.",
        "zh-TW": "二次位能井裡有五條等間距的能階，最低的能階在井底上方半個間距。頻率等於間距的驅動依序點亮每一個躍遷。"
      },
      josephson: {
        en: "The quadratic well with equal levels morphs into a cosine well whose levels get closer as they climb. A zoom shows the anharmonicity alpha between the first two steps; the lowest two levels are boxed as the qubit.",
        "zh-TW": "等間距的二次位能井變形成 cos 位能井，能階越往上越靠近。放大圖顯示前兩個間距的差 alpha；最低的兩個能階框成 qubit。"
      }
    },
    energy: { en: "energy", "zh-TW": "能量" },
    flux: { en: "flux *Φ*", "zh-TW": "磁通 *Φ*" },
    phase: { en: "phase *φ*", "zh-TW": "相位 *φ*" },
    zeroPoint: { en: "zero-point ħ*ω*_0/2", "zh-TW": "零點能 ħ*ω*_0/2" },
    drive: { en: "drive at *ω*_0", "zh-TW": "以 *ω*_0 驅動" },
    driveQubit: { en: "drive at *ω*_{01}", "zh-TW": "以 *ω*_{01} 驅動" },
    zoom: { en: `×${ZOOM} near |2⟩`, "zh-TW": `|2⟩ 附近放大 ${ZOOM} 倍` },
    offBy: { en: "off by *α*", "zh-TW": "差了 *α*" },
    qubit: { en: "qubit", "zh-TW": "qubit" }
  };

  window.AskrMotion.define("ladder", (host, ctx) => {
    const say = (key) => kit.say(ctx, LABELS[key]);
    const josephson = host.dataset.well === "josephson";
    const root = kit.canvas(host, 760, 480, kit.say(ctx, LABELS.aria[josephson ? "josephson" : "harmonic"]));
    const defs = kit.svg("defs", {}, root);
    const clipId = `ladder-clip-${josephson ? "j" : "h"}`;
    kit.svg("rect", { x: 60, y: 30, width: 540, height: 410 }, kit.svg("clipPath", { id: clipId }, defs));

    // Axes.
    const axes = kit.svg("g", { class: "rf-muted" }, root);
    kit.svg("path", { d: `M60 437 H604 ${kit.head(606, 437, 0, 8)} M60 437 V36 ${kit.head(60, 34, -Math.PI / 2, 8)}`, class: "rf-stroke", "stroke-width": 1.5 }, axes);
    kit.text(axes, 72, 40, say("energy"), { class: "rf-label rf-small" });
    if (josephson) {
      for (const [phi, label] of [[-Math.PI, "−π"], [0, "0"], [Math.PI, "π"]]) {
        kit.line(axes, x(phi), 437, x(phi), 444, { "stroke-width": 1.5 });
        kit.text(axes, x(phi), 466, label, { class: "rf-label rf-small", "text-anchor": "middle" });
      }
    }
    kit.text(axes, 618, 444, say(josephson ? "phase" : "flux"), { class: "rf-label" });

    // Harmonic levels for comparison once the well has morphed.
    const ghosts = kit.svg("g", { class: "rf-muted", opacity: 0 }, root);
    const ghostLines = LEVELS.map(() => kit.line(ghosts, 0, 0, 0, 0, { "stroke-width": 1.5, "stroke-dasharray": "4 6" }));

    // The qubit subspace.
    const qubit = kit.svg("g", { class: "rf-accent", opacity: 0 }, root);
    const box = kit.svg("rect", { rx: 6, class: "rf-stroke", "stroke-width": 2.2 }, qubit);
    const boxLabel = kit.text(qubit, 0, 0, say("qubit"), { class: "rf-label rf-strong" });

    const well = kit.svg("path", { class: "rf-stroke askr-hl-2", "stroke-width": 2.8, "clip-path": `url(#${clipId})` }, root);
    const wellLabel = kit.text(root, 0, 0, "", { class: "rf-label askr-hl-2" });

    const levels = LEVELS.map((n) => ({
      line: kit.line(root, 0, 0, 0, 0, { class: "rf-stroke rf-text", "stroke-width": 2.2 }),
      label: kit.text(root, 0, 0, `|${n}⟩`, { class: "rf-label rf-text", "text-anchor": "end" })
    }));

    // Zero-point energy: from the bottom of the well to the lowest level.
    const zero = kit.svg("g", { class: "rf-text", opacity: 0 }, root);
    const zeroArrow = kit.svg("path", { class: "rf-stroke", "stroke-width": 1.8 }, zero);
    kit.svg("circle", { cx: x(0), cy: y(0), r: 4, class: "rf-fill" }, zero);
    kit.text(zero, x(0) + 112, y(HARMONIC[0] / 2) + 9, say("zeroPoint"), { class: "rf-label" });

    const arrows = [0, 1, 2, 3].map((k) => ({
      path: kit.svg("path", { class: "rf-stroke", "stroke-width": 2.4 }, root),
      label: kit.text(root, ARROW_X[k] + 12, 0, "", { class: "rf-label" })
    }));

    // Anharmonicity: the ω₀₁ step put on level 1 overshoots level 2 by |α|.
    const alpha = kit.svg("g", { opacity: 0 }, root);
    const overshoot = kit.line(alpha, 0, 0, 0, 0, { class: "rf-stroke rf-accent", "stroke-width": 2, "stroke-dasharray": "4 4" });
    const inset = { left: 596, right: 756, top: 34, bottom: 172 };
    kit.svg("rect", { x: inset.left, y: inset.top, width: inset.right - inset.left, height: inset.bottom - inset.top, rx: 4, class: "rf-fill rf-bg" }, alpha);
    kit.svg("rect", { x: inset.left, y: inset.top, width: inset.right - inset.left, height: inset.bottom - inset.top, rx: 4, class: "rf-stroke rf-line", "stroke-width": 1.5 }, alpha);
    kit.text(alpha, inset.left + 10, inset.top + 24, say("zoom"), { class: "rf-label rf-small rf-muted" });
    const ghostY = inset.top + 62;
    const gap = (TRANSMON[1] - TRANSMON[0] - (TRANSMON[2] - TRANSMON[1])) * 3.6 * ZOOM;
    kit.line(alpha, inset.left + 8, ghostY, inset.right - 8, ghostY, { class: "rf-stroke rf-accent", "stroke-width": 2, "stroke-dasharray": "4 4" });
    kit.line(alpha, inset.left + 8, ghostY + gap, inset.right - 8, ghostY + gap, { class: "rf-stroke rf-text", "stroke-width": 2.2 });
    kit.text(alpha, inset.right - 8, ghostY - 8, "|1⟩ + ħ*ω*_{01}", { class: "rf-label rf-small rf-accent", "text-anchor": "end" });
    kit.text(alpha, inset.right - 8, ghostY + gap + 24, "|2⟩", { class: "rf-label rf-small rf-text", "text-anchor": "end" });
    const alphaArrow = kit.svg("g", { class: "askr-hl-3" }, alpha);
    kit.svg("path", { d: `M${inset.left + 30} ${ghostY + 3} V${ghostY + gap - 3} ${kit.head(inset.left + 30, ghostY + gap - 2, Math.PI / 2, 8)}`, class: "rf-stroke", "stroke-width": 2 }, alphaArrow);
    kit.text(alphaArrow, inset.left + 42, ghostY + gap / 2 + 7, "*α*", { class: "rf-label" });
    const leader = kit.line(alpha, 0, 0, 0, 0, { class: "rf-stroke rf-muted", "stroke-width": 1.2, "stroke-dasharray": "2 4" });

    const drive = kit.svg("g", { class: "askr-hl-2", opacity: 0 }, root);
    const wave = Array.from({ length: 57 }, (_, i) => [84 + i * 1.6, 384 + 8 * Math.sin(i / 3)]);
    kit.svg("path", { d: kit.polyline(wave), class: "rf-stroke", "stroke-width": 2.2 }, drive);
    const driveLabel = kit.text(drive, 84, 418, "", { class: "rf-label" });

    let step = 0;
    let now = 0;
    let morph = { from: 0, to: 0, start: 0 };
    let cascadeStart = 0;
    const morphTarget = (k) => (josephson && k >= 1 ? 1 : 0);

    const morphValue = () => {
      if (ctx.still) return morph.to;
      const length = kit.duration("--askr-motion-slow");
      if (length <= 0) return morph.to;
      return kit.lerp(morph.from, morph.to, kit.easeInOut((now - morph.start) / length));
    };

    // Which transitions the drive lights now.
    const lit = () => {
      const driving = josephson ? step === 0 : step === 2;
      if (josephson && step === 3) return [true, false, false, false];
      if (!driving) return [false, false, false, false];
      if (ctx.still || josephson) return [true, true, true, true];
      const phase = (now - cascadeStart) % CASCADE;
      return [0, 1, 2, 3].map((k) => phase >= 0.45 * k + 0.2 && phase < 2.9);
    };

    const render = () => {
      const s = morphValue();
      const points = [];
      for (let i = 0; i <= 160; i += 1) {
        const phi = -Math.PI + (2 * Math.PI * i) / 160;
        points.push([x(phi), Math.max(y(potential(phi, s)), -40)]);
      }
      kit.set(well, { d: kit.polyline(points) });
      const labelPhi = s < 0.5 ? 1.72 : 1.98;
      kit.write(wellLabel, josephson ? (s < 0.5 ? "*E*_J*φ*^2/2" : "−*E*_J cos *φ*") : "*Φ*^2/2*L*");
      kit.set(wellLabel, { x: x(labelPhi) + 14, y: Math.max(y(potential(labelPhi, s)), 60) + 6 });

      const energies = LEVELS.map((n) => levelEnergy(n, s));
      levels.forEach((level, n) => {
        const reach = turningPoint(energies[n], s);
        kit.set(level.line, { x1: x(-reach), x2: x(reach), y1: y(energies[n]), y2: y(energies[n]) });
        kit.set(level.label, { x: x(-reach) - 12, y: y(energies[n]) + 7 });
      });
      ghostLines.forEach((line, n) => {
        const reach = turningPoint(HARMONIC[n], 0);
        kit.set(line, { x1: x(-reach), x2: x(reach), y1: y(HARMONIC[n]), y2: y(HARMONIC[n]) });
      });
      kit.set(ghosts, { opacity: (0.8 * s).toFixed(2) });

      // Zero-point bracket (Equal steps, from step 1).
      kit.set(zeroArrow, {
        d: `M${x(0) + 6} ${y(0)} H${x(0) + 106} M${x(0) + 100} ${y(0) - 2} V${y(energies[0]) + 3} ${kit.head(x(0) + 100, y(energies[0]) + 2, -Math.PI / 2, 7)}`
      });
      kit.set(zero, { opacity: !josephson && step >= 1 ? 1 : 0 });

      const on = lit();
      const anharmonic = s > 0.5;
      arrows.forEach((arrow, k) => {
        const detuned = josephson && step === 3 && k === 1;
        const muted = josephson ? step === 3 && k > 0 : !on[k];
        kit.set(arrow.path, {
          d: arrowPath(ARROW_X[k], energies[k], energies[k + 1]),
          class: `rf-stroke ${muted ? "rf-muted" : "rf-accent"}`,
          opacity: muted ? (detuned ? 0.85 : 0.45) : 1,
          "stroke-dasharray": detuned ? "4 5" : null,
          "stroke-width": muted ? 1.8 : 2.6
        });
        kit.write(arrow.label, detuned ? say("offBy") : anharmonic ? `ħ*ω*_{${k}${k + 1}}` : "ħ*ω*_0");
        kit.set(arrow.label, {
          class: `rf-label ${detuned ? "askr-hl-3" : muted ? "rf-muted" : "rf-accent"}`,
          opacity: muted && !detuned ? 0.7 : 1,
          y: (y(energies[k]) + y(energies[k + 1])) / 2 + 7
        });
      });

      // α: the overshoot on the plot and its zoom.
      const reach2 = x(turningPoint(energies[2], s));
      const ghostEnergy = energies[1] + (energies[1] - energies[0]);
      kit.set(overshoot, { x1: reach2 - 40, x2: reach2 + 8, y1: y(ghostEnergy), y2: y(ghostEnergy) });
      kit.set(leader, { x1: reach2 + 10, y1: y(ghostEnergy) - 2, x2: inset.left + 4, y2: inset.bottom });
      kit.set(alpha, { opacity: josephson && step === 2 ? s.toFixed(2) : 0 });

      const top = y(energies[1]) - 16;
      const bottom = y(energies[0]) + 14;
      const half = turningPoint(energies[1], s);
      kit.set(box, { x: x(-half) - 14, y: top, width: x(half) - x(-half) + 28, height: bottom - top });
      kit.set(boxLabel, { x: x(half) + 24, y: (top + bottom) / 2 + 7 });
      kit.set(qubit, { opacity: josephson && step === 3 ? 1 : 0 });

      kit.write(driveLabel, say(josephson && step === 3 ? "driveQubit" : "drive"));
      kit.set(drive, { opacity: on.some(Boolean) || (josephson && step === 3) ? 1 : 0 });
      host.dataset.morph = s.toFixed(3);
    };

    const setStep = (next) => {
      const target = morphTarget(next);
      if (target !== morph.to) morph = { from: morphValue(), to: target, start: now };
      if (next !== step) cascadeStart = now;
      step = next;
      render();
    };

    render();
    return {
      start() {
        now = 0;
        cascadeStart = 0;
        morph = { from: morph.to, to: morph.to, start: 0 };
        ctx.frame((seconds) => {
          now = seconds;
          render();
        });
      },
      step: setStep,
      stop() {
        // The next visit replays from the harmonic well.
        now = 0;
        step = 0;
        morph = { from: 0, to: 0, start: 0 };
      },
      redraw: render,
      still: render
    };
  });
})();
