// Agent round: reads the deck's two records once and fills the numbers in the text.
//
// The records are JSON inside the slides, never fetched: the askr-timeline/1
// record of slide 2 and the round facts (usage and review findings) of slide 3.
// Both come from build_timeline.py. This script adds up the timeline's spans
// per problem (the first `work` span is the build, later ones are fix rounds,
// `wait` spans are waiting), joins the usage rows to problems, and fills every
// element marked data-round="name" with the matching number. It publishes the
// result as window.AgentRound for the figures. It runs before Reveal starts, so
// print copies and presenter previews already carry the numbers.
(() => {
  const locale = document.documentElement.lang === "zh-TW" ? "zh-TW" : "en";
  const json = (selector) => {
    const node = document.querySelector(selector);
    if (!node) throw new Error(`agent-round: missing ${selector}`);
    return JSON.parse(node.textContent);
  };
  const timeline = json('[data-askr-motion="askr-timeline"] script[type="application/json"]');
  const facts = json("script.round-facts");
  const seconds = (value) => Date.parse(value) / 1000;
  const say = (value) => (typeof value === "string" ? value : value[locale] ?? value.en);
  const minutes = (event) => (seconds(event.end) - seconds(event.start)) / 60;

  const rows = timeline.problems.map((problem) => {
    const events = timeline.events
      .filter((event) => event.problem === problem.id)
      .sort((a, b) => seconds(a.start) - seconds(b.start));
    const time = { build: 0, wait: 0, fix: 0 };
    let worked = false;
    for (const event of events) {
      if (event.type === "wait") time.wait += minutes(event);
      else if (event.type === "work") {
        time[worked ? "fix" : "build"] += minutes(event);
        worked = true;
      }
    }
    return {
      id: problem.id,
      label: say(problem.label),
      refs: problem.refs ?? [],
      time,
      total: time.build + time.wait + time.fix,
      delivered: events.some((event) => event.type === "merge" || event.type === "release"),
      reviews: events.filter((event) => event.type === "review")
    };
  });

  // Usage rows that name several problems, or share one, form one group: the
  // record gives a single figure for the whole group.
  const groups = [];
  for (const row of facts.usage.rows.filter((entry) => entry.problems.length)) {
    const joined = { problems: new Set(row.problems), tokens: row.tokens };
    for (const group of groups.filter((entry) => row.problems.some((id) => entry.problems.has(id)))) {
      group.problems.forEach((id) => joined.problems.add(id));
      joined.tokens += group.tokens;
      groups.splice(groups.indexOf(group), 1);
    }
    groups.push(joined);
  }
  for (const row of rows) {
    const group = groups.find((entry) => entry.problems.has(row.id));
    row.tokens = group ? { total: group.tokens, shared: group.problems.size > 1 } : null;
  }

  const events = timeline.events;
  const reviews = events.filter((event) => event.type === "review");
  const motion = reviews.filter((event) => event.problem === facts.directionChecks.problem);
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const share = (kind) => Math.round((100 * rows.reduce((sum, row) => sum + row.time[kind], 0)) / total);
  const summary = {
    problems: rows.length,
    delivered: rows.filter((row) => row.delivered).length,
    merged: events.filter((event) => event.type === "merge").length,
    rounds: reviews.length,
    roundsFound: reviews.filter((event) => event.outcome === "findings").length,
    motionRounds: motion.length,
    motionFound: motion.filter((event) => event.outcome === "findings").length,
    findings: facts.findings.length,
    hours: ((seconds(timeline.interval.end) - seconds(timeline.interval.start)) / 3600).toFixed(1),
    tokens: `${facts.usage.models.totalMillion}M`,
    opus: `${facts.usage.models.opusMillion}M`,
    sonnet: `${facts.usage.models.sonnetMillion}M`,
    workShare: share("build"),
    waitShare: share("wait"),
    fixShare: share("fix")
  };
  for (const node of document.querySelectorAll("[data-round]")) {
    const value = summary[node.dataset.round];
    if (value === undefined) throw new Error(`agent-round: no number named ${node.dataset.round}`);
    node.textContent = value;
  }
  window.AgentRound = { locale, timeline, facts, rows, summary, say };
})();
