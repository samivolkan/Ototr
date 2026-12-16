// Layout coordinates are local to the chart. User panning and scaling never
// alter the parent relationships used by the directory and task counters.
export function orgLayout(m, s, mobile, compact = false) {
  const width = mobile ? 246 : 264,
    height = mobile ? 114 : compact ? 150 : 174;
  const gap = mobile ? 16 : 30,
    step = height + (mobile ? 18 : compact ? 65 : 90);
  const outlines = new Map(),
    positions = new Map(),
    paths = [];
  const children = (node) => (s.folded.has(node.id) ? [] : node.children);
  const trail = new Set();
  let head = m.nodes.get(s.selected);
  while (head) {
    trail.add(head.id);
    head = head === m.root ? null : m.nodes.get(head.parentId);
  }
  // Compact sibling subtrees by their actual left and right boundaries
  // at each level. Empty space under a leaf can fit a neighbour's children.
  const offset = new Map();
  for (const node of [...m.order].reverse()) {
    const contour = [],
      ids = children(node);
    if (!mobile)
      for (const id of ids) {
        const shape = outlines.get(id);
        let dx = 0;
        for (let d = 0; d < Math.min(shape.length, contour.length); d++)
          dx = Math.max(dx, contour[d].right + gap - shape[d].left);
        offset.set(id, dx);
        shape.forEach((range, d) => {
          if (!contour[d]) contour[d] = { left: range.left + dx, right: range.right + dx };
          else contour[d].right = Math.max(contour[d].right, range.right + dx);
        });
        outlines.delete(id);
      }
    const middle = offset.get(ids.at(-1)) / 2 || 0;
    for (const id of ids) offset.set(id, (offset.get(id) || 0) - middle);
    outlines.set(node.id, [
      { left: 0, right: width },
      ...contour.map((r) => ({
        left: r.left - middle,
        right: r.right - middle,
      })),
    ]);
  }
  const origins = new Map([[m.root.id, -Math.min(...outlines.get(m.root.id).map((r) => r.left))]]);
  let maxY = 0,
    maxX = 0;
  for (const node of m.order) {
    if (!origins.has(node.id)) continue;
    const left = origins.get(node.id);
    const x = mobile ? 22 * Math.min(node.depth, 6) : left;
    const y = mobile ? positions.size * step : node.depth * step;
    const here = { x, y, node };
    positions.set(node.id, here);
    maxY = Math.max(maxY, y + height);
    maxX = Math.max(maxX, x + width);
    for (const id of children(node)) {
      origins.set(id, left + offset.get(id));
    }
    const parent = positions.get(node.parentId);
    if (!parent) continue;
    const from = parent.x + width / 2,
      to = x + width / 2;
    const bottom = parent.y + height,
      elbow = y - (compact ? 24 : 40);
    const dir = Math.sign(to - from),
      r = Math.min(Math.abs(from - to) / 2, 14);
    const active = trail.has(node.id);
    const path = mobile
      ? `M${x - 13} ${parent.y + height / 2}V${y + height / 2 - 9}q0 9 9 9h4`
      : dir
        ? `M${from} ${bottom}V${elbow - r}q0 ${r} ${dir * r} ${r}H${to - dir * r}q${dir * r} 0 ${dir * r} ${r}V${y - 2}`
        : `M${from} ${bottom}V${y - 2}`;
    const arrow = active && !mobile ? ` M${to - 6} ${y - 10}l6 6 6 -6` : '';
    paths.push({ active, d: path + arrow });
  }
  // Paint the route last so shared portions are highlighted continuously.
  const lines = paths
    .sort((a, b) => Number(a.active) - Number(b.active))
    .map((p) => `<path d="${p.d}" class="${p.active ? 'og-lit' : ''}"/>`)
    .join('');
  return {
    width: maxX,
    height: maxY,
    cardWidth: width,
    cardHeight: height,
    positions,
    lines,
    trail,
    mobile,
  };
}

