import { compileTimeline, outputSize, validateAnimation } from './model.js';
import { contentsCss, openTourContents } from '../tour/contents.js';
import { escapeText } from '../tour/text.js';

const safeJson = data => JSON.stringify(data).replace(/</g, '\\u003c');
export function assembleAnimationRuntime(sources) {
  return sources.map(source => source.replace(/^import [^\r\n]*[\r\n]+/gm, '').replace(/^export /gm, '')).join('\n');
}
export function renderAnimationHtml(project, animation, assets, runtime, layout) {
  if (typeof runtime !== 'string' || !runtime.includes('function drawAnimationFrame')) throw new Error('The animation player could not be prepared. Reload the editor and try again.');
  const issues = validateAnimation(project, animation, new Set(assets.keys()));
  if (issues.length) throw new Error(issues.map(i => i.message).join('\n'));
  const compiled = compileTimeline(project, animation), sources = {};
  for (const id of new Set(compiled.scenes.map(s => s.asset.id))) {
    const data = assets.get(id);
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(data)) throw new Error('An animation screenshot is unreadable.');
    sources[id] = data;
  }
  const { width, height } = outputSize(animation.aspect, animation.resolution, compiled.scenes.map(s => s.asset));
  const preview = animation.resolution === 'source' ? outputSize(animation.aspect, 'source') : { width, height };
  const minimal = layout === 'minimal', only = layout === 'only';
  const bare = only || (layout == null && animation.videoOnly);
  const standard = !minimal && !bare;
  const description = standard && project.description ? `<p class="description">${escapeText(project.description)}</p>` : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeText(project.title)} · Animation</title><style>
*{box-sizing:border-box}body{margin:0;background:#edf2ef;color:#24332f;font:15px/1.5 "Segoe UI",system-ui,sans-serif}main{height:100dvh;margin:0;padding:12px 16px;display:flex;flex-direction:column}h1{font-size:20px;margin:0 0 14px}canvas{display:block;max-width:100%;max-height:calc(100dvh - 170px);width:auto;height:auto;margin:auto;background:#e8efeb}nav{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding-top:16px}button{font:inherit;border:1px solid #b8c9bd;border-radius:5px;padding:8px 16px;background:white;color:#24332f;cursor:pointer}button:disabled{opacity:.4}button:focus-visible,input:focus-visible{outline:3px solid #00816c;outline-offset:3px}input[type=range]{flex:1;min-width:120px;accent-color:#00816c}input[type=checkbox]{accent-color:#00816c;margin-right:6px}label{font-size:13px}p{margin:10px 0 0;font-size:13px}time{font-variant-numeric:tabular-nums}#message{color:#5e6d65}
.stage{position:relative;display:flex;align-items:center;justify-content:center;min-height:240px;background:#e8efeb}#details[hidden]{display:none}#details{position:absolute;z-index:2;width:360px;max-width:calc(100% - 16px);max-height:calc(100% - 16px);padding:16px;display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:12px;box-shadow:0 8px 24px #00000024;font-size:15px;overflow-wrap:anywhere}.detail-heading{display:flex;align-items:flex-start;gap:8px;flex:none}.detail-heading h2{font-size:18px;line-height:1.4;margin:0;flex:1;white-space:pre-wrap;max-height:96px;overflow:auto}#close-details{padding:0;border:0;background:none;color:inherit;min-width:44px;min-height:44px;margin:-10px -10px -4px 0;font-size:24px}#detail-body{white-space:pre-wrap;overflow:auto;min-height:0}.detail-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;flex:none}.detail-actions span{font-size:13px}#resume{background:#24332f;color:white;border:0;min-height:44px}@media(max-width:640px){main{padding:16px}#details{padding:14px;gap:8px}.detail-heading h2{font-size:16px}nav{gap:8px}nav button{min-height:44px}}
h1{margin-bottom:8px}.stage{flex:1;min-height:0;container-type:size;overflow:hidden}.stage canvas{aspect-ratio:${width}/${height};width:min(100cqw,calc(100cqh * ${width/height}));height:auto;max-height:none}nav{padding-top:8px}.video-only main{padding:0;background:#101513}.video-only h1,.video-only nav,.video-only #message:not([role=alert]){display:none}.video-only .stage{background:#101513}.detail-heading h2{max-height:min(96px,24cqh)}
.description{white-space:pre-wrap;overflow:auto;max-height:22dvh;margin:0 0 10px;color:#47584f}.minimal main{padding:0;background:#101513}.minimal .stage{background:#101513}.minimal h1,.minimal #message:not([role=alert]),.minimal nav>:not(#play):not(#fullscreen){display:none}.minimal nav{padding:5px 12px;justify-content:center;background:#101513}.minimal nav button{color:white;border-color:#52615b;background:transparent;min-height:40px}.minimal #message[role=alert],.video-only #message[role=alert]{background:white;padding:8px}
${contentsCss}</style></head><body class="${bare ? 'video-only' : minimal ? 'minimal' : ''}"><main><h1>${escapeText(project.title)}</h1>${description}<div class="stage"><canvas id="animation" width="${preview.width}" height="${preview.height}" role="${bare ? 'button' : 'img'}" ${bare ? 'tabindex="0"' : ''} aria-label="Animated screenshot walkthrough"></canvas><div id="details" role="dialog" aria-modal="false" aria-labelledby="detail-title" hidden><div class="detail-heading"><h2 id="detail-title"></h2><button id="close-details" aria-label="Close details and stay paused">×</button></div><div id="detail-body"></div><div class="detail-actions"><span>Animation paused</span><button id="resume">Resume</button></div></div></div><nav aria-label="Animation controls"><button id="play" disabled>Play</button>${minimal ? '<button type="button" id="fullscreen">Full screen</button>' : ''}<button id="restart" disabled>Restart</button>${compiled.scenes.length > 1 && standard ? '<button id="scenes" type="button" aria-haspopup="dialog" disabled>Scenes</button>' : ''}<input id="seek" type="range" min="0" max="${compiled.durationMs}" value="0" step="1" aria-label="Animation time" disabled><time id="time">0:00</time><label><input id="reduced" type="checkbox">Reduced motion</label></nav><p id="message" role="status" aria-live="polite">Loading screenshots…</p><noscript>This animation needs JavaScript. Open the interactive tour export for a tour with native step links.</noscript></main><script>
${runtime}
standalonePlayer(${safeJson(compiled)},${safeJson(sources)},${openTourContents.toString()},${safeJson(layout ?? null)});
</script></body></html>`;
}

