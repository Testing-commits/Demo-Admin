import { boundTarget } from './geometry.js';

export const initialImageEdit = () => ({ crop: { x: 0, y: 0, w: 1, h: 1 }, rotation: 0, flipX: false, flipY: false, brightness: 100, contrast: 100 });
export function pixelCrop(edit, width, height) {
  const left = Math.max(0, Math.min(width - 1, Math.round(edit.crop.x * width)));
  const top = Math.max(0, Math.min(height - 1, Math.round(edit.crop.y * height)));
  const right = Math.min(width, Math.max(left + 1, Math.round((edit.crop.x + edit.crop.w) * width)));
  const bottom = Math.min(height, Math.max(top + 1, Math.round((edit.crop.y + edit.crop.h) * height)));
  return { x: left, y: top, w: right - left, h: bottom - top };
}
export function transformImageTarget(target, crop, rotation, flipX, flipY) {
  if (!target) return null;
  const point = target.kind === 'point';
  let x1 = Math.max(target.x, crop.x), y1 = Math.max(target.y, crop.y);
  let x2 = point ? target.x : Math.min(target.x + target.w, crop.x + crop.w);
  let y2 = point ? target.y : Math.min(target.y + target.h, crop.y + crop.h);
  if (point && (target.x < crop.x || target.x > crop.x + crop.w || target.y < crop.y || target.y > crop.y + crop.h) || !point && (x2 <= x1 || y2 <= y1)) return null;
  const corners = [[x1, y1], [x2, y2]].map(([x, y]) => {
    x = (x - crop.x) / crop.w; y = (y - crop.y) / crop.h;
    for (let n = 0; n < rotation; n++) [x, y] = [1 - y, x];
    return [flipX ? 1 - x : x, flipY ? 1 - y : y];
  });
  x1 = Math.min(...corners.map(c => c[0])); x2 = Math.max(...corners.map(c => c[0]));
  y1 = Math.min(...corners.map(c => c[1])); y2 = Math.max(...corners.map(c => c[1]));
  return boundTarget(point ? { kind: 'point', x: x1, y: y1 } : { kind: 'rect', x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
}

export function renderImageEdit(image, edit) {
  const width = image.naturalWidth, height = image.naturalHeight;
  const crop = pixelCrop(edit, width, height);
  const canvas = document.createElement('canvas');
  canvas.width = edit.rotation % 2 ? crop.h : crop.w;
  canvas.height = edit.rotation % 2 ? crop.w : crop.h;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser could not create an image editor.');
  context.translate(canvas.width / 2, canvas.height / 2);
  context.scale(edit.flipX ? -1 : 1, edit.flipY ? -1 : 1);
  context.rotate(edit.rotation * Math.PI / 2);
  context.filter = `brightness(${edit.brightness}%) contrast(${edit.contrast}%)`;
  context.drawImage(image, crop.x, crop.y, crop.w, crop.h, -crop.w / 2, -crop.h / 2, crop.w, crop.h);
  return { canvas, crop: { x: crop.x / width, y: crop.y / height, w: crop.w / width, h: crop.h / height } };
}
