export async function loadAnimationImages(compiled, sources, signal) {
  const images = new Map(), urls = [];
  const dispose = () => { for (const url of urls) URL.revokeObjectURL(url); images.clear(); };
  try {
    for (const id of new Set(compiled.scenes.map(s => s.asset.id))) {
      signal?.throwIfAborted();
      const source = sources instanceof Map ? sources.get(id) : sources[id];
      if (!source) throw new Error('A screenshot is missing. Return to Tour editor to choose a replacement.');
      const url = typeof source === 'string' ? source : URL.createObjectURL(source);
      if (typeof source !== 'string') urls.push(url);
      const image = new Image(); image.src = url;
      try { await image.decode(); } catch { throw new Error('A screenshot could not be decoded. Upload a replacement in Tour editor.'); }
      signal?.throwIfAborted(); images.set(id, image);
    }
    return { images, dispose };
  } catch (e) { dispose(); throw e; }
}
