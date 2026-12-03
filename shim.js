/* Device adapters: voice (speechSynthesis), mic (SpeechRecognition), optional AI (user's own key) */
(function(){
const LS={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
window.AREPA_CFG=LS.get('arepa-cfg',{provider:'',key:'',model:'',voiceEn:'',voiceEs:''});
window.saveCfg=()=>LS.set('arepa-cfg',window.AREPA_CFG);

/* ---- Character voices: the profe is 'rounded'; other people get their own pitch (and accent for b* = British) ---- */
function voiceShape(voice,lang){if(lang.startsWith('es'))return {lang:'es-US',pitch:1};const v=String(voice||'rounded');
 const brit=/^b[fm]_/.test(v);const fem=/^[ab]f_/.test(v)||v==='glassy';const pitch=v==='rounded'?1:fem?1.18:v==='airy'?0.85:0.9;
 return {lang:brit?'en-GB':'en-US',pitch}}
window.voiceShape=voiceShape;

/* ---- Speech recognition done by the host app (Android, Windows): events arrive in window.__dyaMic ---- */
function eventMic(startFn,stopFn){const H={p:[],f:[],s:[]};const emit=(k,e)=>H[k].forEach(h=>{try{h(e)}catch(x){}});let wait=null,on=false;
 window.__dyaMic=ev=>{if(ev.type==='ready'){on=true;emit('s',{state:'listening'});if(wait){wait.res();wait=null}}
  else if(ev.type==='partial')emit('p',{text:ev.text});else if(ev.type==='final')emit('f',{text:ev.text});
  else if(ev.type==='error'){if(wait){wait.rej({code:ev.code==='not_granted'?'not_granted':'unavailable',message:ev.code});wait=null;on=false}}
  else if(ev.type==='end'){if(wait){wait.rej({code:'unavailable'});wait=null}if(on){on=false;emit('s',{state:'idle',reason:'stopped'})}}};
 return {start(o){return new Promise((res,rej)=>{wait={res,rej};try{Promise.resolve(startFn((o&&o.language)||'en-US')).catch(()=>{if(wait){wait=null;rej({code:'unavailable'})}})}catch(e){wait=null;rej({code:'unavailable'})}})},
  stop(){try{Promise.resolve(stopFn()).catch(()=>{})}catch(e){}return Promise.resolve()},active(){return on},onPartial(h){H.p.push(h);return()=>{}},onFinal(h){H.f.push(h);return()=>{}},onState(h){H.s.push(h);return()=>{}}}}

/* ---- Android app: the phone's own voice and speech recognition through the DyaNative bridge ---- */
let tts=null,dic=null;const NATIVE=window.DyaNative||null;
if(NATIVE){
 let seq=0;const pend={};window.__dyaTtsDone=id=>{const r=pend[id];if(r){delete pend[id];r()}};
 const stateH=[];const setState=(s,r)=>stateH.forEach(h=>{try{h({state:s,reason:r})}catch(e){}});
 tts={speak(what,opts){opts=opts||{};const cfg=window.AREPA_CFG;const lines=(typeof what==='string'?[{text:what}]:what).map(l=>{const lg=(l.language||opts.language||'en');const sh=voiceShape(l.voice||opts.voice,lg);
    const who=l.voice||opts.voice;const prof=!who||who==='rounded';
    return {text:String(l.text||''),lang:sh.lang,pitch:sh.pitch,rate:l.rate||opts.rate||1,voiceName:lg.startsWith('es')?(cfg.voiceEs||''):(prof?(cfg.voiceEn||''):'')}});
   const id=String(++seq);setState('speaking');return new Promise(res=>{pend[id]=()=>{setState('idle','completed');res({playedMs:1})};try{NATIVE.ttsSpeak(id,JSON.stringify(lines))}catch(e){window.__dyaTtsDone(id)}})},
  add(w,o){return this.speak(w,o)},stop(){try{NATIVE.ttsStop()}catch(e){}Object.keys(pend).forEach(k=>window.__dyaTtsDone(k));return Promise.resolve()},pause(){return this.stop()},resume(){return Promise.resolve()},
  onState(h){stateH.push(h);return()=>{}},onLine(){return()=>{}},onPosition(){return()=>{}},setRate(){},
  voices(lang){try{return JSON.parse(NATIVE.ttsVoices(lang))}catch(e){return []}}};
 window.__voicesReady=Promise.resolve();
 let micAvail=true;try{micAvail=NATIVE.micAvailable()}catch(e){}
 if(micAvail)dic=eventMic(l=>NATIVE.micStart(l),()=>NATIVE.micStop());
}

/* ---- DyA Inglés for Windows (dya_next/ingles/app.py): Whisper on the PC listens, through pywebview ---- */
if(!dic&&/[?&]desktop\b/.test(location.search))dic=eventMic(l=>window.pywebview.api.mic_start(l),()=>window.pywebview.api.mic_stop());

/* ---- TTS in the browser (PC) ---- */
if(!tts&&'speechSynthesis' in window){
 const synth=window.speechSynthesis;let voices=[];
 const load=()=>{voices=synth.getVoices()||[]};load();if(synth.onvoiceschanged!==undefined)synth.onvoiceschanged=load;
 const rank=v=>(/natural|neural|online|google|premium|enhanced/i.test(v.name)?0:1)+(v.localService?0.5:0);
 function list(lang){const p=lang.slice(0,2).toLowerCase();return voices.filter(v=>v.lang&&v.lang.toLowerCase().startsWith(p)).sort((a,b)=>rank(a)-rank(b))}
 const SLOTS={rounded:0,glassy:1,airy:2,buttery:3};
 function pick(lang,voice){const L=list(lang);if(!L.length)return null;const cfg=window.AREPA_CFG;
  if(lang.startsWith('es')){const pref=cfg.voiceEs&&L.find(v=>v.name===cfg.voiceEs);if(pref)return pref;const co=L.find(v=>/es[-_](CO|US|MX|419)/i.test(v.lang));return co||L[0]}
  const enUS=L.filter(v=>/en[-_]US/i.test(v.lang));const pool=enUS.length>=2?enUS.concat(L.filter(v=>!enUS.includes(v))):L;
  const slot=SLOTS[voice]||0;if(slot===0){const pref=cfg.voiceEn&&L.find(v=>v.name===cfg.voiceEn);if(pref)return pref}
  const base=cfg.voiceEn?pool.filter(v=>v.name!==cfg.voiceEn):pool;return slot===0?pool[0]:(base[(slot-1)%Math.max(1,base.length)]||pool[0])}
 let gen=0,state='idle';const stateH=[];const setState=(s,r)=>{state=s;stateH.forEach(h=>{try{h({state:s,reason:r})}catch(e){}})};
 function chunks(t){const out=[];String(t).split(/(?<=[.!?…])\s+/).forEach(s=>{while(s.length>220){const i=s.lastIndexOf(' ',220);out.push(s.slice(0,i>0?i:220));s=s.slice(i>0?i+1:220)}if(s.trim())out.push(s)});return out}
 function speakLines(lines,opts){opts=opts||{};const my=++gen;synth.cancel();
  return new Promise(res=>{const q=[];lines.forEach(l=>{const lang=(l.language||opts.language||'en').startsWith('es')?'es-CO':'en-US';chunks(l.text).forEach(c=>q.push({text:c,lang,voice:l.voice||opts.voice,rate:l.rate||opts.rate||1}))});
   let i=0;setState('speaking');
   const next=()=>{if(my!==gen){res({playedMs:0});return}if(i>=q.length){setState('idle','completed');res({playedMs:1});return}const it=q[i++];const u=new SpeechSynthesisUtterance(it.text);const v=pick(it.lang,it.voice);if(v){u.voice=v;u.lang=v.lang}else u.lang=it.lang;
    let r=it.rate;if(it.voice&&it.voice!=='rounded'&&!it.lang.startsWith('es'))u.pitch=it.voice==='glassy'?1.15:it.voice==='airy'?0.85:1.05;u.rate=Math.max(0.5,Math.min(1.6,r));
    let done=false;const fin=()=>{if(done)return;done=true;clearTimeout(guard);next()};u.onend=fin;u.onerror=fin;const guard=setTimeout(fin,Math.max(4000,it.text.length*160/u.rate));synth.speak(u)};
   next()})}
 tts={speak(what,opts){const lines=typeof what==='string'?[{text:what}]:what;return speakLines(lines,opts)},add(what,opts){return this.speak(what,opts)},stop(){gen++;synth.cancel();setState('idle','stopped');return Promise.resolve()},pause(){synth.pause();return Promise.resolve()},resume(){synth.resume();return Promise.resolve()},onState(h){stateH.push(h);return()=>{}},onLine(){return()=>{}},onPosition(){return()=>{}},setRate(){},
  voices(lang){return list(lang).map(v=>({name:v.name,lang:v.lang}))}};
 window.__voicesReady=new Promise(r=>{if(synth.getVoices().length)r();else{const t=setTimeout(r,1500);synth.addEventListener&&synth.addEventListener('voiceschanged',()=>{clearTimeout(t);load();r()})}});
}

/* ---- Recorded voices (Kokoro, tools/make_audio.py): the same profe on every device, without internet.
   Lines that aren't recorded (names, free chat) use the device voice. ---- */
let AIDX=null;const aidxReady=fetch('audio/index.json').then(r=>r.ok?r.json():{}).then(j=>{AIDX=j||{}}).catch(()=>{AIDX={}});
function recVoice(lang,voice){if(String(lang||'en').startsWith('es'))return 'em_alex';return (!voice||voice==='rounded'||voice==='profe-es')?'am_michael':voice}
// the profe's new voice (DyA voice engine, tools/make_audio_dya.py, recorded world by world in audio-dya/): only when
// «Voz nueva del profe» is on in Ajustes, until Duane approves it; lines it doesn't have yet use the voice above
const vozNueva=()=>{try{return localStorage.getItem('dya-voz-nueva')==='1'}catch(e){return false}};
let AIDX2=null;const aidx2Ready=fetch('audio-dya/index.json').then(r=>r.ok?r.json():{}).then(j=>{AIDX2=j||{}}).catch(()=>{AIDX2={}});
window.vozNuevaLista=async()=>{await aidx2Ready;return Object.keys(AIDX2||{}).length};
function recFile(text,lang,voice){const k=recVoice(lang,voice)+'|'+String(text||'').replace(/\s+/g,' ').trim();
 if(AIDX2&&vozNueva()&&AIDX2[k])return 'audio-dya/'+AIDX2[k]+'.mp3';
 if(!AIDX)return null;const r=AIDX[k];return r?'audio/'+r+'.mp3':null}
window.recFile=recFile;
{const base=tts;let gen=0,cur=null;const stateH=[];const setState=(st,r)=>stateH.forEach(h=>{try{h({state:st,reason:r})}catch(e){}});
 const playFile=(src,rate,my)=>new Promise(res=>{if(my!==gen)return res(false);const a=new Audio(src);cur=a;a.playbackRate=Math.max(0.5,Math.min(2,rate||1));
  let done=false;const fin=ok=>{if(done)return;done=true;if(cur===a)cur=null;res(ok)};a.onended=()=>fin(true);a.onerror=()=>fin(false);a.play().catch(()=>fin(false))});
 async function speakAll(what,opts){opts=opts||{};await aidxReady;if(vozNueva())await aidx2Ready;const lines=typeof what==='string'?[{text:what}]:what;const my=++gen;if(base)base.stop().catch(()=>{});if(cur){cur.pause();cur=null}setState('speaking');
  for(const l of lines){if(my!==gen)break;const lang=l.language||opts.language||'en';const voice=l.voice||opts.voice;const rate=l.rate||opts.rate||1;const f=recFile(l.text,lang,voice);
   let ok=false;if(f)ok=await playFile(f,rate,my);
   // not recorded (news, chat, translations…): the same voice, live, made on the device (voz/voz.js)
   if(!ok&&my===gen&&window.DyaVoz&&DyaVoz.ready())ok=await DyaVoz.say(l.text,lang,recVoice(lang,voice),rate,()=>my!==gen);
   if(!ok&&my===gen&&base)await base.speak([{text:l.text,language:lang,voice,rate}],{}).catch(()=>{})}
  if(my===gen)setState('idle','completed');return {playedMs:1}}
 if(base||true)tts={speak:speakAll,add:speakAll,stop(){gen++;if(cur){cur.pause();cur=null}if(window.DyaVoz)DyaVoz.stop();setState('idle','stopped');return base?base.stop():Promise.resolve()},pause(){if(cur)cur.pause();return base?base.pause():Promise.resolve()},resume(){if(cur)cur.play().catch(()=>{});return base?base.resume():Promise.resolve()},
  onState(h){stateH.push(h);return()=>{}},onLine(){return()=>{}},onPosition(){return()=>{}},setRate(){},voices(lang){return base&&base.voices?base.voices(lang):[]},device:!!base};}

/* ---- Dictation in the browser ---- */
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
if(!dic&&SR){let rec=null;const H={p:[],f:[],s:[]};const emit=(k,e)=>H[k].forEach(h=>{try{h(e)}catch(x){}});
 dic={start(o){return new Promise((res,rej)=>{try{if(rec){try{rec.abort()}catch(e){}}rec=new SR();rec.lang=(o&&o.language)||'en-US';rec.interimResults=true;rec.continuous=false;rec.maxAlternatives=1;let started=false,errored=false;
   rec.onstart=()=>{started=true;emit('s',{state:'listening'});res()};
   rec.onresult=ev=>{let interim='';for(let i=ev.resultIndex;i<ev.results.length;i++){const r=ev.results[i];if(r.isFinal)emit('f',{text:r[0].transcript.trim()});else interim+=r[0].transcript}if(interim)emit('p',{text:interim.trim()})};
   rec.onerror=ev=>{errored=true;const code=ev.error==='not-allowed'||ev.error==='service-not-allowed'?'not_granted':ev.error==='no-speech'?'stopped':'unavailable';if(!started){rej({code,message:ev.error});}};
   rec.onend=()=>{rec=null;emit('s',{state:'idle',reason:errored?'upstream_error':'stopped'})};
   rec.start()}catch(e){rej({code:'unavailable',message:String(e)})}})},
  stop(){try{rec&&rec.stop()}catch(e){}return Promise.resolve()},active(){return !!rec},onPartial(h){H.p.push(h);return()=>{}},onFinal(h){H.f.push(h);return()=>{}},onState(h){H.s.push(h);return()=>{}}};
}

/* ---- Optional AI with the user's own key ---- */
function extractJSON(t){t=String(t||'').trim().replace(/^```(?:json)?/i,'').replace(/```$/,'').trim();try{return JSON.parse(t)}catch(e){}const a=t.indexOf('{'),b=t.lastIndexOf('}');if(a>=0&&b>a)return JSON.parse(t.slice(a,b+1));throw new Error('bad json')}
/* ---- The local brain: a model inside the phone or the PC (no internet, no key, nothing to pay) ----
   Android: DyaNative.brain*  (answers in window.__dyaBrain(id,text,err));  PC: pywebview.api.brain_*.
   state: {state:'none'|'downloading'|'loading'|'ready'|'error'|'unsupported', pct, mb, msg} */
const BRAIN=(()=>{const W={};let seq=0,st={state:'none'};const subs=[];
 const nat=window.DyaNative&&typeof DyaNative.brainState==='function';const desk=/[?&]desktop\b/.test(location.search);
 if(!nat&&!desk)return null;
 const api=()=>window.pywebview&&window.pywebview.api;
 const set=x=>{if(!x)return;const was=st.state;st=x;if(was!==st.state||x.state==='downloading')subs.forEach(f=>{try{f(st)}catch(e){}})};
 async function refresh(){try{if(nat)set(JSON.parse(DyaNative.brainState()||'{}'));else if(api()&&api().brain_state)set(await api().brain_state())}catch(e){}return st}
 window.__dyaBrain=(id,text,err)=>{const w=W[id];if(!w)return;delete W[id];if(text!=null&&!err)w.res(String(text));else w.rej({code:'upstream_error',message:String(err||'sin respuesta')})};
 window.__dyaBrainChanged=()=>refresh();
 setInterval(()=>{if(st.state==='downloading'||st.state==='loading'||st.state==='none')refresh()},1500);
 setTimeout(refresh,400);
 return {state:()=>st,refresh,onChange(f){subs.push(f)},
  download(){try{nat?DyaNative.brainDownload():api().brain_download()}catch(e){}setTimeout(refresh,300)},
  cancel(){try{nat?DyaNative.brainCancel():api().brain_cancel()}catch(e){}setTimeout(refresh,300)},
  remove(){try{nat?DyaNative.brainRemove():api().brain_remove()}catch(e){}setTimeout(refresh,300)},
  ask(prompt,max,json,signal){return new Promise((res,rej)=>{
   if(nat){const id='b'+(++seq);W[id]={res,rej};if(signal)signal.addEventListener('abort',()=>{if(W[id]){delete W[id];try{DyaNative.brainStop(id)}catch(e){}rej({code:'aborted'})}});
    try{DyaNative.brainAsk(id,String(prompt),max||900,!!json)}catch(e){delete W[id];rej({code:'unavailable'})}}
   else{const a=api();if(!a||!a.brain_ask)return rej({code:'unavailable'});const qid='q'+(++seq);
    // the PC answers one question at a time: one the page gave up on is dropped before its turn (brain.py drop)
    if(signal)signal.addEventListener('abort',()=>{try{a.brain_drop&&a.brain_drop(qid)}catch(e){}rej({code:'aborted'})});
    a.brain_ask(String(prompt),max||900,!!json,qid).then(r=>r&&r.ok?res(String(r.text||'')):rej({code:'upstream_error',message:r&&r.msg})).catch(e=>rej({code:'upstream_error',message:String(e)}))}})}};
})();
window.DyaBrain=BRAIN;
// a key Google rejected (API key not valid) isn't tried again on every exercise: the profe uses his own brain and
// Ajustes says so, until another key is saved
const keyBad=c=>!!(c&&c.key&&c.badKey===c.key);window.aiKeyBad=()=>keyBad(window.AREPA_CFG);
const useLocal=()=>{const c=window.AREPA_CFG||{};return !!(BRAIN&&BRAIN.state().state==='ready'&&!(c.key&&c.provider&&c.provider!=='local'&&!keyBad(c)))};
window.brainIsLocal=useLocal;
/* Gemini: Google retires model names over time, so the default is its «latest flash» alias; if a name stops
   existing (404), the app asks Google which models this key can use and keeps the best flash one. */
const GEM='https://generativelanguage.googleapis.com/v1beta/';
async function gemModels(key){const r=await fetch(GEM+'models?pageSize=200',{headers:{'x-goog-api-key':key}});if(!r.ok)return [];const j=await r.json();
 return (j.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>String(m.name||'').replace(/^models\//,''))}
function gemBest(names){const f=names.filter(n=>/flash/.test(n)&&!/(image|tts|audio|live|thinking|exp|preview|lite)/.test(n));
 const pick=f.find(n=>n==='gemini-flash-latest')||f.sort((a,b)=>b.localeCompare(a,undefined,{numeric:true}))[0];return pick||names.find(n=>/gemini/.test(n))||''}
async function gemini(c,prompt,signal){
 const key=String(c.key||'').trim().replace(/^["'\s]+|["'\s]+$/g,'');
 const go=model=>fetch(GEM+'models/'+encodeURIComponent(model)+':generateContent',{method:'POST',signal,headers:{'content-type':'application/json','x-goog-api-key':key},body:JSON.stringify({contents:[{role:'user',parts:[{text:prompt}]}],generationConfig:{responseMimeType:'application/json',temperature:0.9}})});
 let model=c.model||c.gemAuto||'gemini-flash-latest';let r=await go(model);
 if(r.status===404||r.status===400&&/model/i.test(await r.clone().text())){const best=gemBest(await gemModels(key).catch(()=>[]));if(best&&best!==model){model=best;r=await go(model);if(r.ok){c.gemAuto=model;window.saveCfg&&window.saveCfg()}}}
 if(!r.ok){const t=await r.text();let m=t;try{m=JSON.parse(t).error.message}catch(e){}
  if((r.status===400||r.status===401||r.status===403)&&/API key not valid|API_KEY_INVALID|API key expired|PERMISSION_DENIED/i.test(t)){c.badKey=c.key;window.saveCfg&&window.saveCfg()}
  throw {code:r.status===429?'rate_limited':'upstream_error',status:r.status,message:m}}
 const j=await r.json();return (j.candidates&&j.candidates[0]&&j.candidates[0].content&&(j.candidates[0].content.parts||[]).map(p=>p.text||'').join(''))||''}
window.__gemBest=gemBest;
async function callAI(prompt,opts){const c=window.AREPA_CFG;
 if(useLocal()){const signal=opts&&opts.signal;return BRAIN.ask(prompt+'\n\nResponde SOLO con el JSON pedido, sin texto antes ni después.',(opts&&opts.modelTier)==='quick'?350:1000,true,signal)}
 if(!c.key||keyBad(c))throw {code:'not_granted'};const signal=opts&&opts.signal;const tier=(opts&&opts.modelTier)||'default';
 if(c.provider==='gemini'){try{return await gemini(c,prompt,signal)}catch(e){if(keyBad(c)&&useLocal())return callAI(prompt,opts);throw e}}
 const model=c.model||(tier==='quick'?'claude-haiku-5-5':'claude-sonnet-5-5');
 const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',signal,headers:{'content-type':'application/json','x-api-key':c.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify({model,max_tokens:4000,messages:[{role:'user',content:prompt+'\n\nResponde SOLO con el JSON, sin texto adicional.'}]})});
 if(!r.ok)throw {code:r.status===429?'rate_limited':'upstream_error',message:await r.text()};const j=await r.json();return (j.content||[]).map(b=>b.text||'').join('')}
const sample=async(input,opts)=>({text:await callAI(typeof input==='string'?input:input.map(m=>m.content).join('\n'),opts),truncated:false});
sample.json=async(input,opts)=>extractJSON(await callAI(typeof input==='string'?input:input.map(m=>m.content).join('\n'),opts));
window.aiReady=()=>useLocal()||!!(window.AREPA_CFG.key&&window.AREPA_CFG.provider&&window.AREPA_CFG.provider!=='local'&&!keyBad(window.AREPA_CFG));
window.testAI=async()=>{const c=window.AREPA_CFG;if(c.provider==='gemini'&&c.key){delete c.badKey;return extractJSON(await gemini(c,'Devuelve SOLO JSON {"ok":true,"saludo":"una frase corta en inglés"}'))}const r=await sample.json('Devuelve SOLO JSON {"ok":true,"saludo":"una frase corta en inglés"}',{modelTier:'quick'});return r};

const M={tts,dictation:dic,sample};
window.claude={use:n=>Promise.resolve(n==='sample'?(window.aiReady()?sample:null):(M[n]||null))};
window.__sampleShim=sample;
})();
