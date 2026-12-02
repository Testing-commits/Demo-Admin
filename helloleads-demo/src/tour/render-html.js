import { resolveDestination, validateProject } from './model.js';
import { contentsCss, openTourContents } from './contents.js';
import { placePopup } from './geometry.js';
import { escapeText as escape, renderFormattedText } from './text.js';
import { effectCss, renderTargetEffect } from './effects.js';

const json = value => JSON.stringify(value).replace(/</g, '\\u003c');
export function fragmentIds(project) {
  const used = new Set(['tour-complete', 'tour-status']);
  return new Map(project.steps.map((s, i) => {
    let id = /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(s.id) && !used.has(s.id) ? s.id : `tour-step-${i + 1}`;
    while (used.has(id)) id += '-step';
    used.add(id);
    return [s.id, id];
  }));
}
export function renderTourHtml(project, assets, options = {}) {
  const payloads = assets instanceof Map ? assets : new Map(Object.entries(assets));
  const issues = validateProject(project, new Set(payloads.keys()));
  if (issues.some(i => i.severity === 'error')) throw new Error(issues.filter(i => i.severity === 'error').map(i => i.message).join('\n'));
  const fragments = fragmentIds(project);
  const entry = fragments.get(options.entryStepId ?? project.entryStepId) ?? fragments.get(project.entryStepId);
  const assetClasses = new Map(), css = [];
  for (const step of project.steps) {
    if (assetClasses.has(step.assetId)) continue;
    const asset = project.assets.find(a => a.id === step.assetId), data = payloads.get(asset.id);
    if (typeof data !== 'string' || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=\r\n]+$/.test(data)) throw new Error(`Unreadable image: ${asset.filename}`);
    const name = `asset-${assetClasses.size}`;
    assetClasses.set(asset.id, name);
    css.push(`.${name}{background-image:url("${data.replace(/[\r\n]/g, '')}");aspect-ratio:${asset.width}/${asset.height};--ratio:${asset.width / asset.height}}`);
  }
  const href = id => '#' + (id === null ? 'tour-complete' : fragments.get(id));
  const sections = project.steps.map((s, index) => {
    const asset = project.assets.find(a => a.id === s.assetId), t = s.target, style = s.popup.style;
    const id = fragments.get(s.id), next = resolveDestination(project, s.id), hotspot = resolveDestination(project, s.id, 'hotspot');
    const targetStyle = t ? `left:${t.x * 100}%;top:${t.y * 100}%;${t.kind === 'rect' ? `width:${t.w * 100}%;height:${t.h * 100}%;` : ''}` : '';
    return `<section class="tour-step${id === entry ? ' entry' : ''}" id="${id}" data-index="${index}" data-asset="${escape(s.assetId)}" aria-label="${escape(s.name)}" style="--zoom:${s.zoom ?? 1};--fx:${t ? t.x + (t.w ?? 0) / 2 : .5};--fy:${t ? t.y + (t.h ?? 0) / 2 : .5};--popup-bg:${style.background};--popup-ink:${style.foreground};--popup-border:${style.border};--highlight:${style.highlight};--radius:${style.radiusPx}px">
      <div class="viewport" tabindex="0" role="region" aria-label="Screenshot"><div class="screen ${assetClasses.get(s.assetId)}" role="img" aria-label="${escape(asset.alt)}">
      ${t ? `<a class="hotspot ${t.kind}" href="${href(hotspot)}" aria-label="${escape(s.hotspotLabel || 'Continue from highlight')}" style="${targetStyle}">${renderTargetEffect(s.effect ?? 'none')}</a>` : ''}</div></div>
      <aside class="popup ${s.popup.kind}" style="width:${({ compact: 260, wide: 480 })[s.popup.size] ?? 360}px" data-placement="${s.popup.placement}" ${s.popup.kind === 'dialog' ? 'role="dialog" aria-modal="true"' : ''} aria-label="Tour instructions" tabindex="-1">
      <button class="hide" aria-label="Hide instructions" type="button">×</button>
      <h2>${renderFormattedText(s.popup.title, s.popup.titleMarks)}</h2><p class="body">${renderFormattedText(s.popup.body, s.popup.bodyMarks)}</p>
      <nav aria-label="Tour navigation"><span class="step-count">${index + 1} / ${project.steps.length}</span><button type="button" class="browse" aria-haspopup="dialog" aria-label="Tour steps, step ${index + 1} of ${project.steps.length}">Steps ${index + 1}/${project.steps.length} ▾</button><a class="back" href="#${index ? fragments.get(project.steps[index - 1].id) : entry}" ${index ? '' : 'aria-disabled="true"'}>Back</a><a class="next" href="${href(next)}">${next === null ? 'Finish' : 'Next'}</a></nav></aside>
      <button class="show" type="button">Show instructions</button></section>`;
  }).join('\n');
  css.push('.tour-step{position:fixed;inset:0}.complete.active{display:grid!important}');
  css.push(effectCss, contentsCss, `
    @media(pointer:coarse){.hotspot::before{content:"";position:absolute;left:50%;top:50%;width:max(100%,44px);height:max(100%,44px);transform:translate(-50%,-50%)}}
    .browse{display:none}.enhanced .browse{display:inline-block;border:0;background:transparent;color:inherit;font:inherit;padding:6px 4px;text-decoration:underline;text-underline-offset:3px}
    .enhanced .popup nav .browse{margin-right:auto;font-size:14px}.enhanced .popup nav .step-count{display:none}
    .popup nav{gap:8px;flex-wrap:wrap}.complete .browse{margin:8px auto}
  `);
  const metadata = project.steps.map(s => ({ fragment: fragments.get(s.id), title: s.popup.title, name: s.name, target: s.target, assetId: s.assetId, afterClick: !!s.showDetailsAfterClick && !!s.target, kind: s.popup.kind, placement: s.popup.placement }));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escape(project.title)}</title><style>
