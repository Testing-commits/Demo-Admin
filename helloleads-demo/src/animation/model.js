import { uid } from '../tour/model.js';
import { validTextMarks } from '../tour/text.js';
import { popupPositions } from '../tour/geometry.js';
import { imageTransitionMs } from './timeline.js';

export const popupPlacements = ['source', ...Object.keys(popupPositions)];
export const cursorStyles = ['arrow', 'dot', 'crosshair', 'hand'];
export function detailsEnabled(scene, step) {
  return scene.clickPopup?.enabled ?? Boolean(scene.click && step?.target && step.showDetailsAfterClick);
}
export function newScene(stepId) {
  return { id: uid(), stepId, durationMs: 3200, travelMs: 900, zoom: null, focus: null, cursor: null, click: true, clickPopup: { enabled: null, holdMs: 3000, content: null, placement: 'source', backdrop: true } };
}
export function newAnimation(project) {
  return { version: 1, aspect: '16:9', resolution: 'source', zoom: 1.7, cursorStyle: 'arrow', videoOnly: false, fps: 30, reducedMotion: false, showCursor: true, cursorTrail: true, showInstructions: false, scenes: project.steps.map(s => newScene(s.id)) };
}
export function outputSize(aspect, resolution, assets = []) {
  const [w, h] = aspect.split(':').map(Number);
  if (resolution === 'source') {
    // Even pixel dimensions preserve the aspect ratio and work with video encoders.
    const scale = assets.reduce((max, asset) => asset ? Math.max(max, asset.width / w, asset.height / h) : max, 1);
    const unit = Math.ceil(scale / 2) * 2;
    return { width: w * unit, height: h * unit };
  }
  return { width: resolution * w / Math.min(w, h), height: resolution * h / Math.min(w, h) };
}
export function moveScene(animation, id, index) {
  const scenes = [...animation.scenes], old = scenes.findIndex(s => s.id === id);
  if (old < 0) return animation;
  const [scene] = scenes.splice(old, 1); scenes.splice(Math.max(0, Math.min(scenes.length, index)), 0, scene);
  return { ...animation, scenes };
}
export function validateAnimation(project, animation, available) {
  const errors = [], ids = new Set();
  const add = (message, sceneId = null) => errors.push({ message, sceneId });
  if (animation?.version !== 1 || !Array.isArray(animation?.scenes)) return [{ message: 'Unknown animation version. The saved animation has been preserved.' }];
  if (!['16:9', '9:16', '1:1'].includes(animation.aspect) || ![720, 1080, 2160, 'source'].includes(animation.resolution) || ![24, 30].includes(animation.fps)) add('Choose a valid output size and frame rate.');
  if (animation.cursorStyle !== undefined && !cursorStyles.includes(animation.cursorStyle)) add('Choose a valid cursor style.');
  if (!animation.scenes.length) add('Add a scene or create scenes from your steps.');
  for (const s of animation.scenes) {
    if (ids.has(s.id)) add('Duplicate scene ID.', s.id); ids.add(s.id);
    const step = project.steps.find(st => st.id === s.stepId), asset = project.assets.find(a => a.id === step?.assetId);
    if (!step) add('The source step was deleted. Choose a replacement step or remove this scene.', s.id);
    if (!asset || !(asset.width > 0 && asset.height > 0) || !available.has(asset.id)) add('Choose a step with a readable screenshot.', s.id);
    if (!Number.isFinite(s.durationMs) || s.durationMs < 1500 || s.durationMs > 30000 || !Number.isFinite(s.travelMs) || s.travelMs < 200 || s.travelMs > 3000 || s.durationMs < s.travelMs + 600) add('Scene duration must leave at least 0.6 seconds after cursor movement.', s.id);
    const zoom = s.zoom ?? animation.zoom ?? 1.7;
    if (!Number.isFinite(zoom) || zoom < 1 || zoom > 3) add('Zoom must be between 1× and 3×.', s.id);
    for (const key of ['focus', 'cursor']) if (s[key] !== null && (!s[key] || !Number.isFinite(s[key].x) || !Number.isFinite(s[key].y) || s[key].x < 0 || s[key].x > 1 || s[key].y < 0 || s[key].y > 1)) add(`Choose a ${key} position inside the screenshot.`, s.id);
    if (animation.showInstructions && (!step?.popup?.title?.trim() || !step?.popup?.body?.trim())) add('Add the title and instruction, or turn off instructions for this animation.', s.id);
    if (detailsEnabled(s, step)) {
      if (!s.click || !s.cursor && !step?.target) add('A detail popup needs a simulated click and a cursor destination.', s.id);
      const holdMs = s.clickPopup?.holdMs ?? 3000;
      if (!Number.isFinite(holdMs) || holdMs < 500 || holdMs > 30000) add('Popup reading time must be between 0.5 and 30 seconds.', s.id);
      if (s.clickPopup?.placement !== undefined && !popupPlacements.includes(s.clickPopup?.placement)) add('Choose a valid video popup position.', s.id);
      if (s.clickPopup?.backdrop !== undefined && typeof s.clickPopup?.backdrop !== 'boolean') add('Choose whether to show the popup backdrop.', s.id);
      if (s.clickPopup?.size != null && !['compact','standard','wide'].includes(s.clickPopup.size)) add('Choose a valid popup width.', s.id);
      const content = s.clickPopup?.content ?? step?.popup;
      if (typeof content?.title !== 'string' || !content.title.trim() || typeof content?.body !== 'string' || !content.body.trim()) add('Add a title and details for the click popup.', s.id);
      else if (!validTextMarks(content.title, content.titleMarks) || !validTextMarks(content.body, content.bodyMarks)) add('Click popup formatting is invalid.', s.id);
    }
  }
  return errors;
}
export function compileTimeline(project, animation) {
  let durationMs = 0, previousAssetId;
  const scenes = animation.scenes.map((scene, index) => {
    const startMs = durationMs;
    const step = project.steps.find(s => s.id === scene.stepId);
    const transitionMs = index > 0 && step?.assetId !== previousAssetId ? imageTransitionMs : 0;
    const leadInMs = index === 0 ? 350 : transitionMs;
    previousAssetId = step?.assetId;
    const enabled = detailsEnabled(scene, step) && scene.click && (scene.cursor || step?.target);
    const popupHoldMs = enabled ? scene.clickPopup?.holdMs ?? 3000 : 0;
    const popupStartMs = enabled ? startMs + leadInMs + scene.travelMs + 180 : null;
    durationMs += scene.durationMs + popupHoldMs + transitionMs;
    return { ...scene, zoom: scene.zoom ?? animation.zoom ?? 1.7, baseDurationMs: scene.durationMs, durationMs: scene.durationMs + popupHoldMs + transitionMs, transitionMs, leadInMs, startMs, endMs: durationMs, popupHoldMs, popupStartMs, popupEndMs: enabled ? popupStartMs + popupHoldMs : null, step, asset: project.assets.find(a => a.id === step?.assetId) };
  });
  return { settings: { ...animation, scenes: undefined }, scenes, durationMs };
}
