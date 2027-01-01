// The deck's geometries and the solves its figures read, on top of
// field-solver.js. Load it after field-solver.js; it defines
// window.MaxwellModel. check_solver.mjs loads it in Node with the same solver.
//
// Every geometry is a cross-section in micrometres, long in the third
// direction, so capacitances are per unit length: the solver returns them in
// units of ε₀, and fF() turns that into fF per mm of length. All dimensions
// are illustrative.
//
// Each result is computed once per page and kept: a still frame (print,
// reduced motion, presenter preview) draws from it at once, and a copy of a
// slide never solves again. warm() fills the slow ones in idle time.
(function (root) {
  "use strict";

  const solver = typeof module !== "undefined" && module.exports ? require("./field-solver.js") : root.FieldSolver;
  const memo = new Map();
  const once = (key, compute) => {
    if (!memo.has(key)) memo.set(key, compute());
    return memo.get(key);
  };
  const fF = (c) => c * solver.EPSILON_0_FF_PER_MM; // ε₀ units → fF/mm
  const SILICON = 11.7; // ε_r of silicon (SCQ Design KB · coplanar-waveguide, illustrative)

  // ---- Parallel plates: "The parallel plate" and "Fields leak at the edges" ----
  // Two thin plates of width w, a gap d apart, in an open box (zero normal
  // flux on its walls, Palace's ZeroCharge) ten times their size, meshed in
  // proportion, so the ratio C/(εA/d) depends only on w/d. The bottom plate
  // is the 0 V conductor, the top plate is at 1 V. This mesh puts C 1.5 to 4 %
  // above a fine adaptive solve (check_solver.mjs).
  const plateGeometry = (width, gap) => {
    const size = 10 * Math.max(width, gap);
    return {
      box: { x0: -size, x1: size, y0: -size, y1: size },
      boundary: "open",
      conductors: [
        { name: "bottom", rects: [{ x0: -width / 2, x1: width / 2, y0: -gap / 2, y1: -gap / 2 }] },
        { name: "top", rects: [{ x0: -width / 2, x1: width / 2, y0: gap / 2, y1: gap / 2 }] }
      ],
      permittivity: () => 1
    };
  };
  const plates = (width, gap) => once(`plates:${width}:${gap}`, () => {
    const geometry = plateGeometry(width, gap);
    const mesh = solver.meshFor(geometry, { hMin: Math.min(width, gap) / 16, hMax: Math.max(width, gap) / 2, growth: 0.3 });
    const problem = solver.problem(mesh, geometry);
    const solution = solver.solve(problem, [0, 1]);
    const capacitance = solver.charges(problem, solution.phi)[1];
    problem.matrix = null; // the figures need the mesh and the solution, not the matrix
    // εA/d per unit length, in units of ε₀: w/d.
    return { geometry, problem, solution, capacitance, estimate: width / gap, ratio: capacitance / (width / gap) };
  });

  // ---- Coplanar pads: "Why not Q = CV", "A dielectric pulls the field in", the cover ----
  // Two thin pads on the surface y = 0, 120 µm wide with a 20 µm gap. Pad 1
  // (left) is at 1 V; pad 2 (right) is the 0 V conductor. Below y = 0 the
  // substrate fills the lower half of an open box. The box is symmetric about
  // y = 0 and the mesh is its own mirror image, so with the substrate the
  // solver's C is exactly (ε_r + 1)/2 times its vacuum value, and the share of
  // the energy in the substrate is exactly ε_r/(ε_r + 1).
  const PAD = { width: 120, gap: 20, thickness: 0.2 };
  const PAD_BOX = { x0: -1400, x1: 1400, y0: -1100, y1: 1100 };
  const padGeometry = (epsR) => ({
    box: PAD_BOX,
    boundary: "open",
    conductors: [
      { name: "pad 2", rects: [{ x0: PAD.gap / 2, x1: PAD.gap / 2 + PAD.width, y0: 0, y1: 0 }] },
      { name: "pad 1", rects: [{ x0: -PAD.gap / 2 - PAD.width, x1: -PAD.gap / 2, y0: 0, y1: 0 }] }
    ],
    yInterfaces: [0],
    permittivity: (x, y) => (y < 0 ? epsR : 1)
  });
  const padMesh = (coarse) => once(`pad-mesh:${coarse}`, () =>
    solver.meshFor(padGeometry(1), coarse ? { hMin: 4, hMax: 140, growth: 0.32 } : { hMin: 2, hMax: 100, growth: 0.3 }));
  // One solve of the pads; `initial` warm-starts it from an earlier one.
  const solvePads = (epsR, { coarse = false, initial = null } = {}) => {
    const geometry = padGeometry(epsR);
    const problem = solver.problem(padMesh(coarse), geometry);
    const solution = solver.solve(problem, [0, 1], { initial });
    const capacitance = solver.charges(problem, solution.phi)[1];
    // The substrate is the region below the surface, at ε_r = 1 as at any other.
    const energy = solver.energy(problem, solution.phi, (x, y) => y < 0);
    const substrate = energy.inside / energy.total;
    return { geometry, problem, solution, capacitance, substrate };
  };
  // Vacuum and silicon are kept; a slider's other values are solved live.
  const pads = (epsR, options = {}) => once(`pads:${epsR}:${options.coarse ?? false}`, () => solvePads(epsR, options));
  // εA/d for the facing edges of two pads PAD.thickness thick: A = t × length.
  const padEstimate = PAD.thickness / PAD.gap;

  // ---- The chip: "Back to Maxwell" to "Floating metal" ----
  // Two pads of different widths on silicon, between two coplanar ground
  // planes, over a grounded back side 300 µm below. Ground (conductor 0) is
  // the planes and the back side; the other outer walls are open. With
  // `island`, a floating 50 µm island sits between the pads.
  const CHIP_BOX = { x0: -700, x1: 700, y0: -300, y1: 700 };
  const CHIP = {
    ground: [{ x0: -700, x1: -260, y0: 0, y1: 0 }, { x0: 260, x1: 700, y0: 0, y1: 0 }, { x0: -700, x1: 700, y0: -300, y1: -300 }],
    pad1: { x0: -220, x1: -60, y0: 0, y1: 0 },
    pad2: { x0: 60, x1: 180, y0: 0, y1: 0 },
    island: { x0: -25, x1: 25, y0: 0, y1: 0 }
  };
  const chipGeometry = (island) => ({
    box: CHIP_BOX,
    boundary: "open",
    conductors: [
      { name: "ground", rects: CHIP.ground },
      { name: "pad 1", rects: [CHIP.pad1] },
      { name: "pad 2", rects: [CHIP.pad2] },
      ...(island ? [{ name: "island", rects: [CHIP.island] }] : [])
    ],
    yInterfaces: [0],
    permittivity: (x, y) => (y < 0 ? SILICON : 1)
  });
  // One solve per conductor at 1 V; column n of the matrix holds its charges.
  const chip = (island = false) => once(`chip:${island}`, () => {
    const geometry = chipGeometry(island);
    const mesh = solver.meshFor(geometry, { hMin: 2.5, hMax: 60, growth: 0.3 });
    const problem = solver.problem(mesh, geometry);
    const { matrix, solutions } = solver.capacitanceMatrix(problem);
    const groundCharges = solutions.map((s) => solver.charges(problem, s.phi)[0]);
    return { geometry, problem, matrix, solutions, groundCharges };
  });
  // The island eliminated with its total charge zero (KB eq-floating), and
  // its potential when pad 1 is at 1 V: V_e = −C_ee⁻¹ C_ek V_k.
  const floating = () => once("floating", () => {
    const full = chip(true);
    const reduced = solver.kron(full.matrix, [0, 1]);
    const deleted = [0, 1].map((i) => [0, 1].map((j) => full.matrix[i][j]));
    const islandVoltage = -full.matrix[2][0] / full.matrix[2][2];
    // Superpose the two solves: pad 1 at 1 V plus the island at V_e.
    const phi = full.solutions[0].phi.map((v, i) => v + islandVoltage * full.solutions[2].phi[i]);
    return { full, reduced, deleted, islandVoltage, phi };
  });

  // ---- Finite elements: "Finite elements" and "Where the mesh must be fine" ----
  // The pads of "A dielectric pulls the field in", on silicon, in a smaller
  // open box so that the whole mesh fits on the slide. The starting mesh has
  // a node at every pad edge. Uniform refinement halves every edge; adaptive
  // refinement bisects only where the error indicator is large.
  const FEM_BOX = { x0: -300, x1: 300, y0: -200, y1: 200 };
  const femGeometry = () => ({
    ...padGeometry(SILICON),
    box: FEM_BOX
  });
  const FEM_START = { xs: [-300, -215, -130, -70, -10, 0, 10, 70, 130, 215, 300], ys: [-200, -100, 0, 100, 200] };
  const freeCount = (problem) => problem.fixed.reduce((sum, v) => sum + (v < 0 ? 1 : 0), 0);
  const startMesh = () => {
    const mesh = solver.gridMesh(FEM_START.xs, FEM_START.ys);
    return { x: mesh.x, y: mesh.y, tri: mesh.tri };
  };
  const femStep = (mesh, initial) => {
    const geometry = femGeometry();
    const problem = solver.problem(mesh, geometry);
    const solution = solver.solve(problem, [0, 1], { initial, tolerance: 1e-9 });
    return { mesh, problem, solution, capacitance: solver.charges(problem, solution.phi)[1], dof: freeCount(problem) };
  };
  const UNIFORM_LEVELS = 5;
  const uniform = () => once("uniform", () => {
    const levels = [femStep(startMesh(), null)];
    while (levels.length < UNIFORM_LEVELS) {
      const last = levels[levels.length - 1];
      const next = solver.refineUniform(last.mesh);
      levels.push(femStep(next.mesh, next.prolong(last.solution.phi)));
    }
    return levels;
  });
  const ADAPTIVE_DOF = 5000; // stop once the mesh has this many unknowns
  const adaptive = () => once("adaptive", () => {
    const rounds = [femStep(startMesh(), null)];
    for (;;) {
      const last = rounds[rounds.length - 1];
      last.eta = solver.indicators(last.problem, last.solution.phi);
      if (last.dof >= ADAPTIVE_DOF) break;
      const next = solver.refine(last.mesh, solver.mark(last.eta, 0.5));
      rounds.push(femStep(next.mesh, next.prolong(last.solution.phi)));
    }
    return rounds;
  });

  // Fill slow results in idle time, one job per tick, so that entering a
  // slide does not stall; a figure that needs a result first computes it
  // itself. Each figure file queues its own, in slide order.
  const queue = [];
  const warm = (...jobs) => {
    const running = queue.length > 0;
    queue.push(...jobs);
    if (running) return;
    const tick = () => {
      const job = queue.shift();
      if (!job) return;
      job();
      setTimeout(tick, 30);
    };
    setTimeout(tick, 200);
  };

  const api = {
    solver, fF, SILICON, PAD, PAD_BOX, CHIP, CHIP_BOX, FEM_BOX, UNIFORM_LEVELS, ADAPTIVE_DOF,
    plateGeometry, plates, padGeometry, pads, solvePads, padEstimate, chipGeometry, chip, floating, femGeometry, uniform, adaptive, warm
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MaxwellModel = api;
})(typeof window !== "undefined" ? window : globalThis);
