import { evaluateTimeline, destination, cursorCurve, clampTime, detailContent } from './timeline.js';
import { placePopup } from '../tour/geometry.js';
import { textSegments } from '../tour/text.js';
import { effectPaths } from '../tour/effects.js';

const screenshotLayers = new WeakMap();
export function roundedRect(ctx, x, y, width, height, radius = 8) {
  ctx.beginPath(); ctx.roundRect(x, y, width, height, radius);
}
export function formattedLines(ctx, text, marks, width, size, bold = false) {
  const lines = [[]]; let used = 0;
  for (const segment of textSegments(text, marks)) {
    const font = `${segment.styles.includes('italic') ? 'italic ' : ''}${bold || segment.styles.includes('bold') ? '700 ' : '400 '}${size}px "Segoe UI",sans-serif`;
    ctx.font = font;
    for (const part of segment.text.split(/(\n|[^\S\n]+|[^\s]+)/).filter(Boolean)) {
      if (part === '\n') { lines.push([]); used = 0; continue; }
      for (const piece of ctx.measureText(part).width > width ? [...part] : [part]) {
        const w = ctx.measureText(piece).width;
        if (used + w > width && lines.at(-1).length) { lines.push([]); used = 0; }
        if (!used && /^\s+$/.test(piece)) continue;
        lines.at(-1).push({ text: piece, font, styles: segment.styles, width: w, x: used }); used += w;
      }
    }
  }
  return lines;
}
export function paintLines(ctx, lines, x, y, size, lineHeight) {
  for (const [i, line] of lines.entries()) for (const part of line) {
    ctx.font = part.font; ctx.fillText(part.text, x + part.x, y + i * lineHeight);
    ctx.lineWidth = Math.max(1, size / 16);
    for (const style of ['underline', 'strikethrough']) if (part.styles.includes(style)) {
      const dy = style === 'underline' ? size + 1 : size * .56;
      ctx.beginPath(); ctx.moveTo(x + part.x, y + i * lineHeight + dy); ctx.lineTo(x + part.x + part.width, y + i * lineHeight + dy); ctx.stroke();
    }
  }
}
export function captionLayout(ctx, scene, width, unit) {
  let size = 17 * unit, title, body;
  do {
    title = formattedLines(ctx, scene.step.popup.title, scene.step.popup.titleMarks, width, size * 1.25, true);
    body = formattedLines(ctx, scene.step.popup.body, scene.step.popup.bodyMarks, width, size);
    if (title.length * size * 1.5 + body.length * size * 1.4 + 40 * unit <= 190 * unit) break;
    if (size <= 12 * unit) break;
    size -= unit;
  } while (true);
  return { title, body, size, height: title.length * size * 1.5 + body.length * size * 1.4 + 40 * unit };
}
export function paintCaption(ctx, scene, width, height, unit) {
  const margin = 24 * unit, padding = 18 * unit, layout = captionLayout(ctx, scene, width - margin * 2 - padding * 2, unit);
  const h = Math.min(190 * unit, layout.height), y = height - margin - h, style = scene.step.popup.style;
  ctx.fillStyle = /^#[0-9a-f]{6}$/i.test(style.background) ? style.background : '#ffffff';
  roundedRect(ctx, margin, y, width - margin * 2, h, Math.min(24, Math.max(0, style.radiusPx)) * unit); ctx.fill();
  ctx.save(); roundedRect(ctx, margin, y, width - margin * 2, h, 8 * unit); ctx.clip();
  ctx.fillStyle = ctx.strokeStyle = /^#[0-9a-f]{6}$/i.test(style.foreground) ? style.foreground : '#243343'; ctx.textBaseline = 'top';
  paintLines(ctx, layout.title, margin + padding, y + padding, layout.size * 1.25, layout.size * 1.5);
  paintLines(ctx, layout.body, margin + padding, y + padding + layout.title.length * layout.size * 1.5 + 8 * unit, layout.size, layout.size * 1.4); ctx.restore();
}
export function animationView(width, height, instructions) {
  const unit = Math.min(width, height) / 720, margin = instructions ? 24 * unit : 0;
  return { x: margin, y: margin, width: width - margin * 2, height: height - margin * 2 - (instructions ? 214 * unit : 0) };
}
export function detailAnchor(state) {
  const point = state.cursor ?? state.to;
  return { left: state.camera.x + point.x * state.scene.asset.width * state.camera.scale, top: state.camera.y + point.y * state.scene.asset.height * state.camera.scale, width: 0, height: 0 };
}
export function detailPosition(anchor, size, viewport, placement = 'auto') {
  const { x, y } = placePopup(anchor, size, viewport, placement);
  return { x, y };
}
export function detailLayout(ctx, scene, width, height) {
  const unit = Math.min(width, height) / 720, content = detailContent(scene), padding = 18 * unit;
  const cardWidth = Math.min((({ compact: 340, wide: 640 })[content.size] ?? 480) * unit, width - 48 * unit);
  let size = 17 * unit, title, body, cardHeight;
  do {
    title = formattedLines(ctx, content.title, content.titleMarks, cardWidth - padding * 2, size * 1.2, true);
    body = formattedLines(ctx, content.body, content.bodyMarks, cardWidth - padding * 2, size);
    cardHeight = title.length * size * 1.5 + body.length * size * 1.4 + 74 * unit;
    if (cardHeight <= height - 48 * unit || size <= 13 * unit) break;
    size -= unit;
  } while (true);
  return { title, body, size, width: cardWidth, height: cardHeight, unit, padding };
}
export function paintDetails(ctx, state, width, height) {
  const content = detailContent(state.scene), style = content.style, layout = detailLayout(ctx, state.scene, width, height);
  const { x, y } = detailPosition(detailAnchor(state), layout, { width, height }, content.placement);
  ctx.save(); ctx.fillStyle = /^#[0-9a-f]{6}$/i.test(style.background) ? style.background : '#ffffff';
  ctx.shadowColor = '#00000024'; ctx.shadowBlur = 18 * layout.unit; ctx.shadowOffsetY = 4 * layout.unit;
  roundedRect(ctx, x, y, layout.width, layout.height, Math.min(24, Math.max(0, style.radiusPx)) * layout.unit); ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.fillStyle = ctx.strokeStyle = /^#[0-9a-f]{6}$/i.test(style.foreground) ? style.foreground : '#243343'; ctx.textBaseline = 'top';
  paintLines(ctx, layout.title, x + layout.padding, y + layout.padding, layout.size * 1.2, layout.size * 1.5);
  paintLines(ctx, layout.body, x + layout.padding, y + layout.padding + layout.title.length * layout.size * 1.5 + 8 * layout.unit, layout.size, layout.size * 1.4);
  ctx.font = `${13 * layout.unit}px "Segoe UI",sans-serif`;
  ctx.fillText(`Details · ${(state.scene.popupHoldMs / 1000).toFixed(1)} s reading time`, x + layout.padding, y + layout.height - 32 * layout.unit); ctx.restore();
}
export function paintScreenshot(ctx, scene, camera, image, view, opacity) {
  if (opacity <= 0) return;
  ctx.save(); ctx.globalAlpha = opacity; roundedRect(ctx, view.x, view.y, view.width, view.height, 12); ctx.clip();
  let surface = ctx;
  if (opacity < 1) {
    let layer = screenshotLayers.get(ctx.canvas);
    if (!layer) { layer = document.createElement('canvas'); screenshotLayers.set(ctx.canvas, layer); }
    if (layer.width !== ctx.canvas.width || layer.height !== ctx.canvas.height) { layer.width = ctx.canvas.width; layer.height = ctx.canvas.height; }
    surface = layer.getContext('2d');
  }
  // Flatten the image and its letterboxing before blending, including transparent PNGs.
  surface.fillStyle = '#e8efeb'; surface.fillRect(view.x, view.y, view.width, view.height);
  surface.imageSmoothingQuality = 'high';
  surface.drawImage(image, camera.x, camera.y, scene.asset.width * camera.scale, scene.asset.height * camera.scale);
  if (surface !== ctx) ctx.drawImage(surface.canvas, 0, 0);
  ctx.restore();
}
export function paintBackdrop(ctx, state, width, height, unit) {
  const target = state.scene.step.target, anchor = detailAnchor(state);
  ctx.save(); ctx.globalAlpha = 1; ctx.fillStyle = '#182c3759'; ctx.beginPath(); ctx.rect(0, 0, width, height);
  if (target?.kind === 'rect' && !state.scene.cursor) {
    const { camera, scene } = state, padding = 5 * unit;
    ctx.roundRect(camera.x + target.x * scene.asset.width * camera.scale - padding, camera.y + target.y * scene.asset.height * camera.scale - padding, target.w * scene.asset.width * camera.scale + padding * 2, target.h * scene.asset.height * camera.scale + padding * 2, 6 * unit);
  } else { ctx.moveTo(anchor.left + 18 * unit, anchor.top); ctx.arc(anchor.left, anchor.top, 18 * unit, 0, Math.PI * 2); }
  ctx.fill('evenodd'); ctx.restore();
}
export function paintTarget(ctx, state, unit, reduced) {
  const target = state.scene.step.target; if (!target) return;
  const { camera, scene } = state;
  const x = camera.x + target.x * scene.asset.width * camera.scale, y = camera.y + target.y * scene.asset.height * camera.scale;
  const w = (target.w ?? 0) * scene.asset.width * camera.scale, h = (target.h ?? 0) * scene.asset.height * camera.scale;
  const color = scene.step.popup.style.highlight;
  ctx.strokeStyle = ctx.fillStyle = /^#[0-9a-f]{6}$/i.test(color) ? color : '#00816c'; ctx.lineWidth = 2.5 * unit;
  if (target.kind === 'point') { ctx.beginPath(); ctx.arc(x, y, 10 * unit, 0, Math.PI * 2); ctx.stroke(); }
  else { roundedRect(ctx, x, y, w, h, 5 * unit); ctx.stroke(); }
  const effect = scene.step.effect;
  if (!['sparkles', 'stars', 'rings'].includes(effect)) return;
  for (const [i, offset] of [[0, [w + 9 * unit, -12 * unit]], [1, [-13 * unit, h * .55]], [2, [w * .75, h + 12 * unit]]]) {
    const wave = reduced ? .5 : (1 + Math.sin(state.effectTimeMs / 3800 * Math.PI * 2 + i * 2)) / 2;
    ctx.save(); ctx.globalAlpha *= .35 + wave * .45; ctx.translate(x + offset[0], y + offset[1] - (reduced ? 0 : wave * 3 * unit)); ctx.scale(unit * .55, unit * .55);
    if (effect === 'rings') { ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.stroke(); }
    else { ctx.translate(-12, -12); ctx.stroke(new Path2D(effectPaths[effect])); } ctx.restore();
  }
}
export function paintCursor(ctx, state, unit, settings) {
  const { scene, camera, cursor } = state;
  if (settings.showCursor && cursor) {
    const screenPoint = point => ({ x: camera.x + point.x * scene.asset.width * camera.scale, y: camera.y + point.y * scene.asset.height * camera.scale });
    if (settings.cursorTrail && !settings.reducedMotion && state.progress > 0 && state.progress < 1) for (let n = 3; n > 0; n--) {
      const p = screenPoint(cursorCurve(state.from, state.to, clampTime(state.progress - n * .025)));
      ctx.fillStyle = `rgba(36,51,47,${.16 / n})`; ctx.beginPath(); ctx.arc(p.x, p.y, (4 - n * .6) * unit, 0, Math.PI * 2); ctx.fill();
    }
    const p = screenPoint(cursor);
    if (state.clickProgress >= 0 && state.clickProgress < 1 && !settings.reducedMotion) {
      ctx.save(); ctx.globalAlpha = 1 - state.clickProgress; ctx.strokeStyle = '#00816c'; ctx.lineWidth = 2 * unit; ctx.beginPath(); ctx.arc(p.x, p.y, (6 + state.clickProgress * 22) * unit, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(unit * .85, unit * .85); ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#24332f'; ctx.lineWidth = 1.5;
    const shape = new Path2D();
    switch (settings.cursorStyle) {
      case 'dot': shape.arc(0, 0, 7, 0, Math.PI * 2); break;
      case 'crosshair': shape.addPath(new Path2D('M-12 -2H-2V-12H2V-2H12V2H2V12H-2V2H-12Z')); break;
      case 'hand': shape.addPath(new Path2D('M-2 15V2Q0 -3 3 1V12V8Q6 4 8 9Q11 6 13 11Q17 8 18 14V22Q17 30 10 31H6Q2 31 -1 26L-9 17Q-10 12 -6 13Z')); break;
      default: shape.addPath(new Path2D('M0 0L0 24L6 18L12 29L16 27L10 16L20 16Z'));
    }
    ctx.fill(shape); ctx.stroke(shape); ctx.restore();
  }
}
// The CSS frame sets the aspect ratio. Match physical display pixels on larger or high-DPI screens.
export function resizePreview(canvas, width, height) {
  const displayWidth = Math.ceil(canvas.clientWidth * (window.devicePixelRatio || 1));
  const nextWidth = Math.max(width, displayWidth), nextHeight = Math.round(nextWidth * height / width);
  if (canvas.width === nextWidth && canvas.height === nextHeight) return false;
  canvas.width = nextWidth; canvas.height = nextHeight;
  return true;
}
export function drawAnimationFrame(canvas, compiled, timeMs, images, { interactive = false } = {}) {
  const ctx = canvas.getContext('2d'), { width, height } = canvas, settings = compiled.settings;
  const unit = Math.min(width, height) / 720, view = animationView(width, height, settings.showInstructions);
  const state = evaluateTimeline(compiled, timeMs, view), { scene, camera } = state;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = '#e8efeb'; ctx.fillRect(0, 0, width, height);
  if (state.previous && state.fade < 1) paintScreenshot(ctx, state.previous, state.previousCamera, images.get(state.previous.asset.id), view, 1);
  paintScreenshot(ctx, scene, camera, images.get(scene.asset.id), view, state.fade);
  if (state.popupVisible && detailContent(scene).backdrop) paintBackdrop(ctx, state, width, height, unit);
  const guide = state.transitioning ? { ...state, scene: state.previous, camera: state.previousCamera, cursor: destination(state.previous), progress: 1, clickProgress: -1, effectTimeMs: state.previous.endMs - state.previous.popupHoldMs } : state;
  ctx.save(); roundedRect(ctx, view.x, view.y, view.width, view.height, 12); ctx.clip(); ctx.globalAlpha = state.transitioning ? state.outgoingOpacity : state.overlayOpacity;
  paintTarget(ctx, guide, unit, settings.reducedMotion); paintCursor(ctx, guide, unit, settings); ctx.restore();
  if (state.popupVisible) { if (!interactive) paintDetails(ctx, state, width, height); }
  else if (settings.showInstructions) { ctx.save(); ctx.globalAlpha = state.transitioning ? state.outgoingOpacity : state.overlayOpacity; paintCaption(ctx, guide.scene, width, height, unit); ctx.restore(); }
  return state;
}
