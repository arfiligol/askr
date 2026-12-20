// A small 2D electrostatic field solver: linear triangular finite elements on
// a cross-section, solved with conjugate gradients. The deck's figures call it
// in the browser (window.FieldSolver); check_solver.mjs loads the same file in
// Node and records the numerical checks.
//
// What it solves (SCQ Design KB · maxwell-capacitance-matrix, step 1):
//   ∇·(ε ∇φ) = 0 between the conductors, φ = V_m on conductor m, and on the
//   outer boundary either φ = 0 ("ground", Palace's Ground) or zero normal
//   flux ε ∂φ/∂n = 0 ("open", Palace's ZeroCharge, the natural condition).
// The cross-section is long in the third direction, so every capacitance is
// per unit length. In 2D the stiffness matrix has no length scale, so the
// solver works in units of ε₀: a capacitance c here is c·ε₀ farads per metre,
// and 1 ε₀ = 8.854 pF/m = 8.854 fF/mm.
//
// Method (J.-M. Jin, The Finite Element Method in Electromagnetics, 3rd ed.,
// Wiley-IEEE Press, 2014): the potential is linear in each triangle and is set
// by its values at the nodes. The weak form gives K φ = 0 at the free nodes,
// with K_ij = ∫ ε ∇N_i · ∇N_j dA. The charge on a conductor is the sum of
// (K φ)_i over its nodes: Gauss's law in the weak form. Adaptive refinement
// uses the edge-jump error indicator (R. Verfürth, A Posteriori Error
// Estimation Techniques for Finite Element Methods, Oxford, 2013), Dörfler's
// bulk marking (SIAM J. Numer. Anal. 33, 1106, 1996) and Rivara's
// longest-edge bisection (Int. J. Numer. Meth. Engng 20, 745, 1984).
//
// Everything is deterministic: no random numbers, fixed iteration order.
(function (root) {
  "use strict";

  const EPSILON_0_FF_PER_MM = 8.8541878128; // ε₀ in fF/mm (= pF/m)

  // ---- 1D grids ----
  // Points from a to b that include every breakpoint, with a spacing that is
  // fine (hMin) at the focus points and grows linearly with distance to hMax.
  const graded = ({ from, to, breaks = [], focus = [], hMin, hMax, growth = 0.35 }) => {
    const spacing = (x) => {
      let distance = Infinity;
      for (const f of focus) distance = Math.min(distance, Math.abs(x - f));
      if (!focus.length) return hMax;
      return Math.min(hMax, hMin + growth * distance);
    };
    const stops = [...new Set([from, to, ...breaks.filter((p) => p > from && p < to)])].sort((p, q) => p - q);
    const points = [stops[0]];
    for (let k = 0; k + 1 < stops.length; k += 1) {
      const a = stops[k];
      const b = stops[k + 1];
      // Equidistribute 1/h over [a, b]: n cells, each holding the same share.
      const samples = 64;
      const cumulative = [0];
      for (let i = 1; i <= samples; i += 1) {
        const x0 = a + ((b - a) * (i - 1)) / samples;
        const x1 = a + ((b - a) * i) / samples;
        cumulative.push(cumulative[i - 1] + (x1 - x0) / spacing((x0 + x1) / 2));
      }
      const total = cumulative[samples];
      const cells = Math.max(1, Math.ceil(total - 1e-9));
      for (let c = 1; c < cells; c += 1) {
        const target = (total * c) / cells;
        let i = 1;
        while (cumulative[i] < target) i += 1;
        const u = (target - cumulative[i - 1]) / (cumulative[i] - cumulative[i - 1]);
        points.push(a + ((b - a) * (i - 1 + u)) / samples);
      }
      points.push(b);
    }
    return points;
  };

  // ---- Meshes ----
  // A tensor grid split into triangles. The diagonal of each cell follows the
  // sign of x·y at its centre, so the mesh is its own mirror image in x = 0
  // and y = 0: a symmetric geometry gets an exactly symmetric solution.
  const gridMesh = (xs, ys) => {
    const nx = xs.length;
    const ny = ys.length;
    const x = new Array(nx * ny);
    const y = new Array(nx * ny);
    for (let j = 0; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        x[j * nx + i] = xs[i];
        y[j * nx + i] = ys[j];
      }
    }
    const tri = [];
    for (let j = 0; j + 1 < ny; j += 1) {
      for (let i = 0; i + 1 < nx; i += 1) {
        const a = j * nx + i; // lower left
        const b = a + 1; // lower right
        const c = a + nx + 1; // upper right
        const d = a + nx; // upper left
        const xc = (xs[i] + xs[i + 1]) / 2;
        const yc = (ys[j] + ys[j + 1]) / 2;
        if (xc * yc >= 0) tri.push(a, b, c, a, c, d);
        else tri.push(a, b, d, b, c, d);
      }
    }
    return { x, y, tri, grid: { xs, ys } };
  };

  // ---- Geometry ----
  // A geometry lists conductors (each a set of axis-aligned rectangles; a
  // rectangle with y0 = y1 is a zero-thickness strip), the outer boundary
  // ("ground" or "open") and the relative permittivity as a function of
  // position. Conductor 0 is ground: it is always at 0 V and includes the
  // outer boundary when that is grounded.
  const TOLERANCE = 1e-9;
  const inside = (rect, x, y) =>
    x >= rect.x0 - TOLERANCE && x <= rect.x1 + TOLERANCE && y >= rect.y0 - TOLERANCE && y <= rect.y1 + TOLERANCE;

  const classifier = (geometry) => {
    const { box, conductors, boundary } = geometry;
    return (x, y) => {
      for (let m = 0; m < conductors.length; m += 1) {
        for (const rect of conductors[m].rects) if (inside(rect, x, y)) return m;
      }
      if (boundary === "ground") {
        const onEdge = Math.abs(x - box.x0) < TOLERANCE || Math.abs(x - box.x1) < TOLERANCE ||
          Math.abs(y - box.y0) < TOLERANCE || Math.abs(y - box.y1) < TOLERANCE;
        if (onEdge) return 0;
      }
      return -1;
    };
  };

  // Every rectangle edge and the dielectric interfaces become grid lines, so
  // no triangle straddles a conductor edge or a change of material.
  const geometryBreaks = (geometry) => {
    const xb = [];
    const yb = [];
    for (const conductor of geometry.conductors) {
      for (const rect of conductor.rects) {
        xb.push(rect.x0, rect.x1);
        yb.push(rect.y0, rect.y1);
      }
    }
    return { x: [...xb, ...(geometry.xInterfaces ?? [])], y: [...yb, ...(geometry.yInterfaces ?? [])] };
  };

  // A graded grid mesh for a geometry: fine at conductor edges, coarse far away.
  const meshFor = (geometry, { hMin, hMax, growth = 0.35 }) => {
    const breaks = geometryBreaks(geometry);
    const { box } = geometry;
    const xs = graded({ from: box.x0, to: box.x1, breaks: breaks.x, focus: breaks.x, hMin, hMax, growth });
    const ys = graded({ from: box.y0, to: box.y1, breaks: breaks.y, focus: breaks.y, hMin, hMax, growth });
    return gridMesh(xs, ys);
  };

  // ---- Problem: mesh + geometry, assembled ----
  const problem = (mesh, geometry) => {
    const classify = classifier(geometry);
    const n = mesh.x.length;
    const triangles = mesh.tri.length / 3;
    const fixed = new Int32Array(n);
    for (let i = 0; i < n; i += 1) fixed[i] = classify(mesh.x[i], mesh.y[i]);
    const eps = new Float64Array(triangles);
    for (let t = 0; t < triangles; t += 1) {
      const [a, b, c] = [mesh.tri[3 * t], mesh.tri[3 * t + 1], mesh.tri[3 * t + 2]];
      eps[t] = geometry.permittivity((mesh.x[a] + mesh.x[b] + mesh.x[c]) / 3, (mesh.y[a] + mesh.y[b] + mesh.y[c]) / 3);
    }
    const matrix = assemble(mesh, eps);
    return { mesh, geometry, fixed, eps, matrix, conductors: geometry.conductors.length };
  };

  // The gradients of the three linear shape functions and the area.
  const shape = (mesh, t) => {
    const a = mesh.tri[3 * t];
    const b = mesh.tri[3 * t + 1];
    const c = mesh.tri[3 * t + 2];
    const [xa, ya, xb, yb, xc, yc] = [mesh.x[a], mesh.y[a], mesh.x[b], mesh.y[b], mesh.x[c], mesh.y[c]];
    const det = (xb - xa) * (yc - ya) - (xc - xa) * (yb - ya);
    const area = det / 2;
    // ∇N_a = (y_b − y_c, x_c − x_b)/det, and cyclically.
    return {
      nodes: [a, b, c],
      area,
      gx: [(yb - yc) / det, (yc - ya) / det, (ya - yb) / det],
      gy: [(xc - xb) / det, (xa - xc) / det, (xb - xa) / det]
    };
  };

  // Compressed sparse rows of K_ij = Σ_T ε_T A_T ∇N_i·∇N_j.
  const assemble = (mesh, eps) => {
    const n = mesh.x.length;
    const triangles = mesh.tri.length / 3;
    const neighbours = Array.from({ length: n }, (_, i) => [i]);
    for (let t = 0; t < triangles; t += 1) {
      for (let p = 0; p < 3; p += 1) {
        const i = mesh.tri[3 * t + p];
        for (let q = 0; q < 3; q += 1) {
          const j = mesh.tri[3 * t + q];
          if (!neighbours[i].includes(j)) neighbours[i].push(j);
        }
      }
    }
    const offsets = new Int32Array(n + 1);
    for (let i = 0; i < n; i += 1) {
      neighbours[i].sort((p, q) => p - q);
      offsets[i + 1] = offsets[i] + neighbours[i].length;
    }
    const columns = new Int32Array(offsets[n]);
    const values = new Float64Array(offsets[n]);
    const diagonal = new Int32Array(n);
    for (let i = 0; i < n; i += 1) {
      columns.set(neighbours[i], offsets[i]);
      diagonal[i] = offsets[i] + neighbours[i].indexOf(i);
    }
    const slot = (i, j) => {
      for (let k = offsets[i]; k < offsets[i + 1]; k += 1) if (columns[k] === j) return k;
      return -1;
    };
    for (let t = 0; t < triangles; t += 1) {
      const s = shape(mesh, t);
      for (let p = 0; p < 3; p += 1) {
        for (let q = 0; q < 3; q += 1) {
          values[slot(s.nodes[p], s.nodes[q])] += eps[t] * s.area * (s.gx[p] * s.gx[q] + s.gy[p] * s.gy[q]);
        }
      }
    }
    return { n, offsets, columns, values, diagonal };
  };

  const multiply = (matrix, vector, out) => {
    const { n, offsets, columns, values } = matrix;
    for (let i = 0; i < n; i += 1) {
      let sum = 0;
      for (let k = offsets[i]; k < offsets[i + 1]; k += 1) sum += values[k] * vector[columns[k]];
      out[i] = sum;
    }
    return out;
  };

  // ---- Solve ----
  // Conjugate gradients with a diagonal (Jacobi) preconditioner on the free
  // nodes; the conductor nodes keep their potentials. `initial` warm-starts it.
  const solve = (prob, voltages, { initial = null, tolerance = 1e-10, maxIterations = 20000 } = {}) => {
    const { matrix, fixed } = prob;
    const n = matrix.n;
    const phi = new Float64Array(n);
    for (let i = 0; i < n; i += 1) {
      phi[i] = fixed[i] >= 0 ? (fixed[i] === 0 ? 0 : voltages[fixed[i]] ?? 0) : initial ? initial[i] : 0;
    }
    const free = (i) => fixed[i] < 0;
    const r = new Float64Array(n);
    const z = new Float64Array(n);
    const p = new Float64Array(n);
    const q = new Float64Array(n);
    multiply(matrix, phi, r);
    let bNorm = 0;
    for (let i = 0; i < n; i += 1) {
      if (free(i)) {
        r[i] = -r[i];
        // The right-hand side scale: the coupling of the free nodes to the
        // fixed ones, K_fd φ_d.
        let coupling = 0;
        for (let k = matrix.offsets[i]; k < matrix.offsets[i + 1]; k += 1) {
          const j = matrix.columns[k];
          if (!free(j)) coupling += matrix.values[k] * phi[j];
        }
        bNorm += coupling * coupling;
      } else {
        r[i] = 0;
      }
    }
    bNorm = Math.sqrt(bNorm) || 1;
    let rz = 0;
    for (let i = 0; i < n; i += 1) {
      z[i] = free(i) ? r[i] / matrix.values[matrix.diagonal[i]] : 0;
      p[i] = z[i];
      rz += r[i] * z[i];
    }
    let iterations = 0;
    let residual = Math.sqrt(r.reduce((sum, v) => sum + v * v, 0)) / bNorm;
    while (residual > tolerance && iterations < maxIterations) {
      multiply(matrix, p, q);
      let pq = 0;
      for (let i = 0; i < n; i += 1) {
        if (!free(i)) q[i] = 0;
        pq += p[i] * q[i];
      }
      const alpha = rz / pq;
      let rr = 0;
      let rzNext = 0;
      for (let i = 0; i < n; i += 1) {
        if (!free(i)) continue;
        phi[i] += alpha * p[i];
        r[i] -= alpha * q[i];
        z[i] = r[i] / matrix.values[matrix.diagonal[i]];
        rr += r[i] * r[i];
        rzNext += r[i] * z[i];
      }
      const beta = rzNext / rz;
      rz = rzNext;
      for (let i = 0; i < n; i += 1) p[i] = free(i) ? z[i] + beta * p[i] : 0;
      iterations += 1;
      residual = Math.sqrt(rr) / bNorm;
    }
    return { phi, iterations, residual, voltages: [...voltages] };
  };

  // ---- Read-outs ----
  // The charge on each conductor, in units of ε₀·V: Q_m = Σ_{i∈m} (K φ)_i.
  const charges = (prob, phi) => {
    const out = new Array(prob.conductors).fill(0);
    const kphi = multiply(prob.matrix, phi, new Float64Array(prob.matrix.n));
    for (let i = 0; i < prob.matrix.n; i += 1) if (prob.fixed[i] >= 0) out[prob.fixed[i]] += kphi[i];
    return out;
  };

  // The charge carried by each node of the conductors (K φ)_i, 0 elsewhere.
  const nodeCharges = (prob, phi) => {
    const kphi = multiply(prob.matrix, phi, new Float64Array(prob.matrix.n));
    for (let i = 0; i < prob.matrix.n; i += 1) if (prob.fixed[i] < 0) kphi[i] = 0;
    return kphi;
  };

  // W_E = ½ φᵀ K φ, in units of ε₀·V², summed triangle by triangle. `region`
  // (x, y) → boolean, when given, also sums the triangles whose centroid lies
  // in it: the share stored in a region is a matter of position, whatever
  // its permittivity.
  const energy = (prob, phi, region = null) => {
    const { mesh, eps } = prob;
    let total = 0;
    let inside = 0;
    for (let t = 0; t < mesh.tri.length / 3; t += 1) {
      const s = shape(mesh, t);
      let gx = 0;
      let gy = 0;
      for (let p = 0; p < 3; p += 1) {
        gx += phi[s.nodes[p]] * s.gx[p];
        gy += phi[s.nodes[p]] * s.gy[p];
      }
      const w = 0.5 * eps[t] * s.area * (gx * gx + gy * gy);
      total += w;
      if (region) {
        const [a, b, c] = s.nodes;
        if (region((mesh.x[a] + mesh.x[b] + mesh.x[c]) / 3, (mesh.y[a] + mesh.y[b] + mesh.y[c]) / 3)) inside += w;
      }
    }
    return { total, inside };
  };

  // The Maxwell capacitance matrix of conductors 1..N (ground removed), one
  // solve per conductor at 1 V: column n holds the charges of that solve.
  const capacitanceMatrix = (prob, options = {}) => {
    const count = prob.conductors - 1;
    const solutions = [];
    const matrix = [];
    for (let n = 1; n <= count; n += 1) {
      const voltages = new Array(prob.conductors).fill(0);
      voltages[n] = 1;
      const solution = solve(prob, voltages, options);
      solutions.push(solution);
      const q = charges(prob, solution.phi);
      for (let m = 1; m <= count; m += 1) {
        matrix[m - 1] ??= [];
        matrix[m - 1][n - 1] = q[m];
      }
    }
    return { matrix, solutions };
  };

  // C_eff = C_kk − C_ke C_ee⁻¹ C_ek for the kept indices (KB eq-floating).
  const kron = (matrix, keep) => {
    const all = matrix.map((_, i) => i);
    const drop = all.filter((i) => !keep.includes(i));
    const ee = drop.map((i) => drop.map((j) => matrix[i][j]));
    const inverse = invert(ee);
    return keep.map((i) => keep.map((j) => {
      let correction = 0;
      for (let a = 0; a < drop.length; a += 1) {
        for (let b = 0; b < drop.length; b += 1) correction += matrix[i][drop[a]] * inverse[a][b] * matrix[drop[b]][j];
      }
      return matrix[i][j] - correction;
    }));
  };

  const invert = (m) => {
    const n = m.length;
    const a = m.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))]);
    for (let c = 0; c < n; c += 1) {
      let pivot = c;
      for (let r = c + 1; r < n; r += 1) if (Math.abs(a[r][c]) > Math.abs(a[pivot][c])) pivot = r;
      [a[c], a[pivot]] = [a[pivot], a[c]];
      const scale = a[c][c];
      for (let k = 0; k < 2 * n; k += 1) a[c][k] /= scale;
      for (let r = 0; r < n; r += 1) {
        if (r === c) continue;
        const f = a[r][c];
        for (let k = 0; k < 2 * n; k += 1) a[r][k] -= f * a[c][k];
      }
    }
    return a.map((row) => row.slice(n));
  };

  // ---- Fields on a grid mesh ----
  // Bilinear interpolation of the nodal potential, and its gradient, at a
  // point of a grid mesh. Returns null outside the box.
  const locate = (sorted, value) => {
    let lo = 0;
    let hi = sorted.length - 1;
    if (value < sorted[0] || value > sorted[hi]) return -1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] <= value) lo = mid;
      else hi = mid;
    }
    return lo;
  };
  const sample = (mesh, phi, x, y) => {
    const { xs, ys } = mesh.grid;
    const i = locate(xs, x);
    const j = locate(ys, y);
    if (i < 0 || j < 0) return null;
    const nx = xs.length;
    const u = (x - xs[i]) / (xs[i + 1] - xs[i]);
    const v = (y - ys[j]) / (ys[j + 1] - ys[j]);
    const a = phi[j * nx + i];
    const b = phi[j * nx + i + 1];
    const c = phi[(j + 1) * nx + i + 1];
    const d = phi[(j + 1) * nx + i];
    const value = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * u * v + d * (1 - u) * v;
    const dx = ((b - a) * (1 - v) + (c - d) * v) / (xs[i + 1] - xs[i]);
    const dy = ((d - a) * (1 - u) + (c - b) * u) / (ys[j + 1] - ys[j]);
    return { value, gx: dx, gy: dy };
  };

  // Where the segment (x1, y1)→(x2, y2) first meets a rectangle (a strip has
  // y0 = y1), as the fraction u along it, or null (Liang–Barsky clipping).
  const enter = (rect, x1, y1, x2, y2) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    let low = 0;
    let high = 1;
    const sides = [[-dx, x1 - rect.x0], [dx, rect.x1 - x1], [-dy, y1 - rect.y0], [dy, rect.y1 - y1]];
    for (const [p, q] of sides) {
      if (Math.abs(p) < 1e-15) {
        if (q < -TOLERANCE) return null;
      } else {
        const u = q / p;
        if (p < 0) low = Math.max(low, u);
        else high = Math.min(high, u);
      }
    }
    return low <= high ? low : null;
  };

  // Field lines E = −∇φ, seeded on a loop around the driven conductor at
  // equal steps of the flux through it, so their density follows the field.
  // Each line is traced uphill to the conductor and downhill until it meets
  // another conductor or leaves the box; `end` names what it reached.
  // `step` is a length or a function of position; `bounds` (a rectangle)
  // stops a line once it leaves the part of the plane that will be drawn.
  const fieldLines = (prob, phi, { conductor, count = 24, margin, step, maxSteps = 6000, bounds = null }) => {
    const { mesh, geometry } = prob;
    const stepAt = typeof step === "function" ? step : () => step;
    const inBounds = (x, y) => !bounds || (x >= bounds.x0 && x <= bounds.x1 && y >= bounds.y0 && y <= bounds.y1);
    const rects = geometry.conductors[conductor].rects;
    const { box } = geometry;
    const inBox = (x, y) => x > box.x0 && x < box.x1 && y > box.y0 && y < box.y1;
    const loops = rects.map((r) => ({ x0: r.x0 - margin, x1: r.x1 + margin, y0: r.y0 - margin, y1: r.y1 + margin }));
    const insideAny = (x, y) => geometry.conductors.some((c) => c.rects.some((r) => inside(r, x, y)));
    // Points around each loop, with the outward flux through each piece.
    const pieces = [];
    for (const loop of loops) {
      // Walk the loop counterclockwise from the middle of its bottom side, so
      // a mirror-symmetric field gets mirror-symmetric seeds.
      const xc = (loop.x0 + loop.x1) / 2;
      const corners = [[xc, loop.y0], [loop.x1, loop.y0], [loop.x1, loop.y1], [loop.x0, loop.y1], [loop.x0, loop.y0], [xc, loop.y0]];
      for (let k = 0; k + 1 < corners.length; k += 1) {
        const [ax, ay] = corners[k];
        const [bx, by] = corners[k + 1];
        const length = Math.hypot(bx - ax, by - ay);
        const parts = Math.max(8, Math.round(length / (margin / 4)));
        const nx = (by - ay) / length;
        const ny = -(bx - ax) / length;
        for (let p = 0; p < parts; p += 1) {
          const u = (p + 0.5) / parts;
          const x = ax + (bx - ax) * u;
          const y = ay + (by - ay) * u;
          if (!inBox(x, y) || insideAny(x, y) || loops.some((other) => other !== loop && x > other.x0 && x < other.x1 && y > other.y0 && y < other.y1)) continue;
          const s = sample(mesh, phi, x, y);
          const eps = geometry.permittivity(x, y);
          const flux = s ? Math.max(0, -(s.gx * nx + s.gy * ny)) * eps * (length / parts) : 0;
          pieces.push({ x, y, flux });
        }
      }
    }
    const total = pieces.reduce((sum, piece) => sum + piece.flux, 0);
    const seeds = [];
    let running = 0;
    let next = total / count / 2;
    for (const piece of pieces) {
      while (running + piece.flux >= next && seeds.length < count) {
        seeds.push(piece);
        next += total / count;
      }
      running += piece.flux;
    }
    // sign +1 follows E (downhill), −1 goes back up to the driven conductor.
    const trace = (x, y, sign) => {
      const points = [[x, y]];
      for (let k = 0; k < maxSteps; k += 1) {
        const s = sample(mesh, phi, x, y);
        if (!s) return { points, end: "box" };
        const g = Math.hypot(s.gx, s.gy);
        if (g < 1e-12) return { points, end: null };
        const h = stepAt(x, y);
        const m = sample(mesh, phi, x - (sign * h * s.gx) / g / 2, y - (sign * h * s.gy) / g / 2) ?? s;
        const mg = Math.hypot(m.gx, m.gy) || g;
        const nx = x - (sign * h * m.gx) / mg;
        const ny = y - (sign * h * m.gy) / mg;
        // Stop where the step meets a conductor: the driven one going up,
        // any other going down.
        let hit = null;
        geometry.conductors.forEach((c, index) => {
          if ((sign < 0) !== (index === conductor)) return;
          for (const r of c.rects) {
            const u = enter(r, x, y, nx, ny);
            if (u !== null && (hit === null || u < hit.u)) hit = { u, index };
          }
        });
        if (hit) {
          points.push([x + (nx - x) * hit.u, y + (ny - y) * hit.u]);
          return { points, end: hit.index };
        }
        if (!inBox(nx, ny)) {
          points.push([Math.min(box.x1, Math.max(box.x0, nx)), Math.min(box.y1, Math.max(box.y0, ny))]);
          return { points, end: "box" };
        }
        x = nx;
        y = ny;
        points.push([x, y]);
        if (!inBounds(x, y)) return { points, end: "outside" };
      }
      return { points, end: null };
    };
    return seeds.map((seed) => {
      const up = trace(seed.x, seed.y, -1).points.reverse();
      const down = trace(seed.x, seed.y, 1);
      return { points: [...up, ...down.points.slice(1)], end: down.end };
    });
  };

  // Equipotential lines of a grid mesh by marching squares: a list of
  // segments [x1, y1, x2, y2] for each level.
  const contours = (mesh, phi, levels) => {
    const { xs, ys } = mesh.grid;
    const nx = xs.length;
    return levels.map((level) => {
      const segments = [];
      for (let j = 0; j + 1 < ys.length; j += 1) {
        for (let i = 0; i + 1 < nx; i += 1) {
          const corners = [
            [xs[i], ys[j], phi[j * nx + i]],
            [xs[i + 1], ys[j], phi[j * nx + i + 1]],
            [xs[i + 1], ys[j + 1], phi[(j + 1) * nx + i + 1]],
            [xs[i], ys[j + 1], phi[(j + 1) * nx + i]]
          ];
          const cuts = [];
          for (let k = 0; k < 4; k += 1) {
            const [x1, y1, v1] = corners[k];
            const [x2, y2, v2] = corners[(k + 1) % 4];
            if ((v1 < level) !== (v2 < level)) {
              const u = (level - v1) / (v2 - v1);
              cuts.push([x1 + (x2 - x1) * u, y1 + (y2 - y1) * u]);
            }
          }
          if (cuts.length === 2) segments.push([...cuts[0], ...cuts[1]]);
          else if (cuts.length === 4) segments.push([...cuts[0], ...cuts[1]], [...cuts[2], ...cuts[3]]);
        }
      }
      return segments;
    });
  };

  // ---- Error indicator and refinement ----
  const edgeKey = (a, b) => (a < b ? a * 4194304 + b : b * 4194304 + a);

  // η_T² = ½ Σ_E |E|² [ε ∂φ/∂n]_E² over the edges of T that are not on a
  // conductor: the jump of the normal flux, which P1 makes constant per edge.
  // Edges on an open outer boundary count their one-sided flux.
  const indicators = (prob, phi) => {
    const { mesh, eps, fixed } = prob;
    const triangles = mesh.tri.length / 3;
    const flux = new Float64Array(2 * triangles);
    for (let t = 0; t < triangles; t += 1) {
      const s = shape(mesh, t);
      let gx = 0;
      let gy = 0;
      for (let p = 0; p < 3; p += 1) {
        gx += phi[s.nodes[p]] * s.gx[p];
        gy += phi[s.nodes[p]] * s.gy[p];
      }
      flux[2 * t] = eps[t] * gx;
      flux[2 * t + 1] = eps[t] * gy;
    }
    const edges = new Map();
    for (let t = 0; t < triangles; t += 1) {
      for (let p = 0; p < 3; p += 1) {
        const a = mesh.tri[3 * t + p];
        const b = mesh.tri[3 * t + ((p + 1) % 3)];
        const key = edgeKey(a, b);
        const entry = edges.get(key);
        if (entry) entry.push(t);
        else edges.set(key, [a, b, t]);
      }
    }
    const eta = new Float64Array(triangles);
    for (const [a, b, t1, t2] of edges.values()) {
      if (fixed[a] >= 0 && fixed[a] === fixed[b]) continue; // on a conductor
      const ex = mesh.x[b] - mesh.x[a];
      const ey = mesh.y[b] - mesh.y[a];
      const length = Math.hypot(ex, ey);
      const nx = ey / length;
      const ny = -ex / length;
      const jx = flux[2 * t1] - (t2 === undefined ? 0 : flux[2 * t2]);
      const jy = flux[2 * t1 + 1] - (t2 === undefined ? 0 : flux[2 * t2 + 1]);
      const jump = jx * nx + jy * ny;
      const share = 0.5 * length * length * jump * jump;
      eta[t1] += share;
      if (t2 !== undefined) eta[t2] += share;
    }
    return eta; // η_T²
  };

  // Dörfler marking: the fewest triangles that hold a share θ of Σ η².
  const mark = (eta, theta = 0.5) => {
    const order = Array.from(eta.keys()).sort((p, q) => eta[q] - eta[p] || p - q);
    const total = eta.reduce((sum, v) => sum + v, 0);
    const marked = new Uint8Array(eta.length);
    let sum = 0;
    for (const t of order) {
      if (sum >= theta * total) break;
      marked[t] = 1;
      sum += eta[t];
    }
    return marked;
  };

  // Longest-edge bisection with conforming closure: every triangle that has a
  // marked edge also marks its longest edge, then each triangle is split into
  // two, three or four by the midpoints of its marked edges. New nodes take
  // the conductor of the point they land on. Returns the refined mesh and a
  // prolongation of a nodal vector (a midpoint gets the mean of its edge).
  const refine = (mesh, markedTriangles) => {
    const triangles = mesh.tri.length / 3;
    const length2 = (a, b) => (mesh.x[a] - mesh.x[b]) ** 2 + (mesh.y[a] - mesh.y[b]) ** 2;
    // The longest edge of each triangle as its local index p (edge p → p+1);
    // ties go to the lowest index, deterministically.
    const longest = new Int8Array(triangles);
    for (let t = 0; t < triangles; t += 1) {
      let best = 0;
      let bestLength = -1;
      for (let p = 0; p < 3; p += 1) {
        const l = length2(mesh.tri[3 * t + p], mesh.tri[3 * t + ((p + 1) % 3)]);
        if (l > bestLength * (1 + 1e-12)) {
          best = p;
          bestLength = l;
        }
      }
      longest[t] = best;
    }
    const edgeTriangles = new Map();
    for (let t = 0; t < triangles; t += 1) {
      for (let p = 0; p < 3; p += 1) {
        const key = edgeKey(mesh.tri[3 * t + p], mesh.tri[3 * t + ((p + 1) % 3)]);
        const list = edgeTriangles.get(key);
        if (list) list.push(t);
        else edgeTriangles.set(key, [t]);
      }
    }
    const markedEdges = new Set();
    const queue = [];
    const markEdge = (key) => {
      if (markedEdges.has(key)) return;
      markedEdges.add(key);
      for (const t of edgeTriangles.get(key)) queue.push(t);
    };
    const longestKey = (t) => edgeKey(mesh.tri[3 * t + longest[t]], mesh.tri[3 * t + ((longest[t] + 1) % 3)]);
    for (let t = 0; t < triangles; t += 1) if (markedTriangles[t]) markEdge(longestKey(t));
    while (queue.length) markEdge(longestKey(queue.pop()));

    const x = [...mesh.x];
    const y = [...mesh.y];
    const parents = [];
    const midpoint = new Map();
    const middle = (a, b) => {
      const key = edgeKey(a, b);
      let m = midpoint.get(key);
      if (m === undefined) {
        m = x.length;
        x.push((mesh.x[a] + mesh.x[b]) / 2);
        y.push((mesh.y[a] + mesh.y[b]) / 2);
        parents.push(a, b);
        midpoint.set(key, m);
      }
      return m;
    };
    const tri = [];
    // Bisect (v0, v1, v2) across the edge v1–v2, opposite v0; children keep
    // the orientation.
    const split = (v0, v1, v2, depth) => {
      const marked12 = markedEdges.has(edgeKey(v1, v2));
      if (!marked12 || depth > 2) {
        tri.push(v0, v1, v2);
        return;
      }
      const m = middle(v1, v2);
      // Child A = (v0, v1, m) holds the edge v0–v1; child B = (v0, m, v2) holds v2–v0.
      if (markedEdges.has(edgeKey(v0, v1))) {
        const p = middle(v0, v1);
        tri.push(v0, p, m, p, v1, m);
      } else {
        tri.push(v0, v1, m);
      }
      if (markedEdges.has(edgeKey(v2, v0))) {
        const q = middle(v2, v0);
        tri.push(v0, m, q, m, v2, q);
      } else {
        tri.push(v0, m, v2);
      }
    };
    for (let t = 0; t < triangles; t += 1) {
      const p = longest[t];
      const v1 = mesh.tri[3 * t + p];
      const v2 = mesh.tri[3 * t + ((p + 1) % 3)];
      const v0 = mesh.tri[3 * t + ((p + 2) % 3)];
      split(v0, v1, v2, 0);
    }
    const oldCount = mesh.x.length;
    const prolong = (values) => {
      const out = new Float64Array(x.length);
      out.set(values.subarray ? values.subarray(0, oldCount) : values.slice(0, oldCount));
      // Parents are always older nodes, except a midpoint of a new edge,
      // which this scheme never makes; one pass suffices.
      for (let k = 0; k < parents.length / 2; k += 1) out[oldCount + k] = (out[parents[2 * k]] + out[parents[2 * k + 1]]) / 2;
      return out;
    };
    return { mesh: { x, y, tri }, prolong };
  };

  // Refine every triangle twice: each edge is halved, the uniform sequence.
  const refineUniform = (mesh) => {
    const all = new Uint8Array(mesh.tri.length / 3).fill(1);
    const first = refine(mesh, all);
    const second = refine(first.mesh, new Uint8Array(first.mesh.tri.length / 3).fill(1));
    return { mesh: second.mesh, prolong: (values) => second.prolong(first.prolong(values)) };
  };

  const api = {
    EPSILON_0_FF_PER_MM,
    graded, gridMesh, meshFor, classifier, problem, assemble, solve, charges, nodeCharges, energy,
    capacitanceMatrix, kron, invert, sample, fieldLines, contours, indicators, mark, refine, refineUniform, shape
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.FieldSolver = api;
})(typeof window !== "undefined" ? window : globalThis);
