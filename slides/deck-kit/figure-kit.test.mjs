import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));

const loadKit = () => {
  const context = {
    window: {},
    document: {
      documentElement: {},
      createElement() {
        return { getContext() { return { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }; }, toDataURL() { return "data:image/png;base64,"; } };
      },
      createElementNS() {
        return { setAttribute() {}, removeAttribute() {}, append() {}, replaceChildren() {} };
      }
    },
    getComputedStyle() {
      return { getPropertyValue() { return ""; } };
    }
  };
  context.window = context;
  vm.runInNewContext(readFileSync(join(here, "figure-kit.js"), "utf8"), context);
  return context.FigureKit;
};

const kit = loadKit();

test("mixState interpolates nested numbers and keeps missing keys", () => {
  const mixed = kit.mixState({ a: 0, b: 2 }, { a: 10, b: 4 }, 0.5);
  assert.equal(mixed.a, 5);
  assert.equal(mixed.b, 3);
  assert.equal(kit.mixState(0, 8, 0.25), 2);
});

test("sampleField is bilinear on a regular grid", () => {
  const grid = kit.makeGrid(3, 3, { x0: 0, y0: 0, x1: 2, y1: 2 }, (x, y) => ({
    ex: x,
    ey: y,
    scalar: x + y
  }));
  const mid = kit.sampleField(grid, 1, 1);
  assert.ok(Math.abs(mid.ex - 1) < 1e-9);
  assert.ok(Math.abs(mid.ey - 1) < 1e-9);
  assert.ok(Math.abs(mid.scalar - 2) < 1e-9);
  const quarter = kit.sampleField(grid, 0.5, 0.5);
  assert.ok(Math.abs(quarter.ex - 0.5) < 1e-9);
});

test("fieldLines seed equal flux on the boundary of a uniform field", () => {
  const grid = kit.makeGrid(9, 9, { x0: 0, y0: 0, x1: 1, y1: 1 }, () => ({
    ex: 1,
    ey: 0,
    scalar: 0
  }));
  const lines = kit.fieldLines(grid, { count: 6, step: 0.05 });
  assert.equal(lines.length, 6);
  for (const line of lines) {
    assert.ok(line.points.length >= 2);
    const ys = line.points.map((point) => point[1]);
    const spread = Math.max(...ys) - Math.min(...ys);
    assert.ok(spread < 0.08, `a uniform field should stay nearly horizontal, spread ${spread}`);
  }
});

test("obliqueView matches the published projection", () => {
  const view = kit.obliqueView({ cx: 100, cy: 80, scale: 50, azimuth: 0, tilt: 0.4 });
  const [x, y] = view.project(1, 0, 0, 0);
  assert.equal(x, 150);
  assert.equal(y, 80);
  const up = view.project(0, 0, 1, 0);
  assert.equal(up[0], 100);
  assert.equal(up[1], 30);
});

test("scene snaps to the target state in a still view", () => {
  const frames = [];
  const ctx = {
    still: true,
    frozen: null,
    frame(callback) {
      frames.push(callback);
      return () => {};
    }
  };
  const seen = [];
  const figure = kit.scene(ctx, [{ x: 0 }, { x: 4 }], (values) => seen.push(values.x));
  figure.start();
  figure.step(1);
  figure.still();
  assert.equal(seen.at(-1), 4);
  assert.equal(frames.length, 1);
});
