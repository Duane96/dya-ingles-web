/* Today's real news in English, for the chismes: headlines from public RSS feeds of well-known outlets, picked by the
   learner's interests. The app (Android / PC) fetches them, because a page can't read other sites by itself.
   Once a day; the list is kept, so it also works offline until the next day.
     DyaNews.available()          true in the installed apps
     DyaNews.today(interests)  -> Promise<[{title, desc, src, link, topic, date}]>
     DyaNews.markUsed(item)       so the same news isn't told twice */
(function () {
  'use strict';
  const F = {
    'Tecnología': [['The Verge', 'https://www.theverge.com/rss/index.xml'], ['TechCrunch', 'https://techcrunch.com/feed/']],
    'Farándula': [['BBC Entertainment', 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml'], ['Variety', 'https://variety.com/feed/']],
    'Fútbol y deportes': [['BBC Sport', 'https://feeds.bbci.co.uk/sport/rss.xml'], ['ESPN', 'https://www.espn.com/espn/rss/news']],
    'Música': [['Billboard', 'https://www.billboard.com/feed/'], ['Rolling Stone', 'https://www.rollingstone.com/music/feed/']],
    'Series y cine': [['Variety', 'https://variety.com/feed/'], ['Deadline', 'https://deadline.com/feed/']],
    'Videojuegos': [['Kotaku', 'https://kotaku.com/feed'], ['Polygon', 'https://www.polygon.com/feed/']],
    'Streamers y creadores': [['Dexerto', 'https://www.dexerto.com/feed/'], ['Kotaku', 'https://kotaku.com/feed']],
    'Negocios y plata': [['BBC Business', 'https://feeds.bbci.co.uk/news/business/rss.xml'], ['CNBC', 'https://www.cnbc.com/id/10001147/device/rss/rss.html']],
    'Noticias del mundo': [['BBC World', 'https://feeds.bbci.co.uk/news/world/rss.xml'], ['NPR', 'https://feeds.npr.org/1001/rss.xml']],
    'Viajes': [['BBC Travel', 'https://feeds.bbci.co.uk/news/world/rss.xml']],
    'Comida': [['Eater', 'https://www.eater.com/rss/index.xml']],
    'Ciencia': [['BBC Science', 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml'], ['NASA', 'https://www.nasa.gov/news-release/feed/']],
    'Memes e internet': [['The Verge', 'https://www.theverge.com/rss/index.xml'], ['Dexerto', 'https://www.dexerto.com/feed/']],
    'Fitness': [['BBC Health', 'https://feeds.bbci.co.uk/news/health/rss.xml']],
  };
  const KEY = 'dya-ingles-news', USED = 'dya-ingles-news-used';
  const day = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const W = {}; let seq = 0;
  window.__dyaFetch = (id, text) => { const w = W[id]; if (w) { delete W[id]; w(text == null ? null : String(text)); } };

  function host() {
    if (window.DyaNative && typeof DyaNative.fetchText === 'function') return url => new Promise(res => { const id = 'f' + (++seq); W[id] = res; setTimeout(() => { if (W[id]) { delete W[id]; res(null); } }, 20000); try { DyaNative.fetchText(id, url); } catch (e) { delete W[id]; res(null); } });
    if (/[?&]desktop\b/.test(location.search)) return url => (window.pywebview && pywebview.api && pywebview.api.fetch_text ? pywebview.api.fetch_text(url) : Promise.resolve(null)).catch(() => null);
    return null;
  }

  const clean = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#8217;|&rsquo;/g, '’').replace(/&#8216;|&lsquo;/g, '‘').replace(/&#8220;|&#8221;|&quot;/g, '"')
    .replace(/&amp;/g, '&').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/\s+/g, ' ').trim();

  function parse(xml, src, topic) {
    let doc; try { doc = new DOMParser().parseFromString(xml, 'text/xml'); } catch (e) { return []; }
    const nodes = [...doc.querySelectorAll('item, entry')].slice(0, 12);
    return nodes.map(n => {
      const g = t => { const e = n.querySelector(t); return e ? (e.textContent || '') : ''; };
      const link = (n.querySelector('link') && (n.querySelector('link').getAttribute('href') || n.querySelector('link').textContent)) || '';
      return { title: clean(g('title')), desc: clean(g('description') || g('summary') || g('content')).slice(0, 600), src, topic, link: link.trim(), date: g('pubDate') || g('updated') || g('published') };
    }).filter(x => x.title.length > 12 && !/^(watch|video|podcast|live)\b/i.test(x.title));
  }

  async function today(interests) {
    let c = null; try { c = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { c = null; }
    if (c && c.d === day() && c.items && c.items.length) return c.items;
    const get = host(); if (!get) return (c && c.items) || [];
    const topics = (interests && interests.length ? interests : ['Noticias del mundo', 'Tecnología', 'Farándula']).filter(t => F[t]);
    const jobs = []; const seen = new Set();
    for (const t of topics) for (const [src, url] of F[t]) { if (seen.has(url)) continue; seen.add(url); jobs.push(get(url).then(x => x ? parse(x, src, t) : []).catch(() => [])); }
    const lists = await Promise.all(jobs);
    // take turns between the topics, newest first, so every interest gets its news
    const items = []; const max = Math.max(0, ...lists.map(l => l.length));
    for (let i = 0; i < max && items.length < 40; i++) for (const l of lists) if (l[i] && !items.some(x => x.title === l[i].title)) items.push(l[i]);
    if (items.length) { try { localStorage.setItem(KEY, JSON.stringify({ d: day(), items })); } catch (e) { } return items; }
    return (c && c.items) || [];
  }

  function used() { try { return JSON.parse(localStorage.getItem(USED) || '[]'); } catch (e) { return []; } }
  function markUsed(it) { try { localStorage.setItem(USED, JSON.stringify([it.title, ...used()].slice(0, 300))); } catch (e) { } }
  async function next(interests) { const u = used(); const all = await today(interests); return all.find(x => !u.includes(x.title)) || null; }

  window.DyaNews = { available: () => !!host(), today, next, markUsed, FEEDS: F, _parse: parse };
})();
