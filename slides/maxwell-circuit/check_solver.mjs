// Numerical checks of the deck's field solver, run by hand with Node:
//
//   node slides/maxwell-circuit/check_solver.mjs
//
// It loads the same assets/field-solver.js and assets/maxwell-model.js the
// slides run, prints one line per check, and exits non-zero if any check
// fails. Each check names the slide it backs. The record of a run goes in the
// pull request that changes the solver.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const solver = require("./assets/field-solver.js");
const model = require("./assets/maxwell-model.js");

let failed = 0;
const check = (name, ok, detail) => {
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${detail}`);
};
const fixed = (value, digits = 4) => value.toFixed(digits);

// Complete elliptic integral of the first kind K(k), by the arithmetic–geometric mean.
const ellipticK = (k) => {
  let a = 1;
  let b = Math.sqrt(1 - k * k);
  for (let i = 0; i < 40; i += 1) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
  return Math.PI / (2 * a);
};

// 1. Plates that span the whole width of an open box: the field is exactly
//    uniform and linear elements represent it exactly, so C = εA/d to
//    rounding. ("The parallel plate")
{
  const width = 300;
  const gap = 40;
  const geometry = {
    box: { x0: -width / 2, x1: width / 2, y0: -100, y1: 100 },
    boundary: "open",
    conductors: [
      { rects: [{ x0: -width / 2, x1: width / 2, y0: -gap / 2, y1: -gap / 2 }] },
      { rects: [{ x0: -width / 2, x1: width / 2, y0: gap / 2, y1: gap / 2 }] }
    ],
    permittivity: () => 1
  };
  const problem = solver.problem(solver.meshFor(geometry, { hMin: 5, hMax: 20 }), geometry);
  const c = solver.charges(problem, solver.solve(problem, [0, 1]).phi)[1];
  check("uniform field, plates wall to wall", Math.abs(c / (width / gap) - 1) < 1e-8, `C/(εA/d) = ${c / (width / gap)}`);
}

// A fine adaptive solve of the plates of model.plateGeometry: start from a
// grid through the plate edges and refine where the error is until 40 000
// nodes. Returns C/(εA/d).
const finePlates = (width, gap) => {
  const geometry = model.plateGeometry(width, gap);
  const size = geometry.box.x1;
  const lines = (values) => [...new Set(values)].sort((p, q) => p - q);
  let mesh = solver.gridMesh(lines([-size, -width / 2 - gap, -width / 2, 0, width / 2, width / 2 + gap, size]),
    lines([-size, -gap / 2 - width, -gap / 2, 0, gap / 2, gap / 2 + width, size]));
  mesh = { x: mesh.x, y: mesh.y, tri: mesh.tri };
  let initial = null;
  let c = 0;
  for (let round = 0; round < 80; round += 1) {
    const problem = solver.problem(mesh, geometry);
    const solution = solver.solve(problem, [0, 1], { initial, tolerance: 1e-10 });
    c = solver.charges(problem, solution.phi)[1];
    if (mesh.x.length > 40000) break;
    const next = solver.refine(mesh, solver.mark(solver.indicators(problem, solution.phi), 0.5));
    mesh = next.mesh;
    initial = next.prolong(solution.phi);
  }
  return c / (width / gap);
};

// 2. Finite plates in an open box ten times their size, solved finely: C/(εA/d)
//    falls toward 1 as the plates widen, and the excess times w/d grows only
//    like a logarithm (a fixed fringe at each edge). ("Fields leak at the edges")
{
  const gap = 20;
  const rows = [1, 2, 5, 10, 20, 50, 100].map((aspect) => {
    const ratio = finePlates(aspect * gap, gap);
    return { aspect, ratio, fringe: (ratio - 1) * aspect };
  });
  for (const row of rows) console.log(`      w/d = ${String(row.aspect).padStart(3)}  C/(εA/d) = ${fixed(row.ratio)}  (C/(εA/d) − 1)·w/d = ${fixed(row.fringe, 3)}`);
  const falling = rows.every((row, i) => i === 0 || row.ratio < rows[i - 1].ratio);
  const at = (aspect) => rows.find((row) => row.aspect === aspect).ratio - 1;
  // The excess must fall almost as 1/(w/d): more than five times for plates ten times wider.
  check("wide-plate limit C → εA/d", falling && at(100) < at(10) / 5 && at(100) < 0.03,
    `C/(εA/d) − 1 is ${fixed(at(1), 3)} at w/d = 1, ${fixed(at(10), 3)} at 10 and ${fixed(at(100), 4)} at 100`);
}

// 2b. How far the slides' plate meshes are from the fine solve of the same
//     plates: the price of meshes that solve in tens of milliseconds.
{
  const errors = [[600, 50], [600, 25], [160, 10], [160, 160], [160, 320]].map(([w, d]) => {
    const reference = finePlates(w, d);
    const error = model.plates(w, d).ratio / reference - 1;
    console.log(`      w/d = ${String(w / d).padStart(4)}  slide mesh ${fixed(model.plates(w, d).ratio)}  fine adaptive ${fixed(reference)}  (${fixed(100 * error, 2)} %)`);
    return error;
  });
  check("slide meshes against a fine solve", errors.every((e) => e > 0 && e < 0.05), `the slides' plate meshes are ${fixed(100 * Math.min(...errors), 1)} to ${fixed(100 * Math.max(...errors), 1)} % high`);
}

