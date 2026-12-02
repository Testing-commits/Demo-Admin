import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { boundTarget, pointerPoint, rectFromPoints, placePopup } from '../tour/geometry.js';
import FormattedText from './FormattedText.jsx';
import TargetEffect from './TargetEffect.jsx';
import { snapRectangle } from '../tour/snapping.js';

export default function Canvas({ step, asset, url, mode, snap = true, existingTargets = [], onTarget }) {
  const image = useRef(null), popup = useRef(null), frame = useRef(null), drag = useRef(null);
  const pixels = useRef(null);
  const [draft, setDraft] = useState(null), [position, setPosition] = useState({ x: 8, y: 8, side: 'contained' });
  const [snapSource, setSnapSource] = useState(null), [snapUnavailable, setSnapUnavailable] = useState(false);
  const [imageWidth, setImageWidth] = useState(null);
  const target = draft ?? step?.target;
  useEffect(() => {
    pixels.current = null; setSnapSource(null); setSnapUnavailable(false);
    if (!snap || !asset || !url) return;
    let cancelled = false;
    const source = new Image(); source.src = url;
    source.decode().then(() => {
      if (cancelled) return;
      // shortcut: avoid a full pixel copy above 16MP; target-to-target snapping still works.
      if (source.naturalWidth * source.naturalHeight > 16_000_000) { setSnapUnavailable(true); return; }
      const canvas = document.createElement('canvas'); canvas.width = source.naturalWidth; canvas.height = source.naturalHeight;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(source, 0, 0); pixels.current = context.getImageData(0, 0, canvas.width, canvas.height);
    }).catch(() => { if (!cancelled) setSnapUnavailable(true); });
    return () => { cancelled = true; pixels.current = null; };
  }, [snap, asset?.id, url]);
  useLayoutEffect(() => {
    function positionTip() {
      if (!image.current || !popup.current || !frame.current) return;
      const frameStyle = getComputedStyle(frame.current);
      const availableHeight = frame.current.clientHeight - parseFloat(frameStyle.paddingTop) - parseFloat(frameStyle.paddingBottom);
      setImageWidth(Math.max(1, availableHeight * asset.width / asset.height));
      const bounds = image.current.getBoundingClientRect(), outer = frame.current.getBoundingClientRect();
      const size = { width: popup.current.offsetWidth, height: popup.current.offsetHeight };
      const viewport = { width: frame.current.clientWidth, height: frame.current.clientHeight };
      if (step.popup.kind === 'dialog' || !target) { setPosition({ x: Math.max(8, (viewport.width - size.width) / 2), y: Math.max(8, (viewport.height - size.height) / 2), side: 'contained' }); return; }
      const t = { left: bounds.left - outer.left + target.x * bounds.width, top: bounds.top - outer.top + target.y * bounds.height, width: (target.w ?? 0) * bounds.width, height: (target.h ?? 0) * bounds.height };
      setPosition(placePopup(t, size, viewport, step.popup.placement));
    }
    positionTip();
    const observer = new ResizeObserver(positionTip);
    if (image.current) observer.observe(image.current);
    if (popup.current) observer.observe(popup.current);
    if (frame.current) observer.observe(frame.current);
    return () => observer.disconnect();
  }, [step, draft, url, imageWidth]);
  function start(event) {
    if (!asset || !image.current || event.button !== 0) return;
    const point = pointerPoint(event, image.current.getBoundingClientRect());
    const handle = event.target.dataset.handle;
    const hit = event.target.closest('.canvas-target');
    if (mode === 'select' && !hit) return;
    event.preventDefault(); event.currentTarget.focus(); event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { start: point, original: target, handle, id: event.pointerId, next: null }; setSnapSource(null);
    if (mode === 'point') setDraft({ kind: 'point', ...point });
    if (mode === 'rect') setDraft({ kind: 'rect', ...point, w: 0, h: 0 });
  }
  function move(event) {
    const d = drag.current;
    if (!d) return;
    const p = pointerPoint(event, image.current.getBoundingClientRect());
    let next;
    if (mode === 'rect') {
      const rect = rectFromPoints(d.start, p), bounds = image.current.getBoundingClientRect();
      const result = snap && !event.altKey ? snapRectangle(rect, pixels.current, existingTargets, bounds) : { target: rect, source: null };
      next = result.target; setSnapSource(result.source);
    }
    else if (mode === 'point') next = { kind: 'point', ...p };
    else if (d.handle && d.original?.kind === 'rect') {
      const t = d.original;
      const anchor = { x: d.handle.includes('w') ? t.x + t.w : t.x, y: d.handle.includes('n') ? t.y + t.h : t.y };
      next = rectFromPoints(anchor, p);
    } else if (d.original) next = boundTarget({ ...d.original, x: d.original.x + p.x - d.start.x, y: d.original.y + p.y - d.start.y });
    d.next = next; setDraft(next);
  }
  function finish(event, cancel = false) {
    if (!drag.current) return;
    if (!cancel) move(event);
    const next = drag.current.next;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setDraft(null);
    if (!cancel && next && (next.kind !== 'rect' || next.w > .001 && next.h > .001)) onTarget(boundTarget(next));
  }
  function keyboard(event) {
    if (event.key === 'Escape') { const d = drag.current; drag.current = null; if (d && event.currentTarget.hasPointerCapture(d.id)) event.currentTarget.releasePointerCapture(d.id); setDraft(null); return; }
    if (!target || !asset || !event.key.startsWith('Arrow')) return;
    event.preventDefault();
    const n = event.shiftKey ? 10 : 1;
    const delta = { ArrowLeft: [-n / asset.width, 0], ArrowRight: [n / asset.width, 0], ArrowUp: [0, -n / asset.height], ArrowDown: [0, n / asset.height] }[event.key];
    if (delta) onTarget(boundTarget({ ...target, x: target.x + delta[0], y: target.y + delta[1] }));
  }
  if (!step) return <div className="canvas-empty"><h2>Your tour starts here</h2><p>Add a step, then upload a screenshot to begin.</p></div>;
  if (!asset) return <div className="canvas-empty"><h2>Add a screenshot</h2><p>Upload a PNG, JPEG or WebP, or choose one from the screenshot library.</p></div>;
  const style = step.popup.style;
  return <div className="canvas-frame" ref={frame}>
    <div className={`image-workarea tool-${mode}`} ref={image} role="application" aria-label="Screenshot canvas. Arrow keys move the target; Shift moves ten pixels." tabIndex={0} style={{ width: `min(100%, ${imageWidth === null ? `${55 * asset.width / asset.height}vh` : `${imageWidth}px`})`, aspectRatio: `${asset.width} / ${asset.height}` }}
      onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={e => finish(e, true)} onLostPointerCapture={() => { drag.current = null; setDraft(null); }} onKeyDown={keyboard}>
      <img src={url} alt={asset.alt} draggable={false} width={asset.width} height={asset.height}/>
      {target && <div className={`canvas-target ${target.kind}`} data-snapped={snapSource || undefined} style={{ left: `${target.x * 100}%`, top: `${target.y * 100}%`, width: target.kind === 'rect' ? `${target.w * 100}%` : 24, height: target.kind === 'rect' ? `${target.h * 100}%` : 24, borderColor: style.highlight, '--highlight': style.highlight }}>
        <TargetEffect effect={step.effect}/>
        {target.kind === 'rect' && ['nw', 'ne', 'sw', 'se'].map(handle => <span key={handle} className={`handle ${handle}`} data-handle={handle} />)}
      </div>}
    </div>
    <aside ref={popup} className={`canvas-popup ${step.popup.kind}`} data-side={position.side} aria-label="Pop-up appearance preview" style={{ width: ({ compact: 220, wide: 400 })[step.popup.size], left: position.x, top: position.y, background: style.background, color: style.foreground, borderColor: style.border, borderRadius: style.radiusPx, '--arrow-x': `${position.arrowX}px`, '--arrow-y': `${position.arrowY}px`, '--popup-bg': style.background, '--popup-border': style.border }}>
      <strong><FormattedText text={step.popup.title || 'Your pop-up title'} marks={step.popup.titleMarks}/></strong><p><FormattedText text={step.popup.body || 'Write an instruction in the Content panel.'} marks={step.popup.bodyMarks}/></p><div><span>Preview</span><span>Back</span><b>Next</b></div>
    </aside>
    {(snapSource || snapUnavailable) && <p className="snap-feedback" role="status">{snapSource ? `Snapped to ${snapSource}` : 'Image-edge snapping unavailable; draw manually or match an existing highlight.'}</p>}
  </div>;
}
