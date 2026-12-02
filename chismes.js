/* Today's chismes, already written: dya_next/ingles/chismes.py makes them 2-3 times a day (Gemini + Google Search:
   farándula de Colombia y del mundo, Bogotá, fútbol, música, series, internet) and publishes ONE small file on the
   app's site. Here we only download it (kept for offline use), so a chisme opens at once.
     DyaChismes.prefetch()               at start, in the background
     DyaChismes.next(level, interests)   -> Promise<{item, lv} | null>   (a chisme not seen yet, at the person's level)
     DyaChismes.markSeen(item)                                                                                       */
(function () {
  'use strict';
  const URL_ = 'https://duane96.github.io/dya-ingles-web/chismes/hoy.json';
  const KEY = 'dya-chismes', SEEN = 'dya-chismes-vistos', FRESH = 2 * 3600 * 1000;
  const lvOf = l => (l || 0) <= 1 ? 'basico' : l <= 3 ? 'intermedio' : 'avanzado';
  const cached = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
  const seen = () => { try { return JSON.parse(localStorage.getItem(SEEN) || '[]'); } catch (e) { return []; } };
  let inflight = null;

  function download(timeout) {
    if (inflight) return inflight;
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const t = setTimeout(() => ac && ac.abort(), timeout || 6000);
    inflight = fetch(URL_ + '?t=' + Math.floor(Date.now() / 600000), { cache: 'no-store', mode: 'cors', signal: ac && ac.signal })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d && Array.isArray(d.items) && d.items.length) { try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), d })); } catch (e) { } return d; } return null; })
      .catch(() => null)
      .finally(() => { clearTimeout(t); inflight = null; });
    return inflight;
  }

  async function data(wait) {
    const c = cached();
    if (c && c.d && Date.now() - c.at < FRESH) return c.d;
    if (c && c.d && !wait) { download(); return c.d; }          // old copy now, the new one for next time
    return (await download(wait)) || (c && c.d) || null;
  }

  async function next(level, interests) {
    const d = await data(5000); if (!d) return null;
    const s = seen(), lv = lvOf(level), ints = interests || [];
    const ok = d.items.filter(i => i && i[lv] && i[lv].text && !s.includes(i.id));
    if (!ok.length) return null;
    // newest day first; within it, what the person likes first, then Colombia and farándula
    const score = i => (i.day || '') + (ints.includes(i.topic) ? '3' : /Colombia|Farándula/.test(i.topic) ? '2' : '1');
    ok.sort((a, b) => score(b).localeCompare(score(a)));
    return { item: ok[0], lv };
  }

  function markSeen(item) { try { localStorage.setItem(SEEN, JSON.stringify([item.id, ...seen().filter(x => x !== item.id)].slice(0, 400))); } catch (e) { } }

  window.DyaChismes = { prefetch: () => data(0).catch(() => null), next, markSeen, _lvOf: lvOf, URL: URL_ };
})();