// 3. The deck's gap slider: the plates the slide uses, at its two answer gaps.
{
  const a = model.plates(600, 50);
  const b = model.plates(600, 25);
  check("halving the gap", b.capacitance / a.capacitance > 1.8 && b.capacitance / a.capacitance < 2, `C ×${fixed(b.capacitance / a.capacitance, 3)}, εA/d ×2 (w/d = 12 → 24, ratio ${fixed(a.ratio, 3)} → ${fixed(b.ratio, 3)})`);
}

// 4. Pads on a substrate that fills the lower half of a symmetric box: C grows
//    by exactly (ε_r + 1)/2 and the substrate holds ε_r/(ε_r + 1) of the
//    energy. ("A dielectric pulls the field in")
{
  const vacuum = model.pads(1);
  const silicon = model.pads(model.SILICON);
  const ratio = silicon.capacitance / vacuum.capacitance;
  const expected = (model.SILICON + 1) / 2;
  check("substrate factor (ε_r + 1)/2", Math.abs(ratio / expected - 1) < 1e-6, `C_Si/C_vac = ${fixed(ratio, 6)}, (ε_r + 1)/2 = ${expected}`);
  const share = model.SILICON / (model.SILICON + 1);
  check("energy share in the substrate", Math.abs(silicon.substrate - share) < 1e-6, `${fixed(silicon.substrate, 6)} against ε_r/(ε_r + 1) = ${fixed(share, 6)}`);
  // ε_r = 1 is the slider's first stop: the same symmetric field, half below.
  check("energy share below the surface in vacuum", Math.abs(vacuum.substrate - 0.5) < 1e-6, `${fixed(vacuum.substrate, 6)} against 1/2`);
  check("parallel-plate estimate of the pads", model.padEstimate < 0.01 * vacuum.capacitance, `εA/d = ${fixed(model.padEstimate, 3)} ε₀, vacuum solve ${fixed(vacuum.capacitance, 3)} ε₀, silicon ${fixed(silicon.capacitance, 3)} ε₀ (${fixed(model.fF(silicon.capacitance), 1)} fF/mm)`);
}