export function mountOrgCanvas(board, geom, s) {
  const stage = board.querySelector('.og-stage');
  const pct = board.parentElement.querySelector('.og-pct');
  const view = (s.viewport ??= { zoom: null, dx: 0, dy: 0 });
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
  let box;
  function position() {
    const w = board.clientWidth,
      h = board.clientHeight;
    if (!w || !h) return;
    const space = s.panel && !geom.mobile ? 362 : 0;
    const reservedTop = 22;
    // Leave room for the detached + below the last card at the current scale.
    const footer = geom.mobile ? 16 : geom.cardHeight < 174 ? 39 : 49;
    const area = Math.max(120, h - reservedTop - footer);
    const fit = Math.min((w - space - 40) / geom.width, area / geom.height, 1.1);
    const k = view.zoom ?? (geom.mobile ? Math.min(1, (w - 24) / geom.width) : s.fitAll ? fit : Math.max(0.5, fit));
    const px = geom.width * k,
      py = geom.height * k;
    const node = geom.positions.get(s.selected);
    let x = (w - space - px) / 2,
      y = reservedTop + Math.max(0, (area - py) / 2);
    if (node && (s.panel || s.locate)) {
      if ((space || s.locate) && px > w - space - 36)
        x = clamp(
          (w - space) / 2 - (node.x + geom.cardWidth / 2) * k,
          Math.min(x, w - space - px - 22),
          Math.max(x, 22),
        );
      y = clamp(reservedTop + area / 2 - (node.y + geom.cardHeight / 2) * k, Math.min(y, reservedTop + area - py), y);
    }
    view.dx = clamp(view.dx, Math.min(0, w - space - px - x - 36), Math.max(0, 36 - x));
    view.dy = clamp(view.dy, Math.min(0, h - Math.max(footer * k, 24) - py - y), Math.max(0, reservedTop - y));
    box = { x: x + view.dx, y: y + view.dy, k };
    stage.style.transform = `translate(${box.x}px, ${box.y}px) scale(${k})`;
    if (pct) pct.textContent = Math.round(k * 100) + '%';
    stage.style.visibility = 'visible';
    s.scale = k;
    const menu = board.querySelector('.og-card .og-context');
    if (menu) {
      const limit = board.getBoundingClientRect();
      menu.style.transform = '';
      const r = menu.getBoundingClientRect();
      const offset = Math.min(0, limit.bottom - 8 - r.bottom) + Math.max(0, limit.top + 8 - r.top);
      menu.style.transform = 'translateY(' + offset / k + 'px)';
    }
  }
  position();
  const obs = new ResizeObserver(position);
  obs.observe(board);
  board.addEventListener('org-drag-pan', ({ detail: { dx, dy } }) => {
    view.dx += dx;
    view.dy += dy;
    position();
  });
  let drag = null,
    moved = false;
  board.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) return;
    moved = false;
    if (
      e.button !== 0 ||
      e.target.closest('.og-context, input, .og-handle, .og-insert') ||
      (e.pointerType === 'mouse' && e.target.closest('.og-card:not(.og-main) .og-face'))
    )
      return;
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      dx: view.dx,
      dy: view.dy,
    };
  });
  board.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId || !e.buttons) return;
    const x = e.clientX - drag.x,
      y = e.clientY - drag.y;
    if (!moved && Math.hypot(x, y) < 5) return;
    if (!moved) board.setPointerCapture(e.pointerId);
    moved = true;
    board.classList.add('og-moving');
    view.dx = drag.dx + x;
    view.dy = drag.dy + y;
    position();
  });
  const stop = (e) => {
    if (drag?.id !== e.pointerId) return;
    drag = null;
    board.classList.remove('og-moving');
  };
  board.addEventListener('pointerup', stop);
  board.addEventListener('pointercancel', stop);
  board.addEventListener(
    'click',
    (e) => {
      if (moved && e.detail) {
        e.preventDefault();
        e.stopPropagation();
        moved = false;
      }
    },
    true,
  );
  board.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      view.dx -= e.deltaX + (e.shiftKey ? e.deltaY : 0);
      view.dy -= e.shiftKey ? 0 : e.deltaY;
      position();
    },
    { passive: false },
  );
  board.addEventListener('keydown', (e) => {
    const vector = {
      ArrowLeft: [1, 0],
      ArrowRight: [-1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    }[e.key];
    if (!vector) return;
    e.preventDefault();
    view.dx += vector[0] * 72;
    view.dy += vector[1] * 72;
    position();
  });
  board.addEventListener('focusin', (e) => {
    if (!e.target.matches(':focus-visible') || !box) return;
    const card = e.target.closest('.og-card');
    if (!card) return;
    const b = board.getBoundingClientRect(),
      c = card.getBoundingClientRect();
    view.dx += Math.max(0, b.left + 10 - c.left) - Math.max(0, c.right - b.right + 10);
    view.dy += Math.max(0, b.top + 20 - c.top) - Math.max(0, c.bottom - b.bottom + 44);
    position();
  });
  return () => obs.disconnect();
}
