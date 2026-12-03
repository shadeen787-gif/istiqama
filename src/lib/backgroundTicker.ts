/**
 * مؤقت دوري لا يتباطأ لما التبويب يصير بالخلفية.
 * setInterval العادي في تبويب مخفي يُبطَّأ (مرة بالثانية وأحيانًا مرة بالدقيقة)، وهذا يعطّل المراقبة
 * لما المستخدم يتصفح موقعًا آخر. المؤقت داخل Web Worker ما يتأثر بهذا التبطيء.
 * لو تعذّر إنشاء الـ Worker نرجع لـ setInterval العادي.
 */
export function startTicker(callback: () => void, intervalMs: number): () => void {
  let stopped = false;
  let fallbackId: number | null = null;
  let worker: Worker | null = null;
  let url: string | null = null;

  const startFallback = () => {
    if (stopped || fallbackId != null) return;
    fallbackId = window.setInterval(callback, intervalMs);
  };

  try {
    const src = `let t=null;onmessage=function(e){if(e.data==="stop"){if(t)clearInterval(t);close();}else{t=setInterval(function(){postMessage(0)},${Math.max(
      10,
      Math.round(intervalMs)
    )});}};`;
    url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
    worker = new Worker(url);
    worker.onmessage = () => {
      if (!stopped) callback();
    };
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
      startFallback();
    };
    worker.postMessage("start");
  } catch {
    startFallback();
  }

  return () => {
    stopped = true;
    if (fallbackId != null) window.clearInterval(fallbackId);
    if (worker) {
      try {
        worker.postMessage("stop");
      } catch {
        /* ignore */
      }
      worker.terminate();
    }
    if (url) URL.revokeObjectURL(url);
  };
}