// 5. A CPW against the KB's conformal-mapping capacitance per unit length,
//    C' = 4ε₀ K(k₀)/K(k₀') with k₀ = w/(w + 2s) (SCQ Design KB ·
//    coplanar-waveguide), refined adaptively in a large open box.
{
  const w = 10;
  const s = 6;
  const geometry = {
    box: { x0: -2000, x1: 2000, y0: -2000, y1: 2000 },
    boundary: "open",
    conductors: [
      { rects: [{ x0: -2000, x1: -w / 2 - s, y0: 0, y1: 0 }, { x0: w / 2 + s, x1: 2000, y0: 0, y1: 0 }] },
      { rects: [{ x0: -w / 2, x1: w / 2, y0: 0, y1: 0 }] }
    ],
    yInterfaces: [0],
    permittivity: () => 1
  };
  const k0 = w / (w + 2 * s);
  const exact = (4 * ellipticK(k0)) / ellipticK(Math.sqrt(1 - k0 * k0));
  let mesh = solver.gridMesh([-2000, -500, -w / 2 - s, -w / 2, 0, w / 2, w / 2 + s, 500, 2000], [-2000, -500, 0, 500, 2000]);
  mesh = { x: mesh.x, y: mesh.y, tri: mesh.tri };
  let initial = null;
  let c = 0;
  for (let round = 0; round < 60; round += 1) {
    const problem = solver.problem(mesh, geometry);
    const solution = solver.solve(problem, [0, 1], { initial, tolerance: 1e-10 });
    c = solver.charges(problem, solution.phi)[1];
    if (mesh.x.length > 20000) break;
    const next = solver.refine(mesh, solver.mark(solver.indicators(problem, solution.phi), 0.5));
    mesh = next.mesh;
    initial = next.prolong(solution.phi);
  }
  check("CPW against the KB's closed form", Math.abs(c / exact - 1) < 0.005, `solver ${fixed(c, 4)} ε₀, 4K(k₀)/K(k₀') = ${fixed(exact, 4)} ε₀ (k₀ = ${fixed(k0, 3)}), ${mesh.x.length} nodes`);
}

// 6. The chip's Maxwell matrix: one solve per pad at 1 V. It is symmetric,
//    its diagonal is positive, its off-diagonals are negative, its row sums
//    are positive, and every solve's charges add up to zero (the open walls
//    take no flux). ("One conductor at 1 V", "Reading the matrix")
{
  const { matrix, solutions, problem } = model.chip(false);
  const [[c11, c12], [c21, c22]] = matrix;
  check("Maxwell matrix symmetric", Math.abs(c12 - c21) < 1e-6 * Math.abs(c12), `C₁₂ = ${fixed(c12, 6)}, C₂₁ = ${fixed(c21, 6)} ε₀`);
  check("signs and row sums", c11 > 0 && c22 > 0 && c12 < 0 && c11 + c12 > 0 && c21 + c22 > 0,
    `[[${fixed(model.fF(c11), 2)}, ${fixed(model.fF(c12), 2)}], [${fixed(model.fF(c21), 2)}, ${fixed(model.fF(c22), 2)}]] fF/mm; C₁ = ${fixed(model.fF(c11 + c12), 2)}, C₂ = ${fixed(model.fF(c21 + c22), 2)}, C₁₂ = ${fixed(model.fF(-c12), 2)} fF/mm`);
  const totals = solutions.map((s) => solver.charges(problem, s.phi).reduce((sum, q) => sum + q, 0));
  check("charge adds up to zero", totals.every((q) => Math.abs(q) < 1e-6), `Σ Q = ${totals.map((q) => q.toExponential(1)).join(", ")} ε₀·V`);
  const energy = solver.energy(problem, solutions[0].phi).total;
  check("energy and charge agree", Math.abs(2 * energy - c11) < 1e-6 * c11, `2W_E = ${fixed(2 * energy, 6)}, C₁₁ = ${fixed(c11, 6)} ε₀`);
}

// 7. The floating island: the Schur complement equals a solve in which the
//    island floats with zero total charge. ("Floating metal")
{
  const { full, reduced, deleted, islandVoltage, phi } = model.floating();
  const q = solver.charges(full.problem, phi);
  check("island floats with zero charge", Math.abs(q[3]) < 1e-6, `island at ${fixed(islandVoltage, 4)} V carries ${q[3].toExponential(1)} ε₀·V`);
  check("Kron reduction equals the floating solve", Math.abs(q[1] - reduced[0][0]) < 1e-6 && Math.abs(q[2] - reduced[1][0]) < 1e-6,
    `C_eff = [[${fixed(model.fF(reduced[0][0]), 2)}, ${fixed(model.fF(reduced[0][1]), 2)}], …] fF/mm; deleting the island's row and column gives C₁₂ = ${fixed(model.fF(-deleted[0][1]), 2)} instead of ${fixed(model.fF(-reduced[0][1]), 2)} fF/mm`);
}

