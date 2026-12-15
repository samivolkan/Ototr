import { ic } from '../core/icons.js';
import './org-drag.css';

// A drop can synchronously replace the whole chart. The trailing native click
// must not open either the old handle menu or a control beneath the new chart.
function blockTrailingClick(pointerId) {
  const guard = new AbortController();
  const { signal } = guard;
  const clear = () => guard.abort();
  const timer = setTimeout(clear, 700);
  signal.addEventListener('abort', () => clearTimeout(timer));
  window.addEventListener('pointerdown', clear, {
    capture: true,
    once: true,
    signal,
  });
  window.addEventListener(
    'click',
    (e) => {
      if (!e.detail && !e.pointerType) return; // Keyboard activation.
      if (e.pointerId > 0 && e.pointerId !== pointerId) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      clear();
    },
    { capture: true, signal },
  );
}

function preview(card) {
  const ghost = document.createElement('div');
  ghost.className = 'og-drag-ghost';
  ghost.inert = true;
  ghost.setAttribute('aria-hidden', 'true');
  const title = card.querySelector('.og-name b, .og-copy b').cloneNode(true);
  const lead = card.querySelector('.og-lead');
  ghost.innerHTML = `<span class="og-drag-icon">${ic('mouse-pointer-2', 17)}</span>`;
  ghost.append(title);
  if (lead) {
    // Copy only the visual contents, never the employee profile action or ID.
    const summary = document.createElement('span');
    summary.className = 'og-lead';
    summary.append(...Array.from(lead.childNodes, (child) => child.cloneNode(true)));
    ghost.classList.add('og-unit-ghost');
    const meta = document.createElement('span');
    meta.className = 'og-meta';
    meta.append(...Array.from(card.querySelector('.og-meta').childNodes, (child) => child.cloneNode(true)));
    ghost.append(summary, meta);
  } else {
    const avatar = card.querySelector('.og-avatar');
    if (avatar) ghost.firstElementChild.replaceWith(avatar.cloneNode(true));
  }
  document.body.append(ghost);
  return ghost;
}

function destination(geom, item, target, rect, point, canReparent, trial) {
  const from = item.node;
  const to = target.node;
  if (from.id === to.id) return null;
  const siblings = from.parentId === to.parentId;
  const acceptsChild = () =>
    !['other', 'root'].includes(to.kind) &&
    (typeof canReparent === 'function' ? canReparent(from.id, to.id) : canReparent);
  if (siblings) {
    const axis = geom.mobile ? 'y' : 'x';
    const part = geom.mobile ? (point.y - rect.top) / rect.height : (point.x - rect.left) / rect.width;
    // Only eligible siblings opt into the 22 / 56 / 22 split. Elsewhere
    // keep the normal "move past this card" rule for the middle half.
    const split = trial && from.kind !== 'other' && acceptsChild();
    if (split && part >= 0.22 && part <= 0.78) {
      return {
        type: 'parent',
        id: to.id,
        zone: 'parent',
        label: to.name + ' · Alt birim yap',
      };
    }
    const forward = target[axis] > item[axis];
    const side = part < 0.25 ? 'before' : part > 0.75 ? 'after' : forward ? 'after' : 'before';
    const zone = split ? side : null;
    const children = geom.positions.get(from.parentId)?.node.children || [];
    const offset = children.indexOf(to.id) - children.indexOf(from.id);
    if ((offset === 1 && side === 'before') || (offset === -1 && side === 'after')) {
      return { zone, label: 'Sıra değişmiyor' };
    }
    return {
      type: 'reorder',
      id: to.id,
      side,
      zone,
      label: to.name + (side === 'before' ? ' · Önüne taşı' : ' · Arkasına taşı'),
    };
  }
  if (to.id === from.parentId) return { label: 'Zaten bu birime bağlı' };
  const visited = new Set([from.id]);
  let parent = to;
  while (parent) {
    if (visited.has(parent.id)) return { label: 'Kendi alt birimine taşınamaz' };
    visited.add(parent.id);
    parent = geom.positions.get(parent.parentId)?.node;
  }
  if (!acceptsChild()) {
    return { label: 'Bu birime bağlanamaz' };
  }
  return { type: 'parent', id: to.id, label: to.name + ' · Altına taşı' };
}

