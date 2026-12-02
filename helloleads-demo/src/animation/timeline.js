export const clampTime = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
export const smooth = value => { const t = clampTime(value); return t * t * t * (10 + t * (-15 + t * 6)); };
export const imageTransition = { zoomOutMs: 450, blendMs: 300, settleMs: 150 };
export const imageTransitionMs = imageTransition.zoomOutMs + imageTransition.blendMs + imageTransition.settleMs;
export function mixCamera(from, to, t) {
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, scale: from.scale + (to.scale - from.scale) * t };
}
export function destination(scene) {
  const target = scene.step?.target;
  return scene.cursor ?? (target ? { x: target.x + (target.w ?? 0) / 2, y: target.y + (target.h ?? 0) / 2 } : null);
}
export function cameraFor(scene, view, overview = false) {
  const { width, height } = scene.asset;
  const focus = scene.focus ?? destination(scene) ?? { x: .5, y: .5 };
  const base = Math.min(view.width / width, view.height / height), target = scene.step.target;
  let zoom = overview || !scene.focus && !destination(scene) ? 1 : scene.zoom;
  if (target?.kind === 'rect' && !scene.focus) zoom = Math.min(zoom, Math.max(1, view.width / (target.w * width * base * 1.35)), Math.max(1, view.height / (target.h * height * base * 1.35)));
  const scale = base * zoom, w = width * scale, h = height * scale;
  const x = w <= view.width ? view.x + (view.width - w) / 2 : clampTime(view.x + view.width / 2 - focus.x * w, view.x + view.width - w, view.x);
  const y = h <= view.height ? view.y + (view.height - h) / 2 : clampTime(view.y + view.height / 2 - focus.y * h, view.y + view.height - h, view.y);
  return { x, y, scale };
}
export function cursorCurve(from, to, progress) {
  const t = smooth(progress), a = 1 - t, dx = to.x - from.x, dy = to.y - from.y;
  const c1 = { x: from.x + dx * .33 - dy * .08, y: from.y + dy * .33 + dx * .08 };
  const c2 = { x: from.x + dx * .72 - dy * .08, y: from.y + dy * .72 + dx * .08 };
  return { x: a ** 3 * from.x + 3 * a * a * t * c1.x + 3 * a * t * t * c2.x + t ** 3 * to.x, y: a ** 3 * from.y + 3 * a * a * t * c1.y + 3 * a * t * t * c2.y + t ** 3 * to.y };
}
export function popupPauseBetween(compiled, fromMs, toMs) {
  return compiled.scenes.find(s => s.popupStartMs !== null && s.popupStartMs > fromMs && s.popupStartMs <= toMs) ?? null;
}
export function popupSceneAt(compiled, timeMs) {
  return compiled.scenes.find(s => s.popupStartMs !== null && timeMs >= s.popupStartMs && timeMs < s.popupEndMs) ?? null;
}
export function detailContent(scene) {
  const source = scene.step?.popup;
  const choice = scene.clickPopup?.placement ?? 'source';
  const placement = choice === 'source' ? source?.kind === 'dialog' ? 'center' : source?.placement ?? 'auto' : choice;
  return { ...(scene.clickPopup?.content ?? source), style: source?.style, size: scene.clickPopup?.size ?? source?.size ?? 'standard', placement, backdrop: scene.clickPopup?.backdrop ?? true };
}
export function evaluateTimeline(compiled, timeMs, view) {
  const time = clampTime(timeMs, 0, compiled.durationMs);
  const index = Math.max(0, compiled.scenes.findIndex(s => time < s.endMs));
  const i = time >= compiled.durationMs ? compiled.scenes.length - 1 : index;
  const scene = compiled.scenes[i], previous = compiled.scenes[i - 1];
  const heldMs = scene.popupStartMs === null ? 0 : clampTime(time - scene.popupStartMs, 0, scene.popupHoldMs);
  const localMs = time - scene.startMs - heldMs;
  const sameImage = previous?.asset.id === scene.asset.id, reduced = compiled.settings.reducedMotion;
  const intro = scene.leadInMs, transitionMs = scene.transitionMs;
  const to = destination(scene), from = sameImage && destination(previous) ? destination(previous) : to ? { x: clampTime(to.x - .18, .05, .95), y: clampTime(to.y + .18, .05, .95) } : null;
  const start = sameImage ? cameraFor(previous, view) : cameraFor(scene, view, true), end = cameraFor(scene, view);
  const follow = reduced ? 1 : smooth((localMs - intro - 80) / (scene.travelMs + 100));
  const camera = mixCamera(start, end, follow);
  const progress = reduced ? 1 : clampTime((localMs - intro) / scene.travelMs);
  const cursor = to ? reduced ? to : cursorCurve(from, to, progress) : null;
  const clickProgress = scene.click && to ? (localMs - intro - scene.travelMs) / 180 : -1;
  const transitioning = !reduced && transitionMs > 0 && localMs < transitionMs;
  const previousCamera = transitionMs > 0 ? mixCamera(cameraFor(previous, view), cameraFor(previous, view, true), smooth(localMs / imageTransition.zoomOutMs)) : null;
  const fade = transitionMs > 0 && !reduced ? smooth((localMs - imageTransition.zoomOutMs) / imageTransition.blendMs) : 1;
  const phase = !transitioning ? 'focus' : localMs < imageTransition.zoomOutMs ? 'zoom-out' : localMs < imageTransition.zoomOutMs + imageTransition.blendMs ? 'blend' : 'settle';
  return { scene, previous, index: i, localMs, camera, previousCamera, from, to, cursor, progress, clickProgress, transitioning, phase, outgoingOpacity: transitioning ? 1 - smooth(localMs / 150) : 0, overlayOpacity: transitionMs > 0 && !reduced ? smooth((localMs - transitionMs) / 150) : 1, popupVisible: scene.popupStartMs !== null && time >= scene.popupStartMs && time < scene.popupEndMs, fade, timeMs: time, effectTimeMs: scene.startMs + localMs };
}