// 8. Mesh refinement: C falls toward its limit as the mesh is refined (with
//    fixed potentials the finite-element energy can only be too high), and
//    the adaptive mesh gets closer with fewer unknowns. ("Finite elements",
//    "Where the mesh must be fine")
{
  const uniform = model.uniform();
  const adaptive = model.adaptive();
  const reference = adaptive[adaptive.length - 1].capacitance;
  for (const level of uniform) console.log(`      uniform   ${String(level.dof).padStart(6)} unknowns  C = ${fixed(level.capacitance, 5)} ε₀  (${fixed(100 * (level.capacitance / reference - 1), 2)} % above the finest adaptive mesh)`);
  for (const round of adaptive.filter((_, i) => i % 4 === 0 || i === adaptive.length - 1)) {
    console.log(`      adaptive  ${String(round.dof).padStart(6)} unknowns  C = ${fixed(round.capacitance, 5)} ε₀`);
  }
  const monotone = (list) => list.every((entry, i) => i === 0 || entry.capacitance <= list[i - 1].capacitance + 1e-9);
  check("C decreases under refinement", monotone(uniform) && monotone(adaptive), "every refinement lowers C");
  const finest = uniform[uniform.length - 1];
  const match = adaptive.find((round) => round.capacitance <= finest.capacitance);
  check("adaptive needs fewer unknowns", match && match.dof < finest.dof / 4, `adaptive reaches the finest uniform C with ${match?.dof} unknowns, uniform needs ${finest.dof}`);
}

// 9. Why "Finite elements" converges below "Why not Q = CV": the same pads on
//    silicon, refined adaptively in each slide's open box. C is the minimum
//    field energy over potentials that hold the pads at 1 V and 0 V, so a box
//    whose zero-flux walls take space away can only lower it; the big box's
//    field outside the small one is what is lost. The pad slides' quick mesh
//    reads a few per cent high on top.
{
  const converged = (box) => {
    const geometry = { ...model.padGeometry(model.SILICON), box };
    let mesh = solver.meshFor(geometry, { hMin: 10, hMax: (box.x1 - box.x0) / 6, growth: 0.4 });
    let initial = null;
    for (;;) {
      const problem = solver.problem(mesh, geometry);
      const solution = solver.solve(problem, [0, 1], { initial, tolerance: 1e-10 });
      if (mesh.x.length >= 30000) {
        const window = model.FEM_BOX;
        const energy = solver.energy(problem, solution.phi, (x, y) => x < window.x0 || x > window.x1 || y < window.y0 || y > window.y1);
        return { c: solver.charges(problem, solution.phi)[1], outside: energy.inside / energy.total };
      }
      const next = solver.refine(mesh, solver.mark(solver.indicators(problem, solution.phi), 0.5));
      mesh = next.mesh;
      initial = next.prolong(solution.phi);
    }
  };
  const small = converged(model.FEM_BOX);
  const large = converged(model.PAD_BOX);
  const quick = model.pads(model.SILICON).capacitance;
  check("smaller open box, smaller C", small.c < large.c * (1 - large.outside) && small.c < large.c,
    `same pads on silicon, refined: ${fixed(model.fF(small.c), 1)} fF/mm in the ${model.FEM_BOX.x1 * 2} × ${model.FEM_BOX.y1 * 2} µm box, ${fixed(model.fF(large.c), 1)} fF/mm in the ${model.PAD_BOX.x1 * 2} × ${model.PAD_BOX.y1 * 2} µm box, which keeps ${fixed(100 * large.outside, 1)} % of its energy outside the small one`);
  check("pad slides' quick mesh against the refined solve", quick > large.c && quick < 1.05 * large.c,
    `${fixed(model.fF(quick), 1)} fF/mm on the slides' mesh, ${fixed(100 * (quick / large.c - 1), 1)} % above ${fixed(model.fF(large.c), 1)} fF/mm`);
}

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
