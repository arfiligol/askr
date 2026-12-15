// "Agent time-lapse": replays an `askr-timeline/0` file (see build_timeline.py).
//
// The playhead sweeps the real interval in PLAYBACK seconds. Spans grow as it
// passes, milestones pop, CI runs are short ticks coloured by conclusion, and
// the parts of a PR's span when one of its check runs or Codex reviews was in
// progress are drawn lighter as waiting. Counters only count what the file
// records; usage figures are quoted from the file as written.
(() => {
  const kit = window.AskrFigureKit;
  const PLAYBACK = 24; // seconds for the whole round
  const POP = 0.35; // seconds a milestone takes to pop
  const WIDTH = 860;
  const PLOT = { left: 140, right: 846 };
  const LANE_LAYOUT = {
    lead: { top: 6, rows: 1, height: 34 },
    implementers: { top: 50, rows: 6, height: 26 },
    ci: { top: 214, rows: 3, height: 20 },
    review: { top: 284, rows: 1, height: 30 },
    release: { top: 324, rows: 1, height: 34 }
  };
  const AXIS = 370;
  const CHECK_ROWS = ["gallery", "verify", "issue-structure"];
  const OUTCOME_CLASS = { success: "askr-hl-1", failure: "askr-hl-3", cancelled: "mf-muted" };

  const seconds = (iso) => Date.parse(iso) / 1000;
  const clock = (t) => new Date(t * 1000).toISOString().slice(11, 16);
  const elapsed = (s) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;
  const text = (label, locale) => label?.[locale] ?? label?.en ?? "";
  const union = (intervals) => {
    const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const [start, end] of sorted) {
      if (merged.length && start <= merged.at(-1)[1]) merged.at(-1)[1] = Math.max(merged.at(-1)[1], end);
      else merged.push([start, end]);
    }
    return merged;
  };
  const html = (tag, attributes = {}, parent = null, content = "") => {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    if (content) node.textContent = content;
    parent?.append(node);
    return node;
  };

  const readTimeline = (data) => {
    if (data?.schema !== "askr-timeline/0") throw new Error(`Unsupported timeline schema: ${data?.schema}`);
    const start = seconds(data.interval.start);
    const end = seconds(data.interval.end);
    const events = data.events.map((event) => ({
      ...event,
      t0: seconds(event.start) - start,
      t1: event.end ? seconds(event.end) - start : null
    }));
    return { data, start, length: end - start, events };
  };

  // Rows: one per PR in the implementer lane, one per check name in CI.
  const rowOf = (event, groups) => {
    if (event.lane === "implementers") return groups.indexOf(event.group);
    if (event.lane === "ci") return Math.max(0, CHECK_ROWS.findIndex((name) => event.label.en.endsWith(`· ${name}`)));
    return 0;
  };
  const rowCentre = (lane, row) => {
    const layout = LANE_LAYOUT[lane];
    return layout.top + layout.height * (row + 0.5);
  };

  const drawFrame = (root, timeline, x, locale) => {
    const frame = kit.svg("g", {}, root);
    for (const lane of timeline.data.lanes) {
      const layout = LANE_LAYOUT[lane.id];
      if (!layout) continue;
      const bottom = layout.top + layout.height * layout.rows + 4;
      kit.svg("line", { x1: 0, y1: bottom, x2: PLOT.right, y2: bottom, class: "mf-stroke mf-line", "stroke-width": 1 }, frame);
      const name = lane.id === "review" ? "Codex review" : text(lane.label, locale);
      kit.text(frame, 0, rowCentre(lane.id, 0) + 6, name, { class: "mf-label mf-text", "font-weight": 600 });
    }
    CHECK_ROWS.forEach((name, row) => {
      if (row) kit.text(frame, 132, rowCentre("ci", row) + 5, name, { class: "mf-label mf-small mf-muted", "text-anchor": "end" });
    });
    kit.text(frame, 132, rowCentre("ci", 0) + 5, CHECK_ROWS[0], { class: "mf-label mf-small mf-muted", "text-anchor": "end" });
    kit.svg("line", { x1: PLOT.left, y1: AXIS, x2: PLOT.right, y2: AXIS, class: "mf-stroke mf-muted", "stroke-width": 1.5 }, frame);
    const first = Math.ceil(timeline.start / 600) * 600;
    for (let t = first; t <= timeline.start + timeline.length; t += 600) {
      const at = x(t - timeline.start);
      kit.svg("line", { x1: at, y1: AXIS, x2: at, y2: AXIS + 6, class: "mf-stroke mf-muted", "stroke-width": 1.5 }, frame);
      kit.text(frame, at, AXIS + 26, clock(t), { class: "mf-label mf-small mf-muted", "text-anchor": "middle" });
    }
    kit.text(frame, 0, AXIS + 26, "UTC, 2026-12-08", { class: "mf-label mf-small mf-muted" });
  };

  // Each actor draws one record and knows how it looks at playhead time t.
  const buildActors = (root, timeline, x, locale) => {
    const groups = timeline.events.filter((e) => e.type === "pr-work").map((e) => e.group);
    const waits = new Map(groups.map((group) => [group, union(
      timeline.events.filter((e) => e.group === group && (e.lane === "ci" || e.lane === "review")).map((e) => [e.t0, e.t1])
    )]));
    const layers = ["spans", "ticks", "marks"].map(() => kit.svg("g", {}, root));
    const actors = [];
    const pop = (node, at, cx, cy, radius) => ({
      update(t, displayRate) {
        const since = (t - at) / displayRate;
        const scale = since < 0 ? 0 : since < POP ? 1 + 0.55 * Math.sin(Math.PI * (since / POP)) : 1;
        kit.set(node, { transform: `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${(scale * radius).toFixed(3)})` });
      }
    });
    const marker = (shape, className, at, cy, radius) => {
      const node = kit.svg("g", { class: className }, layers[2]);
      if (shape === "ring") kit.svg("circle", { r: 1, class: "mf-stroke", "stroke-width": 2 / radius, fill: "var(--askr-slide-bg)" }, node);
      else if (shape === "diamond") kit.svg("path", { d: "M0 -1.3 L1.3 0 L0 1.3 L-1.3 0 Z", class: "mf-fill" }, node);
      else kit.svg("circle", { r: 1, class: "mf-fill" }, node);
      actors.push(pop(node, at, x(at), cy, radius));
      return node;
    };
    const grow = (rect, t0, t1, minimum = 0) => ({
      update(t) {
        const width = t < t0 ? 0 : Math.max(minimum, x(Math.min(t, t1)) - x(t0));
        kit.set(rect, { width: width.toFixed(2), opacity: t < t0 ? 0 : 1 });
      }
    });

    for (const event of timeline.events) {
      const cy = rowCentre(event.lane, rowOf(event, groups));
      if (event.type === "pr-work") {
        const track = kit.svg("rect", { x: x(event.t0), y: cy - 6, height: 12, rx: 3, class: "mf-fill mf-accent", opacity: 0 }, layers[0]);
        track.style.fillOpacity = "0.3";
        actors.push(grow(track, event.t0, event.t1));
        let cursor = event.t0;
        for (const [start, end] of [...waits.get(event.group), [event.t1, event.t1]]) {
          const from = Math.max(cursor, event.t0);
          const to = Math.min(start, event.t1);
          if (to > from) {
            const work = kit.svg("rect", { x: x(from), y: cy - 6, height: 12, rx: 3, class: "mf-fill mf-accent", opacity: 0 }, layers[0]);
            actors.push(grow(work, from, to));
          }
          cursor = Math.max(cursor, end);
        }
        const label = kit.text(layers[2], x(event.t0) - 8, cy + 6, event.group, { class: "mf-label mf-small mf-text", "text-anchor": "end", opacity: 0 });
        actors.push({ update: (t) => kit.set(label, { opacity: t >= event.t0 ? 1 : 0 }) });
      } else if (event.type === "pr-opened") {
        marker("ring", "mf-accent", event.t0, cy, 4.5);
      } else if (event.type === "pr-merged") {
        marker("dot", "mf-accent", event.t0, cy, 5.5);
      } else if (event.lane === "ci") {
        const tick = kit.svg("rect", { x: x(event.t0), y: cy - 6, height: 12, rx: 1.5, class: `mf-fill ${OUTCOME_CLASS[event.outcome] ?? "mf-muted"}`, opacity: 0 }, layers[1]);
        if (event.outcome === "cancelled") kit.set(tick, { class: "mf-stroke mf-muted", "stroke-width": 1.2 });
        actors.push(grow(tick, event.t0, event.t1, 3));
      } else if (event.lane === "review") {
        const span = kit.svg("rect", { x: x(event.t0), y: cy - 6, height: 12, rx: 2, class: "mf-fill askr-hl-2", opacity: 0 }, layers[1]);
        actors.push(grow(span, event.t0, event.t1, 3));
        if (event.outcome === "findings") {
          marker("diamond", "askr-hl-3", event.t1, cy - 16, 5);
          const note = kit.text(layers[2], x(event.t1) + 9, cy - 10, "P1 finding", { class: "mf-label mf-small askr-hl-3", opacity: 0 });
          actors.push({ update: (t) => kit.set(note, { opacity: t >= event.t1 ? 1 : 0 }) });
        }
      } else if (event.type === "deploy") {
        const span = kit.svg("rect", { x: x(event.t0), y: cy - 6, height: 12, rx: 2, class: "mf-fill askr-hl-4", opacity: 0 }, layers[1]);
        actors.push(grow(span, event.t0, event.t1, 3));
      } else if (event.type === "release") {
        marker("diamond", "mf-accent", event.t0, cy, 7);
        const note = kit.text(layers[2], x(event.t0) - 12, cy + 6, text(event.label, locale).replace(/^Published Askr /, ""), { class: "mf-label mf-small mf-text", "text-anchor": "end", opacity: 0 });
        actors.push({ update: (t) => kit.set(note, { opacity: t >= event.t0 ? 1 : 0 }) });
      } else if (event.type === "issue-opened") {
        marker("ring", "mf-accent", event.t0, cy, isTopic(timeline, event) ? 7 : 5);
      } else if (event.type === "issue-closed") {
        marker("dot", "mf-accent", event.t0, cy, isTopic(timeline, event) ? 7 : 5);
      } else if (event.type === "panel" || event.type === "history") {
        const tick = kit.svg("line", { x1: x(event.t0), x2: x(event.t0), y1: cy - 9, y2: cy + 9, class: "mf-stroke mf-text", "stroke-width": 1.5, opacity: 0 }, layers[1]);
        actors.push({ update: (t) => kit.set(tick, { opacity: t >= event.t0 ? 0.7 : 0 }) });
      }
    }
    return actors;
  };

  const isTopic = (timeline, event) => event.url === timeline.data.source.topic;
  const milestonesOf = (timeline, locale) => timeline.events.flatMap((event) => {
    if (isTopic(timeline, event) && event.type.startsWith("issue-")) return [{ t: event.t0, text: text(event.label, locale) }];
    if (event.type === "pr-merged") return [{ t: event.t0, text: `${event.group} merged${event.label.en.endsWith("main") ? " into main" : ""}` }];
    if (event.type === "release") return [{ t: event.t0, text: text(event.label, locale).replace(/^Published Askr /, "") + " released" }];
    if (event.outcome === "findings") return [{ t: event.t1, text: `P1 finding on ${event.group}` }];
    return [];
  }).sort((a, b) => a.t - b.t);

  const countersAt = (timeline, t) => {
    const done = (event) => (event.t1 ?? event.t0) <= t;
    const count = (test) => timeline.events.filter((event) => test(event) && done(event)).length;
    return {
      issues: count((e) => e.type === "issue-closed"),
      merged: count((e) => e.type === "pr-merged"),
      passed: count((e) => e.lane === "ci" && e.outcome === "success"),
      failed: count((e) => e.lane === "ci" && e.outcome === "failure"),
      cancelled: count((e) => e.lane === "ci" && e.outcome === "cancelled"),
      reviews: count((e) => e.lane === "review")
    };
  };

  window.AskrMotion.define("agent-timeline", (host, ctx) => {
    const layout = html("div", { class: "tl-layout" }, host);
    const main = html("div", { class: "tl-main" }, layout);
    const side = html("div", { class: "tl-side" }, layout);
    const root = kit.canvas(main, WIDTH, 400, "Timeline lanes for the Lead, implementer PRs, CI checks, Codex review and release, with a playhead.");
    const status = kit.text(root, PLOT.left, 180, "Loading the timeline…", { class: "mf-label mf-muted" });

    let timeline = null;
    let actors = [];
    let time = 0;
    let playing = true;
    let last = null;
    let rate = 1;
    let refresh = () => {};
    let button = null;

    const render = () => {
      if (!timeline) return;
      for (const actor of actors) actor.update(time, rate);
      refresh();
      host.dataset.playhead = time.toFixed(1);
    };

    const setPlaying = (value) => {
      playing = value;
      if (!button) return;
      button.textContent = value ? "Pause" : "Play";
      button.setAttribute("aria-pressed", String(!value));
    };

    const build = (data) => {
      timeline = readTimeline(data);
      rate = timeline.length / PLAYBACK;
      status.remove();
      const x = (t) => PLOT.left + ((PLOT.right - PLOT.left) * t) / timeline.length;
      drawFrame(root, timeline, x, ctx.locale);
      actors = buildActors(root, timeline, x, ctx.locale);
      const playhead = kit.svg("g", { class: "mf-accent" }, root);
      kit.svg("line", { x1: 0, y1: 2, x2: 0, y2: AXIS, class: "mf-stroke", "stroke-width": 2 }, playhead);
      kit.svg("circle", { cx: 0, cy: AXIS, r: 6, class: "mf-fill" }, playhead);
      actors.push({ update: (t) => kit.set(playhead, { transform: `translate(${x(t).toFixed(1)} 0)` }) });

      const controls = html("div", { class: "tl-controls mf-controls" }, main);
      button = html("button", { type: "button", class: "mf-button", "aria-pressed": "false" }, controls, "Pause");
      button.hidden = ctx.still; // nothing plays in a still view; scrubbing still works
      kit.keepKeys(button, [" ", "Enter"]);
      button.addEventListener("click", () => {
        if (!playing && time >= timeline.length) time = 0;
        setPlaying(!playing);
        last = null;
      });
      const legend = html("div", { class: "tl-legend" }, controls);
      for (const [className, label] of [
        ["tl-key-work", "working"], ["tl-key-wait", "waiting on CI or review"], ["tl-key-pass", "check passed"],
        ["tl-key-cancel", "cancelled"], ["tl-key-review", "Codex review"], ["tl-key-deploy", "Pages deploy"]
      ]) {
        const item = html("span", {}, legend);
        html("i", { class: className, "aria-hidden": "true" }, item);
        item.append(label);
      }
      const usage = timeline.data.usage;
      const quote = html("p", { class: "tl-usage mf-source" }, main);
      quote.append("Usage as recorded: ");
      quote.append(usage.tokens.map((item) => `${text(item.label, ctx.locale)} ${item.value}`).join(" · "));
      quote.append(` ${text(usage.unit, ctx.locale)}. ${usage.notes.map((note) => text(note, ctx.locale)).join(" ")} `);
      html("a", { href: usage.source }, quote, "Source");

      const counters = html("dl", { class: "tl-counters" }, side);
      const cell = (label) => {
        const box = html("div", {}, counters);
        const value = html("dd", {}, box);
        html("dt", {}, box, label);
        return value;
      };
      const issues = cell("Issues closed");
      const merged = cell("PRs merged");
      const passed = cell("checks passed");
      const failed = cell("failed / cancelled");
      const reviews = cell("Codex review rounds");
      const span = cell("elapsed (h:mm)");
      const speed = html("p", { class: "tl-speed mf-source" }, side, `Playback ×${Math.round(rate)}: ${PLAYBACK} s for ${elapsed(timeline.length)}.`);
      speed.title = "Real time divided by playback time";
      html("p", { class: "tl-heading" }, side, "Milestones");
      const list = html("ol", { class: "tl-milestones" }, side);
      const items = milestonesOf(timeline, ctx.locale).map((milestone) => {
        const item = html("li", {}, list);
        const jump = html("button", { type: "button" }, item);
        html("span", { class: "tl-time" }, jump, clock(timeline.start + milestone.t));
        jump.append(milestone.text);
        kit.keepKeys(jump, [" ", "Enter"]);
        jump.addEventListener("click", () => {
          time = milestone.t;
          setPlaying(false);
          render();
        });
        return { item, t: milestone.t };
      });
      const totals = countersAt(timeline, Infinity);
      refresh = () => {
        const now = countersAt(timeline, time);
        issues.textContent = `${now.issues}/${totals.issues}`;
        merged.textContent = `${now.merged}/${totals.merged}`;
        passed.textContent = String(now.passed);
        failed.textContent = `${now.failed} / ${now.cancelled}`;
        reviews.textContent = String(now.reviews);
        span.textContent = elapsed(time);
        for (const entry of items) entry.item.toggleAttribute("data-passed", entry.t <= time);
        quote.toggleAttribute("data-shown", time >= timeline.length);
      };

      // Scrub by dragging anywhere over the lanes or the time axis.
      const scrub = (event) => {
        const box = root.getBoundingClientRect();
        const local = ((event.clientX - box.left) / box.width) * WIDTH;
        time = kit.clamp((local - PLOT.left) / (PLOT.right - PLOT.left)) * timeline.length;
        render();
      };
      root.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) return;
        root.setPointerCapture(event.pointerId);
        setPlaying(false);
        scrub(event);
      });
      root.addEventListener("pointermove", (event) => {
        if (root.hasPointerCapture(event.pointerId)) scrub(event);
      });
      if (ctx.still) time = timeline.length;
      render();
    };

    fetch(host.dataset.timeline)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then(build)
      .catch((error) => {
        kit.write(status, "The timeline file could not be loaded; serve the deck over HTTP.");
        console.error("Askr motion figure \"agent-timeline\" could not load its data.", error);
      });

    return {
      start() {
        time = 0;
        last = null;
        if (button) button.hidden = false;
        setPlaying(true);
        ctx.frame((now) => {
          const dt = last === null ? 0 : now - last;
          last = now;
          if (playing && timeline) {
            time = Math.min(timeline.length, time + dt * rate);
            if (time >= timeline.length) setPlaying(false);
          }
          render();
        });
      },
      stop() {
        time = 0;
      },
      redraw: render,
      still() {
        if (button) button.hidden = true;
        if (timeline) time = timeline.length;
        render();
      }
    };
  });
})();
