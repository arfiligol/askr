// Askr interactive document prototype (askr#171).
//
// The page is an ordinary Quarto article. Inside `.askr-explore`, each
// level-2 section is a lane and each level-3 section is a concept. A concept's
// `.askr-next` list links to the concepts it leads to; those links are the
// map's edges. `.askr-explore-routes` lists questions, each followed by the
// concepts that answer it, in order.
//
// This script reads that article and, on a page wide enough, lays it out as a
// map beside a reading pane. Without it the article reads top to bottom with
// its links, prints and is searched as usual.
(() => {
  const root = document.querySelector('.askr-explore');
  if (!root) return;

  const zh = (document.documentElement.lang || '').toLowerCase().startsWith('zh');
  const T = zh
    ? {
        map: '知識地圖',
        start: '從一個問題開始',
        or: '或從地圖上任選一個概念。',
        from: '它從哪裡來',
        to: '它通往哪裡',
        none: '沒有',
        selected: '選取中',
        back: '回到問題',
        step: (i, n) => `第 ${i} 站，共 ${n} 站`,
        prev: '上一站',
        next: '下一站',
        exit: '結束這條路線',
      }
    : {
        map: 'Concept map',
        start: 'Start from a question',
        or: 'Or choose any concept on the map.',
        from: 'Comes from',
        to: 'Leads to',
        none: 'Nothing',
        selected: 'Selected',
        back: 'Back to the questions',
        step: (i, n) => `Stop ${i} of ${n}`,
        prev: 'Previous',
        next: 'Next',
        exit: 'Leave this route',
      };

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };
  const hashId = (href) => {
    if (!href || !href.startsWith('#')) return null;
    try {
      return decodeURIComponent(href.slice(1));
    } catch {
      return href.slice(1);
    }
  };

  // ---- Read the article -------------------------------------------------

  const lanes = [...root.querySelectorAll(':scope > section.level2')].map((section, index) => {
    const heading = section.querySelector(':scope > h2');
    return { index, section, title: heading ? heading.textContent.trim() : '' };
  });
  if (lanes.length < 2) return;

  const nodes = new Map();
  for (const lane of lanes) {
    for (const section of lane.section.querySelectorAll(':scope > section.level3')) {
      const heading = section.querySelector(':scope > h3');
      if (!section.id || !heading) continue;
      const titleNode = heading.cloneNode(true);
      titleNode.querySelectorAll('.anchor-section, .askr-label').forEach((n) => n.remove());
      nodes.set(section.id, {
        id: section.id,
        lane: lane.index,
        section,
        title: titleNode.textContent.trim(),
        labels: [...heading.querySelectorAll('.askr-label')].map((n) => n.cloneNode(true)),
        out: [],
        in: [],
      });
    }
  }

  const edges = [];
  for (const node of nodes.values()) {
    for (const item of node.section.querySelectorAll('.askr-next li')) {
      for (const link of item.querySelectorAll('a[href^="#"]')) {
        const target = nodes.get(hashId(link.getAttribute('href')));
        if (!target || target === node) continue;
        const edge = { from: node, to: target, item };
        edges.push(edge);
        node.out.push(edge);
        target.in.push(edge);
      }
    }
  }

  const routesBlock = root.querySelector('.askr-explore-routes');
  const routes = routesBlock
    ? [...routesBlock.querySelectorAll('li')]
        .map((item) => {
          const links = [...item.querySelectorAll('a[href^="#"]')];
          const path = links.map((a) => nodes.get(hashId(a.getAttribute('href')))).filter(Boolean);
          let question = '';
          for (const child of item.childNodes) {
            if (child.nodeType === 1 && child.matches('a')) break;
            if (child.nodeType === 1 && child.querySelector('a')) {
              question += child.textContent.split(links[0]?.textContent ?? '')[0];
              break;
            }
            question += child.textContent;
          }
          return { question: question.trim(), path };
        })
        .filter((route) => route.question && route.path.length)
    : [];

  // ---- Build the map and the pane ---------------------------------------

  const shell = el('div', 'askr-x');
  const map = el('nav', 'askr-x-map');
  map.setAttribute('aria-label', T.map);
  const lanesBox = el('div', 'askr-x-lanes');
  lanesBox.style.setProperty('--askr-x-lanes', lanes.length);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('askr-x-edges');
  svg.setAttribute('aria-hidden', 'true');
  lanesBox.append(svg);

  const chips = new Map();
  for (const lane of lanes) {
    const column = el('div', 'askr-x-lane');
    column.append(el('p', 'askr-x-lane-title', lane.title));
    const list = el('ul', 'askr-x-lane-list');
    for (const node of nodes.values()) {
      if (node.lane !== lane.index) continue;
      const item = el('li');
      const chip = el('a', 'askr-x-node');
      chip.href = `#${node.id}`;
      chip.dataset.id = node.id;
      chip.append(el('span', 'askr-x-node-title', node.title));
      for (const label of node.labels) chip.append(label.cloneNode(true));
      chip.append(el('span', 'askr-x-step'));
      item.append(chip);
      list.append(item);
      chips.set(node.id, chip);
    }
    column.append(list);
    lanesBox.append(column);
  }
  map.append(lanesBox);

  const legend = el('p', 'askr-x-legend');
  for (const [kind, text] of [
    ['current', T.selected],
    ['up', T.from],
    ['down', T.to],
  ]) {
    const key = el('span', `askr-x-key askr-x-key-${kind}`, text);
    legend.append(key);
  }
  map.append(legend);

  const pane = el('div', 'askr-x-pane');

  // The start view: the questions, as buttons that walk their route.
  const start = el('div', 'askr-x-start');
  start.append(el('h2', 'askr-x-start-title', T.start));
  const routeList = el('ol', 'askr-x-routes');
  routes.forEach((route, index) => {
    const item = el('li');
    const button = el('button', 'askr-x-route-button');
    button.type = 'button';
    button.append(el('span', 'askr-x-route-question', route.question));
    button.append(el('span', 'askr-x-route-path', route.path.map((n) => n.title).join(' → ')));
    button.addEventListener('click', () => startRoute(index));
    item.append(button);
    routeList.append(item);
  });
  start.append(routeList);
  start.append(el('p', 'askr-x-or', T.or));
  pane.append(start);

  // The route bar sits above the concept while a route is walked.
  const bar = el('div', 'askr-x-bar');
  bar.hidden = true;
  const barQuestion = el('p', 'askr-x-bar-question');
  const barStep = el('p', 'askr-x-bar-step');
  const barPrev = el('button', 'askr-x-bar-button', `← ${T.prev}`);
  const barNext = el('button', 'askr-x-bar-button askr-x-bar-next', `${T.next} →`);
  const barExit = el('button', 'askr-x-bar-exit', '×');
  for (const button of [barPrev, barNext, barExit]) button.type = 'button';
  barExit.setAttribute('aria-label', T.exit);
  barExit.title = T.exit;
  const barNav = el('div', 'askr-x-bar-nav');
  barNav.append(barStep, barPrev, barNext);
  const barTop = el('div', 'askr-x-bar-top');
  barTop.append(barQuestion, barExit);
  bar.append(barTop, barNav);
  pane.append(bar);

  const back = el('a', 'askr-x-back', `← ${T.back}`);
  back.href = '#';
  pane.append(back);

  // Each concept gets its lane as an eyebrow and its relations at the end.
  for (const node of nodes.values()) {
    const heading = node.section.querySelector(':scope > h3');
    heading.before(el('p', 'askr-x-eyebrow', lanes[node.lane].title));

    const relations = el('div', 'askr-x-relations');
    const up = el('div', 'askr-x-rel askr-x-rel-up');
    up.append(el('p', 'askr-x-rel-title', T.from));
    const upList = el('ul');
    for (const edge of node.in) {
      const item = el('li');
      const link = el('a', null, edge.from.title);
      link.href = `#${edge.from.id}`;
      item.append(link, el('span', 'askr-x-rel-note', edge.item.textContent.trim()));
      upList.append(item);
    }
    if (!node.in.length) upList.append(el('li', 'askr-x-rel-none', T.none));
    up.append(upList);

    const down = el('div', 'askr-x-rel askr-x-rel-down');
    down.append(el('p', 'askr-x-rel-title', T.to));
    const authored = node.section.querySelector('.askr-next');
    if (authored) down.append(authored);
    else {
      const empty = el('ul');
      empty.append(el('li', 'askr-x-rel-none', T.none));
      down.append(empty);
    }
    relations.append(up, down);
    node.section.append(relations);
  }

  if (routesBlock) routesBlock.remove();
  for (const lane of lanes) pane.append(lane.section);
  shell.append(map, pane);
  root.append(shell);
  root.classList.add('is-live');

  // ---- Edges --------------------------------------------------------------

  const NS = 'http://www.w3.org/2000/svg';
  const defs = document.createElementNS(NS, 'defs');
  for (const kind of ['base', 'up', 'down', 'route']) {
    const marker = document.createElementNS(NS, 'marker');
    marker.id = `askr-x-arrow-${kind}`;
    marker.setAttribute('viewBox', '0 0 10 10');
    marker.setAttribute('refX', '9');
    marker.setAttribute('refY', '5');
    marker.setAttribute('markerWidth', '7');
    marker.setAttribute('markerHeight', '7');
    marker.setAttribute('orient', 'auto');
    const tip = document.createElementNS(NS, 'path');
    tip.setAttribute('d', 'M 1 1.5 L 9 5 L 1 8.5 z');
    tip.setAttribute('class', `askr-x-tip askr-x-tip-${kind}`);
    marker.append(tip);
    defs.append(marker);
  }
  svg.append(defs);
  for (const edge of edges) {
    edge.path = document.createElementNS(NS, 'path');
    edge.path.setAttribute('class', 'askr-x-edge');
    svg.append(edge.path);
  }

  const drawEdges = () => {
    if (shell.classList.contains('is-stacked')) return;
    const box = lanesBox.getBoundingClientRect();
    svg.setAttribute('width', box.width);
    svg.setAttribute('height', box.height);
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    const rect = (node) => {
      const r = chips.get(node.id).getBoundingClientRect();
      return { left: r.left - box.left, right: r.right - box.left, y: r.top - box.top + r.height / 2 };
    };
    for (const edge of edges) {
      const a = rect(edge.from);
      const b = rect(edge.to);
      let d;
      if (edge.from.lane === edge.to.lane) {
        // Same lane: a small arc on the lane's right side.
        const x = Math.max(a.right, b.right);
        const bulge = Math.min(46, 14 + Math.abs(b.y - a.y) * 0.18);
        d = `M ${x} ${a.y} C ${x + bulge} ${a.y}, ${x + bulge} ${b.y}, ${x + 1.5} ${b.y}`;
      } else {
        const forward = edge.from.lane < edge.to.lane;
        const x1 = forward ? a.right : a.left;
        const x2 = forward ? b.left - 1.5 : b.right + 1.5;
        const dx = (x2 - x1) * 0.5;
        d = `M ${x1} ${a.y} C ${x1 + dx} ${a.y}, ${x2 - dx} ${b.y}, ${x2} ${b.y}`;
      }
      edge.path.setAttribute('d', d);
    }
  };

  // ---- State --------------------------------------------------------------

  let current = null;
  let route = null; // { index, step }

  const reach = (from, direction) => {
    // Breadth-first along edges in one direction; distance per concept.
    const seen = new Map();
    let frontier = [from];
    let distance = 0;
    while (frontier.length) {
      distance += 1;
      const next = [];
      for (const node of frontier) {
        for (const edge of direction === 'down' ? node.out : node.in) {
          const other = direction === 'down' ? edge.to : edge.from;
          if (other === from || seen.has(other)) continue;
          seen.set(other, distance);
          next.push(other);
        }
      }
      frontier = next;
    }
    return seen;
  };

  const paint = () => {
    const active = current != null;
    shell.classList.toggle('has-current', active);
    shell.classList.toggle('in-route', route != null);
    let up = new Map();
    let down = new Map();
    const onRoute = new Map();
    if (route) {
      routes[route.index].path.forEach((node, i) => {
        if (!onRoute.has(node)) onRoute.set(node, i + 1);
      });
    } else if (current) {
      up = reach(current, 'up');
      down = reach(current, 'down');
    }

    for (const node of nodes.values()) {
      const chip = chips.get(node.id);
      chip.classList.remove('is-current', 'is-up', 'is-down', 'is-route', 'is-dim');
      chip.removeAttribute('data-dist');
      chip.removeAttribute('aria-current');
      chip.querySelector('.askr-x-step').textContent = '';
      if (!active) continue;
      if (node === current) {
        chip.classList.add('is-current');
        chip.setAttribute('aria-current', 'location');
      }
      if (route) {
        if (onRoute.has(node)) {
          chip.classList.add('is-route');
          chip.querySelector('.askr-x-step').textContent = onRoute.get(node);
        } else chip.classList.add('is-dim');
      } else if (node !== current) {
        if (up.has(node)) {
          chip.classList.add('is-up');
          chip.dataset.dist = Math.min(up.get(node), 3);
        } else if (down.has(node)) {
          chip.classList.add('is-down');
          chip.dataset.dist = Math.min(down.get(node), 3);
        } else chip.classList.add('is-dim');
      }
    }

    const routePairs = new Set();
    if (route) {
      const path = routes[route.index].path;
      for (let i = 1; i < path.length; i += 1) {
        routePairs.add(`${path[i - 1].id}>${path[i].id}`);
        routePairs.add(`${path[i].id}>${path[i - 1].id}`);
      }
    }
    for (const edge of edges) {
      let kind = 'base';
      if (route) {
        if (routePairs.has(`${edge.from.id}>${edge.to.id}`)) kind = 'route';
      } else if (current) {
        const fromIn = edge.from === current || up.has(edge.from);
        const toIn = edge.to === current || up.has(edge.to);
        if (up.has(edge.from) && toIn && fromIn) kind = 'up';
        else if ((edge.from === current || down.has(edge.from)) && down.has(edge.to)) kind = 'down';
      }
      const near = edge.from === current || edge.to === current;
      edge.path.setAttribute(
        'class',
        `askr-x-edge askr-x-edge-${kind}${active && kind === 'base' ? ' is-dim' : ''}${near ? ' is-near' : ''}`,
      );
      edge.path.setAttribute('marker-end', `url(#askr-x-arrow-${kind})`);
    }

    for (const node of nodes.values()) node.section.classList.toggle('is-current', node === current);
    start.hidden = active;
    back.hidden = !active || route != null;

    bar.hidden = route == null;
    if (route) {
      const r = routes[route.index];
      barQuestion.textContent = r.question;
      barStep.textContent = T.step(route.step + 1, r.path.length);
      barPrev.disabled = route.step === 0;
      barNext.disabled = route.step === r.path.length - 1;
    }
  };

  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bringPaneIntoView = () => {
    const top = pane.getBoundingClientRect().top;
    const header = document.querySelector('#quarto-header')?.getBoundingClientRect().bottom ?? 0;
    if (top < header || shell.classList.contains('is-stacked')) {
      window.scrollBy({ top: top - header - 16, behavior: reduceMotion() ? 'auto' : 'smooth' });
    }
  };

  const select = (id, { push = true, keepRoute = false } = {}) => {
    const node = id ? nodes.get(id) : null;
    if (id && !node) return false;
    if (!keepRoute) route = null;
    current = node;
    if (push) {
      const url = node ? `#${node.id}` : window.location.pathname + window.location.search;
      history.pushState({ askrExplore: node ? node.id : null }, '', url);
    }
    paint();
    bringPaneIntoView();
    return true;
  };

  const startRoute = (index) => {
    route = { index, step: 0 };
    select(routes[index].path[0].id, { keepRoute: true });
  };
  const stepRoute = (delta) => {
    if (!route) return;
    const path = routes[route.index].path;
    route.step = Math.max(0, Math.min(path.length - 1, route.step + delta));
    select(path[route.step].id, { keepRoute: true });
  };
  barPrev.addEventListener('click', () => stepRoute(-1));
  barNext.addEventListener('click', () => stepRoute(1));
  barExit.addEventListener('click', () => {
    route = null;
    paint();
  });

  // Every in-page link to a concept selects it instead of jumping.
  root.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link === back) {
      event.preventDefault();
      route = null;
      select(null);
      return;
    }
    const id = hashId(link.getAttribute('href'));
    if (!nodes.has(id)) return;
    event.preventDefault();
    if (route) {
      const at = routes[route.index].path.findIndex((n) => n.id === id);
      if (at >= 0 && link.closest('.askr-x-map')) {
        route.step = at;
        select(id, { keepRoute: true });
        return;
      }
    }
    select(id);
  });
  window.addEventListener('popstate', () => select(hashId(window.location.hash), { push: false }));
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !current) return;
    if (document.querySelector('.modal.show, dialog[open]')) return;
    route = null;
    select(null);
  });

  // ---- Layout -------------------------------------------------------------

  const layout = () => {
    const stacked = shell.getBoundingClientRect().width < 880;
    shell.classList.toggle('is-stacked', stacked);
    drawEdges();
  };
  new ResizeObserver(layout).observe(shell);
  if (document.fonts?.ready) document.fonts.ready.then(layout);

  if (!select(hashId(window.location.hash), { push: false })) select(null, { push: false });
  window.scrollTo(0, 0);
  layout();
})();