export function mountOrgDrag(
  board,
  geom,
  s,
  { canReparent, onReorder, onReparent, people, onTransfer, trial = false },
) {
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  let drag = null;
  let frame = 0;

  function start(e) {
    const row =
      people && e.target.closest('[data-og-staff]') && matchMedia('(min-width:901px)').matches
        ? e.target.closest('[data-og-staff]')
        : null;
    const person = row && people.get(row.dataset.id);
    const face = e.pointerType === 'mouse' && e.target.closest('.og-card:not(.og-main) .og-face');
    const handle = row || e.target.closest('.og-handle') || (face && (e.target.closest('.og-face button') || face));
    if (!handle || drag || !e.isPrimary || e.button !== 0) return;
    const card = row || handle.closest('.og-card');
    const item = person ? { person } : geom.positions.get(card?.dataset.id);
    if (!item || card.classList.contains('og-main') || item.node?.depth === 0) return;
    drag = {
      id: e.pointerId,
      touch: e.pointerType === 'touch',
      handle,
      card,
      item,
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
    };
    handle.setPointerCapture(e.pointerId);
  }

  function move(e) {
    if (drag?.id !== e.pointerId || drag.cancelled) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (!drag.ghost) {
      if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < (drag.touch ? 9 : 5)) return;
      drag.ghost = preview(drag.card);
      drag.hint = document.createElement('div');
      drag.hint.className = 'og-drag-hint';
      drag.hint.setAttribute('role', 'status');
      drag.hint.hidden = true;
      board.append(drag.hint);
      if (trial && !drag.item.person) {
        drag.ghost.classList.add('og-trial-ghost');
        drag.rail = document.createElement('div');
        drag.rail.className = 'og-drop-rail';
        drag.rail.setAttribute('aria-hidden', 'true');
        drag.rail.innerHTML = '<i></i><i></i><i></i>';
        drag.rail.hidden = true;
        board.append(drag.rail);
      }
      board.classList.add('og-dragging');
      drag.card.classList.add('og-drag-source');
    }
    e.preventDefault();
    schedule();
  }

  function locate() {
    const { item, x, y } = drag;
    // Hit-test in viewport pixels. Captured pointer events target the handle
    // even when another card is underneath the pointer.
    const hit = document.elementFromPoint(x, y);
    if (!hit || !board.contains(hit) || hit.closest('.og-context, .og-insert')) return null;
    const card = hit.closest('.og-card');
    const target = geom.positions.get(card?.dataset.id);
    if (!target || target === item) return null;
    const rect = card.getBoundingClientRect();
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return null;
    if (item.person) {
      const id = target.node.id;
      if (item.person.units[0] === id) return { card, rect, label: 'Zaten bu birimde çalışıyor' };
      if (['other', 'root'].includes(target.node.kind)) return { card, rect, label: 'Bu birime atanamaz' };
      return {
        card,
        rect,
        id,
        type: 'transfer',
        label: target.node.name + ' · Çalışanı taşı',
      };
    }
    const result = destination(geom, item, target, rect, drag, canReparent, trial);
    return result && { ...result, card, rect };
  }

  function schedule() {
    if (!frame && drag?.ghost) frame = requestAnimationFrame(paint);
  }

  function paint() {
    frame = 0;
    if (!drag?.ghost) return;
    if (!board.isConnected) return cancel();
    const { x, y, ghost, touch, hint, rail } = drag;
    const box = board.getBoundingClientRect();
    const edge = (position, low, high) =>
      Math.max(-1, Math.min(1, (Math.max(0, low - position) - Math.max(0, position - high)) / 35));
    const rightEdge = sidebar && !geom.mobile ? sidebar.getBoundingClientRect().left : box.right;
    if (x >= box.left && x <= rightEdge && y >= box.top && y <= box.bottom) {
      const dx = edge(x, box.left + 35, rightEdge - 35) * 11;
      const dy = edge(y, box.top + 16, box.bottom - 20) * 11;
      if (dx || dy) {
        const before = [s.viewport?.dx, s.viewport?.dy];
        board.dispatchEvent(new CustomEvent('org-drag-pan', { detail: { dx, dy } }));
        if (s.viewport?.dx !== before[0] || s.viewport?.dy !== before[1]) schedule();
      }
    }
    const target = locate();
    if (drag.target !== target?.card) {
      drag.target?.removeAttribute('data-og-drop');
      drag.target = target?.card;
    }
    hint.hidden = !target;
    if (rail) {
      // Only one floating indicator over a destination. Keep the card text
      // readable, even when the preview would otherwise sit under the finger.
      ghost.hidden = !!target;
      rail.hidden = !target?.zone;
      hint.classList.toggle('og-zone-hint', !!target?.zone);
    }
    let hintTop;
    if (target) {
      const { card, rect, type, side, label } = target;
      card.dataset.ogDrop = side || type || 'blocked';
      if (hint.textContent !== label) {
        if (target.zone && type) {
          const name = document.createElement('span');
          const split = label.lastIndexOf(' · ');
          name.textContent = label.slice(0, split);
          hint.replaceChildren(name, label.slice(split));
        } else hint.textContent = label;
      }
      hint.dataset.mode = type || 'blocked';
      if (target.zone) {
        rail.dataset.zone = target.zone;
        rail.classList.toggle('og-no-change', !type);
        // Match the actual screen-space drop regions even at fractional zoom.
        const offset = rect.left - box.left;
        const rx = geom.mobile
          ? Math.max(6, Math.min(box.width - 11, offset > 16 ? offset - 12 : offset + rect.width + 7))
          : offset;
        const ry = rect.top - box.top - (geom.mobile ? 0 : 11);
        rail.style[geom.mobile ? 'height' : 'width'] = (geom.mobile ? rect.height : rect.width) + 'px';
        rail.style.transform = `translate3d(${rx}px,${ry}px,0)`;
      }
      // The hint is a sibling of the scaled stage, keeping text legible at fit-to-screen.
      const width = rail ? rightEdge - box.left : box.width;
      if (rail) hint.style.maxWidth = Math.max(0, Math.min(width - 12, 350)) + 'px';
      const left = Math.min(
        width - hint.offsetWidth - 6,
        Math.max(6, rect.left - box.left + (rect.width - hint.offsetWidth) / 2),
      );
      // Centre the mobile label in the narrow gap between adjacent cards.
      const gap = target.zone && geom.mobile ? Math.max(1, (18 * (s.scale || 1) - hint.offsetHeight) / 2) : 11;
      const top = rect.top - box.top - hint.offsetHeight - (target.zone && !geom.mobile ? 19 : gap);
      const below = rect.bottom - box.top + gap;
      const safeTop = 8;
      hintTop = top < safeTop ? Math.min(below, box.height - hint.offsetHeight - 5) : top;
      hint.style.transform = `translate3d(${left}px,${hintTop}px,0)`;
      if (rail) return;
    }
    const w = ghost.offsetWidth,
      h = ghost.offsetHeight;
    const gx = touch ? x - w / 2 : x + 22 + w < rightEdge ? x + 22 : x - w - 22;
    let gy = touch ? (y > h + 64 ? y - h - 55 : y + 44) : y + 24;
    if (target) {
      const top = box.top + hintTop;
      const bottom = top + hint.offsetHeight;
      if (gy + h > top - 6 && Math.min(gy, innerHeight - h - 6) < bottom + 6) {
        gy = top > h + 14 ? top - h - 8 : bottom + 8;
      }
    }
    ghost.style.transform = `translate3d(${Math.max(6, Math.min(innerWidth - w - 6, gx))}px,${Math.max(6, Math.min(innerHeight - h - 6, gy))}px,0) rotate(${!touch && drag.item.node ? 3 : 0}deg)`;
  }

  function clearPreview() {
    cancelAnimationFrame(frame);
    frame = 0;
    drag.ghost?.remove();
    drag.ghost = null;
    drag.hint?.remove();
    drag.rail?.remove();
    drag.target?.removeAttribute('data-og-drop');
    drag.card.classList.remove('og-drag-source');
    board.classList.remove('og-dragging');
  }

  function finish(e) {
    if (!drag || (e && drag.id !== e.pointerId)) return;
    const { handle, item, id, ghost, cancelled } = drag;
    let drop;
    if (e?.type === 'pointerup' && ghost && board.isConnected) {
      drag.x = e.clientX;
      drag.y = e.clientY;
      drop = locate();
    }
    clearPreview();
    drag = null;
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
    if (ghost || cancelled) blockTrailingClick(id);
    if (drop?.type === 'transfer') onTransfer(item.person.id, drop.id);
    if (drop?.type === 'reorder') onReorder(item.node.id, drop.id, drop.side);
    if (drop?.type === 'parent') onReparent(item.node.id, drop.id);
  }

  function cancel() {
    finish();
  }
  function escape(e) {
    if (!drag || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    // Keep capture until release, even when Escape precedes pointerup by seconds.
    drag.cancelled = true;
    clearPreview();
  }

  const sidebar = people && board.parentElement.querySelector('#org-details');
  for (const surface of [board, sidebar].filter(Boolean)) {
    surface.addEventListener('pointerdown', start, { signal });
    surface.addEventListener('pointermove', move, { signal });
    surface.addEventListener('pointerup', finish, { signal });
    surface.addEventListener('pointercancel', finish, { signal });
    surface.addEventListener('lostpointercapture', finish, { signal });
    surface.addEventListener(
      'contextmenu',
      (e) => {
        if (drag) e.preventDefault();
      },
      { signal },
    );
  }
  window.addEventListener('keydown', escape, { capture: true, signal });
  window.addEventListener('blur', cancel, { signal });
  window.addEventListener('scroll', schedule, {
    capture: true,
    passive: true,
    signal,
  });
  window.addEventListener('wheel', schedule, {
    capture: true,
    passive: true,
    signal,
  });
  window.addEventListener('resize', schedule, { signal });
  return () => {
    lifecycle.abort();
    cancel();
  };
}