*{box-sizing:border-box}html,body{margin:0;height:100%;font:16px/1.5 system-ui,sans-serif;color:#243343;background:#edf1f0}button,a{font:inherit}a{color:inherit}button{cursor:pointer}a:focus-visible,button:focus-visible,[tabindex]:focus-visible{outline:3px solid #00816c;outline-offset:3px}
.tour-step,.complete{display:none}.entry{display:block}body:has(.tour-step:target,.complete:target) .entry{display:none}.tour-step:target,.complete:target{display:block!important}body.enhanced .tour-step,body.enhanced .complete{display:none!important}body.enhanced .active{display:block!important}
.viewport{position:fixed;inset:0;overflow:hidden}.screen{position:absolute;--w:calc(min(100vw,100dvh * var(--ratio)) * var(--zoom,1));--h:calc(var(--w) / var(--ratio));width:var(--w);left:clamp(min((100vw - var(--w))/2,100vw - var(--w)),50vw - var(--w)*var(--fx,.5),max((100vw - var(--w))/2,0px));top:clamp(min((100dvh - var(--h))/2,100dvh - var(--h)),50dvh - var(--h)*var(--fy,.5),max((100dvh - var(--h))/2,0px));background-size:100% 100%;background-repeat:no-repeat}.hotspot{position:absolute;display:block;border:3px solid var(--highlight);border-radius:5px;min-width:24px;min-height:24px;background:transparent;box-shadow:0 0 0 9999px #182c3726}.hotspot.point{width:24px;height:24px;transform:translate(-50%,-50%);border-radius:50%;background:var(--highlight)}
.popup{position:fixed;z-index:3;left:50%;top:16px;transform:translateX(-50%);width:360px;max-width:calc(100vw - 16px);max-height:calc(100dvh - 16px);display:flex;flex-direction:column;padding:22px;background:var(--popup-bg);color:var(--popup-ink);border:1px solid var(--popup-border);border-radius:var(--radius);box-shadow:0 8px 28px #132d3420;overflow-wrap:anywhere}.popup h2{font-size:20px;line-height:1.3;margin:0 20px 10px 0}.body{white-space:pre-wrap;margin:0 0 20px;overflow:auto;min-height:0}.hide{display:none;position:absolute;right:8px;top:5px;border:0;background:transparent;color:inherit;font-size:24px}.enhanced .hide{display:block}.enhanced .popup{transform:none}.dialog{left:50%;top:50%;transform:translate(-50%,-50%)}.popup nav{display:flex;align-items:center;gap:12px;flex:none}.popup nav span{margin-right:auto;font-size:13px}.popup nav a,.complete a{display:inline-block;padding:8px 14px;border:1px solid currentColor;border-radius:4px;text-decoration:none}.popup nav .next{background:var(--popup-ink);color:var(--popup-bg);border-color:var(--popup-ink)}[aria-disabled=true]{pointer-events:none;opacity:.4}.show{display:none;position:fixed;z-index:4;bottom:16px;left:16px;padding:12px;border:1px solid #cad5d1;border-radius:6px;background:white;color:#243343}.tips-hidden .popup,.tips-hidden .hotspot{visibility:hidden}.awaiting-click .popup{visibility:hidden}.tips-hidden .show{display:block}.complete{position:fixed;inset:0;padding:24px;place-content:center;text-align:center;background:#f2f6f4}.complete h2{font-size:28px}.complete a{background:#243343;color:#fff}.sr-only{position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden}.tooltip[data-side=above]::after,.tooltip[data-side=below]::after,.tooltip[data-side=left]::after,.tooltip[data-side=right]::after{content:'';position:absolute;width:12px;height:12px;background:var(--popup-bg);transform:rotate(45deg);border:1px solid var(--popup-border)}.tooltip[data-side=above]::after{bottom:-7px;left:calc(var(--arrow-x) - 6px);border-top:0;border-left:0}.tooltip[data-side=below]::after{top:-7px;left:calc(var(--arrow-x) - 6px);border-bottom:0;border-right:0}.tooltip[data-side=left]::after{right:-7px;top:calc(var(--arrow-y) - 6px);border-bottom:0;border-left:0}.tooltip[data-side=right]::after{left:-7px;top:calc(var(--arrow-y) - 6px);border-top:0;border-right:0}@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;animation:none!important;transition:none!important}}
${css.join('\n')}</style></head><body><h1 class="sr-only">${escape(project.title)}</h1>${sections}<section id="tour-complete" class="complete" aria-label="Tour complete"><h2>Tour complete</h2><p>You’ve reached the end of ${escape(project.title)}.</p><a class="restart" href="#${entry}">Restart</a><button type="button" class="browse" aria-haspopup="dialog">Review steps</button></section><p id="tour-status" class="sr-only" role="status" aria-live="polite"></p><script>(${viewerRuntime.toString()})(${json(metadata)},${json(entry)},${placePopup.toString()},${openTourContents.toString()});</script></body></html>`;
}

function viewerRuntime(steps, entry, place, browse) {
  const body = document.body, complete = 'tour-complete';
  const valid = id => id === complete || steps.some(s => s.fragment === id);
  const fromHash = () => { try { const id = decodeURIComponent(location.hash.slice(1)); return valid(id) ? id : entry; } catch { return entry; } };
  let current = fromHash(), trail = [current], cursor = 0, active, observer, animations = [], overlays = [], internalHash = null;
  const session = `tour-${Date.now()}-${Math.random()}`;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function saveState(replace) {
    try { history[replace ? 'replaceState' : 'pushState']({ tour: { session, trail: [...trail], cursor } }, '', '#' + current); return true; }
    catch { return false; }
  }
  function position() {
    if (!active || current === complete) return;
    const popup = active.querySelector('.popup'), hotspot = active.querySelector('.hotspot');
    let p;
    if (popup.classList.contains('dialog') || !hotspot) p = { x: Math.max(8, (innerWidth - popup.offsetWidth) / 2), y: Math.max(8, (innerHeight - popup.offsetHeight) / 2), side: 'contained' };
    else {
      // Measure the destination layout, not the highlight's in-flight animation transform.
      const screen = active.querySelector('.screen').getBoundingClientRect();
      const point = hotspot.classList.contains('point'), width = hotspot.offsetWidth, height = hotspot.offsetHeight;
      const target = { left: screen.left + hotspot.offsetLeft - (point ? width / 2 : 0), top: screen.top + hotspot.offsetTop - (point ? height / 2 : 0), width, height };
      p = place(target, { width: popup.offsetWidth, height: popup.offsetHeight }, { width: innerWidth, height: innerHeight }, popup.dataset.placement);
    }
    popup.style.left = p.x + 'px'; popup.style.top = p.y + 'px'; popup.dataset.side = p.side;
    popup.style.setProperty('--arrow-x', p.arrowX + 'px'); popup.style.setProperty('--arrow-y', p.arrowY + 'px');
  }
  function show(animate = true) {
    const old = active, oldTarget = old?.querySelector('.hotspot')?.getBoundingClientRect(), oldPopup = old?.querySelector('.popup')?.getBoundingClientRect();
    animations.forEach(a => a.cancel()); animations = [];
    overlays.forEach(e => e.remove()); overlays = [];
    const oldViewport = old?.querySelector('.viewport');
    let previous;
    if (animate && !reduced() && oldViewport && old?.dataset.asset !== document.getElementById(current)?.dataset.asset && oldViewport.animate) {
      previous = oldViewport.cloneNode(true);
      previous.style.cssText = old.style.cssText;
      previous.querySelector('.hotspot')?.remove();
      previous.setAttribute('aria-hidden', 'true'); previous.removeAttribute('tabindex'); previous.style.pointerEvents = 'none'; previous.style.zIndex = '1';
      body.appendChild(previous); previous.scrollLeft = oldViewport.scrollLeft; previous.scrollTop = oldViewport.scrollTop; overlays.push(previous);
    }
    observer?.disconnect();
    document.querySelectorAll('.active').forEach(e => e.classList.remove('active'));
    active = document.getElementById(current); active.classList.add('active');
    active.classList.remove('tips-hidden');
    const step = steps.find(s => s.fragment === current);
    document.getElementById('tour-status').textContent = step ? `${step.name}. ${steps.indexOf(step) + 1} of ${steps.length}` : 'Tour complete';
    if (!step) { previous?.remove(); active.querySelector('a').focus({ preventScroll: true }); return; }
    const viewport = active.querySelector('.viewport'), popup = active.querySelector('.popup'), target = active.querySelector('.hotspot'), screen = active.querySelector('.screen');
    const back = active.querySelector('.back');
    back.setAttribute('aria-disabled', cursor ? 'false' : 'true');
    back.href = '#' + (trail[cursor - 1] ?? current);
    active.classList.toggle('awaiting-click', step.afterClick);
    position();
    if (typeof ResizeObserver !== 'undefined') { observer = new ResizeObserver(position); observer.observe(popup); observer.observe(screen); }
    viewport.onscroll = position;
    const nextImage = steps[steps.indexOf(step) + 1];
    if (nextImage) { const el = document.getElementById(nextImage.fragment).querySelector('.screen'); const match = getComputedStyle(el).backgroundImage.match(/^url\(["']?(.*?)["']?\)$/); if (match) { const img = new Image(); img.src = match[1]; img.decode?.().catch(() => {}); } }
    if (animate && !reduced() && popup.animate) {
      if (old?.dataset.asset === active.dataset.asset && oldTarget && target) {
        const r = target.getBoundingClientRect();
        const base = target.classList.contains('point') ? 'translate(-50%,-50%)' : '';
        const morph = target.classList.contains('rect') && old.querySelector('.hotspot').classList.contains('rect');
        const scale = morph ? `scale(${oldTarget.width / r.width},${oldTarget.height / r.height})` : '';
        const dx = oldTarget.left - r.left + (morph ? 0 : (oldTarget.width - r.width) / 2);
        const dy = oldTarget.top - r.top + (morph ? 0 : (oldTarget.height - r.height) / 2);
        target.style.transformOrigin = 'top left';
        animations.push(target.animate([{ transform: `translate(${dx}px,${dy}px) ${base} ${scale}` }, { transform: base || 'none' }], { duration: 180, easing: 'ease-out' }));
      } else {
        animations.push(screen.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' }));
        if (previous) {
          const fade = previous.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-out', fill: 'forwards' });
          animations.push(fade); fade.finished.then(() => previous.remove()).catch(() => previous.remove());
        }
      }
      if (oldPopup) { const r = popup.getBoundingClientRect(); animations.push(popup.animate([{ transform: `translate(${oldPopup.left - r.left}px,${oldPopup.top - r.top}px)` }, { transform: 'none' }], { duration: 180, easing: 'ease-out' })); }
    }
    (step.afterClick ? target : popup).focus({ preventScroll: true });
  }
  function navigate(id, restart = false) {
    if (!valid(id)) return;
    trail = restart ? [entry] : [...trail.slice(0, cursor + 1), id];
    cursor = trail.length - 1; current = restart ? entry : id;
    if (!saveState(false)) { internalHash = current; location.hash = current; }
    show();
  }
  function back() {
    if (!cursor) return;
    try { if (history.state?.tour?.session === session) { history.back(); return; } } catch { /* Native fragments still work when history is restricted. */ }
    cursor--; current = trail[cursor];
    if (!saveState(true)) { internalHash = current; location.hash = current; }
    show();
  }
  body.classList.add('enhanced'); saveState(true); show(false);
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (link && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.button === 0) {
      event.preventDefault();
      if (link.getAttribute('aria-disabled') === 'true') return;
      if (link.classList.contains('back')) back();
      else if (link.classList.contains('hotspot') && active.classList.contains('awaiting-click')) {
        active.classList.remove('awaiting-click'); position(); active.querySelector('.popup').focus({ preventScroll: true });
      }
      else navigate(link.hash.slice(1), link.classList.contains('restart'));
    }
    const button = event.target.closest('button');
    if (button?.classList.contains('browse')) {
      browse(steps.map(step => step.title), steps.findIndex(step => step.fragment === current), i => {
        if (steps[i].fragment !== current) navigate(steps[i].fragment);
      });
    }
    if (button?.classList.contains('hide')) { active.classList.add('tips-hidden'); active.querySelector('.show').focus(); }
    if (button?.classList.contains('show')) { active.classList.remove('tips-hidden', 'awaiting-click'); position(); active.querySelector('.hide').focus(); }
  });
  addEventListener('popstate', event => {
    if (event.state?.tour?.session === session) { trail = event.state.tour.trail; cursor = event.state.tour.cursor; current = trail[cursor]; show(); }
    else syncHash();
  });
  function syncHash() {
    const id = fromHash();
    if (id === internalHash) { internalHash = null; return; }
    if (id === current) return;
    current = id; trail = [...trail.slice(0, cursor + 1), id]; cursor = trail.length - 1; saveState(true); show();
  }
  addEventListener('hashchange', syncHash);
  addEventListener('resize', position);
  addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return;
    if (event.key === 'Escape' && current !== complete) active.querySelector('.hide')?.click();
    if (event.key === 'ArrowRight' && event.target !== active?.querySelector('.viewport')) {
      event.preventDefault();
      active.querySelector(active.classList.contains('awaiting-click') ? '.hotspot' : '.next')?.click();
    }
    if (event.key === 'ArrowLeft' && event.target !== active?.querySelector('.viewport')) { event.preventDefault(); back(); }
    if (event.key === 'Tab' && active?.querySelector('.dialog') && !active.classList.contains('tips-hidden')) {
      const links = [...active.querySelectorAll('.popup button,.popup a:not([aria-disabled="true"])')];
      const first = links[0], last = links.at(-1);
      if (event.shiftKey && (document.activeElement === first || document.activeElement === active.querySelector('.popup'))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });
}
