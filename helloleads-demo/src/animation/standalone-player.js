function standalonePlayer(compiled, sources, browse, layout) {
  const canvas = document.getElementById('animation'), play = document.getElementById('play'), restart = document.getElementById('restart'), seek = document.getElementById('seek'), label = document.getElementById('time'), message = document.getElementById('message'), reduced = document.getElementById('reduced');
  const popup = document.getElementById('details'), title = document.getElementById('detail-title'), body = document.getElementById('detail-body'), resume = document.getElementById('resume'), close = document.getElementById('close-details'), stage = canvas.parentElement;
  const scenesButton = document.getElementById('scenes');
  const only = layout === 'only', minimal = layout === 'minimal';
  const fullscreen = document.getElementById('fullscreen');
  if (fullscreen) {
    fullscreen.hidden = !document.fullscreenEnabled;
    fullscreen.onclick = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch { fullscreen.hidden = true; }
    };
    document.addEventListener('fullscreenchange', () => { fullscreen.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen'; });
  }
  const videoOnly = only || (layout == null && compiled.settings.videoOnly), focusControl = videoOnly ? canvas : play;
  const images = new Map(); let time = 0, running = false, raf, started, offset, lastScene, lastState, popupId;
  reduced.checked = compiled.settings.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  compiled.settings.reducedMotion = reduced.checked;
  const format = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
  function positionDetails() {
    if (popup.hidden || !lastState) return;
    const bounds = canvas.getBoundingClientRect(), frame = stage.getBoundingClientRect(), scale = bounds.width / canvas.width, anchor = detailAnchor(lastState);
    const point = { left: anchor.left * scale, top: anchor.top * scale, width: 0, height: 0 };
    const { x, y } = detailPosition(point, { width: popup.offsetWidth, height: popup.offsetHeight }, { width: bounds.width, height: bounds.height }, detailContent(lastState.scene).placement);
    popup.style.left = `${Math.max(8, Math.min(stage.clientWidth - popup.offsetWidth - 8, x + bounds.left - frame.left))}px`;
    popup.style.top = `${Math.max(8, Math.min(stage.clientHeight - popup.offsetHeight - 8, y + bounds.top - frame.top))}px`;
  }
  function draw(focus = false) {
    const state = drawAnimationFrame(canvas, compiled, time, images, { interactive: !only }); lastState = state; seek.value = time;
    label.textContent = `${format(time)} / ${format(compiled.durationMs)}`;
    if (lastScene !== state.index) { lastScene = state.index; message.textContent = `${state.index + 1} of ${compiled.scenes.length}: ${state.scene.step.name}`; }
    popup.hidden = only || !state.popupVisible || running;
    if (!popup.hidden) {
      if (popupId !== state.scene.id) {
        popupId = state.scene.id; const content = detailContent(state.scene);
        title.innerHTML = renderFormattedText(content.title, content.titleMarks); body.innerHTML = renderFormattedText(content.body, content.bodyMarks);
        popup.style.width = `${({ compact: 260, wide: 480 })[content.size] ?? 360}px`;
        popup.style.background = content.style.background; popup.style.color = content.style.foreground; popup.style.borderRadius = `${content.style.radiusPx}px`;
      }
      positionDetails(); if (focus) resume.focus({ preventScroll: true });
    }
    if (videoOnly) canvas.setAttribute('aria-label', running ? 'Pause video' : 'Play video');
    play.textContent = running ? 'Pause' : !only && state.popupVisible ? 'Resume' : 'Play';
  }
  function pause() { running = false; cancelAnimationFrame(raf); }
  function tick(now) {
    if (!running) return;
    const next = Math.min(compiled.durationMs, offset + now - started), stop = !only && popupPauseBetween(compiled, time, next);
    time = stop ? stop.popupStartMs : next;
    if (stop || time >= compiled.durationMs) pause();
    draw(!!stop); if (running) raf = requestAnimationFrame(tick);
  }
  function startPlayback() {
    const active = !only && popupSceneAt(compiled, time); if (active) time = active.popupEndMs;
    if (time >= compiled.durationMs) time = 0;
    running = true; offset = time; started = performance.now(); draw(); raf = requestAnimationFrame(tick);
  }
  play.onclick = () => { if (running) { pause(); draw(); } else startPlayback(); };
  if (videoOnly) {
    canvas.onclick = () => { if (!play.disabled && popup.hidden) play.click(); };
    canvas.onkeydown = e => { if ([' ', 'Enter'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) canvas.click(); } };
  }
  resume.onclick = () => { focusControl.focus({ preventScroll: true }); startPlayback(); };
  function dismissDetails() { const active = popupSceneAt(compiled, time); if (!active) return; pause(); time = active.popupEndMs; draw(); focusControl.focus({ preventScroll: true }); }
  close.onclick = dismissDetails;
  popup.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dismissDetails(); } };
  if (scenesButton) scenesButton.onclick = () => {
    pause(); draw();
    browse(compiled.scenes.map((scene, i) => scene.step.popup?.title || scene.step.name || `Scene ${i + 1}`), lastScene, index => {
      time = compiled.scenes[index].startMs; draw(); play.focus({ preventScroll: true });
    }, 'Animation scenes');
  };
  restart.onclick = () => { pause(); time = 0; draw(); };
  seek.oninput = () => { pause(); time = Number(seek.value); draw(); };
  reduced.onchange = () => { compiled.settings.reducedMotion = reduced.checked; draw(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); if (!play.disabled) draw(); } });
  const width = canvas.width, height = canvas.height;
  function resize() {
    if (resizePreview(canvas, width, height) && !play.disabled) draw();
    positionDetails();
  }
  addEventListener('resize', resize);
  const observer = new ResizeObserver(resize); observer.observe(stage); observer.observe(canvas); observer.observe(popup);
  addEventListener('keydown', e => { if (e.key === ' ' && !e.repeat && popup.hidden && !/INPUT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); play.click(); } });
  (async () => {
    try {
      for (const [id, source] of Object.entries(sources)) { const image = new Image(); image.src = source; await image.decode(); images.set(id, image); }
      if (scenesButton) scenesButton.disabled = false;
      play.disabled = restart.disabled = seek.disabled = false; if (videoOnly || minimal) startPlayback(); else draw();
    } catch { message.setAttribute('role', 'alert'); message.textContent = 'The animation could not load its screenshots. Ask the author for a fresh export.'; }
  })();
}
