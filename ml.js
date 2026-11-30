/* DyA Inglés on-device learning models. Everything runs locally, trains on the learner's own answers, costs nothing.
   1. Memory: half-life regression (Settles & Meeder 2016, the idea behind modern spaced repetition). Predicts the chance you
      still remember each word/phrase and learns its own weights from your answers.
   2. Skills: Elo ratings per skill (listening, speaking, reading, writing, grammar, conversation) vs. item difficulty,
      used to choose more practice where you are weak at a difficulty that keeps you at ~70% success.
   3. Humor: Thompson-sampling bandit over roast styles, trained with your reactions.
   4. Answers: phrases you mark as valid become accepted answers for that prompt (and similar prompts). */
(function(){
const LN2=Math.LN2,DAY=864e5;
const SKILLS={listen:'escuchar',dictation:'escuchar',pair:'escuchar',speak:'hablar',read:'leer',write:'escribir',fill:'gramatica',choose:'gramatica',order:'gramatica',translate:'conversar',dialog:'conversar',test:'gramatica'};
const SKILL_NAMES={escuchar:'Escuchar',hablar:'Hablar',leer:'Leer',escribir:'Escribir',gramatica:'Gramática',conversar:'Conversar'};
let M=null;
function init(state){state.ml=state.ml||{};M=state.ml;M.theta=M.theta||[-0.5,1.6,-1.2];M.items=M.items||{};M.skills=M.skills||{};M.bandit=M.bandit||{};M.accept=M.accept||{};M.n=M.n||0;
 Object.keys(SKILL_NAMES).forEach(k=>{if(M.skills[k]==null)M.skills[k]=900+150*(state.level||0)});return M}
// strip accents first (NFD) so "Bogotá" matches the keyword "bogota" instead of losing the letter
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,"'").replace(/[^a-z0-9' ]+/g,' ').replace(/\s+/g,' ').trim();

/* ---------- 1. memory (HLR) ---------- */
function feats(it){return [1,Math.sqrt(1+it.r),Math.sqrt(1+it.w)]}
function halfLife(it){const x=feats(it);let z=0;for(let i=0;i<3;i++)z+=M.theta[i]*x[i];return Math.min(400,Math.max(0.02,Math.pow(2,z)))}
function recall(key,now){const it=M.items[key];if(!it)return null;const d=Math.max(0,((now||Date.now())-it.t)/DAY);return Math.pow(2,-d/halfLife(it))}
function memUpdate(key,ok,now){now=now||Date.now();let it=M.items[key];
 if(it){const d=Math.max(1/1440,(now-it.t)/DAY);const x=feats(it);const h=halfLife(it);const p=Math.pow(2,-d/h);const y=ok?1:0;
  const yc=Math.min(0.999,Math.max(0.001,y));const hObs=-d/Math.log2(yc);const lr=0.002,alpha=0.01;
  for(let i=0;i<3;i++){const gp=2*(p-y)*p*LN2*LN2*(d/h)*x[i];const gh=2*alpha*(h-Math.min(hObs,400))*h*LN2*x[i]/100;M.theta[i]-=lr*(gp+gh)}
  M.theta=M.theta.map(v=>Math.max(-5,Math.min(8,v)))}
 else it=M.items[key]={r:0,w:0,t:now};
 ok?it.r++:it.w++;it.t=now;M.n++}
function due(keys,th){const now=Date.now();return keys.filter(k=>{const p=recall(k,now);return p==null||p<(th||0.55)}).sort((a,b)=>(recall(a,now)??0)-(recall(b,now)??0))}
/* a word just introduced starts with one success so its forgetting curve begins now */
function seed(key,now){if(!M.items[key])M.items[key]={r:1,w:0,t:now||Date.now()}}
/* words whose predicted half-life is a month or more: long-term memory */
function strongCount(keys){return keys.filter(k=>M.items[k]&&halfLife(M.items[k])>=30).length}
function memLabel(key){const p=recall(key);if(p==null)return 'nueva';const pct=Math.round(p*100);return pct<55?'repasar hoy ('+pct+'%)':'la recuerdas al '+pct+'%'}

/* ---------- 2. skills (Elo) ---------- */
function itemKey(ex){return ex.en||ex.en_blank||ex.es||ex.q_es||ex.q||ex.task_es||(ex.pair&&ex.pair.join('/'))||''}
function difficulty(ex,level){const k='d:'+norm(itemKey(ex)).slice(0,80);const base=900+150*(level||0)+(M.items[k]?M.items[k].dd||0:0);return base}
function skillUpdate(ex,ok,level){const sk=SKILLS[ex.type];if(!sk)return;const d=difficulty(ex,level);const r=M.skills[sk];const E=1/(1+Math.pow(10,(d-r)/400));
 const K=M.n<60?32:20;M.skills[sk]=r+K*((ok?1:0)-E);const k='d:'+norm(itemKey(ex)).slice(0,80);const it=M.items[k]||(M.items[k]={r:0,w:0,t:Date.now(),dd:0});it.dd=(it.dd||0)-8*((ok?1:0)-E)}
function skillPct(sk,level){const r=M.skills[sk];const ref=900+150*(level||0);return Math.round(100/(1+Math.pow(10,(ref-r)/400)))}
function weakest(){return Object.keys(SKILL_NAMES).sort((a,b)=>M.skills[a]-M.skills[b])}
/* choose n items, favouring weak skills and items predicted near 70% success */
function adaptivePick(items,n,level){const mean=Object.values(M.skills).reduce((a,b)=>a+b,0)/Object.keys(M.skills).length;
 const scored=items.map(ex=>{const sk=SKILLS[ex.type];const r=sk?M.skills[sk]:mean;const E=1/(1+Math.pow(10,(difficulty(ex,level)-r)/400));
  const weak=1+Math.max(0,(mean-r)/120);const target=1-Math.abs(E-0.7);return {ex,w:weak*(0.4+target)*(0.6+Math.random()*0.8)}});
 return scored.sort((a,b)=>b.w-a.w).slice(0,n).map(x=>x.ex)}

/* ---------- 3. humor bandit ---------- */
function gamma(k){if(k<1){return gamma(1+k)*Math.pow(Math.random(),1/k)}const d=k-1/3,c=1/Math.sqrt(9*d);for(;;){let x,v;do{x=gaussian();v=1+c*x}while(v<=0);v=v*v*v;const u=Math.random();if(u<1-0.0331*x*x*x*x)return d*v;if(Math.log(u)<0.5*x*x+d*(1-v+Math.log(v)))return d*v}}
function gaussian(){let u=0,v=0;while(!u)u=Math.random();while(!v)v=Math.random();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)}
function beta(a,b){const x=gamma(a),y=gamma(b);return x/(x+y)}
let lastLine={};
function joke(kind){const bank=kind==='praise'?window.PRAISE_BANK:window.ROAST_BANK;const styles=Object.keys(bank);let best=null,bs=-1;
 styles.forEach(s=>{const ab=M.bandit[s]||[1,1];const v=beta(ab[0],ab[1]);if(v>bs){bs=v;best=s}});
 const banned=M.bandit._ban||[];const lines=bank[best].filter(l=>!banned.includes(l)&&l!==lastLine[kind]);const text=(lines.length?lines:bank[best])[Math.floor(Math.random()*(lines.length||bank[best].length))];
 lastLine[kind]=text;return {text,style:best}}
function react(style,text,funny){const ab=M.bandit[style]||(M.bandit[style]=[1,1]);funny?ab[0]+=1:ab[1]+=1;
 if(!funny){M.bandit._miss=M.bandit._miss||{};M.bandit._miss[text]=(M.bandit._miss[text]||0)+1;if(M.bandit._miss[text]>=2){M.bandit._ban=M.bandit._ban||[];if(!M.bandit._ban.includes(text))M.bandit._ban.push(text)}}}
function favStyle(){const names={grosero:'groserías',sarcastico:'sarcasmo',futbolero:'chistes de fútbol',mama:'chistes de mamá',tecnologia:'chistes de tecnología',dramatico:'drama'};let best=null,bv=-1;
 Object.keys(names).forEach(s=>{const ab=M.bandit[s]||[1,1];const m=ab[0]/(ab[0]+ab[1]);if(ab[0]+ab[1]>3&&m>bv){bv=m;best=s}});return best?names[best]:null}

/* ---------- 4. learned answers ---------- */
function promptKey(ex){return norm(ex.es||ex.you_es||ex.en||'').slice(0,120)}
function accepted(ex){return (ex.accepted||[]).concat(M.accept[promptKey(ex)]||[])}
function teachAccept(ex,answer){const k=promptKey(ex);M.accept[k]=M.accept[k]||[];if(!M.accept[k].includes(answer))M.accept[k].push(answer)}

/* ---------- smarter answer matching (bag of words + keywords + order) ---------- */
const SYN=[[/\bi'm\b/g,'i am'],[/\byou're\b/g,'you are'],[/\bit's\b/g,'it is'],[/\bthat's\b/g,'that is'],[/\bdon't\b/g,'do not'],[/\bdoesn't\b/g,'does not'],[/\bdidn't\b/g,'did not'],[/\bcan't\b/g,'cannot'],[/\bcan not\b/g,'cannot'],[/\bwon't\b/g,'will not'],[/\bi'd\b/g,'i would'],[/\bi'll\b/g,'i will'],[/\bwe're\b/g,'we are'],[/\bthey're\b/g,'they are'],[/\bisn't\b/g,'is not'],[/\baren't\b/g,'are not'],[/\bwanna\b/g,'want to'],[/\bgonna\b/g,'going to'],[/\bgotta\b/g,'have got to'],[/\bok\b/g,'okay'],[/\bthx\b/g,'thanks'],[/\bpls\b|\bplz\b/g,'please']];
function canon(s){let t=norm(s);SYN.forEach(([a,b])=>t=t.replace(a,b));return t.replace(/\b(please|well|so|um|uh|oh|hey)\b/g,' ').replace(/\s+/g,' ').trim()}
function lev(a,b){if(a===b)return 0;const m=a.length,n=b.length;if(!m)return n;if(!n)return m;let prev=Array.from({length:n+1},(_,j)=>j);for(let i=1;i<=m;i++){const cur=[i];for(let j=1;j<=n;j++)cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev=cur}return prev[n]}
function wordEq(a,b){if(a===b)return true;if(a.length>4&&b.length>4)return lev(a,b)<=1;return false}
function match(answer,target){const A=canon(answer).split(' ').filter(Boolean),B=canon(target).split(' ').filter(Boolean);if(!A.length||!B.length)return 0;
 const used=new Array(A.length).fill(false);let hit=0;B.forEach(b=>{const i=A.findIndex((a,j)=>!used[j]&&wordEq(a,b));if(i>=0){used[i]=true;hit++}});
 const prec=hit/A.length,rec=hit/B.length;const f=prec+rec?2*prec*rec/(prec+rec):0;
 // order bonus via LCS on matched words
 const dp=Array.from({length:A.length+1},()=>new Array(B.length+1).fill(0));for(let i=1;i<=A.length;i++)for(let j=1;j<=B.length;j++)dp[i][j]=wordEq(A[i-1],B[j-1])?dp[i-1][j-1]+1:Math.max(dp[i-1][j],dp[i][j-1]);
 const ord=dp[A.length][B.length]/Math.max(A.length,B.length);return 0.7*f+0.3*ord}
function bestMatch(answer,list,keywords){let best=0,which='';(list||[]).forEach(t=>{const m=match(answer,t);if(m>best){best=m;which=t}});
 if(keywords&&keywords.length){const A=canon(answer).split(' ');const k=keywords.filter(w=>A.some(a=>wordEq(a,canon(w)))).length/keywords.length;best=Math.max(best,0.55*best+0.45*k+(k>=0.75&&A.length>=2?0.15:0))}
 return {score:Math.min(1,best),target:which||((list||[])[0]||'')}}

window.ML={init,recall,memUpdate,due,seed,strongCount,memLabel,skillUpdate,skillPct,weakest,adaptivePick,joke,react,favStyle,accepted,teachAccept,bestMatch,match,canon,SKILLS,SKILL_NAMES,itemKey,
 observe(ex,ok,level){if(!M||!ex)return;skillUpdate(ex,ok,level);const k=ex.wid||ex.en||(ex.type==='fill'&&ex.en_blank)||null;if(k&&String(k).length<160)memUpdate(String(k),ok)}};
})();
