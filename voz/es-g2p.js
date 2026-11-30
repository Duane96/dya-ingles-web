/* Spanish (Colombia) text -> phonemes in the alphabet Kokoro was trained on (espeak-ng style IPA), with Latin American
   pronunciation: seseo (c/z = s) and yeísmo (ll = y). Spanish spelling is regular, so rules are enough: no dictionary.
   Checked against espeak-ng over every Spanish sentence of the course (tools/test_es_g2p.js). */
(function (root) {
  const V = 'aeiouáéíóúü';
  const ACC = { 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ü': 'u' };
  const UNITS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece',
    'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés',
    'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
  const TENS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
  const HUND = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
  function num(n) {
    n = Math.floor(n);
    if (n < 30) return UNITS[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' y ' + UNITS[n % 10] : '');
    if (n === 100) return 'cien';
    if (n < 1000) return HUND[Math.floor(n / 100)] + (n % 100 ? ' ' + num(n % 100) : '');
    if (n < 1e6) { const k = Math.floor(n / 1000); return (k === 1 ? 'mil' : num(k).replace(/uno$/, 'ún') + ' mil') + (n % 1000 ? ' ' + num(n % 1000) : ''); }
    if (n < 1e12) { const m = Math.floor(n / 1e6); return (m === 1 ? 'un millón' : num(m).replace(/uno$/, 'ún') + ' millones') + (n % 1e6 ? ' ' + num(n % 1e6) : ''); }
    return String(n).split('').map(d => UNITS[+d]).join(' ');
  }
  function normalize(t) {
    return String(t)
      .replace(/\$\s?(\d{1,3}(?:\.\d{3})+|\d+)/g, (_, a) => a.replace(/\./g, '') + ' pesos')
      .replace(/\b\d{1,3}(?:\.\d{3})+\b/g, a => a.replace(/\./g, ''))      // 1.500.000 is one number in Colombia
      .replace(/(\d+)[.,](\d+)/g, (_, a, b) => num(+a) + ' coma ' + num(+b))
      .replace(/(\d+)\s?%/g, (_, a) => num(+a) + ' por ciento')
      .replace(/\d+/g, d => d.length > 12 ? d.split('').map(x => UNITS[+x]).join(' ') : num(+d))
      .replace(/\bxD\b/gi, '').replace(/[“”«»"]/g, '').replace(/[—–]/g, ', ');
  }
  // split a word into syllables (returns array of strings, original letters kept)
  function syllables(w) {
    const isV = c => V.includes(c);
    const weak = c => 'iuü'.includes(c);
    const out = []; let i = 0; const n = w.length; let cur = '';
    // nuclei: group vowels that form a diphthong/triphthong (weak unstressed vowel next to any vowel)
    const units = []; // tokens: {t, v}
    for (let k = 0; k < n;) {
      const c = w[k];
      if ((c === 'c' && w[k + 1] === 'h') || (c === 'l' && w[k + 1] === 'l') || (c === 'r' && w[k + 1] === 'r')) { units.push({ t: c + w[k + 1], v: false }); k += 2; continue; }
      if (isV(c)) {
        let s = c; k++;
        // after a consonant + r/l cluster (cliente, abrió, construir) or rr (corriendo) a weak vowel keeps its own syllable
        const u1 = units[units.length - 1], u2 = units[units.length - 2];
        const afterCluster = c === 'ü' || weak(c) && u1 && !u1.v && (u1.t === 'rr' || (u1.t === 'r' && (!u2 || 'nls'.includes(u2.t))) ||
          ('rl'.includes(u1.t) && u2 && !u2.v && /^[bcdfgkpt]$/.test(u2.t)));
        const afterL = !afterCluster && c === 'u' && u1 && !u1.v && (u1.t === 'l' || u1.t === 'll');     // lu-e-go, e-va-lu-ar (as espeak says it)
        if ((afterCluster || afterL) && k < n && isV(w[k]) && !(weak(w[k]) && (afterL || c !== 'u'))) { units.push({ t: s, v: true }); continue; }
        while (k < n && isV(w[k]) && (weak(w[k]) || weak(s[s.length - 1])) && !(s.length && 'íú'.includes(w[k])) && !'íú'.includes(s[s.length - 1])) {
          // "hiato" with accented weak vowel is never a diphthong; two strong vowels split
          if (!weak(w[k]) && !weak(s[s.length - 1])) break;
          s += w[k]; k++;
        }
        units.push({ t: s, v: true }); continue;
      }
      units.push({ t: c, v: false }); k++;
    }
    // attach consonants: between nuclei, one consonant goes right; two go split unless an inseparable cluster
    const CL = /^(pl|pr|bl|br|fl|fr|cl|cr|gl|gr|dr|tr|tl|kl|kr)$/;
    const idx = units.map((u, k) => u.v ? k : -1).filter(k => k >= 0);
    if (!idx.length) return [w];
    const cut = [];
    for (let j = 0; j < idx.length - 1; j++) {
      const a = idx[j], b = idx[j + 1]; const cons = units.slice(a + 1, b).map(u => u.t);
      let k = cons.length;
      if (k === 0) cut.push(b);
      else if (k === 1) cut.push(b - 1);
      else if (CL.test(cons.slice(-2).join(''))) cut.push(b - 2);
      else cut.push(b - 1);
    }
    let start = 0;
    cut.forEach(c => { out.push(units.slice(start, c).map(u => u.t).join('')); start = c; });
    out.push(units.slice(start).map(u => u.t).join(''));
    return out;
  }
  function stressIndex(w, syl) {
    for (let i = 0; i < syl.length; i++) if (/[áéíóú]/.test(syl[i])) return i;
    if (syl.length === 1) return 0;
    return /[aeiouns]$/.test(w) ? syl.length - 2 : syl.length - 1;
  }
  const UNSTRESSED = new Set(['el', 'la', 'los', 'las', 'lo', 'le', 'les', 'un', 'una', 'unos', 'unas', 'de', 'del', 'a', 'al', 'en', 'y', 'e', 'o', 'u', 'que', 'se', 'me', 'te', 'nos', 'os', 'mi', 'mis', 'tu', 'tus', 'su', 'sus', 'por', 'para', 'con', 'sin', 'si', 'pero', 'como', 'cuando', 'donde', 'porque', 'ni', 'muy', 'tan']);
  // letters of one syllable -> phonemes; ctx: previous phoneme (for allophones), stressed?
  function word(w, prevEnd) {
    const lw = w.toLowerCase();
    if (lw.length > 7 && lw.endsWith('mente')) { const a = word(lw.slice(0, -5), prevEnd); return a + word('mente', a.slice(-1)); }
    if (!/[a-záéíóúüñ]/.test(lw)) return '';
    const syl = syllables(lw);
    const si = UNSTRESSED.has(lw) ? -1 : stressIndex(lw, syl);
    let out = '', prev = prevEnd || ' ';
    const s = syl.join('');
    let pos = 0;
    syl.forEach((sy, k) => {
      let p = '';
      for (let i = 0; i < sy.length; i++) {
        const g = pos + i; const c = s[g], nx = s[g + 1] || '', pv = s[g - 1] || '';
        const nxS = sy[i + 1] || '', pvS = sy[i - 1] || '';   // neighbours inside the same syllable (diphthongs)
        const coda = (c === 'b' && nx === 't') || (c === 'g' && /[nm]/.test(nx));   // obtener, ignoró keep b and g hard
        const afterVowelLike = /[aeiouáéíóújwlɾrɪʊðs]$/.test(prev + p);
        switch (c) {
          case 'a': case 'á': p += 'a'; break;
          case 'e': case 'é': p += 'e'; break;
          case 'o': case 'ó': p += 'o'; break;
          case 'í': p += 'i'; break;
          case 'i': p += (nxS && 'aeouáéóú'.includes(nxS)) ? 'j' : (pvS && 'aeoáéó'.includes(pvS) ? 'ɪ' : 'i'); break;
          case 'y': p += (nx && V.includes(nx)) ? 'ʝ' : (pv && 'aeo'.includes(pv) ? 'ɪ' : (pv === 'u' ? 'j' : 'i')); break;
          case 'u': case 'ü':
            if (c === 'u' && (pv === 'q' || (pv === 'g' && /[eiéí]/.test(nx)))) break;   // silent u in que, gue
            p += (nxS && 'aeioáéíó'.includes(nxS)) ? 'w' : (pvS && 'aeoáéó'.includes(pvS) ? 'ʊ' : 'u'); break;
          case 'ú': p += 'u'; break;
          case 'b': case 'v': p += (afterVowelLike && g > 0 && g < s.length - 1 && !coda) ? 'β' : 'b'; break;
          case 'c':
            if (nx === 'h') { p += 'tʃ'; i++; } else if (/[eiéí]/.test(nx)) p += 's'; else p += 'k'; break;
          case 'd': p += (g === s.length - 1 || /[mn]/.test(nx)) ? 'd' : ((afterVowelLike && g > 0) ? 'ð' : 'd'); break;
          case 'f': p += 'f'; break;
          case 'g': p += /[eiéí]/.test(nx) ? 'x' : ((afterVowelLike && g > 0 && g < s.length - 1 && !coda) ? 'ɣ' : 'ɡ'); break;
          case 'h': if (nx === 'u' && V.includes(s[g + 2] || '')) { /* hue, hui: w */ } break;
          case 'j': p += 'x'; break;
          case 'k': p += 'k'; break;
          case 'l': if (nx === 'l') { p += 'ʝ'; i++; } else p += 'l'; break;
          case 'm': p += 'm'; break;
          case 'n': p += /[gj]/.test(nx) ? 'ŋ' : (/[bvp]/.test(nx) ? 'm' : 'n'); break;
          case 'ñ': p += 'ɲ'; break;
          case 'p': if (g === 0 && nx === 's') break; p += nx === 't' ? 'pː' : 'p'; break;   // psicólogo: the p is silent
          case 'q': p += 'k'; break;
          case 'r': if (nx === 'r') { p += 'r'; i++; } else p += (g === 0 || /[nls]/.test(pv)) ? 'r' : 'ɾ'; break;
          case 's': p += 's'; break;
          case 't': p += 't'; break;
          case 'w': p += 'w'; break;
          case 'x': p += g === 0 ? 's' : (/^m[eé]xic/.test(s) ? 'x' : 'ks'); break;   // México keeps its old j sound
          case 'z': p += 's'; break;
          default: break;
        }
      }
      if (k === si) {
        // stress mark goes right before the syllable's vowel nucleus (espeak style)
        const m = p.search(/[aeiou]/);
        p = m >= 0 ? p.slice(0, m) + 'ˈ' + p.slice(m) : 'ˈ' + p;
      }
      out += p; prev = p || prev; pos += sy.length;
    });
    return out;
  }
  function phonemize(text) {
    const t = normalize(text);
    const parts = t.split(/([¿¡?!.,;:…]+|\s+)/);
    let out = '', last = ' ';
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) { out += ' '; last = ' '; continue; }
      if (/^[¿¡?!.,;:…]+$/.test(part)) { const pu = part.replace(/[¿¡]/g, ''); if (pu) out = out.replace(/\s+$/, '') + pu + ' '; last = ' '; continue; }
      const ph = word(part.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ']/g, ''), last);
      out += ph; last = ph.slice(-1) || last;
    }
    return out.replace(/\s+/g, ' ').trim();
  }
  const api = { phonemize, normalize, syllables, num, UNSTRESSED };
  if (typeof module !== 'undefined') module.exports = api; else root.EsG2P = api;
})(typeof self !== 'undefined' ? self : this);
