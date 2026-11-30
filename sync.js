/* DyA Inglés: joins the progress of two devices (this one and the copy in Google Drive) without losing anything.
   Counters keep the highest, lists are joined, settings and models follow the device that saved last. */
(function(){
const obj=o=>o&&typeof o==='object'&&!Array.isArray(o)?o:{};
const arr=a=>Array.isArray(a)?a:[];
const num=n=>typeof n==='number'&&isFinite(n)?n:0;
function union(a,b,cap){const out=arr(a).slice();arr(b).forEach(x=>{if(!out.includes(x))out.push(x)});return cap?out.slice(-cap):out}
function maxMap(a,b){const out=Object.assign({},obj(a));Object.entries(obj(b)).forEach(([k,v])=>{out[k]=Math.max(num(out[k]),num(v))});return out}
function merge(local,remote){
 const A=obj(local),B=obj(remote);if(!Object.keys(B).length)return A;if(!Object.keys(A).length)return B;
 const newer=num(B.upd)>num(A.upd)?B:A,older=newer===A?B:A;
 const S=Object.assign({},older,newer);
 S.level=(A.level==null&&B.level==null)?null:Math.max(A.level??-1,B.level??-1);
 S.xp=Math.max(num(A.xp),num(B.xp));
 S.passed=Object.assign({},obj(A.passed),obj(B.passed));
 S.prog=maxMap(A.prog,B.prog);S.st=maxMap(A.st,B.st);
 const sa=obj(A.streak),sb=obj(B.streak);S.streak=(sa.last||'')>(sb.last||'')?sa:(sb.last||'')>(sa.last||'')?sb:{last:sa.last||'',n:Math.max(num(sa.n),num(sb.n))};
 const da=obj(A.daily),db=obj(B.daily);S.daily=(da.d||'')===(db.d||'')?{d:da.d||'',xp:Math.max(num(da.xp),num(db.xp))}:((da.d||'')>(db.d||'')?da:db);
 S.medals=union(A.medals,B.medals);S.seen=union(A.seen,B.seen,200);S.seenCh=union(A.seenCh,B.seenCh,500);
 S.words=Object.assign({},obj(older.words),obj(newer.words));
 const ma=arr(newer.mistakes),seenEn=new Set(ma.map(m=>m&&m.en));S.mistakes=ma.concat(arr(older.mistakes).filter(m=>m&&!seenEn.has(m.en))).slice(-80);
 // on-device learning: each word keeps its most recent memory; model weights follow the newer device
 const la=obj(A.ml),lb=obj(B.ml),ln=obj(newer.ml);const items=Object.assign({},obj(la.items));
 Object.entries(obj(lb.items)).forEach(([k,v])=>{const c=items[k];if(!c||num(v&&v.t)>num(c.t))items[k]=v});
 const accept=Object.assign({},obj(la.accept));Object.entries(obj(lb.accept)).forEach(([k,v])=>{accept[k]=union(accept[k],v)});
 S.ml=Object.assign({},ln,{items,accept,n:Math.max(num(la.n),num(lb.n))});
 S.upd=Math.max(num(A.upd),num(B.upd));
 return S}
window.DyaSync={merge};
})();
