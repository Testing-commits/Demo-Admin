import { boundTarget } from './geometry.js';

// Look for continuous pixel edges; letters inside a button rarely span the whole side.
function findEdge(image, axis, near, from, to, tolerance) {
  const { width, height, data } = image;
  const limit = axis === 'x' ? width : height, otherLimit = axis === 'x' ? height : width;
  const inset = (to - from) * .2;
  const first = Math.max(0, Math.ceil(from + inset)), last = Math.min(otherLimit - 1, Math.floor(to - inset));
  if (last - first < 3) return null;
  let best = null, bestScore = 0;
  for (let edge = Math.max(1, Math.round(near - tolerance)); edge <= Math.min(limit - 1, Math.round(near + tolerance)); edge++) {
    let support = 0, strength = 0, count = 0;
    const stride = Math.max(1, Math.floor((last - first) / 100));
    for (let n = first; n <= last; n += stride) {
      const a = axis === 'x' ? (n * width + edge) * 4 : (edge * width + n) * 4;
      const b = a - (axis === 'x' ? 4 : width * 4);
      let difference = 0;
      for (let c = 0; c < 4; c++) difference = Math.max(difference, Math.abs(data[a + c] - data[b + c]));
      if (difference >= 14) support++;
      strength += Math.min(80, difference); count++;
    }
    const coverage = support / count;
    const score = coverage * 60 + strength / count - Math.abs(edge - near) * 1.2;
    if (coverage >= .7 && score > bestScore) { best = edge; bestScore = score; }
  }
  return best;
}

export function snapRectangle(rect, image, existing, view, tolerancePx = 10) {
  const pixels = [rect.x * view.width, rect.y * view.height, (rect.x + rect.w) * view.width, (rect.y + rect.h) * view.height];
  let nearest = null, distance = Infinity;
  for (const target of existing) {
    if (target?.kind !== 'rect') continue;
    const edges = [target.x * view.width, target.y * view.height, (target.x + target.w) * view.width, (target.y + target.h) * view.height];
    const differences = edges.map((v, i) => Math.abs(v - pixels[i]));
    const total = differences.reduce((a, b) => a + b, 0);
    if (differences.every(d => d <= tolerancePx) && total < distance) { nearest = target; distance = total; }
  }
  const fallback = nearest ? { target: { ...nearest }, source: 'existing highlight' } : { target: rect, source: null };
  if (!image || rect.w * view.width < 6 || rect.h * view.height < 6) return fallback;
  const left = rect.x * image.width, top = rect.y * image.height, right = (rect.x + rect.w) * image.width, bottom = (rect.y + rect.h) * image.height;
  const tx = Math.min(40, tolerancePx * image.width / view.width), ty = Math.min(40, tolerancePx * image.height / view.height);
  const x1 = findEdge(image, 'x', left, top, bottom, tx), x2 = findEdge(image, 'x', right, top, bottom, tx);
  if (x1 === null || x2 === null || x2 - x1 < 4) return fallback;
  const y1 = findEdge(image, 'y', top, x1, x2, ty), y2 = findEdge(image, 'y', bottom, x1, x2, ty);
  if (y1 === null || y2 === null || y2 - y1 < 4) return fallback;
  return { target: boundTarget({ kind: 'rect', x: x1 / image.width, y: y1 / image.height, w: (x2 - x1) / image.width, h: (y2 - y1) / image.height }), source: 'button edges' };
}
