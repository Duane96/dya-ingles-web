/* DyaVoz: the live voice for the page (Michael, Alex and the characters) — any new sentence, said by the same voices
   as the recorded course audio. The model runs in voz-worker.js; this side plays the pieces as they arrive, without gaps.
     DyaVoz.start()                      load the model in the background (once)
     DyaVoz.ready()                      true once it can speak
     DyaVoz.say(text, lang, voice, rate, isStale) -> Promise<boolean>  (true when it was said)
     DyaVoz.stop()
   When the model can't load (old phone, no space) ready() stays false and the app uses the device voice. */
(function () {
  'use strict';
  const BASE = (document.currentScript && document.currentScript.src) ? new URL('.', document.currentScript.src).href : 'voz/';
  let w = null, isReady = false, failed = false, ctx = null, seq = 0, cur = null, startP = null;
  const jobs = {};

  function audio() {
    if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C({ sampleRate: 24000 }); }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function start() {
    if (startP) return startP;
    if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') { failed = true; return (startP = Promise.resolve(false)); }
    startP = new Promise(res => {
      try { w = new Worker(BASE + 'voz-worker.js'); } catch (e) { failed = true; return res(false); }
      const t = setTimeout(() => { if (!isReady) { failed = true; res(false); } }, 120000);
      w.onmessage = e => {
        const m = e.data || {};
        if (m.t === 'ready') { isReady = true; clearTimeout(t); res(true); return; }
        const j = m.id != null ? jobs[m.id] : null;
        if (m.t === 'error' && m.id == null) { failed = true; clearTimeout(t); res(false); return; }
        if (!j) return;
        if (m.t === 'chunk') j.chunk(m.pcm);
        else if (m.t === 'done') j.done(true);
        else if (m.t === 'error') j.done(false);
      };
      w.onerror = () => { failed = true; clearTimeout(t); res(false); };
      w.postMessage({ t: 'init' });
    });
    return startP;
  }

  function stop() {
    if (cur) { cur.cancel(); cur = null; }
  }

  // speaks one line; pieces play back to back as the worker makes them
  function say(text, lang, voice, rate, isStale) {
    if (!isReady || !w) return Promise.resolve(false);
    const ac = audio(); if (!ac) return Promise.resolve(false);
    stop();
    const id = ++seq;
    // the page may not play sound yet (no tap so far): then the device voice says it
    const can = ac.state === 'running' ? Promise.resolve(true)
      : Promise.race([ac.resume().then(() => ac.state === 'running', () => false), new Promise(r => setTimeout(() => r(false), 400))]);
    return can.then(ok => ok ? speakNow(ac, id, text, lang, voice, rate, isStale) : false);
  }

  function speakNow(ac, id, text, lang, voice, rate, isStale) {
    return new Promise(res => {
      let at = 0, playing = 0, finished = false, any = false, over = false;
      const srcs = [];
      let dog = null; const pet = () => { clearTimeout(dog); dog = setTimeout(() => job.cancel(), 25000); };   // a stuck model never blocks the app
      const end = ok => { if (over) return; over = true; clearTimeout(dog); delete jobs[id]; if (cur && cur.id === id) cur = null; res(ok); };
      const maybeEnd = () => { if (finished && playing === 0) end(any); };
      const job = {
        id,
        chunk(pcm) {
          if (over || (isStale && isStale())) { job.cancel(); return; }
          pet(); if (!pcm || !pcm.length) return;
          const buf = ac.createBuffer(1, pcm.length, 24000); buf.getChannelData(0).set(pcm);
          const s = ac.createBufferSource(); s.buffer = buf; s.playbackRate.value = Math.max(0.5, Math.min(2, rate || 1));
          s.connect(ac.destination);
          const t0 = Math.max(ac.currentTime + 0.03, at); s.start(t0); at = t0 + buf.duration / s.playbackRate.value;
          playing++; any = true; srcs.push(s);
          s.onended = () => { playing--; maybeEnd(); };
        },
        done(ok) { finished = true; if (!ok && !any) end(false); else maybeEnd(); },
        cancel() { w.postMessage({ t: 'cancel', id }); srcs.forEach(s => { try { s.stop(); } catch (e) {} }); end(any); },
      };
      jobs[id] = job; cur = job; pet();
      w.postMessage({ t: 'say', id, text, lang, voice, speed: 1 });
    });
  }

  window.DyaVoz = { start, ready: () => isReady, failed: () => failed, say, stop, unlock: audio };
})();
