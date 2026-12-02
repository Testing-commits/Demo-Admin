import React from 'react';
import { palette } from '../tour/model.js';
import { boundTarget, popupPositions } from '../tour/geometry.js';
import TextField from './TextField.jsx';

function Destination({ label, value, steps, urls, onChange, hotspot, disabled }) {
  const choice = value.kind === 'step' ? `step:${value.stepId}` : value.kind;
  return <div className="destination"><label>{label}<select aria-label={label} value={choice} disabled={disabled} onChange={e => onChange(e.target.value.startsWith('step:') ? { kind: 'step', stepId: e.target.value.slice(5) } : { kind: e.target.value })}>
    {hotspot && <option value="next">Follow the Next button</option>}
    <option value="sequence">Next in sequence</option><option value="finish">Finish tour</option>
    {steps.map((s, i) => <option key={s.id} value={`step:${s.id}`}>{i + 1}. {s.name}</option>)}
  </select></label>{!disabled && <details><summary>Choose a step visually</summary><div className="destination-gallery">{steps.map(s => <button key={s.id} onClick={e => { onChange({ kind: 'step', stepId: s.id }); e.currentTarget.closest('details').open = false; }}>{urls?.[s.assetId] && <img src={urls[s.assetId]} alt=""/>}<span>{s.name}</span></button>)}</div></details>}</div>;
}
export default function StepInspector({ project, step, asset, urls, onChange, onAssetChange, onAssetAlt, onRemoveAsset }) {
  if (!step) return <aside className="inspector empty-inspector"><h2>Step properties</h2><p>Select or add a step to edit its instructions and navigation.</p></aside>;
  const popup = changes => onChange({ popup: { ...step.popup, ...changes } });
  const style = changes => popup({ style: { ...step.popup.style, ...changes } });
  return <aside className="inspector" aria-label="Step properties">
    <div className="panel-heading"><h2>Step properties</h2><span>{project.steps.indexOf(step) + 1} of {project.steps.length}</span></div>
    <section><h3>Content</h3>
      <label>Step name<input aria-label="Step name" value={step.name} onChange={e => onChange({ name: e.target.value })}/></label>
      <TextField key={`${step.id}-title`} label="Pop-up title" value={step.popup.title} marks={step.popup.titleMarks} onChange={(title, titleMarks) => popup({ title, titleMarks })}/>
      <TextField key={`${step.id}-body`} label="Instruction" value={step.popup.body} marks={step.popup.bodyMarks} multiline onChange={(body, bodyMarks) => popup({ body, bodyMarks })}/>
    </section>
    <section><h3>Screenshot</h3>
      <label>Image for this step<select aria-label="Image for this step" value={step.assetId || ''} onChange={e => onAssetChange(e.target.value || null)}><option value="">Choose an image</option>{project.assets.map(a => <option value={a.id} key={a.id}>{a.filename} · {a.width} × {a.height}</option>)}</select></label>
      <label>Step playback zoom ({(step.zoom ?? 1).toFixed(1)}×)<input aria-label="Step playback zoom" type="range" min="1" max="3" step="0.1" value={step.zoom ?? 1} onChange={e => onChange({ zoom: Number(e.target.value) })}/></label>
      {asset && <><label>Image description<textarea aria-label="Image description" rows={2} value={asset.alt} onChange={e => onAssetAlt(e.target.value)}/></label><button className="text-button danger" onClick={() => onRemoveAsset(asset.id)}>Remove image from library</button></>}
      {step.reviewTarget && <div className="notice">Review target on replacement image.<button className="text-button" onClick={() => onChange({ reviewTarget: false })}>Mark reviewed</button></div>}
    </section>
    <section><h3>Target</h3>
      <label>Target shape<select aria-label="Target shape" value={step.target?.kind || 'none'} onChange={e => onChange({ target: e.target.value === 'none' ? null : e.target.value === 'point' ? { kind: 'point', x: step.target?.x ?? .5, y: step.target?.y ?? .5 } : { kind: 'rect', x: .3, y: .35, w: .2, h: .1 } })}><option value="none">No target</option><option value="rect">Rectangle</option><option value="point">Point</option></select></label>
      {step.target && <div className="geometry-fields">{['x', 'y', ...(step.target.kind === 'rect' ? ['w', 'h'] : [])].map(key => <label key={key}>{({ x: 'X', y: 'Y', w: 'Width', h: 'Height' })[key]} (%)<input type="number" min="0" max="100" step="0.1" value={Number((step.target[key] * 100).toFixed(2))} onChange={e => { if (e.target.value !== '') onChange({ target: boundTarget({ ...step.target, [key]: Number(e.target.value) / 100 }), reviewTarget: false }); }}/></label>)}</div>}
      <p className="hint">Focus the canvas to nudge by one image pixel. Hold Shift for ten.</p>
    </section>
    <section><h3>Pop-up appearance</h3>
      <label className="animation-check"><input type="checkbox" disabled={!step.target} checked={!!step.target && !!step.showDetailsAfterClick} onChange={e => onChange({ showDetailsAfterClick: e.target.checked })}/>Show details after click</label>
      <div className="two-fields"><label>Type<select aria-label="Type" value={step.popup.kind} onChange={e => popup({ kind: e.target.value })}><option value="tooltip">Tooltip</option><option value="card">Card</option><option value="dialog">Dialog</option></select></label>
      <label>Placement<select aria-label="Placement" value={step.popup.placement} disabled={step.popup.kind === 'dialog'} onChange={e => popup({ placement: e.target.value })}>{Object.entries(popupPositions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
      <label>Pop-up width<select value={step.popup.size ?? 'standard'} onChange={e => popup({ size: e.target.value })}><option value="compact">Compact</option><option value="standard">Standard</option><option value="wide">Wide</option></select></label>
      {step.popup.kind === 'dialog' && <p className="hint">Dialogs are centered. Your target is kept for switching back.</p>}
      {step.popup.kind !== 'dialog' && !step.target && <p className="notice">Draw a rectangle or place a point to anchor this pop-up.</p>}
      <div className="color-fields">{[['background', 'Background'], ['foreground', 'Text'], ['border', 'Border'], ['highlight', 'Highlight']].map(([key, label]) => <label key={key}>{label}<div><input type="color" aria-label={`${label} color`} value={step.popup.style[key]} onChange={e => style({ [key]: e.target.value.toUpperCase() })}/><span>{step.popup.style[key]}</span></div></label>)}</div>
      <label>Corner radius (px)<input type="number" min="0" max="24" value={step.popup.style.radiusPx} onChange={e => style({ radiusPx: Math.max(0, Math.min(24, Number(e.target.value))) })}/></label>
      <button className="text-button" onClick={() => popup({ style: { ...palette } })}>Reset style</button>
    </section>
    <section><h3>Highlight effect</h3>
      <label>Decoration<select aria-label="Highlight effect" value={step.effect ?? 'none'} disabled={!step.target} onChange={e => onChange({ effect: e.target.value })}><option value="none">None</option><option value="sparkles">Subtle sparkles</option><option value="stars">Subtle stars</option><option value="rings">Subtle rings</option></select></label>
      <p className="hint">Small accents use your highlight color. Reduced-motion preferences keep them still.</p>
    </section>
    <section><h3>Navigation</h3>
      <Destination label="Next button goes to" value={step.next} steps={project.steps} urls={urls} onChange={next => onChange({ next })}/>
      <Destination label="Clicking the highlight goes to" value={step.hotspot} steps={project.steps} urls={urls} hotspot disabled={!step.target} onChange={hotspot => onChange({ hotspot })}/>
      <label>Highlight accessible label<input value={step.hotspotLabel} disabled={!step.target} onChange={e => onChange({ hotspotLabel: e.target.value })}/></label>
    </section>
  </aside>;
}
