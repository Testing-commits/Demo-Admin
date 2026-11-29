import React, { useEffect, useRef, useState } from 'react';
import { boundTarget, pointerPoint, rectFromPoints } from '../tour/geometry.js';
import { initialImageEdit, renderImageEdit } from '../tour/image-edits.js';

export default function ImageEditor({ asset, url, onApply, onClose }) {
  const [edit, setEdit] = useState(initialImageEdit), [ready, setReady] = useState(false), [mode, setMode] = useState('draw');
  const [error, setError] = useState(''), [saving, setSaving] = useState(false), [size, setSize] = useState(null);
  const source = useRef(null), image = useRef(null), preview = useRef(null), drag = useRef(null), dialog = useRef(null), current = useRef(edit);
  const close = useRef(onClose), pending = useRef(saving); close.current = onClose; pending.current = saving;
  function update(next) { current.current = typeof next === 'function' ? next(current.current) : next; setEdit(current.current); }
  useEffect(() => {
    let cancelled = false;
    const bitmap = new Image(); bitmap.src = url;
    bitmap.decode().then(() => { if (!cancelled) { source.current = bitmap; setReady(true); } }).catch(() => { if (!cancelled) setError('The screenshot could not be opened.'); });
    const previous = document.activeElement;
    dialog.current.querySelector('button')?.focus();
    function keyboard(e) {
      if (e.key === 'Escape' && !pending.current) { e.preventDefault(); close.current(); }
      if (e.key === 'Tab') {
        const controls = [...dialog.current.querySelectorAll('button,input,select,[tabindex="0"]')].filter(el => !el.disabled && el.getClientRects().length);
        if (e.shiftKey && document.activeElement === controls[0]) { e.preventDefault(); controls.at(-1)?.focus(); }
        else if (!e.shiftKey && document.activeElement === controls.at(-1)) { e.preventDefault(); controls[0]?.focus(); }
      }
    }
    document.addEventListener('keydown', keyboard);
    return () => { cancelled = true; document.removeEventListener('keydown', keyboard); previous?.focus(); };
  }, [url]);
  useEffect(() => {
    if (!ready) return;
    try {
      const { canvas } = renderImageEdit(source.current, edit), output = preview.current;
      output.width = canvas.width; output.height = canvas.height;
      output.getContext('2d').drawImage(canvas, 0, 0); setSize({ width: canvas.width, height: canvas.height }); setError('');
    } catch (e) { setError(`Could not edit this image: ${e.message}`); }
  }, [edit, ready]);
  function start(e) {
    if (e.button !== 0 || !ready) return;
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { point: pointerPoint(e, image.current.getBoundingClientRect()), crop: edit.crop, handle: e.target.dataset.handle };
  }
  function move(e) {
    const d = drag.current; if (!d) return;
    const point = pointerPoint(e, image.current.getBoundingClientRect());
    let crop;
    if (d.handle) {
      const t = d.crop, anchor = { x: d.handle.includes('w') ? t.x + t.w : t.x, y: d.handle.includes('n') ? t.y + t.h : t.y };
      crop = rectFromPoints(anchor, point);
    } else if (mode === 'move') crop = boundTarget({ ...d.crop, kind: 'rect', x: d.crop.x + point.x - d.point.x, y: d.crop.y + point.y - d.point.y });
    else crop = rectFromPoints(d.point, point);
    if (crop.w >= 1 / asset.width && crop.h >= 1 / asset.height) update({ ...current.current, crop: { x: crop.x, y: crop.y, w: crop.w, h: crop.h } });
  }
  function finish(e, cancel = false) {
    if (!drag.current) return;
    if (cancel) update({ ...current.current, crop: drag.current.crop }); else move(e);
    drag.current = null; if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  }
  async function apply() {
    setSaving(true);
    try {
      const { canvas, crop } = renderImageEdit(source.current, edit);
      const blob = await new Promise((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error('The edited image could not be encoded.')), 'image/png'));
      await onApply({ blob, width: canvas.width, height: canvas.height, edit: { ...edit, crop } });
    } catch (e) { setError(e.message); setSaving(false); }
  }
  const crop = edit.crop;
  return <div className="modal-backdrop image-editor-backdrop"><section ref={dialog} className="image-editor" role="dialog" aria-modal="true" aria-label="Edit screenshot">
    <header><div><h2>Edit screenshot</h2><p>{asset.filename} · {asset.width} × {asset.height} px</p></div><button onClick={onClose} disabled={saving}>Cancel</button></header>
    <div className="image-edit-layout"><div className="crop-panel"><div className="crop-toolbar"><button disabled={!ready} aria-pressed={mode === 'draw'} onClick={() => setMode('draw')}>Draw crop</button><button disabled={!ready} aria-pressed={mode === 'move'} onClick={() => setMode('move')}>Move crop</button></div>
      <div className={`crop-image mode-${mode}`} ref={image} style={{ aspectRatio: `${asset.width}/${asset.height}` }} onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={e => finish(e, true)} onLostPointerCapture={() => { drag.current = null; }}><img src={url} alt={asset.alt} draggable={false}/><div className="crop-selection" style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }}>{['nw', 'ne', 'sw', 'se'].map(handle => <span key={handle} className={`handle ${handle}`} data-handle={handle}/>)}</div></div>
      <p className="hint">Drag a crop on the original. Rotation, flips, and adjustments appear in the result preview.</p>
      <div className="geometry-fields">{['x', 'y', 'w', 'h'].map(key => <label key={key}>Crop {({ x: 'X', y: 'Y', w: 'width', h: 'height' })[key]} (%)<input type="number" min="0" max="100" step="0.1" aria-label={`Crop ${key} (%)`} value={Number((crop[key] * 100).toFixed(2))} onChange={e => { const c = boundTarget({ kind: 'rect', ...crop, [key]: Number(e.target.value) / 100 }); update({ ...edit, crop: { x: c.x, y: c.y, w: c.w, h: c.h } }); }}/></label>)}</div>
    </div><div className="image-adjustments"><h3>Rotate and flip</h3><div className="edit-button-grid"><button onClick={() => update({ ...edit, rotation: (edit.rotation + 3) % 4 })}>Rotate left</button><button onClick={() => update({ ...edit, rotation: (edit.rotation + 1) % 4 })}>Rotate right</button><button aria-pressed={edit.flipX} onClick={() => update({ ...edit, flipX: !edit.flipX })}>Flip horizontal</button><button aria-pressed={edit.flipY} onClick={() => update({ ...edit, flipY: !edit.flipY })}>Flip vertical</button></div>
      <label>Brightness ({edit.brightness}%)<input aria-label="Brightness" type="range" min="50" max="150" value={edit.brightness} onChange={e => update({ ...edit, brightness: Number(e.target.value) })}/></label><label>Contrast ({edit.contrast}%)<input aria-label="Contrast" type="range" min="50" max="150" value={edit.contrast} onChange={e => update({ ...edit, contrast: Number(e.target.value) })}/></label>
      <h3>Result preview</h3><canvas ref={preview} className="edited-preview" aria-label="Edited screenshot preview"/>{size && <p className="hint">{size.width} × {size.height} px · PNG</p>}<button onClick={() => update(initialImageEdit())}>Reset edits</button>
    </div></div>
    {error && <p role="alert" className="upload-error">{error}</p>}
    <footer><p>Saving creates a new image for this step. The original stays in your library.</p><button className="primary" onClick={apply} disabled={!ready || !!error || saving}>{saving ? 'Saving image…' : 'Save edited copy'}</button></footer>
  </section></div>;
}
