import { Output, Mp4OutputFormat, WebMOutputFormat, BufferTarget, CanvasSource, getFirstEncodableVideoCodec, Quality } from 'mediabunny';

export async function videoFormats(width, height, fps = 30) {
  if (typeof VideoEncoder === 'undefined') return [];
  const options = { width, height, frameRate: fps, quality: new Quality({ bitrate: Math.round(width * height * fps * .14) }) };
  const choices = await Promise.all([['mp4', ['avc']], ['webm', ['vp9', 'vp8']]].map(async ([id, codecs]) => {
    try { const codec = await getFirstEncodableVideoCodec(codecs, options); return codec ? { id, codec, label: id.toUpperCase() } : null; }
    catch { return null; }
  }));
  return choices.filter(Boolean);
}

export async function exportVideo({ canvas, durationMs, fps = 30, format, codec, draw, signal, onProgress = () => {} }) {
  const output = new Output({ format: format === 'mp4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(), target: new BufferTarget() });
  const source = new CanvasSource(canvas, { codec, quality: new Quality({ bitrate: Math.max(1_000_000, Math.round(canvas.width * canvas.height * fps * .14)) }) });
  const abort = () => { if (signal?.aborted) throw new DOMException('Video export canceled.', 'AbortError'); };
  output.addVideoTrack(source, { frameRate: fps });
  try {
    abort(); await output.start();
    const frames = Math.ceil(durationMs * fps / 1000);
    for (let i = 0; i < frames; i++) {
      abort(); draw(i === frames - 1 ? durationMs : i * 1000 / fps);
      await source.add(i / fps, Math.min(1 / fps, durationMs / 1000 - i / fps), { keyFrame: i % (fps * 2) === 0 });
      if (i % 5 === 0 || i === frames - 1) onProgress((i + 1) / frames * .95);
      if (i % 15 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    }
    source.close(); abort(); await output.finalize(); abort(); onProgress(1);
    return new Blob([output.target.buffer], { type: format === 'mp4' ? 'video/mp4' : 'video/webm' });
  } catch (e) { if (output.state !== 'finalized' && output.state !== 'canceled') await output.cancel().catch(() => {}); throw e; }
}
