/* Each person's progress in their OWN Google Drive: they sign in with their Google account (Duane with his, Aleja with
   hers) and the app keeps one file there, «DyA Inglés/progreso.json». The same file is read on the phone, the PC and
   the iPhone (web), so the progress follows the person, not the device.
   The app only sees the files it created itself (permission drive.file): never the rest of the person's Drive.
     DyaGoogle.available()                 can this device sign in?
     DyaGoogle.connect(profile)         -> Promise<{email}|null>   (shows Google's own screen)
     DyaGoogle.email(profile)              the account linked to that person on this device, or ''
     DyaGoogle.disconnect(profile)
     DyaGoogle.pull(profile)            -> Promise<text|null>
     DyaGoogle.push(profile, text)      -> Promise<boolean>
   Tokens come from: Android (Google's own sign-in, DyaNative.googleToken), PC (pywebview api google_token: browser
   sign-in, PKCE), web/iPhone (Google Identity Services). */
(function () {
  'use strict';
  // Client ID of the «DyA Inglés Web» OAuth client (Google Cloud project DyA Apps). Not a secret.
  const WEB_CLIENT_ID = window.DYA_GOOGLE_WEB_CLIENT || '';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3';
  const FOLDER = 'DyA Inglés', FILE = 'progreso.json';
  const nat = !!(window.DyaNative && typeof DyaNative.googleToken === 'function');
  const desk = /[?&]desktop\b/.test(location.search);
  const W = {}; let seq = 0;
  const tok = {};                  // profile -> {t, exp}
  const ids = {};                  // profile -> {folder, file}
  const LS = { get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
  const accounts = () => LS.get('dya-ingles-google') || {};
  const setAccount = (p, email) => { const a = accounts(); if (email) a[p] = email; else delete a[p]; LS.set('dya-ingles-google', a); };

  window.__dyaGoogle = (id, token, err) => { const w = W[id]; if (w) { delete W[id]; w(token ? { token: String(token) } : null); } };

  let gis = null;
  function loadGis() {
    if (gis) return gis;
    gis = new Promise(res => {
      if (window.google && google.accounts && google.accounts.oauth2) return res(true);
      const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => res(true); s.onerror = () => { gis = null; res(false); }; document.head.appendChild(s);
    });
    return gis;
  }

  async function token(p, interactive) {
    const c = tok[p]; if (c && c.exp > Date.now() + 60000) return c.t;
    const email = accounts()[p] || '';
    let r = null;
    if (nat) {
      r = await new Promise(res => { const id = 'g' + (++seq); W[id] = res; setTimeout(() => { if (W[id]) { delete W[id]; res(null); } }, interactive ? 300000 : 30000);
        try { DyaNative.googleToken(id, email, !!interactive); } catch (e) { delete W[id]; res(null); } });
    } else if (desk) {
      const api = window.pywebview && pywebview.api;
      if (api && api.google_token) r = await api.google_token(p, !!interactive).catch(() => null);
      if (r && r.ok === false) r = null;
    } else if (WEB_CLIENT_ID) {
      if (!(await loadGis())) return null;
      r = await new Promise(res => {
        try {
          const cl = google.accounts.oauth2.initTokenClient({ client_id: WEB_CLIENT_ID, scope: SCOPE, hint: email || undefined,
            prompt: interactive && !email ? 'select_account' : '', callback: x => res(x && x.access_token ? { token: x.access_token, ttl: +x.expires_in || 3500 } : null),
            error_callback: () => res(null) });
          cl.requestAccessToken();
        } catch (e) { res(null); }
      });
    }
    if (!r || !r.token) return null;
    tok[p] = { t: r.token, exp: Date.now() + 1000 * (r.ttl || 3000) };
    return r.token;
  }

  async function call(p, method, url, body, type) {
    const t = await token(p, false); if (!t) throw new Error('sin cuenta');
    const h = { Authorization: 'Bearer ' + t }; if (type) h['Content-Type'] = type;
    const r = await fetch(url, { method, headers: h, body });
    if (r.status === 401) { delete tok[p]; throw new Error('401'); }
    if (!r.ok) throw new Error('Drive ' + r.status);
    return r;
  }
  const q = s => encodeURIComponent(s);
  async function find(p, create) {
    if (ids[p] && ids[p].file) return ids[p];
    const out = ids[p] || {};
    if (!out.folder) {
      const r = await (await call(p, 'GET', `${API}/files?q=${q(`name='${FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`)}&fields=files(id)&spaces=drive`)).json();
      out.folder = r.files && r.files[0] && r.files[0].id;
      if (!out.folder && create) out.folder = (await (await call(p, 'POST', `${API}/files?fields=id`, JSON.stringify({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' }), 'application/json')).json()).id;
    }
    if (out.folder && !out.file) {
      const r = await (await call(p, 'GET', `${API}/files?q=${q(`'${out.folder}' in parents and name='${FILE}' and trashed=false`)}&fields=files(id)&orderBy=modifiedTime desc&spaces=drive`)).json();
      out.file = r.files && r.files[0] && r.files[0].id;
    }
    ids[p] = out; return out;
  }

  async function pull(p) {
    if (!accounts()[p]) return null;
    try { const f = await find(p, false); if (!f.file) return null; return await (await call(p, 'GET', `${API}/files/${f.file}?alt=media`)).text(); }
    catch (e) { return null; }
  }
  async function push(p, text) {
    if (!accounts()[p]) return false;
    try {
      const f = await find(p, true); if (!f.folder) return false;
      if (f.file) { await call(p, 'PATCH', `${UP}/files/${f.file}?uploadType=media`, text, 'application/json'); return true; }
      const b = 'dya' + Date.now();
      const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: FILE, parents: [f.folder], mimeType: 'application/json' })}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${b}--`;
      f.file = (await (await call(p, 'POST', `${UP}/files?uploadType=multipart&fields=id`, body, 'multipart/related; boundary=' + b)).json()).id;
      return true;
    } catch (e) { return false; }
  }

  async function connect(p) {
    delete tok[p]; delete ids[p];
    const t = await token(p, true); if (!t) return null;
    let email = '';
    try { const r = await fetch(`${API}/about?fields=user(emailAddress)`, { headers: { Authorization: 'Bearer ' + t } }); if (r.ok) email = ((await r.json()).user || {}).emailAddress || ''; } catch (e) { }
    if (!email) email = 'conectado';
    setAccount(p, email);
    return { email };
  }
  function disconnect(p) {
    setAccount(p, ''); delete tok[p]; delete ids[p];
    try { if (desk && window.pywebview) pywebview.api.google_forget(p); } catch (e) { }
  }

  window.DyaGoogle = { available: () => nat || desk || !!WEB_CLIENT_ID, connect, disconnect, email: p => accounts()[p] || '', pull, push };
})();
