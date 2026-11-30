/* Profe Arepa's daily reminder: ONE notification a day, crude and funny for everyone (avisos.json), at the hour the
   person picks; skipped the days they already practiced. The phone (Avisos.kt) and the PC (avisos.py, a Windows
   scheduled task) send it even with the app closed. It is turned on by itself the first time, at 7 PM.
     DyaAvisos.update(S)   after each save: streak, name and last day practiced
     DyaAvisos.ui(S)       the «Avisos del Profe Arepa» box in Ajustes */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const INIT = 'dya-avisos-init', DEF_HOUR = 19;
  const hourName = h => (h === 0 ? '12' : h > 12 ? String(h - 12) : String(h)) + (h < 12 ? ' a. m.' : ' p. m.');

  function host() {
    const N = window.DyaNative;
    if (N && typeof N.avisos === 'function') return {
      set: j => { try { N.avisos(JSON.stringify(j)); } catch (e) { } return Promise.resolve(true); },
      state: () => { try { return Promise.resolve(JSON.parse(N.avisosState())); } catch (e) { return Promise.resolve(null); } },
      perm: () => new Promise(res => { const t = setTimeout(() => res(null), 120000); window.__dyaAvisos = s => { clearTimeout(t); res(s); }; try { N.avisosPermiso(); } catch (e) { clearTimeout(t); res(null); } }),
      test: () => { try { N.avisoPrueba(); } catch (e) { } return Promise.resolve(true); },
    };
    if (/[?&]desktop\b/.test(location.search)) {
      const api = () => (window.pywebview && pywebview.api) || {};
      return {
        set: j => api().avisos_set ? api().avisos_set(JSON.stringify(j)).catch(() => null) : Promise.resolve(null),
        state: () => api().avisos_state ? api().avisos_state().catch(() => null) : Promise.resolve(null),
        perm: () => Promise.resolve({ allowed: true }),
        test: () => api().aviso_prueba ? api().aviso_prueba().catch(() => false) : Promise.resolve(false),
      };
    }
    return null;
  }

  const info = S => ({ nombre: String((S && S.name) || '').slice(0, 40), racha: (S && S.streak && S.streak.n) || 0, ultimo: (S && S.streak && S.streak.last) || '' });

  let last = '';
  function update(S) {
    const h = host(); if (!h) return;
    const j = info(S); const k = JSON.stringify(j); if (k === last) return; last = k;
    h.set(j);
  }

  // the first time on the phone or the PC: on by itself at 7 PM (the phone asks the person for permission once)
  async function firstTime(S) {
    const h = host(); if (!h) return;
    let done = false; try { done = !!localStorage.getItem(INIT); } catch (e) { }
    if (done) return;
    try { localStorage.setItem(INIT, '1'); } catch (e) { }
    const st = await h.state(); if (st && st.on) return;
    await h.perm();
    await h.set(Object.assign({ on: true, hour: DEF_HOUR }, info(S)));
  }

  async function ui(S) {
    const btn = $('notifBtn'), sel = $('avHour'), test = $('avTest'), msg = $('notifMsg'); if (!btn) return;
    const h = host();
    if (!h) {           // the web: only Chrome (Android/PC) can remind with the page closed; the iPhone can't
      sel.hidden = true; test.hidden = true;
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      if (ios || !('Notification' in window)) { btn.hidden = true; msg.textContent = 'En el iPhone los avisos todavía no llegan: úsalos en el celular Android o en el PC.'; return; }
      msg.textContent = Notification.permission === 'granted' ? 'Activados' : '';
      btn.textContent = 'Activar avisos';
      btn.onclick = async () => {
        const p = await Notification.requestPermission(); if (p !== 'granted') { msg.textContent = 'No diste permiso'; return; }
        msg.textContent = 'Activados';
        try { const reg = await navigator.serviceWorker.ready; if (reg.periodicSync) await reg.periodicSync.register('arepa-daily', { minInterval: 12 * 3600 * 1000 }); reg.showNotification('Profe Arepa', { body: 'Ya quedaste notificado. Ahora no tienes excusa, perezoso.', icon: 'icons/icon-192.png' }); } catch (e) { }
      };
      return;
    }
    if (!sel.options.length) sel.innerHTML = Array.from({ length: 18 }, (_, i) => i + 6).map(x => `<option value="${x}">${hourName(x)}</option>`).join('');
    const paint = st => {
      const on = !!(st && st.on);
      btn.textContent = on ? 'Apagar avisos' : 'Activar avisos';
      sel.hidden = !on; test.hidden = !on;
      if (st && st.hour != null) sel.value = String(st.hour);
      msg.textContent = !on ? 'Apagados' : (st.allowed === false ? 'El celular no deja mostrarlos: actívalos en Ajustes del celular → Notificaciones → DyA Inglés.' : 'Te llega uno al día a las ' + hourName(+sel.value || DEF_HOUR) + '.');
    };
    paint(await h.state());
    btn.onclick = async () => {
      const st = await h.state(); const on = !(st && st.on);
      if (on) await h.perm();
      try { localStorage.setItem(INIT, '1'); } catch (e) { }
      await h.set(Object.assign({ on, hour: +sel.value || (st && st.hour) || DEF_HOUR }, info(S)));
      paint(await h.state());
    };
    sel.onchange = async () => { await h.set(Object.assign({ hour: +sel.value }, info(S))); paint(await h.state()); };
    test.onclick = async () => { const r = await h.test(); msg.textContent = r === 'apagadas' ? 'Windows tiene las notificaciones apagadas. Actívalas en Configuración → Sistema → Notificaciones (y DyA Inglés en la lista).' : r === false ? 'No pude mostrar el aviso.' : 'Listo: mira tus notificaciones.'; };
  }

  window.DyaAvisos = { update, ui, firstTime, available: () => !!host() };
})();
