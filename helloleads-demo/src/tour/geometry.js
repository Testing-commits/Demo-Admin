export const popupPositions = {
  auto: 'Auto near target', above: 'Above target', below: 'Below target', left: 'Left of target', right: 'Right of target',
  center: 'Center', 'top-left': 'Top left', 'top-center': 'Top center', 'top-right': 'Top right',
  'bottom-left': 'Bottom left', 'bottom-center': 'Bottom center', 'bottom-right': 'Bottom right',
};
export const clamp = (n, min = 0, max = 1) => Math.max(min, Math.min(max, n));
export function rectFromPoints(a, b) {
  return { kind: 'rect', x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}
export function boundTarget(t) {
  if (!t) return null;
  if (t.kind === 'point') return { kind: 'point', x: clamp(t.x), y: clamp(t.y) };
  const w = clamp(t.w, .001), h = clamp(t.h, .001);
  return { kind: 'rect', x: clamp(t.x, 0, 1 - w), y: clamp(t.y, 0, 1 - h), w, h };
}
export function pointerPoint(event, bounds) {
  return { x: clamp((event.clientX - bounds.left) / bounds.width), y: clamp((event.clientY - bounds.top) / bounds.height) };
}
// This function is also serialized into the standalone viewer.
export function placePopup(target, size, viewport, preferred = 'auto') {
  const margin = 8, gap = 12;
  const maxX = Math.max(margin, viewport.width - size.width - margin);
  const maxY = Math.max(margin, viewport.height - size.height - margin);
  const fit = (v, max) => Math.max(margin, Math.min(max, v));
  if (preferred === 'center' || /^(top|bottom)-(left|center|right)$/.test(preferred)) {
    const inset = Math.max(margin, Math.min(viewport.width, viewport.height) / 30);
    const x = preferred.endsWith('left') ? inset : preferred.endsWith('right') ? viewport.width - size.width - inset : (viewport.width - size.width) / 2;
    const y = preferred.startsWith('top') ? inset : preferred.startsWith('bottom') ? viewport.height - size.height - inset : (viewport.height - size.height) / 2;
    return { x: fit(x, maxX), y: fit(y, maxY), side: 'contained' };
  }
  const cx = target.left + target.width / 2, cy = target.top + target.height / 2;
  const candidates = {
    above: { x: fit(cx - size.width / 2, maxX), y: target.top - size.height - gap },
    below: { x: fit(cx - size.width / 2, maxX), y: target.top + target.height + gap },
    right: { x: target.left + target.width + gap, y: fit(cy - size.height / 2, maxY) },
    left: { x: target.left - size.width - gap, y: fit(cy - size.height / 2, maxY) },
  };
  const opposite = { above: 'below', below: 'above', right: 'left', left: 'right' };
  const order = preferred === 'auto' ? ['above', 'below', 'right', 'left'] : [...new Set([preferred, opposite[preferred], 'above', 'below', 'right', 'left'])];
  for (const side of order) {
    const p = candidates[side];
    if (p && p.x >= margin && p.y >= margin && p.x + size.width <= viewport.width - margin && p.y + size.height <= viewport.height - margin) {
      return { ...p, side, arrowX: Math.max(12, Math.min(size.width - 12, cx - p.x)), arrowY: Math.max(12, Math.min(size.height - 12, cy - p.y)) };
    }
  }
  return { x: fit(cx - size.width / 2, maxX), y: fit(cy - size.height / 2, maxY), side: 'contained' };
}
