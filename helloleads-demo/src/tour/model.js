import { screens, steps as sampleSteps } from '../screens.js';
import { validTextMarks } from './text.js';
import { popupPositions } from './geometry.js';
import { effectNames } from './effects.js';
export const palette = { background: '#FFFFFF', foreground: '#243343', border: '#74A79C', highlight: '#00816C', radiusPx: 8 };
export function uid() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // LAN HTTP pages lack randomUUID; getRandomValues is available there.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export function newProject(title = 'Untitled tour') {
  return { schemaVersion: 1, id: uid(), title, entryStepId: null, revision: 0, assets: [], steps: [] };
}
export function newStep(assetId = null) {
  return { id: uid(), name: 'New step', zoom: 1, showDetailsAfterClick: false, assetId, target: null, effect: 'none',
    popup: { kind: 'tooltip', placement: 'auto', title: '', body: '', style: { ...palette } },
    hotspotLabel: 'Continue from highlight', next: { kind: 'sequence' }, hotspot: { kind: 'next' } };
}
export function sampleProject() {
  const p = newProject('Tour Studio sample tour');
  p.assets = Object.entries(screens).map(([id, s]) => ({ id, filename: s.file, mimeType: 'image/png', width: 1440, height: 900, alt: s.alt }));
  p.steps = sampleSteps.map(s => ({ ...newStep(s.screen), id: s.id, name: s.title,
    target: { kind: 'rect', x: s.target[0] / 1440, y: s.target[1] / 900, w: s.target[2] / 1440, h: s.target[3] / 900 },
    popup: { kind: 'tooltip', placement: 'above', title: s.title, body: s.text, style: { ...palette } }, hotspotLabel: s.hotspot }));
  p.entryStepId = p.steps[0].id;
  return p;
}
export function resolveDestination(project, currentId, action = 'next') {
  const index = project.steps.findIndex(s => s.id === currentId), step = project.steps[index];
  if (!step) return null;
  let destination = step[action];
  if (destination?.kind === 'next') destination = step.next;
  if (destination?.kind === 'finish') return null;
  if (destination?.kind === 'step') return destination.stepId;
  return project.steps[index + 1]?.id ?? null;
}
export function reorderStep(p, id, newIndex) {
  const steps = [...p.steps], index = steps.findIndex(s => s.id === id);
  if (index < 0) return p;
  const [step] = steps.splice(index, 1);
  steps.splice(Math.max(0, Math.min(steps.length, newIndex)), 0, step);
  return { ...p, steps };
}
export function incomingLinks(p, id) {
  return p.steps.filter(s => s.id !== id && ['next', 'hotspot'].some(a => s[a]?.kind === 'step' && s[a].stepId === id));
}
export function deleteStep(p, id, repair = { kind: 'sequence' }) {
  const steps = p.steps.filter(s => s.id !== id).map(s => {
    const copy = { ...s };
    for (const a of ['next', 'hotspot']) if (s[a]?.kind === 'step' && s[a].stepId === id) copy[a] = { ...repair };
    return copy;
  });
  return { ...p, steps, entryStepId: p.entryStepId === id ? steps[0]?.id ?? null : p.entryStepId };
}
export function contrast(a, b) {
  const luminance = hex => {
    const v = hex.slice(1).match(/../g).map(c => parseInt(c, 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
    return v[0] * .2126 + v[1] * .7152 + v[2] * .0722;
  };
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}
export function validateProject(p, available) {
  const issues = [], ids = new Set(), assetIds = new Set();
  const add = (message, stepId = null, severity = 'error') => issues.push({ message, stepId, severity });
  if (p.schemaVersion !== 1) add('Unknown document version. This draft has been preserved.');
  if (!p.title?.trim()) add('Tour title is required.');
  if (!p.steps.length) add('Add at least one step.');
  for (const a of p.assets) {
    if (assetIds.has(a.id)) add('Duplicate image ID.');
    assetIds.add(a.id);
  }
  for (const s of p.steps) {
    if (ids.has(s.id)) add('Duplicate step ID.', s.id);
    ids.add(s.id);
  }
  if (!ids.has(p.entryStepId)) add('Choose a valid start step.');
  for (const s of p.steps) {
    const asset = p.assets.find(a => a.id === s.assetId);
    if (!asset || !available?.has(s.assetId) || !['image/png', 'image/jpeg', 'image/webp'].includes(asset.mimeType) || !(asset.width > 0 && asset.height > 0)) add('Choose a readable screenshot.', s.id);
    if (!s.popup?.title?.trim()) add('Pop-up title is required.', s.id);
    if (!s.popup?.body?.trim()) add('Instruction is required.', s.id);
    for (const field of ['title', 'body']) if (!validTextMarks(s.popup?.[field] ?? '', s.popup?.[`${field}Marks`])) add(`${field === 'title' ? 'Title' : 'Instruction'} formatting is invalid.`, s.id);
    if (s.zoom !== undefined && (!Number.isFinite(s.zoom) || s.zoom < 1 || s.zoom > 3)) add('Step zoom must be between 1 and 3.', s.id);
    const t = s.target;
    if (s.effect !== undefined && !effectNames.includes(s.effect)) add('Highlight effect is invalid.', s.id);
    if (s.popup?.kind !== 'dialog' && !t) add('Draw a target or choose Dialog.', s.id);
    if (t && (!['rect', 'point'].includes(t.kind) || !Number.isFinite(t.x) || !Number.isFinite(t.y) || t.x < 0 || t.y < 0 || t.x > 1 || t.y > 1 || (t.kind === 'rect' && (!Number.isFinite(t.w) || !Number.isFinite(t.h) || t.w <= 0 || t.h <= 0 || t.x + t.w > 1.00000001 || t.y + t.h > 1.00000001)))) add('Target must fit inside the screenshot.', s.id);
    if (s.popup?.size !== undefined && !['compact','standard','wide'].includes(s.popup.size)) add('Choose a valid pop-up size.', s.id);
    const style = s.popup?.style ?? {};
    const colorsValid = ['background', 'foreground', 'border', 'highlight'].every(k => /^#[0-9a-f]{6}$/i.test(style[k]));
    if (!colorsValid || !Number.isFinite(style.radiusPx) || style.radiusPx < 0 || style.radiusPx > 24 || !['tooltip', 'card', 'dialog'].includes(s.popup?.kind) || !Object.hasOwn(popupPositions, s.popup?.placement)) add('Pop-up style is invalid.', s.id);
    if (colorsValid && contrast(style.background, style.foreground) < 4.5) add('Text contrast is low. Choose a darker text or lighter background.', s.id, 'warning');
    for (const action of ['next', 'hotspot']) {
      if (action === 'hotspot' && !t) continue;
      const d = s[action];
      if (!d || !['sequence', 'step', 'finish', ...(action === 'hotspot' ? ['next'] : [])].includes(d.kind) || (d.kind === 'step' && !ids.has(d.stepId))) add(`${action === 'next' ? 'Next' : 'Highlight'} destination is invalid.`, s.id);
    }
    if (s.reviewTarget) add('Review target on replacement image.', s.id, 'warning');
  }
  const reachable = new Set();
  const visit = id => {
    if (id === null || !ids.has(id) || reachable.has(id)) return;
    reachable.add(id);
    visit(resolveDestination(p, id));
    if (p.steps.find(s => s.id === id).target) visit(resolveDestination(p, id, 'hotspot'));
  };
  visit(p.entryStepId);
  const canFinish = new Set();
  let changed = true;
  while (changed) {
    changed = false;
    for (const s of p.steps) {
      const edges = [resolveDestination(p, s.id), ...(s.target ? [resolveDestination(p, s.id, 'hotspot')] : [])];
      if (!canFinish.has(s.id) && edges.some(id => id === null || canFinish.has(id))) { canFinish.add(s.id); changed = true; }
    }
  }
  for (const s of p.steps) {
    if (!reachable.has(s.id)) add('Step is unreachable from the start.', s.id, 'warning');
    else if (!canFinish.has(s.id)) add('This step is trapped: add a path to Finish.', s.id);
  }
  return issues;
}
