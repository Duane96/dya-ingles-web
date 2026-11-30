/* The live voice: Kokoro-82M (Apache-2.0) running inside the app with onnxruntime-web, on the phone and on the PC,
   without internet. Text -> phonemes (en-g2p.js for English, es-g2p.js for Colombian Spanish) -> model -> 24 kHz audio.
   Messages in:  {t:'init'} | {t:'say', id, text, lang, voice, speed} | {t:'cancel', id}
   Messages out: {t:'ready', threads} | {t:'chunk', id, pcm(Float32Array), last} | {t:'done', id} | {t:'error', id?, msg} */
'use strict';
importScripts('ort/ort.wasm.min.js', 'es-g2p.js', 'en-g2p.js');

const MAX = 500;               // the model reads at most 510 phonemes at a time
let sess = null, vocab = null, initP = null;
const voices = {};
const cancelled = new Set();
const queue = []; let busy = false;

async function text(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.text(); }
async function bytes(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.arrayBuffer(); }

function init() {
  if (initP) return initP;
  initP = (async () => {
    const [v, gold, silver, tok] = await Promise.all([text('vocab.json'), text('en-data/us_gold.json'), text('en-data/us_silver.json'), text('en-data/spacy-en-tokenizer.json')]);
    vocab = JSON.parse(v);
    self.__EN_G2P_DATA = { 'us_gold.json': gold, 'us_silver.json': silver, 'spacy-en-tokenizer.json': tok };
    const threads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;
    ort.env.wasm.wasmPaths = new URL('ort/', self.location.href).href;
    ort.env.wasm.numThreads = threads;
    ort.env.wasm.proxy = false;
    sess = await ort.InferenceSession.create(await bytes('model/kokoro.onnx'), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    EnG2P.phonemize('ready');      // the dictionaries are read once, here, not on the first sentence
    return threads;
  })();
  initP.catch(() => { initP = null; });
  return initP;
}

async function voice(name) {
  if (!/^[a-z]{2}_[a-z]+$/.test(name || '')) name = 'am_michael';
  if (!voices[name]) {
    try { voices[name] = new Float32Array(await bytes('model/' + name + '.bin')); }
    catch (e) { if (name === 'am_michael') throw e; voices[name] = await voice('am_michael'); }   // a voice not shipped: Michael
  }
  return voices[name];
}

// phonemes in pieces the model can read: by sentence; long sentences also at commas (the first sound comes sooner,
// and the next piece is made while this one plays)
function pieces(ph) {
  const out = [];
  for (let s of ph.split(/(?<=[.!?…:;])\s+/)) {
    while (s.length > 100) {
      let i = s.indexOf(', ', 40);
      if (i < 0 || i > MAX) { if (s.length <= 250) break; i = s.lastIndexOf(' ', 200); if (i <= 0) i = 200; }
      out.push(s.slice(0, i + 1).trim()); s = s.slice(i + 1);
    }
    if (s.trim()) out.push(s.trim());
  }
  return out;
}

function phonemes(t, lang) {
  t = String(t || '').replace(/\s+/g, ' ').trim();
  return String(lang || 'en').startsWith('es') ? EsG2P.phonemize(t) : EnG2P.phonemize(t);
}

async function synth(ph, style, speed) {
  const ids = [];
  for (const ch of ph) { const id = vocab[ch]; if (id !== undefined) ids.push(id); }
  if (!ids.length) return new Float32Array(0);
  const row = Math.min(ids.length, 510) - 1;
  const tokens = new ort.Tensor('int64', BigInt64Array.from([0, ...ids, 0].map(BigInt)), [1, ids.length + 2]);
  const st = new ort.Tensor('float32', style.subarray(row * 256, row * 256 + 256), [1, 256]);
  const sp = new ort.Tensor('float32', new Float32Array([speed || 1]), [1]);
  const r = await sess.run({ tokens, style: st, speed: sp });
  return r.audio.data;
}

async function run(job) {
  const { id, text: t, lang, voice: vn, speed } = job;
  try {
    await init();
    const style = await voice(vn || (String(lang).startsWith('es') ? 'em_alex' : 'am_michael'));
    const ps = pieces(phonemes(t, lang));
    for (let i = 0; i < ps.length; i++) {
      if (cancelled.has(id)) break;
      const pcm = await synth(ps[i], style, speed);
      if (cancelled.has(id)) break;
      self.postMessage({ t: 'chunk', id, pcm, last: i === ps.length - 1 }, [pcm.buffer]);
    }
    self.postMessage({ t: 'done', id });
  } catch (e) {
    self.postMessage({ t: 'error', id, msg: String(e && e.message || e) });
  } finally { cancelled.delete(id); }
}

async function pump() {
  if (busy) return; busy = true;
  while (queue.length) { const j = queue.shift(); if (cancelled.has(j.id)) { cancelled.delete(j.id); self.postMessage({ t: 'done', id: j.id }); continue; } await run(j); }
  busy = false;
}

self.onmessage = e => {
  const m = e.data || {};
  if (m.t === 'init') init().then(threads => self.postMessage({ t: 'ready', threads }), err => self.postMessage({ t: 'error', msg: String(err && err.message || err) }));
  else if (m.t === 'say') { queue.push(m); pump(); }
  else if (m.t === 'cancel') cancelled.add(m.id);
  else if (m.t === 'phonemes') { try { self.postMessage({ t: 'phonemes', id: m.id, ph: phonemes(m.text, m.lang) }); } catch (err) { self.postMessage({ t: 'error', id: m.id, msg: String(err) }); } }
};
