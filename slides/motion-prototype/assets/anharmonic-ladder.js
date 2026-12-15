// "Unequal steps": a harmonic well morphs into the Josephson cosine well.
//
// Energies are in units of E_C with an illustrative E_J/E_C = 25. The harmonic
// well E_J φ²/2 has levels ω_p(n + ½), ω_p = √(8 E_J E_C). The cosine well
// E_J(1 − cos φ) uses the transmon asymptotic levels
// ω_p(n + ½) − (E_C/12)(6n² + 6n + 3) (Koch et al. 2007), so α = −E_C.
(() => {
  const kit = window.AskrFigureKit;
  const EJ = 25;
  const OMEGA_P = Math.sqrt(8 * EJ);
  const LEVELS = [0, 1, 2, 3];
  const HARMONIC = LEVELS.map((n) => OMEGA_P * (n + 0.5));
  const TRANSMON = LEVELS.map((n) => OMEGA_P * (n + 0.5) - (6 * n * n + 6 * n + 3) / 12);
  const CASCADE = 3.6; // seconds per cascade cycle at step 1

  const X0 = 380;
  const PX_PER_RAD = 98.7;
  const Y0 = 440;
  const PX_PER_EC = 7.7;
  const x = (phi) => X0 + phi * PX_PER_RAD;
  const y = (energy) => Y0 - energy * PX_PER_EC;
  const ARROW_X = [410, 440, 520];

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
    return `M${ax} ${bottom.toFixed(1)} V${top.toFixed(1)} M${ax - 5} ${(top + 8).toFixed(1)} L${ax} ${top.toFixed(1)} L${ax + 5} ${(top + 8).toFixed(1)}`;
  };

  window.AskrMotion.define("anharmonic-ladder", (host, ctx) => {
    const root = kit.canvas(host, 740, 486,
      "Potential energy against phase with four levels. A harmonic parabola with equal steps morphs into a cosine well whose steps shrink; a drive at the lowest step then moves only level 0 to level 1.");
    const defs = kit.svg("defs", {}, root);
    const clip = kit.svg("clipPath", { id: "ladder-plot-clip" }, defs);
    kit.svg("rect", { x: 60, y: 14, width: 650, height: 436 }, clip);

    const axes = kit.svg("g", { class: "mf-muted" }, root);
    kit.svg("path", { d: `M60 ${Y0 + 5} H706 M60 ${Y0 + 5} V18 M55 26 L60 18 L65 26`, class: "mf-stroke", "stroke-width": 1.5 }, axes);
    for (const [phi, label] of [[-Math.PI, "−π"], [0, "0"], [Math.PI, "π"]]) {
      kit.svg("line", { x1: x(phi), y1: Y0 + 5, x2: x(phi), y2: Y0 + 11, class: "mf-stroke", "stroke-width": 1.5 }, axes);
      kit.text(axes, x(phi), Y0 + 33, label, { class: "mf-label mf-small", "text-anchor": "middle" });
    }
    kit.text(axes, 718, Y0 + 11, "*φ*", { class: "mf-label" });
    kit.text(axes, 72, 26, "energy", { class: "mf-label mf-small" });
    kit.text(root, 706, 30, "Illustrative, *E*_J/*E*_C = 25", { class: "mf-label mf-small mf-muted", "text-anchor": "end" });

    // The qubit subspace: a soft band inside the well and a bracket outside it.
    const wellClip = kit.svg("clipPath", { id: "ladder-well-clip" }, defs);
    const wellInside = kit.svg("path", {}, wellClip);
    const qubit = kit.svg("g", { class: "ladder-qubit", opacity: 0 }, root);
    const band = kit.svg("rect", { x: 60, width: 650, class: "mf-fill mf-surface", "clip-path": "url(#ladder-well-clip)" }, qubit);
    const bracket = kit.svg("path", { class: "mf-stroke mf-accent", "stroke-width": 2 }, qubit);
    const bracketLabel = kit.text(qubit, 0, 0, "qubit", { class: "mf-label mf-accent", "font-weight": 600 });

    const ghosts = kit.svg("g", { class: "mf-muted", opacity: 0 }, root);
    const ghostLines = LEVELS.map(() => kit.svg("line", { class: "mf-stroke", "stroke-width": 1.5, "stroke-dasharray": "4 6" }, ghosts));

    const well = kit.svg("path", { class: "mf-stroke mf-accent", "stroke-width": 2.5, "clip-path": "url(#ladder-plot-clip)" }, root);
    kit.text(root, 664, 150, "*U*(*φ*)", { class: "mf-label mf-accent" });

    const levels = LEVELS.map((n) => ({
      line: kit.svg("line", { class: "mf-stroke mf-text", "stroke-width": 2 }, root),
      label: kit.text(root, 0, 0, `|${n}⟩`, { class: "mf-label mf-text", "text-anchor": "end" })
    }));

    const arrows = [0, 1, 2].map((k) => {
      const path = kit.svg("path", { class: "mf-stroke askr-hl-1", "stroke-width": 2 }, root);
      const label = kit.text(root, ARROW_X[k] + 12, 0, "*ω*_r", { class: "mf-label askr-hl-1" });
      return { path, label };
    });

    const overshoot = kit.svg("g", { opacity: 0 }, root);
    const ghostArrow = kit.svg("path", { class: "mf-stroke askr-hl-1", "stroke-width": 1.5, "stroke-dasharray": "3 4" }, overshoot);
    const alphaMark = kit.svg("path", { class: "mf-stroke askr-hl-3", "stroke-width": 1.5 }, overshoot);
    const alphaLabel = kit.text(overshoot, 0, 0, "*α*", { class: "mf-label askr-hl-3" });

    const drive = kit.svg("g", { opacity: 0, class: "askr-hl-1" }, root);
    const wave = Array.from({ length: 49 }, (_, i) => `${i ? "L" : "M"}${(84 + i * 1.5).toFixed(1)} ${(352 + 7 * Math.sin(i / 3)).toFixed(1)}`).join(" ");
    kit.svg("path", { d: wave, class: "mf-stroke", "stroke-width": 2 }, drive);
    const driveLabel = kit.text(drive, 84, 388, "drive at *ω*_r", { class: "mf-label" });

    let step = 0;
    let now = 0;
    let morph = { from: 0, to: 0, start: 0 };
    let cascadeStart = 0;

    const morphValue = () => {
      if (ctx.still) return morph.to;
      const length = kit.duration("--askr-motion-slow");
      if (length <= 0) return morph.to;
      return kit.lerp(morph.from, morph.to, kit.easeInOut((now - morph.start) / length));
    };

    const litArrows = () => {
      if (step === 0 || step === 2) return [true, true, true];
      if (step === 3) return [true, false, false];
      if (ctx.still) return [true, true, true];
      const phase = (now - cascadeStart) % CASCADE;
      return [0, 1, 2].map((k) => phase >= 0.45 * k + 0.2 && phase < 2.9);
    };

    const render = () => {
      const s = morphValue();
      const points = [];
      for (let i = 0; i <= 160; i += 1) {
        const phi = -Math.PI + (2 * Math.PI * i) / 160;
        points.push(`${i ? "L" : "M"}${x(phi).toFixed(1)} ${Math.max(y(potential(phi, s)), -40).toFixed(1)}`);
      }
      kit.set(well, { d: points.join(" ") });
      kit.set(wellInside, { d: `${points.join(" ")} L${x(Math.PI)} -40 L${x(-Math.PI)} -40 Z` });

      const energies = LEVELS.map((n) => levelEnergy(n, s));
      levels.forEach((level, n) => {
        const reach = turningPoint(energies[n], s);
        kit.set(level.line, { x1: x(-reach).toFixed(1), x2: x(reach).toFixed(1), y1: y(energies[n]).toFixed(1), y2: y(energies[n]).toFixed(1) });
        kit.set(level.label, { x: (x(-reach) - 12).toFixed(1), y: (y(energies[n]) + 7).toFixed(1) });
      });
      ghostLines.forEach((line, n) => {
        const reach = turningPoint(HARMONIC[n], 0);
        kit.set(line, { x1: x(-reach).toFixed(1), x2: x(reach).toFixed(1), y1: y(HARMONIC[n]).toFixed(1), y2: y(HARMONIC[n]).toFixed(1) });
      });
      kit.set(ghosts, { opacity: (0.75 * s).toFixed(2) });

      const lit = litArrows();
      const anharmonic = step >= 2;
      const names = anharmonic ? ["*ω*_{01}", "*ω*_{12}", "*ω*_{23}"] : ["*ω*_r", "*ω*_r", "*ω*_r"];
      const colours = anharmonic ? ["askr-hl-1", "askr-hl-2", "mf-muted"] : ["askr-hl-1", "askr-hl-1", "askr-hl-1"];
      arrows.forEach((arrow, k) => {
        kit.set(arrow.path, {
          d: arrowPath(ARROW_X[k], energies[k], energies[k + 1]),
          "stroke-width": step === 1 && lit[k] ? 3 : 2,
          "stroke-dasharray": step === 3 && k === 1 ? "4 5" : null
        });
        const detuned = step === 3 && k === 1;
        kit.set(arrow.path, {
          class: `mf-stroke ${step === 3 && k > 0 ? "mf-muted" : colours[k]}`,
          opacity: step === 3 && k === 2 ? 0.3 : lit[k] ? 1 : 0.28
        });
        kit.write(arrow.label, detuned ? "detuned by *α*" : names[k]);
        kit.set(arrow.label, {
          class: `mf-label ${detuned ? "askr-hl-3" : step === 3 && k === 2 ? "mf-muted" : colours[k]}`,
          opacity: detuned || lit[k] || step === 1 ? 1 : step === 3 && k === 2 ? 0.3 : 0.28,
          y: ((y(energies[k]) + y(energies[k + 1])) / 2 + 7).toFixed(1)
        });
      });

      // α: the ω₀₁ step placed on level 1 overshoots level 2 by |α|.
      const tip = y(energies[1] + (energies[1] - energies[0]));
      const ax = ARROW_X[1] + 20;
      kit.set(ghostArrow, { d: `M${ax} ${(y(energies[1]) - 3).toFixed(1)} V${tip.toFixed(1)}` });
      kit.set(alphaMark, { d: `M${ax - 5} ${tip.toFixed(1)} H${ax + 12} M${ax + 12} ${tip.toFixed(1)} V${y(energies[2]).toFixed(1)}` });
      kit.set(alphaLabel, { x: ax + 18, y: ((tip + y(energies[2])) / 2 + 6).toFixed(1) });
      kit.set(overshoot, { opacity: step === 2 ? s.toFixed(2) : 0 });

      const top = y(energies[1]) - 14;
      const bottom = y(energies[0]) + 14;
      const side = x(turningPoint(energies[1], s)) + 26;
      kit.set(band, { y: top.toFixed(1), height: (bottom - top).toFixed(1) });
      kit.set(bracket, { d: `M${side - 8} ${top.toFixed(1)} H${side} V${bottom.toFixed(1)} H${side - 8}` });
      kit.set(bracketLabel, { x: side + 10, y: ((top + bottom) / 2 + 7).toFixed(1) });
      kit.set(qubit, { opacity: step === 3 ? 1 : 0 });

      kit.write(driveLabel, step === 3 ? "drive at *ω*_{01}" : "drive at *ω*_r");
      kit.set(drive, { opacity: step === 1 || step === 3 ? 1 : 0 });
      host.dataset.morph = s.toFixed(3);
    };

    const setStep = (next) => {
      if (next === step && morph.to === (next >= 2 ? 1 : 0)) return;
      const target = next >= 2 ? 1 : 0;
      if (target !== morph.to) morph = { from: morphValue(), to: target, start: now };
      if (next === 1 && step !== 1) cascadeStart = now;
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
