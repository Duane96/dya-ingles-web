/* El camino: a level map like the old Mario games. Each English level is a WORLD (a Colombian or foreign city) and
   each world is a winding road of stops that open one after the other:
     📘 lección (one unit of the course)  🔤 vocabulario (its words)  🎮 juego (Parejas, or the pronunciation gym)
     ⚡ dinámica (order, dictation, translate)  💬 conversación (a real scene)  ☕ chisme (today's news)  🏰 castillo (the exam)
   Each stop gives 1-3 stars; a stop opens when the one before has at least one. Passing the castle opens the next world.
   It uses the course content (content/A1.json …) and the screens of index.html (runner, finish, startExam…).
   S.map = { "<world>-<stop>": stars }                                                                          */
// index.html keeps its code inside a block, so it hands the map what it needs: window.DyaMapa = DyaMapaMake({...})
window.DyaMapaMake = function (A) {
  'use strict';
  const { $, LV, esc, say, toast, show, loadingView, runner, finish, validEx, shuffle, startExam, startChisme, startGym,
    getRoleplays, openRole, getContent, home, speak, addWord, addXP, bumpStreak, checkMedals, save, chips } = A;
  const WORLDS = [
    { name: 'Bogotá', sub: 'Desde cero', c1: '#E4C47E', c2: '#8a6b2a' },
    { name: 'Medellín', sub: 'Básico', c1: '#7FD1A8', c2: '#2c6e4f' },
    { name: 'Cartagena', sub: 'Intermedio', c1: '#7EC4E4', c2: '#2a5f8a' },
    { name: 'Cali', sub: 'Intermedio alto', c1: '#E4917E', c2: '#8a3a2a' },
    { name: 'Nueva York', sub: 'Avanzado', c1: '#B59BE8', c2: '#4f3a8a' },
    { name: 'Londres', sub: 'Pro total', c1: '#E8E3D4', c2: '#6b675c' },
  ];
  const T = {
    leccion: { i: '📘', n: 'Lección' }, vocab: { i: '🔤', n: 'Vocabulario' }, juego: { i: '🎮', n: 'Juego: Parejas' },
    gym: { i: '💪', n: 'Gimnasio de pronunciación' }, dinamica: { i: '⚡', n: 'Dinámica' }, conversa: { i: '💬', n: 'Conversación' },
    chisme: { i: '☕', n: 'Chisme del día' }, castillo: { i: '🏰', n: 'Castillo' },
  };
  // the stops of one world: per unit a lesson, its words and a game or a dynamic; every 3 units a real conversation
  // and today's chisme; at the end the castle
  function stops(l) {
    const s = [];
    for (let u = 0; u < 9; u++) {
      s.push({ t: 'leccion', u }, { t: 'vocab', u });
      s.push({ t: u === 4 ? 'gym' : u % 2 ? 'dinamica' : 'juego', u });
      if (u % 3 === 2) s.push({ t: 'conversa', u, r: (u - 2) / 3 }, { t: 'chisme', u });
    }
    s.push({ t: 'castillo', u: 8 });
    return s.map((x, i) => Object.assign(x, { l, i, id: l + '-' + i }));
  }
  const stars = id => (A.S.map && A.S.map[id]) || 0;
  let STOP = null;

  // the first time with the map: what the person already did in the old path counts
  function migrate() {
    if (A.S.map) return;
    A.S.map = {};
    const L = A.S.level || 0;
    for (let l = 0; l < L; l++) stops(l).forEach(st => { A.S.map[st.id] = 1; });
    const done = k => Math.min(3, (A.S.prog && A.S.prog[L + '-' + k]) || 0);
    const lessons = new Set(); [0, 1, 2].forEach(k => { for (let n = 0; n < done(k); n++) lessons.add(k * 3 + n); });
    for (const st of stops(L)) { if (st.t === 'castillo' || !lessons.has(st.u)) break; A.S.map[st.id] = 1; }
  }

  const unlocked = (st, list) => st.l < (A.S.level || 0) || st.i === 0 || stars(list[st.i - 1].id) > 0;

  async function render() {
    migrate(); STOP = null;
    const box = $('path'); if (!box) return;
    const L = A.S.level || 0;
    const C = await getContent(L).catch(() => null);
    let html = '';
    WORLDS.forEach((w, l) => {
      const list = stops(l), got = list.reduce((a, st) => a + stars(st.id), 0), all = list.length * 3;
      const state = l < L ? 'Superado' : l === L ? 'Aquí vas' : 'Bloqueado';
      if (l !== L) {
        html += `<button class="mworld ${l > L ? 'locked' : 'past'}" data-w="${l}" style="--w1:${w.c1};--w2:${w.c2}"><span class="mwn">Mundo ${l + 1} · ${LV[l]}</span><b>${w.name}</b><span>${w.sub} · ${state}${l < L ? ' · ⭐ ' + got + '/' + all : ''}</span></button>`;
        return;
      }
      html += `<div class="mmap" style="--w1:${w.c1};--w2:${w.c2}"><div class="mhead"><span class="mwn">Mundo ${l + 1} · ${LV[l]}</span><h3>${w.name}</h3><span>${w.sub} · ⭐ ${got}/${all}</span></div>`;
      // the road shows the stops near where you are and the castle; «Ver todo el mundo» shows all of them
      const X = [50, 70, 78, 64, 40, 24, 20, 34], STEP = 104;
      let cur = list.findIndex((st, i) => unlocked(st, list) && !stars(st.id)); if (cur < 0) cur = list.length - 1;
      const vis = list.filter((st, i) => render.full || (i >= cur - 2 && i <= cur + 6) || i === list.length - 1);
      let pts = [], y = 50, road = '';
      vis.forEach((st, k) => {
        const i = st.i, prev = vis[k - 1];
        if (prev && i - prev.i > 1) { y -= 30; road += `<button class="mgap" style="top:${y + 18}px">··· ${i - prev.i - 1} paradas más ···</button>`; y += 100; }
        const x = st.t === 'castillo' ? 50 : X[i % X.length]; pts.push(x + ',' + y);
        const open = unlocked(st, list), n = stars(st.id), isCur = i === cur && open;
        const unit = C && C.units && C.units[st.u];
        const sub = st.t === 'leccion' || st.t === 'vocab' ? (unit ? unit.title : '') : st.t === 'castillo' ? 'Examen ' + LV[l] + (l < 5 ? ' → ' + LV[l + 1] : ' final') : '';
        road += `<button class="mstop ${st.t} ${x < 50 ? 'r' : 'l'} ${open ? '' : 'locked'} ${isCur ? 'cur' : ''} ${n ? 'done' : ''}" data-i="${i}" style="left:${x}%;top:${y}px" aria-label="${esc(T[st.t].n + (sub ? ': ' + sub : ''))}">`
          + `<span class="mdisc">${open ? T[st.t].i : '🔒'}</span><span class="mlbl"><b>${T[st.t].n}</b>${sub ? '<i>' + esc(sub) + '</i>' : ''}${isCur ? '<em>¡Aquí vas!</em>' : ''}</span>`
          + `<span class="mstars">${n ? '★'.repeat(n) + '☆'.repeat(3 - n) : ''}</span></button>`;
        y += st.t === 'castillo' ? 0 : STEP;
      });
      const H = y + 70;
      html += `<div class="mroad" style="height:${H}px"><svg class="mline" viewBox="0 0 100 ${H}" preserveAspectRatio="none"><polyline points="${pts.join(' ')}" /></svg>${road}</div>`
        + `<button class="btn sm alt mall" id="mapAll">${render.full ? 'Ver solo lo de ahora' : 'Ver todo el mundo'}</button></div>`;
    });
    box.innerHTML = html;
    const all = $('mapAll'); if (all) all.onclick = () => { render.full = !render.full; render(); };
    box.querySelectorAll('.mgap').forEach(b => b.onclick = () => { render.full = true; render(); });
    const list = stops(L);
    box.querySelectorAll('.mstop').forEach(b => b.onclick = () => {
      const st = list[+b.dataset.i];
      if (b.classList.contains('locked')) { say('Easy, tiger.', A.S.roast ? 'Quieto. Primero lo de antes, que esto no es piñata.' : 'Primero termina la parada anterior.', 'mad'); return; }
      open(st);
    });
    box.querySelectorAll('.mworld').forEach(b => b.onclick = () => {
      const l = +b.dataset.w;
      if (l > L) { toast(A.S.roast ? 'Ese mundo está cerrado. Gánate el castillo de ' + WORLDS[L].name + ' primero.' : 'Para abrir este mundo pasa el castillo de ' + WORLDS[L].name + '.'); return; }
      toast('Ya superaste ' + WORLDS[l].name + '. Puedes repasarlo desde Repaso y Juegos.');
    });
    const cur = box.querySelector('.mstop.cur'); if (cur && !render.scrolled) { render.scrolled = true; setTimeout(() => cur.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300); }
  }

  /* when an activity opened from the map ends: its stars (100% → 3, 70% → 2, any → 1; nothing if failed) */
  function done(pct) {
    if (!STOP) return; const st = STOP; STOP = null;
    const n = pct >= 0.95 ? 3 : pct >= 0.7 ? 2 : pct > 0 ? 1 : 0;
    if (st.t === 'castillo' && pct < 0.7) return;          // the castle is only won by passing the exam
    A.S.map = A.S.map || {}; const was = stars(st.id);
    if (n > was) { A.S.map[st.id] = n; save(); }
    if (n && !was) setTimeout(() => toast('⭐'.repeat(n) + '  ¡Siguiente parada abierta!'), 900);
  }

  async function open(st) {
    STOP = st; const l = st.l;
    if (st.t === 'castillo') return startExam(l);
    if (st.t === 'chisme') return startChisme(l, 3);
    if (st.t === 'gym') return startGym();
    if (st.t === 'conversa') {
      const R = await getRoleplays(); const fit = R.filter(r => (r.min || 0) <= l).sort((a, b) => (b.min || 0) - (a.min || 0));
      const c = fit[(st.r + l) % Math.max(1, fit.length)] || R[0]; if (c) { openRole(c); const sc = A.scene(); if (sc) sc.fromMap = true; return; }
      STOP = null; return;
    }
    show('s-run'); loadingView('Abriendo la parada…');
    const C = await getContent(l); const u = C && C.units && C.units[st.u];
    if (!u) { $('runBody').innerHTML = '<div class="loading"><h3>No pude abrir esta parada</h3><button class="btn" id="back">Volver</button></div>'; $('back').onclick = home; STOP = null; return; }
    const k = Math.floor(st.u / 3), ex = u.exercises.filter(validEx);
    if (st.t === 'leccion') {
      say("Let's go.", u.title, 'smirk');
      return runner([{ type: 'intro', title: u.title, tip: u.tip_es || '', vocab: (u.vocab || []).filter(v => v && v.en) }, ...ex], { done: (r, m) => finish(l, k, r, m - 1, u.title) });
    }
    if (st.t === 'vocab') return vocab(l, k, u);
    if (st.t === 'juego') return parejas(l, C, st.u);
    if (st.t === 'dinamica') {
      // from this unit and the ones before: put words in order, write what you hear, translate
      const pool = C.units.slice(0, st.u + 1).flatMap(x => x.exercises.filter(validEx).filter(e => /order|dictation|translate/.test(e.type)));
      const own = ex.filter(e => /order|dictation|translate/.test(e.type));
      const items = shuffle(own).slice(0, 5).concat(shuffle(pool.filter(e => !own.includes(e))).slice(0, 5));
      say('Challenge!', A.S.roast ? 'Dinámica: ordena, escucha y traduce. Sin copiarle al de al lado.' : 'Dinámica: ordena frases, escribe lo que oyes y traduce.', 'smirk');
      return runner([{ type: 'intro', title: 'Dinámica: ' + u.title, tip: 'Mezcla de retos de esta unidad y las anteriores: ordena las palabras, escribe lo que oyes y traduce. Cada acierto suma.', vocab: [] }, ...shuffle(items)], { done: (r, m) => finish(l, k, r, m - 1, 'Dinámica: ' + u.title) });
    }
  }

  // the unit's words: hear them, then «¿qué significa?» and «¿cómo se dice?», and say two out loud
  function vocab(l, k, u) {
    const V = (u.vocab || []).filter(v => v && v.en && v.es); if (V.length < 4) { STOP = null; return home(); }
    const opts = (right, key) => { const o = shuffle([right, ...shuffle(V.filter(v => v[key] !== right)).slice(0, 3).map(v => v[key])]); return { o, a: o.indexOf(right) }; };
    const items = [];
    shuffle(V).forEach((v, i) => {
      if (i % 2) { const { o, a } = opts(v.es, 'es'); items.push({ type: 'listen', en: v.en, options_es: o, answer: a }); }
      else { const { o, a } = opts(v.en, 'en'); items.push({ type: 'choose', q_es: '¿Cómo se dice «' + v.es + '» en inglés?', options: o, answer: a }); }
    });
    shuffle(V).slice(0, 2).forEach(v => items.push({ type: 'speak', en: v.en, es: v.es }));
    say('New words!', A.S.roast ? 'Vocabulario. Apréndetelas, que después te las pregunto y no quiero excusas.' : 'Escucha cada palabra y luego te pregunto.', 'smirk');
    runner([{ type: 'intro', title: 'Vocabulario: ' + u.title, tip: 'Toca cada palabra para oírla. Luego te pregunto qué significa y cómo se dice.', vocab: V }, ...items], { done: (r, m) => finish(l, k, r, m - 1, 'Vocabulario: ' + u.title) });
  }

  /* Parejas: 6 English words and their Spanish, shuffled; join each pair. Stars by mistakes and time. */
  function parejas(l, C, uu) {
    const words = shuffle(C.units.slice(Math.max(0, uu - 1), uu + 1).flatMap(x => x.vocab || []).filter(v => v && v.en && v.es && v.en.length < 22 && v.es.length < 26));
    const seen = new Set(), six = [];
    for (const v of words) { if (seen.has(v.en) || seen.has(v.es)) continue; seen.add(v.en); seen.add(v.es); six.push(v); if (six.length === 6) break; }
    if (six.length < 4) { STOP = null; return home(); }
    const cards = shuffle(six.map((v, i) => ({ t: v.en, p: i, en: 1 }))).concat(shuffle(six.map((v, i) => ({ t: v.es, p: i, en: 0 }))));
    show('s-run'); $('runBar').style.width = '0%';
    say('Match them!', A.S.roast ? 'Junta cada palabra con su pareja. Más rápido que tu ex buscando reemplazo.' : 'Junta cada palabra en inglés con su significado.', 'happy');
    $('runBody').innerHTML = `<h2>Parejas</h2><p class="note">Toca una palabra en inglés y luego su significado.</p><div class="pgrid"><div>${cards.filter(c => c.en).map(c => `<button class="pcard" data-p="${c.p}" data-en="1">${esc(c.t)}</button>`).join('')}</div><div>${cards.filter(c => !c.en).map(c => `<button class="pcard" data-p="${c.p}" data-en="0">${esc(c.t)}</button>`).join('')}</div></div><p class="note" id="pinfo">Errores: 0</p>`;
    const t0 = Date.now(); let sel = null, bad = 0, ok = 0;
    $('runBody').querySelectorAll('.pcard').forEach(b => b.onclick = () => {
      if (b.classList.contains('ok')) return;
      if (b.dataset.en === '1') speak(b.textContent, 'en');
      if (!sel || sel.dataset.en === b.dataset.en) { if (sel) sel.classList.remove('sel'); sel = b; b.classList.add('sel'); return; }
      if (sel.dataset.p === b.dataset.p) {
        sel.classList.remove('sel'); sel.classList.add('ok'); b.classList.add('ok'); ok++; sel = null;
        $('runBar').style.width = Math.round(100 * ok / six.length) + '%';
        if (ok === six.length) {
          const secs = Math.round((Date.now() - t0) / 1000), pct = Math.max(0, 1 - bad * 0.12 - Math.max(0, secs - 40) * 0.005);
          six.forEach(v => addWord(v.en, v.es)); addXP(15); bumpStreak(); checkMedals(); save(); chips(); done(pct);
          say(pct > .9 ? 'Flawless!' : 'Done!', pct > .9 ? 'Perfecto, sin errores.' : A.S.roast ? 'Lo lograste, a punta de ensayo y error.' : '¡Listo!', 'happy');
          setTimeout(() => { $('runBody').innerHTML = `<div class="center"><h2>¡Parejas completas!</h2><div class="big">${secs} s</div><p class="lead">${bad} ${bad === 1 ? 'error' : 'errores'} · +15 XP</p><div class="row" style="justify-content:center"><button class="btn" id="back">Volver al camino</button></div></div>`; $('back').onclick = home; }, 500);
        }
      } else { bad++; $('pinfo').textContent = 'Errores: ' + bad; b.classList.add('no'); sel.classList.add('no'); const a = sel, c = b; setTimeout(() => { a.classList.remove('no', 'sel'); c.classList.remove('no'); }, 450); sel = null; }
    });
  }

  const css = document.createElement('style');
  css.textContent = `
.morehead{margin:26px 4px 0;font-size:20px}
.mworld{display:block;width:100%;text-align:left;border:0;margin:8px 0;padding:10px 18px;border-radius:26px;color:var(--ink);background:linear-gradient(135deg,var(--w2),var(--card));box-shadow:0 5px 0 var(--edge);font:inherit}
.mworld b{display:block;font-size:18px}.mworld span{color:var(--soft);font-size:14px}.mworld.locked{filter:grayscale(.8);opacity:.6}
.mwn{display:block;font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--w1)!important}
.mmap{margin:12px 0;border-radius:30px;background:radial-gradient(120% 60% at 50% 0%,color-mix(in srgb,var(--w2) 55%,transparent),var(--bg2));padding:16px 10px 8px;box-shadow:0 6px 0 var(--edge)}
.mhead{text-align:center}.mhead h3{margin:2px 0;font-size:26px;color:var(--w1)}.mhead span{color:var(--soft);font-size:14px}
.mroad{position:relative;max-width:560px;margin:8px auto 0}
.mline{position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none}
.mline polyline{fill:none;stroke:var(--w1);stroke-opacity:.4;stroke-width:9;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:2 14;vector-effect:non-scaling-stroke}
.mstop{position:absolute;transform:translate(-50%,-50%);z-index:1;border:0;background:none;color:var(--ink);font:inherit;width:58px;height:58px;cursor:pointer;padding:0}
.mstop.castillo{width:80px;height:80px}
.mdisc{width:100%;height:100%;border-radius:50%;display:grid;place-items:center;font-size:28px;background:var(--w1);box-shadow:0 6px 0 var(--w2),0 0 0 4px var(--bg2);transition:transform .15s}
.mstop:active .mdisc{transform:translateY(3px)}
.mstop.castillo .mdisc{font-size:42px}
.mstop.locked .mdisc{background:var(--card);box-shadow:0 6px 0 var(--edge),0 0 0 4px var(--bg2);font-size:20px}
.mstop.done .mdisc{background:color-mix(in srgb,var(--w1) 70%,#fff)}
.mstop.cur .mdisc{animation:mbounce 1.2s ease-in-out infinite;box-shadow:0 6px 0 var(--w2),0 0 0 6px var(--w1),0 0 26px var(--w1)}
@keyframes mbounce{50%{transform:translateY(-7px)}}
.mlbl{position:absolute;top:50%;transform:translateY(-50%);width:max-content;max-width:min(150px,38vw);text-align:left;line-height:1.15;font-size:12px}
.mstop.r .mlbl{left:calc(100% + 12px)}.mstop.l .mlbl{right:calc(100% + 12px);text-align:right}
.mlbl b{display:block;font-size:14px}.mlbl i{display:block;font-style:normal;color:var(--soft);font-size:12px;max-height:2.4em;overflow:hidden}
.mlbl em{display:block;font-style:normal;font-weight:800;color:var(--w1);font-size:12px}
.mstop.locked .mlbl{opacity:.5}
.mstars{position:absolute;left:50%;top:calc(100% + 6px);transform:translateX(-50%);color:var(--w1);font-size:13px;letter-spacing:1px;white-space:nowrap}
.mgap{position:absolute;left:50%;transform:translateX(-50%);z-index:1;border:0;border-radius:999px;padding:6px 14px;background:var(--card);color:var(--soft);font:inherit;font-size:13px;white-space:nowrap}
.mall{display:block;margin:4px auto 8px}
.pgrid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:14px 0}.pgrid>div{display:grid;gap:10px}
.pcard{border:0;border-radius:18px;padding:14px 10px;font:inherit;font-weight:700;background:var(--card);color:var(--ink);box-shadow:0 4px 0 var(--edge);min-height:56px}
.pcard.sel{outline:3px solid var(--mint)}.pcard.ok{opacity:.35;background:var(--mint2)}.pcard.no{background:var(--coral2);outline:3px solid var(--danger)}
`;
  document.head.appendChild(css);
  return { render, done, stops, open, WORLDS, current: () => STOP };
};
