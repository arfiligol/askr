// Theory figures: "Back to Maxwell", "One conductor at 1 V", "Reading the
// matrix" and "Floating metal". They share the chip of maxwell-model.js: two
// pads on silicon between coplanar ground planes, over a grounded back side.
// Every field, charge and matrix entry is solved on the slide.
(() => {
  const kit = window.FigureKit;
  const model = window.MaxwellModel;
  const solver = window.FieldSolver;
  const mx = window.MaxwellKit;

  const LABELS = {
    maxwellAria: {
      en: "The chip in cross-section: vacuum above, silicon below, two pads and the ground conductors on the surface, a grounded back side, and open outer walls. Each step lights the region its condition belongs to; the last draws a loop around pad 1 for Gauss's law.",
      "zh-TW": "晶片的截面：上方真空、下方是矽，表面上兩塊 pad 與 ground，背面接地，外牆是開放邊界。每一步亮起它的條件所屬的區域；最後一步在 pad 1 周圍畫出 Gauss 定律的迴圈。"
    },
    oneAria: {
      en: "The chip with pad 1 at 1 volt, then pad 2 at 1 volt, all other conductors at 0 volts: the computed potential, field lines and the charge on each conductor. Each solve fills one column of the two-by-two capacitance matrix.",
      "zh-TW": "晶片上先讓 pad 1 接 1 V，再讓 pad 2 接 1 V，其他導體接 0 V：算出的電位、電力線與每塊導體的電荷。每次求解填滿 2×2 電容矩陣的一行。"
    },
    readAria: {
      en: "The two-by-two capacitance matrix of the chip beside its circuit: two nodes, each with a capacitor to ground, and a capacitor between them. The off-diagonal entry with its sign flipped is the capacitor between the nodes; each row sum is a capacitor to ground.",
      "zh-TW": "晶片的 2×2 電容矩陣與它代表的電路：兩個節點各有一顆對地電容，兩節點之間一顆電容。非對角元素取負號是兩節點之間的電容，每列的和是對地電容。"
    },
    floatAria: {
      en: "The chip with a floating island between the pads. With pad 1 at 1 volt the island settles at about 0.4 volts and passes field on to pad 2. The three-by-three matrix reduces to a two-by-two one for the pads; deleting the island's row and column instead gives a different, grounded circuit.",
      "zh-TW": "兩塊 pad 之間有一塊浮接的島。pad 1 接 1 V 時，島停在約 0.4 V，把場轉給 pad 2。3×3 矩陣消去成兩塊 pad 的 2×2 矩陣；直接刪掉島的行與列，得到的是另一個把島接地的電路。"
    },
    vacuum: { en: "vacuum, *ε*_0", "zh-TW": "真空，*ε*_0" },
    silicon: { en: "silicon, *ε*_{*r*}*ε*_0", "zh-TW": "矽，*ε*_{*r*}*ε*_0" },
    open: { en: "open wall: *ε* ∂*φ*/∂*n* = 0", "zh-TW": "開放外牆：*ε* ∂*φ*/∂*n* = 0" },
    ground: { en: "ground · 0 V", "zh-TW": "ground · 0 V" },
    backside: { en: "grounded back side", "zh-TW": "背面接地" },
    gauss: { en: "*Q*_1 from the flux through the loop", "zh-TW": "*Q*_1 由穿過迴圈的通量得到" },
    pad1: { en: "pad 1", "zh-TW": "pad 1" },
    pad2: { en: "pad 2", "zh-TW": "pad 2" },
    island: { en: "island", "zh-TW": "島" },
    perVolt: { en: "charge per mm, per volt applied", "zh-TW": "每 mm、每伏特的電荷" },
    matrixTitle: { en: "**C**_{Maxwell} (fF/mm)", "zh-TW": "**C**_{Maxwell}（fF/mm）" },
    solve: { en: "solve", "zh-TW": "求解" },
    atOneVolt: { en: "at 1 V", "zh-TW": "接 1 V" },
    sum: { en: "Σ *Q* = 0", "zh-TW": "Σ *Q* = 0" },
    node1: { en: "node 1", "zh-TW": "節點 1" },
    node2: { en: "node 2", "zh-TW": "節點 2" },
    rowSum: { en: "row sum", "zh-TW": "列和" },
    flip: { en: "flip the sign", "zh-TW": "取負號" },
    full: { en: "three conductors (fF/mm)", "zh-TW": "三塊導體（fF/mm）" },
    kron: { en: "Kron: *Q*_{island} = 0", "zh-TW": "Kron：*Q*_{島} = 0" },
    reduced: { en: "**C**_{eff}, island floating", "zh-TW": "**C**_{eff}，島浮接" },
    deleted: { en: "row and column deleted = island grounded", "zh-TW": "刪掉行與列 = 島接地" },
    floatsAt: { en: "floats at", "zh-TW": "浮在" },
    coupling: { en: "*C*_{12}", "zh-TW": "*C*_{12}" }
  };
  const say = (ctx, key) => kit.say(ctx, LABELS[key]);
  const fmt = (c) => mx.number(model.fF(c), 3);
  const signed = (c) => `${c > 0 ? "+" : "−"}${mx.number(Math.abs(model.fF(c)), 3)}`;

  // The chip's window: both pads, the ground planes' inner edges, the back side.
  const CHIP_WINDOW = { x0: -340, x1: 340, y0: -306, y1: 124 };
  const chipLines = (conductor, count = 26) => ({
    conductor, count, margin: 2,
    step: (x, y) => 1 + 0.03 * Math.hypot(x, y),
    bounds: { x0: -420, x1: 420, y0: -310, y1: 260 }
  });
  // Conductors of the chip, each with its role for one solve.
  const drawChip = (view, parent, geometry, driven, { floating = -1 } = {}) => {
    geometry.conductors.forEach((c, index) => {
      const role = index === 0 ? "ground" : index === driven ? "driven" : index === floating ? "floating" : "zero";
      for (const rect of c.rects) mx.conductor(view, parent, rect, role);
    });
  };

  // A matrix of numbers in brackets. cells[i][j] is a text node; returns them.
  const matrixGrid = (parent, { x, y, size, cell = 92, row = 40, heads = null }) => {
    const group = kit.svg("g", {}, parent);
    const height = row * size;
    kit.svg("path", { d: `M${x + 8} ${y - 6} h-8 v${height + 4} h8 M${x + cell * size + 8} ${y - 6} h8 v${height + 4} h-8`, class: "rf-stroke rf-text", "stroke-width": 2 }, group);
    const cells = Array.from({ length: size }, (_, i) => Array.from({ length: size }, (_, j) =>
      kit.text(group, x + 12 + cell * (j + 0.5), y + row * i + row * 0.62, "", { class: "rf-label rf-plain", "text-anchor": "middle" })));
    if (heads) {
      heads.forEach((head, j) => kit.text(group, x + 12 + cell * (j + 0.5), y - 18, head, { class: "rf-label rf-small rf-muted", "text-anchor": "middle" }));
      heads.forEach((head, i) => kit.text(group, x - 12, y + row * i + row * 0.62, head, { class: "rf-label rf-small rf-muted", "text-anchor": "end" }));
    }
    return { group, cells };
  };

  // ---- Back to Maxwell ----
  window.AskrMotion.define("mx-maxwell", (host, ctx) => {
    const result = model.chip(false);
    const fig = mx.figure(host, 560, 420, say(ctx, "maxwellAria"));
    const view = mx.fieldView(fig, { left: 0, top: 10, width: 560 }, { x0: -700, x1: 700, y0: -300, y1: 700 });
    const regions = kit.svg("g", {}, view.plot);
    const layer = kit.svg("g", {}, view.plot);
    const labels = kit.svg("g", {}, fig.root);
    const silicon = kit.svg("g", { class: "askr-hl-3" }, regions);
    const siliconFill = kit.svg("rect", { x: 0, y: view.py(0), width: view.box.width, height: view.py(-300) - view.py(0), class: "rf-fill" }, silicon);
    const solution = result.solutions[0];
    mx.fieldLinePaths(view, layer, mx.linesOf(result.problem, solution, chipLines(1, 18)), { opacity: 0.35, arrows: false });
    drawChip(view, layer, result.geometry, 1);
    // The open walls: sides and top of the box.
    const walls = kit.svg("path", {
      d: `M1 ${view.py(-300)} V1 H${view.box.width - 1} V${view.py(-300)}`, class: "rf-stroke rf-text", "stroke-width": 2, "stroke-dasharray": "7 6"
    }, layer);
    const pad1 = model.CHIP.pad1;
    const loop = kit.svg("rect", {
      x: view.px(pad1.x0 - 30), y: view.py(30), width: view.px(pad1.x1 + 30) - view.px(pad1.x0 - 30), height: view.py(-30) - view.py(30),
      rx: 8, class: "rf-stroke askr-hl-1", "stroke-width": 2.2, "stroke-dasharray": "5 4"
    }, layer);
    kit.text(labels, 14, view.box.top + 30, say(ctx, "vacuum"), { class: "rf-label rf-small" });
    const siliconLabel = kit.text(labels, 14, view.oy(-300) - 14, say(ctx, "silicon"), { class: "rf-label rf-small askr-hl-3" });
    const wallLabel = kit.text(labels, view.box.width / 2, view.box.top + 26, say(ctx, "open"), { class: "rf-label rf-small", "text-anchor": "middle" });
    const onLabels = kit.svg("g", {}, labels);
    const { pad2 } = model.CHIP;
    kit.text(onLabels, view.ox((pad1.x0 + pad1.x1) / 2), view.oy(0) - 22, `${say(ctx, "pad1")} · 1 V`, { class: "rf-label rf-small askr-hl-1", "text-anchor": "middle" });
    kit.text(onLabels, view.ox((pad2.x0 + pad2.x1) / 2) + 14, view.oy(0) - 22, `${say(ctx, "pad2")} · 0 V`, { class: "rf-label rf-small rf-text", "text-anchor": "middle" });
    kit.text(onLabels, view.ox(690), view.oy(0) - 12, say(ctx, "ground"), { class: "rf-label rf-small rf-muted", "text-anchor": "end" });
    kit.text(onLabels, view.ox(0), view.oy(-300) - 12, say(ctx, "backside"), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    const gaussLabel = kit.text(labels, view.ox(pad1.x0 - 30), view.oy(0) - 58, say(ctx, "gauss"), { class: "rf-label rf-small askr-hl-1" });

    const render = (step) => {
      mx.paintPotential(view, result.problem, solution.phi, ctx, { strength: 0.32 });
      kit.set(siliconFill, { opacity: step === 0 ? 0.2 : 0.08 });
      kit.set(siliconLabel, { opacity: step === 0 ? 1 : 0.6 });
      kit.set(onLabels, { opacity: step >= 1 ? 1 : 0 });
      kit.set(walls, { opacity: step >= 2 ? (step === 2 ? 1 : 0.5) : 0, "stroke-width": step === 2 ? 3 : 2 });
      kit.set(wallLabel, { opacity: step >= 2 ? (step === 2 ? 1 : 0.5) : 0 });
      kit.set(loop, { opacity: step >= 3 ? 1 : 0 });
      kit.set(gaussLabel, { opacity: step >= 3 ? 1 : 0 });
    };
    let current = 0;
    return {
      step(next) {
        current = next;
        render(current);
      },
      still: () => render(current),
      redraw: () => render(current)
    };
  });

  // ---- One conductor at 1 V ----
  const FILL = 0.8; // seconds for a column's numbers to appear
  window.AskrMotion.define("mx-one-conductor", (host, ctx) => {
    const result = model.chip(false);
    const fig = mx.figure(host, 1184, 440, say(ctx, "oneAria"));
    const view = mx.fieldView(fig, { left: 0, top: 10, width: 680 }, CHIP_WINDOW);
    const band = kit.svg("g", {}, view.plot);
    mx.substrate(view, band, { y0: -300, opacity: 0.08 });
    const layer = kit.svg("g", {}, view.plot);
    const labels = kit.svg("g", {}, fig.root);
    const MX = 820;
    const MY = 120;
    kit.text(fig.root, MX - 40, 44, say(ctx, "matrixTitle"), { class: "rf-label rf-strong" });
    kit.text(fig.root, MX - 40, 72, say(ctx, "perVolt"), { class: "rf-label rf-small rf-muted" });
    const grid = matrixGrid(fig.root, { x: MX, y: MY, size: 2, cell: 120, row: 50, heads: [say(ctx, "pad1"), say(ctx, "pad2")] });
    const columns = [0, 1].map((n) => {
      const group = kit.svg("g", {}, fig.root);
      kit.text(group, MX + 12 + 120 * (n + 0.5), MY + 140, `${say(ctx, "solve")} ${n + 1}`, { class: "rf-label rf-small askr-hl-1", "text-anchor": "middle" });
      kit.text(group, MX + 12 + 120 * (n + 0.5), MY + 164, `${say(ctx, n ? "pad2" : "pad1")} ${say(ctx, "atOneVolt")}`, { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
      return group;
    });
    const sum = kit.text(fig.root, MX - 40, MY + 220, "", { class: "rf-label rf-small rf-muted" });

    let drawn = -1;
    const showField = (driven) => {
      if (drawn === driven) return;
      drawn = driven;
      layer.replaceChildren();
      labels.replaceChildren();
      if (driven === 0) {
        const g = view.canvas.getContext("2d");
        g.fillStyle = mx.css(mx.tone(ctx, "bg"));
        g.fillRect(0, 0, view.canvas.width, view.canvas.height);
        drawChip(view, layer, result.geometry, -1);
      } else {
        const solution = result.solutions[driven - 1];
        mx.paintPotential(view, result.problem, solution.phi, ctx);
        mx.fieldLinePaths(view, layer, mx.linesOf(result.problem, solution, chipLines(driven)));
        drawChip(view, layer, result.geometry, driven);
      }
      const { pad1, pad2 } = model.CHIP;
      kit.text(labels, view.ox((pad1.x0 + pad1.x1) / 2), view.oy(0) - 18, say(ctx, "pad1"), { class: `rf-label rf-small ${driven === 1 ? "askr-hl-1" : "rf-text"}`, "text-anchor": "middle" });
      kit.text(labels, view.ox((pad2.x0 + pad2.x1) / 2), view.oy(0) - 18, say(ctx, "pad2"), { class: `rf-label rf-small ${driven === 2 ? "askr-hl-1" : "rf-text"}`, "text-anchor": "middle" });
      kit.text(labels, view.ox(300), view.oy(0) - 18, say(ctx, "ground"), { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });
    };
    // The charges of a solve, written beside each conductor.
    const charges = kit.svg("g", {}, fig.root);
    const showCharges = (driven, u) => {
      charges.replaceChildren();
      if (!driven) return;
      kit.set(charges, { opacity: u.toFixed(3) });
      const q = solver.charges(result.problem, result.solutions[driven - 1].phi);
      const { pad1, pad2 } = model.CHIP;
      const at = [[300, -36], [(pad1.x0 + pad1.x1) / 2, -36], [(pad2.x0 + pad2.x1) / 2, -36]];
      q.forEach((value, index) => {
        const [x, y] = at[index];
        kit.text(charges, view.ox(x), view.oy(y) + 8, `${signed(value)} fC/mm`, {
          class: `rf-label rf-small rf-strong ${index === driven ? "askr-hl-1" : index === 0 ? "rf-muted" : "rf-text"}`, "text-anchor": "middle"
        });
      });
    };
    const render = (step, seconds) => {
      showField(step);
      const u = Number.isFinite(seconds) ? kit.easeOut(seconds / FILL) : 1;
      showCharges(step, step ? u : 0);
      for (let n = 0; n < 2; n += 1) {
        const shown = step > n + 1 ? 1 : step === n + 1 ? u : 0;
        kit.set(columns[n], { opacity: shown.toFixed(3) });
        for (let m = 0; m < 2; m += 1) {
          const cell = grid.cells[m][n];
          kit.write(cell, shown > 0 ? fmt(result.matrix[m][n]) : "?");
          kit.set(cell, { opacity: shown > 0 ? shown.toFixed(3) : 0.5, class: `rf-label rf-plain ${m === n ? "rf-text" : "rf-accent"} ${shown > 0 ? "rf-strong" : "rf-muted"}` });
        }
      }
      kit.write(sum, step ? `${say(ctx, "sum")}: ${solver.charges(result.problem, result.solutions[step - 1].phi).map((q) => signed(q)).join(" ")} = 0` : "");
    };
    return kit.timed(ctx, render);
  });

  // ---- Reading the matrix ----
  window.AskrMotion.define("mx-reading-matrix", (host, ctx) => {
    const result = model.chip(false);
    const [[c11, c12], [c21, c22]] = result.matrix;
    const root = kit.canvas(host, 700, 420, say(ctx, "readAria"));
    const MX = 70;
    const MY = 96;
    kit.text(root, 20, 40, say(ctx, "matrixTitle"), { class: "rf-label rf-strong" });
    const grid = matrixGrid(root, { x: MX, y: MY, size: 2, cell: 100, row: 52, heads: ["1", "2"] });
    grid.cells.forEach((row, m) => row.forEach((cell, n) => kit.write(cell, fmt(result.matrix[m][n]))));
    // Row sums under the matrix, for step 2.
    const sums = kit.svg("g", { class: "askr-hl-2", "data-askr-from": 2 }, root);
    [c11 + c12, c21 + c22].forEach((value, m) => {
      kit.text(sums, MX + 230, MY + 52 * m + 32, `→ ${fmt(value)}`, { class: "rf-label rf-plain rf-strong" });
    });
    kit.text(sums, MX + 230, MY - 18, say(ctx, "rowSum"), { class: "rf-label rf-small" });
    const flip = kit.svg("g", { class: "rf-accent", "data-askr-from": 1 }, root);
    kit.text(flip, MX + 112, MY + 150, `${say(ctx, "flip")}: ${fmt(-c12)}`, { class: "rf-label rf-small rf-strong", "text-anchor": "middle" });
    // Off-diagonal cells take the accent from step 1 on.
    const offs = [grid.cells[0][1], grid.cells[1][0]];

    // The circuit.
    const circuit = kit.svg("g", {}, root);
    const N1 = [420, 120];
    const N2 = [600, 120];
    const MID = (N1[0] + N2[0]) / 2;
    const GY = 330;
    const cap = (parent, x1, y1, x2, y2, className) => {
      // A capacitor symbol on the segment, plates across it at the middle.
      const group = kit.svg("g", { class: className }, parent);
      const mx0 = (x1 + x2) / 2;
      const my0 = (y1 + y2) / 2;
      const along = [x2 - x1, y2 - y1];
      const length = Math.hypot(...along);
      const [ux, uy] = [along[0] / length, along[1] / length];
      const [nx, ny] = [-uy, ux];
      const gap = 7;
      kit.line(group, x1, y1, mx0 - ux * gap, my0 - uy * gap, { class: "rf-stroke rf-text", "stroke-width": 2 });
      kit.line(group, mx0 + ux * gap, my0 + uy * gap, x2, y2, { class: "rf-stroke rf-text", "stroke-width": 2 });
      for (const s of [-1, 1]) {
        kit.line(group, mx0 + s * ux * gap - nx * 20, my0 + s * uy * gap - ny * 20, mx0 + s * ux * gap + nx * 20, my0 + s * uy * gap + ny * 20, { class: "rf-stroke", "stroke-width": 3.2 });
      }
      return group;
    };
    const c12Group = cap(circuit, N1[0], N1[1], N2[0], N2[1], "rf-text");
    const c1Group = cap(circuit, N1[0], N1[1], N1[0], GY, "rf-text");
    const c2Group = cap(circuit, N2[0], N2[1], N2[0], GY, "rf-text");
    kit.line(circuit, N1[0] - 40, GY, N2[0] + 40, GY, { class: "rf-stroke rf-muted", "stroke-width": 2.4 });
    for (let k = 0; k < 3; k += 1) kit.line(circuit, MID - 24 + 8 * k, GY + 10 + 8 * k, MID + 24 - 8 * k, GY + 10 + 8 * k, { class: "rf-stroke rf-muted", "stroke-width": 2 });
    for (const [x, y] of [N1, N2]) kit.svg("circle", { cx: x, cy: y, r: 6, class: "rf-fill rf-text" }, circuit);
    kit.text(circuit, N1[0], N1[1] - 20, say(ctx, "node1"), { class: "rf-label rf-small", "text-anchor": "middle" });
    kit.text(circuit, N2[0], N2[1] - 20, say(ctx, "node2"), { class: "rf-label rf-small", "text-anchor": "middle" });
    kit.text(circuit, MID, N1[1] - 34, `*C*_{12} = ${fmt(-c12)}`, { class: "rf-label rf-small rf-accent rf-strong", "text-anchor": "middle", "data-askr-from": 1 });
    kit.text(circuit, N1[0] - 28, (N1[1] + GY) / 2 + 6, `*C*_1 = ${fmt(c11 + c12)}`, { class: "rf-label rf-small askr-hl-2 rf-strong", "text-anchor": "end", "data-askr-from": 2 });
    kit.text(circuit, N2[0] + 28, (N2[1] + GY) / 2 + 6, `*C*_2 = ${fmt(c21 + c22)}`, { class: "rf-label rf-small askr-hl-2 rf-strong", "data-askr-from": 2 });
    kit.text(circuit, MID, GY + 58, "fF/mm", { class: "rf-label rf-small rf-muted", "text-anchor": "middle" });

    const render = (step) => {
      for (const cell of offs) kit.set(cell, { class: `rf-label rf-plain ${step >= 1 ? "rf-accent rf-strong" : "rf-text"}` });
      for (const cell of [grid.cells[0][0], grid.cells[1][1]]) {
        kit.set(cell, { class: `rf-label rf-plain ${step >= 2 ? "askr-hl-2 rf-strong" : "rf-text"}` });
      }
      kit.set(c12Group, { class: step >= 1 ? "rf-accent" : "rf-text" });
      kit.set(c1Group, { class: step >= 2 ? "askr-hl-2" : "rf-text" });
      kit.set(c2Group, { class: step >= 2 ? "askr-hl-2" : "rf-text" });
    };
    let current = 0;
    return {
      step(next) {
        current = next;
        render(current);
      },
      still: () => render(current),
      redraw: () => render(current)
    };
  });

  // ---- Floating metal ----
  window.AskrMotion.define("mx-floating", (host, ctx) => {
    const { full, reduced, deleted, islandVoltage, phi } = model.floating();
    const fig = mx.figure(host, 1184, 430, say(ctx, "floatAria"));
    const view = mx.fieldView(fig, { left: 0, top: 10, width: 560 }, { x0: -300, x1: 300, y0: -200, y1: 130 });
    const band = kit.svg("g", {}, view.plot);
    mx.substrate(view, band, { y0: -300, opacity: 0.08 });
    const layer = kit.svg("g", {}, view.plot);
    const labels = kit.svg("g", {}, fig.root);
    const floatingSolution = { phi };
    const lines = [
      ...mx.linesOf(full.problem, floatingSolution, chipLines(1, 24)),
      ...mx.linesOf(full.problem, floatingSolution, { ...chipLines(3, 8), count: 8 })
    ];
    const { pad1, pad2, island } = model.CHIP;

    const draw = () => {
      mx.paintPotential(view, full.problem, phi, ctx);
      layer.replaceChildren();
      labels.replaceChildren();
      mx.fieldLinePaths(view, layer, lines);
      drawChip(view, layer, full.geometry, 1, { floating: 3 });
      kit.text(labels, view.ox((pad1.x0 + pad1.x1) / 2), view.oy(0) - 18, `${say(ctx, "pad1")} · 1 V`, { class: "rf-label rf-small askr-hl-1", "text-anchor": "middle" });
      kit.text(labels, view.ox((pad2.x0 + pad2.x1) / 2), view.oy(0) - 18, `${say(ctx, "pad2")} · 0 V`, { class: "rf-label rf-small rf-text", "text-anchor": "middle" });
      kit.text(labels, view.ox((island.x0 + island.x1) / 2), view.oy(0) + 34, `${say(ctx, "island")} ${say(ctx, "floatsAt")} ${islandVoltage.toFixed(2)} V`, { class: "rf-label rf-small askr-hl-1", "text-anchor": "middle" });
    };
    draw();

    const MX = 690;
    kit.text(fig.root, MX - 40, 34, say(ctx, "full"), { class: "rf-label rf-small rf-strong" });
    const heads3 = [say(ctx, "pad1"), say(ctx, "pad2"), say(ctx, "island")];
    const big = matrixGrid(fig.root, { x: MX + 30, y: 70, size: 3, cell: 86, row: 36, heads: heads3 });
    big.cells.forEach((row, m) => row.forEach((cell, n) => {
      kit.write(cell, fmt(full.matrix[m][n]));
      kit.set(cell, { class: `rf-label rf-plain rf-small ${m === 2 || n === 2 ? "rf-muted" : "rf-text"}` });
    }));
    const step1 = kit.svg("g", { "data-askr-from": 1 }, fig.root);
    kit.text(step1, MX - 40, 222, `↓ ${say(ctx, "kron")}`, { class: "rf-label rf-small askr-hl-1" });
    kit.text(step1, MX - 40, 254, say(ctx, "reduced"), { class: "rf-label rf-small rf-strong" });
    const small = matrixGrid(step1, { x: MX + 30, y: 270, size: 2, cell: 86, row: 36 });
    small.cells.forEach((row, m) => row.forEach((cell, n) => {
      kit.write(cell, fmt(reduced[m][n]));
      kit.set(cell, { class: `rf-label rf-plain rf-small ${m === n ? "rf-text" : "rf-accent rf-strong"}` });
    }));
    kit.text(step1, MX + 230, 300, `${say(ctx, "coupling")} = ${fmt(-reduced[0][1])}`, { class: "rf-label rf-small rf-accent rf-strong" });
    const step2 = kit.svg("g", { "data-askr-from": 2 }, fig.root);
    kit.text(step2, MX - 40, 374, say(ctx, "deleted"), { class: "rf-label rf-small rf-muted" });
    kit.text(step2, MX - 40, 404, `${say(ctx, "coupling")} = ${fmt(-deleted[0][1])},  *C*_1 = ${fmt(deleted[0][0] + deleted[0][1])},  *C*_2 = ${fmt(deleted[1][0] + deleted[1][1])}`, { class: "rf-label rf-small rf-muted" });
    kit.text(step1, MX + 230, 330, `*C*_1 = ${fmt(reduced[0][0] + reduced[0][1])},  *C*_2 = ${fmt(reduced[1][0] + reduced[1][1])}`, { class: "rf-label rf-small askr-hl-2" });

    return { redraw: draw };
  });

  model.warm(() => model.chip(false), model.floating);
})();
