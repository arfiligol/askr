// Agent round: the three figures that are not the built-in askr-timeline.
//
// - cover-lapse: a faint copy of the replay draws itself once under the title.
// - round-bars: per problem, working, waiting and fix rounds as stacked bars,
//   with the recorded tokens; every number comes from window.AgentRound.
// - review-findings: Codex findings by category, and the motion runtime's
//   review rounds with the two direction checks.
// Colours are classes that set `color`; shapes paint with currentColor, so
// palettes and modes apply live. Each figure's resting frame is its end state.
(() => {
  const NS = "http://www.w3.org/2000/svg";
  const data = window.AgentRound;
  if (!data) throw new Error("agent-round: round-data.js must load before round-figures.js");
  const { locale, rows, facts, timeline } = data;
  const zh = locale === "zh-TW";
  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
  const ease = (u) => 1 - (1 - clamp(u)) ** 3;
  const seconds = (value) => Date.parse(value) / 1000;

  const svg = (tag, attributes = {}, parent = null) => {
    const node = document.createElementNS(NS, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    parent?.append(node);
    return node;
  };
  const text = (parent, x, y, content, attributes = {}) => {
    const node = svg("text", { x, y, ...attributes }, parent);
    node.textContent = content;
    return node;
  };
  const link = (parent, url, title) => {
    const anchor = svg("a", { href: url, target: "_blank", rel: "noopener" }, parent);
    svg("title", {}, anchor).textContent = title;
    return anchor;
  };
  const canvas = (host, width, height, name) => {
    const root = svg("svg", { viewBox: `0 0 ${width} ${height}`, class: "ar-canvas", role: "img", "aria-label": name });
    host.replaceChildren(root);
    return root;
  };
  const emWidth = (value) => [...value].reduce((sum, char) => sum + (char.codePointAt(0) > 0x2e80 ? 1 : 0.56), 0);
  const splitLabel = (value, em, width) => {
    if (emWidth(value) * em <= width) return [value];
    const cjk = !value.includes(" ");
    const pieces = cjk ? [...value] : value.split(" ");
    const join = (parts) => parts.join(cjk ? "" : " ");
    let best = 1;
    let gap = Infinity;
    for (let i = 1; i < pieces.length; i += 1) {
      const diff = Math.abs(emWidth(join(pieces.slice(0, i))) - emWidth(join(pieces.slice(i))));
      if (diff < gap) [best, gap] = [i, diff];
    }
    return [join(pieces.slice(0, best)), join(pieces.slice(best))];
  };
  const duration = (value) => {
    const whole = Math.round(value);
    if (whole < 60) return zh ? `${whole} 分鐘` : `${whole} min`;
    const [hours, rest] = [Math.floor(whole / 60), whole % 60];
    return zh ? `${hours} 小時 ${rest} 分` : `${hours} h ${rest} min`;
  };
  const kilo = (tokens) => `≈${tokens >= 1e6 ? `${(tokens / 1e6).toFixed(2)}M` : `${Math.round(tokens / 1000)}k`}`;

  // ---- Cover: the replay as a faint drawing ----

  // Quarto builds the title slide from metadata, so this adds the speaker notes
  // (written in the deck's include-after-body as <aside data-ar-notes-for>) and
  // the figure host to it.
  const cover = document.getElementById("title-slide");
  if (cover) {
    const notes = document.querySelector('aside.notes[data-ar-notes-for="title-slide"]');
    if (notes) cover.append(notes);
    const lapse = document.createElement("div");
    lapse.className = "ar-cover-lapse";
    lapse.dataset.askrMotion = "cover-lapse";
    lapse.setAttribute("aria-hidden", "true");
    cover.prepend(lapse);
  }

  const WIDTH = 1138;
  const HEIGHT = 230;
  const DRAW = 2.6; // seconds to draw the cover once
  window.AskrMotion.define("cover-lapse", (host, ctx) => {
    const root = canvas(host, WIDTH, HEIGHT, "");
    root.setAttribute("aria-hidden", "true");
    root.removeAttribute("role");
    root.setAttribute("preserveAspectRatio", "xMinYMid meet");
    const group = svg("g", { class: "ar-accent", opacity: 0.28 }, root);
    const start = seconds(timeline.interval.start);
    const length = seconds(timeline.interval.end) - start;
    const pitch = (HEIGHT - 16) / rows.length;
    const bars = [];
    rows.forEach((row, index) => {
      for (const event of timeline.events.filter((entry) => entry.problem === row.id && (entry.type === "work" || entry.type === "wait"))) {
        const x = ((seconds(event.start) - start) / length) * WIDTH;
        const width = Math.max(2, ((seconds(event.end) - seconds(event.start)) / length) * WIDTH);
        const rect = svg("rect", { x, y: 8 + index * pitch, height: pitch * 0.5, rx: 2, class: `ar-fill${event.type === "wait" ? " ar-soft" : ""}` }, group);
        bars.push({ rect, x, width });
      }
    });
    const draw = (progress) => {
      const edge = progress * WIDTH;
      for (const { rect, x, width } of bars) rect.setAttribute("width", clamp(edge - x, 0, width).toFixed(1));
    };
    draw(1);
    return {
      start() {
        ctx.frame((elapsed) => draw(ease(elapsed / DRAW)));
      },
      still() {
        draw(1);
      }
    };
  });

  // ---- Slide 3: where the time went ----

  const BARS = { width: 1090, row: 34, top: 24, labelWidth: 250, refsRight: 350, barX: 362, barWidth: 450, totalX: 828 };
  const KINDS = [
    ["build", "ar-accent", ""],
    ["wait", "ar-accent", " ar-soft"],
    ["fix", "askr-hl-3", ""]
  ];
  window.AskrMotion.define("round-bars", (host, ctx) => {
    const name = zh ? "每個問題的工作、等待與修正時間" : "Working, waiting and fix time per problem";
    const root = canvas(host, BARS.width, BARS.top + BARS.row * rows.length, name);
    const words = zh
      ? { time: "時間（估計）", total: "合計", tokens: "用量（token）", none: "未計入" }
      : { time: "Time (estimated)", total: "Total", tokens: "Tokens (recorded)", none: "not recorded" };
    text(root, BARS.barX, 12, words.time, { class: "ar-word ar-small ar-muted" });
    text(root, BARS.totalX, 12, words.total, { class: "ar-word ar-small ar-muted" });
    text(root, BARS.width, 12, words.tokens, { class: "ar-word ar-small ar-muted", "text-anchor": "end" });
    const scale = BARS.barWidth / Math.max(...rows.map((row) => row.total));
    const segments = [];
    rows.forEach((row, index) => {
      const top = BARS.top + index * BARS.row;
      if (index) svg("line", { x1: 0, x2: BARS.width, y1: top, y2: top, class: "ar-stroke ar-line", "stroke-width": 1 }, root);
      const lines = splitLabel(row.label, 15.5, BARS.labelWidth);
      const group = svg("g", { class: "ar-text" }, root);
      svg("title", {}, group).textContent = `${row.label} (${row.refs.map((ref) => `#${ref.number}`).join(" · ")})`;
      lines.forEach((line, i) => text(group, 0, top + (lines.length === 1 ? 21 : 14 + i * 16), line, { class: "ar-word", "font-size": 15.5 }));
      // Issue and PR numbers are secondary: small, muted, right-aligned in their own column.
      let edge = BARS.refsRight;
      for (const ref of [...row.refs].reverse()) {
        const label = `#${ref.number}`;
        const anchor = link(root, ref.url, label);
        text(anchor, edge, top + 21, label, { class: "ar-word ar-small ar-muted", "text-anchor": "end" });
        edge -= 8 + 7.4 * label.length;
      }
      let cursor = BARS.barX;
      for (const [kind, colour, soft] of KINDS) {
        const width = row.time[kind] * scale;
        const rect = svg("rect", { x: cursor, y: top + 8, height: 18, rx: 2, class: `${colour} ar-fill${soft}`, width }, root);
        segments.push({ rect, width });
        cursor += width;
      }
      text(root, BARS.totalX, top + 22, duration(row.total), { class: "ar-word ar-text" });
      const tokens = row.tokens ? `${kilo(row.tokens.total)}${row.tokens.shared ? " *" : ""}` : words.none;
      text(root, BARS.width, top + 22, tokens, { class: `ar-word ${row.tokens ? "ar-text" : "ar-muted"}`, "text-anchor": "end" });
    });
    const grow = (progress) => {
      for (const { rect, width } of segments) rect.setAttribute("width", (width * progress).toFixed(1));
    };
    return {
      start() {
        ctx.frame((elapsed) => grow(ease(elapsed / 1.1)));
      },
      still() {
        grow(1);
      }
    };
  });

  // ---- Slide 4: what the reviews caught ----

  const FINDINGS = { width: 1090, row: 31, labelWidth: 330, aboutX: 470, square: 20, gap: 7, stripTop: 232 };
  window.AskrMotion.define("review-findings", (host) => {
    const strip = reviewStrip();
    const height = FINDINGS.stripTop + 150;
    const name = zh ? "審查發現依類別排列，以及動畫能力的審查輪次" : "Review findings by category, and the motion runtime's review rounds";
    const root = canvas(host, FINDINGS.width, height, name);
    const found = facts.findings;
    const heading = (y, value) => text(root, 0, y, value, { class: "ar-word ar-small ar-strong ar-muted" });
    heading(12, zh ? `審查發現（共 ${found.length} 項，依類別）` : `Findings by category (${found.length} in all)`);
    const key = (x, kind, words) => {
      svg("rect", { x, y: 3, width: 10, height: 10, rx: 1, class: `${kind === "motion" ? "askr-hl-3" : "ar-muted"} ar-fill` }, root);
      text(root, x + 16, 12, words, { class: "ar-word ar-small ar-muted" });
    };
    key(FINDINGS.aboutX, "motion", zh ? "動畫能力（PR #130）" : "motion runtime (PR #130)");
    key(FINDINGS.aboutX + 210, "other", zh ? "其他 PR" : "other pull requests");
    const categories = facts.categories
      .map((category) => ({ category, items: found.filter((finding) => finding.category === category.id) }))
      .sort((a, b) => b.items.length - a.items.length);
    categories.forEach(({ category, items }, index) => {
      const top = 26 + index * FINDINGS.row;
      text(root, 0, top + 16, data.say(category.label), { class: "ar-word ar-text" });
      items.forEach((finding, i) => {
        const motion = finding.problem === facts.directionChecks.problem;
        const anchor = link(root, finding.url, `PR #${finding.pull} · ${finding.priority ?? ""}`.trim());
        const x = FINDINGS.labelWidth + i * (FINDINGS.square + FINDINGS.gap);
        svg("rect", { x, y: top, width: FINDINGS.square, height: FINDINGS.square, rx: 2, class: `${motion ? "askr-hl-3" : "ar-muted"} ar-fill` }, anchor);
      });
      text(root, FINDINGS.labelWidth + items.length * (FINDINGS.square + FINDINGS.gap) + 4, top + 16, String(items.length), { class: "ar-word ar-text ar-strong" });
      text(root, FINDINGS.aboutX, top + 16, data.say(category.about), { class: "ar-word ar-small ar-muted" });
    });
    drawStrip(root, strip);
  });

  // Seven rounds of the motion pull request: their findings, and where the two
  // direction checks fell between them.
  function reviewStrip() {
    const motion = timeline.events
      .filter((event) => event.problem === facts.directionChecks.problem && event.type === "review")
      .sort((a, b) => seconds(a.start) - seconds(b.start));
    return motion.map((review) => ({
      findings: facts.findings.filter((finding) => finding.problem === facts.directionChecks.problem && seconds(finding.created) >= seconds(review.start) && seconds(finding.created) <= seconds(review.end) + 60).length
    }));
  }
  function drawStrip(root, rounds) {
    const top = FINDINGS.stripTop;
    const left = 70;
    const step = (FINDINGS.width - 2 * left) / (rounds.length - 1);
    const x = (index) => left + index * step;
    const motionName = zh ? `動畫能力的審查，共 ${rounds.length} 輪` : `The motion runtime: ${rounds.length} review rounds`;
    text(root, 0, top, motionName, { class: "ar-word ar-small ar-strong ar-muted" });
    const middle = top + 60;
    svg("line", { x1: x(0), x2: x(rounds.length - 1), y1: middle, y2: middle, class: "ar-stroke ar-line", "stroke-width": 3 }, root);
    const checks = zh
      ? ["第 1 次方向檢查：照原方向", "第 2 次方向檢查：換做法"]
      : ["Direction check 1: stay the course", "Direction check 2: change the approach"];
    facts.directionChecks.afterRound.forEach((after, index) => {
      const at = (x(after - 1) + x(after)) / 2;
      svg("line", { x1: at, x2: at, y1: middle - 34, y2: middle + 70, class: "ar-stroke ar-muted", "stroke-width": 1.5, "stroke-dasharray": "4 4" }, root);
      text(root, at, middle + 90, checks[index], { class: "ar-word ar-small ar-text ar-strong", "text-anchor": "middle" });
    });
    rounds.forEach((round, index) => {
      const cx = x(index);
      if (round.findings) {
        svg("path", { d: `M${cx} ${middle - 14} L${cx + 14} ${middle} L${cx} ${middle + 14} L${cx - 14} ${middle} Z`, class: "askr-hl-3 ar-fill" }, root);
        text(root, cx, middle - 22, zh ? `${round.findings} 項發現` : `${round.findings} finding${round.findings > 1 ? "s" : ""}`, { class: "ar-word ar-small ar-text", "text-anchor": "middle" });
      } else {
        svg("circle", { cx, cy: middle, r: 12, class: "askr-hl-1 ar-fill" }, root);
        svg("path", { d: `M${cx - 5} ${middle} l4 4 l7 -8`, class: "ar-stroke ar-surface", "stroke-width": 2.5 }, root);
        text(root, cx, middle - 22, zh ? "乾淨" : "clean", { class: "ar-word ar-small ar-text", "text-anchor": "middle" });
      }
      text(root, cx, middle + 34, zh ? `第 ${index + 1} 輪` : `Round ${index + 1}`, { class: "ar-word ar-small ar-muted", "text-anchor": "middle" });
    });
  }
})();
