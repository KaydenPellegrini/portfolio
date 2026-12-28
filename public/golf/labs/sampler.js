// @ts-check
// Fallback for browsers or files the exact decoder cannot handle. It seeks through the clip
// and keeps each new picture with the time the browser says it belongs to. It is slower, and
// it can miss frames, so results from it are labelled.

/** @param {HTMLVideoElement} video @param {number} seconds */
function seek(video, seconds) {
  return new Promise((resolve) => {
    /** @type {number|null} */ let time = null;
    const done = () => { clearTimeout(limit); video.cancelVideoFrameCallback(handle); resolve(time); };
    const limit = setTimeout(done, 1500);
    const handle = video.requestVideoFrameCallback((_, meta) => { time = meta.mediaTime; done(); });
    // Landing on the same picture may not produce a new frame. Allow a moment, then move on.
    video.addEventListener('seeked', () => setTimeout(done, 60), { once: true });
    video.currentTime = seconds;
  });
}

/**
 * @param {{url:string,start:number,end:number,frameRate:number,worker:Worker,model:string,delegate:string,
 *   progress:(fraction:number)=>void,cancelled:()=>boolean}} job start and end in milliseconds
 */
export async function sample({ url, start, end, frameRate, worker, model, delegate, progress, cancelled }) {
  if (!('requestVideoFrameCallback' in HTMLVideoElement.prototype)) {
    throw new Error('This browser cannot report frame times, so it cannot analyse a swing.');
  }
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.preload = 'auto';
  const next = () => new Promise((resolve, reject) => {
    const hear = (/** @type {MessageEvent} */ { data }) => {
      if (data.type !== 'sample-next' && data.type !== 'error') return;
      worker.removeEventListener('message', hear);
      if (data.type === 'error') reject(new Error(data.message)); else resolve(undefined);
    };
    worker.addEventListener('message', hear);
  });
  try {
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(new Error('This video cannot be opened here.'));
      video.src = url;
      video.load();
    });
    const began = performance.now();
    let ready = next();
    worker.postMessage({ type: 'sample-start', model, delegate });
    await ready;
    const step = 1000 / frameRate / 2, scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    const size = { resizeWidth: Math.round(video.videoWidth * scale), resizeHeight: Math.round(video.videoHeight * scale) };
    let last = -1;
    for (let t = start; t <= end && !cancelled(); t += step) {
      const time = await seek(video, t / 1000);
      progress((t - start) / Math.max(1, end - start));
      if (time === null || time * 1000 <= last + 0.5) continue;
      last = time * 1000;
      const bitmap = await createImageBitmap(video, size);
      ready = next();
      worker.postMessage({ type: 'sample', bitmap, time: last, width: video.videoWidth, height: video.videoHeight }, [bitmap]);
      await ready;
    }
    if (!cancelled()) worker.postMessage({ type: 'sample-end', began });
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}
