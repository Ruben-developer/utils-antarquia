(function () {
  'use strict';

  /* ============================================================
     Trazo · util local para descifrar escritura desde cámara/video
     Secciones: utilidades · estados · interfaz · modelos · gestos
     ============================================================ */

  const $ = (id) => document.getElementById(id);
  const TAU = Math.PI * 2;
  const AIR_PAUSE = 800;
  const COLS = 15, ROWS = 5;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const setText = (el, s) => { if (el && el.textContent !== s) el.textContent = s; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (v) => (typeof v === 'number' && isFinite(v) ? Math.round(v * 100) + ' %' : '—');
  const fmtNum = (v, d) => v.toFixed(d === undefined ? 1 : d).replace('.', ',');
  const fmtTime = (ms) => {
    ms = Math.max(0, Math.round(ms || 0) / 1000);
    const m = Math.floor(ms / 60), s = Math.floor(ms % 60), ds = Math.floor((ms * 10) % 10);
    return m + ':' + String(s).padStart(2, '0') + '.' + ds;
  };
  const fmtDateTime = (d) => {
    const x = d || new Date(), p = (n) => String(n).padStart(2, '0');
    return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate()) + ' ' + p(x.getHours()) + ':' + p(x.getMinutes()) + ':' + p(x.getSeconds());
  };
  const fileStamp = (d) => {
    const x = d || new Date(), p = (n) => String(n).padStart(2, '0');
    return '' + x.getFullYear() + p(x.getMonth() + 1) + p(x.getDate()) + '-' + p(x.getHours()) + p(x.getMinutes()) + p(x.getSeconds());
  };
  let toastTimer = 0;
  function toast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2300);
  }
  async function copyText(text, okMsg) {
    if (!text) { toast('No hay nada que copiar'); return false; }
    try { await navigator.clipboard.writeText(text); toast(okMsg || 'Copiado'); return true; } catch (e) { /* siguiente método */ }
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.left = '-9999px';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    toast(ok ? (okMsg || 'Copiado') : 'No se pudo copiar; selecciona el texto manualmente');
    return ok;
  }
  function download(name, text, mime) {
    const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  }
  function describeError(err) {
    if (!err) return 'error desconocido';
    const n = err.name || '';
    if (n === 'NotAllowedError' || n === 'SecurityError') return 'permiso denegado o bloqueado por el navegador';
    if (n === 'NotFoundError' || n === 'DevicesNotFoundError') return 'no se encontró ningún dispositivo';
    if (n === 'NotReadableError' || n === 'TrackStartError') return 'el dispositivo está ocupado por otra aplicación';
    if (n === 'OverconstrainedError') return 'el dispositivo no admite la configuración pedida';
    if (n === 'TypeError') return 'no se pudo acceder (¿contexto seguro HTTPS o localhost?)';
    return err.message || String(err);
  }

  /* ---------- layouts de teclado (rejilla de 15 × 5 unidades) ---------- */
  function charKey(lower, upper) {
    const up = upper !== undefined ? upper : (/[a-zñ]/.test(lower) ? lower.toUpperCase() : lower);
    return { kind: 'char', lower, upper: up, label: lower, w: 1 };
  }
  function specKey(kind, label, w) { return { kind, lower: '', upper: '', label, w }; }
  function makeLayout(id, label, rowSpecs) {
    const rows = [], byId = {};
    rowSpecs.forEach((specs, r) => {
      let x = 0; const keys = [];
      specs.forEach((s, i) => {
        const k = typeof s === 'string' ? charKey(s) : s;
        const key = Object.assign({}, k, { id: id + '-' + r + '-' + i, row: r, x, index: i });
        x += key.w; keys.push(key); byId[key.id] = key;
      });
      if (Math.abs(x - COLS) > 1e-6) console.warn('Trazo: fila con ancho inesperado', id, r, x);
      rows.push(keys);
    });
    return { id, label, rows, byId, cols: COLS, rowsN: ROWS };
  }
  const LAYOUT_ES = makeLayout('es', 'ES', [
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', "'", '¡', specKey('backspace', '⌫', 3)],
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '`', '+', specKey('enter', '↵', 3)],
    [specKey('shift', 'Mayús', 2), 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ñ', '´', specKey('shift', 'Bloq', 2)],
    [specKey('shift', '⇧', 2.5), 'z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '-', specKey('shift', '⇧', 2.5)],
    [specKey('space', 'espacio', 15)]
  ]);
  const LAYOUT_EN = makeLayout('en', 'EN', [
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', specKey('backspace', '⌫', 3)],
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']', specKey('enter', '↵', 3)],
    [specKey('shift', 'Bloq', 2), 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'", specKey('shift', '⇧', 2)],
    [specKey('shift', '⇧', 2.5), 'z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/', specKey('shift', '⇧', 2.5)],
    [specKey('space', 'espacio', 15)]
  ]);
  function keyLabel(key, shift) {
    if (key.kind === 'char') return shift ? key.upper : key.lower;
    if (key.kind === 'space') return 'espacio';
    return key.label;
  }
  function virtualKeyLabel(key) {
    if (typeof virtualShift !== 'undefined' && virtualShift && (key.kind === 'char' || key.kind === 'space')) return key.upper || key.lower;
    if (key.kind === 'space') return 'espacio';
    return key.label;
  }
  function keyOut(key, shift) {
    if (key.kind === 'char' || key.kind === 'space') return shift && key.upper ? key.upper : key.lower;
    return null;
  }
  function overlayKeyLabel(key) {
    if (key.kind === 'char') return phys.shift ? key.upper : key.lower;
    if (key.kind === 'space') return 'espacio';
    return key.label;
  }
  function keyAria(key) {
    const names = { backspace: 'Borrar', enter: 'Enter', shift: 'Mayús', space: 'Espacio' };
    const base = names[key.kind] || key.lower || key.label;
    return 'Tecla ' + base + (key.kind === 'shift' ? ' (alterna mayúsculas)' : '');
  }
  function altText(alts) {
    if (!alts || !alts.length) return 'sin alternativas claras';
    return alts.map((a) => '«' + (a.char === ' ' ? '␣' : a.char) + '» ' + pct(a.p)).join(' · ');
  }

  /* ---------- estado global ---------- */
  const stage = $('stage'), video = $('video'), overlay = $('overlay'), octx = overlay.getContext('2d');
  const vkeysEl = $('vkeys');
  let stageW = 0, stageH = 0, overlayDpr = 1;

  const state = {
    mode: 'lapiz',
    selected: {
      lapizSub: 'aire', lapizGesto: 'indice', airTrace: false,
      fisLayout: 'es', fisSound: 'off', fisSens: 13, fisZones: false, fisMult: 3.2,
      panLayout: 'es', panSens: 12, panKeys: false, ocrLang: 'spa+eng'
    },
    layouts: { es: LAYOUT_ES, en: LAYOUT_EN },
    sourceType: null, sourceName: '', sourceMeta: null, sourceActive: false,
    mirror: false, sessionStart: 0, sessionActive: false,
    message: '', chars: [], events: [], lastAir: null, lastWhy: '', lastOcr: null,
    fps: 0, blind: { fisico: null, pantalla: null },
    stats: freshStats()
  };
  function freshStats() {
    return { airLetters: 0, keys: 0, clicks: 0, clicksUsed: 0, clicksSkipped: 0, taps: 0, ocrRuns: 0, corrections: 0, detectFrames: 0, handFrames: 0, pressedKeys: 0 };
  }
  function elapsed() { return state.sessionActive && state.sessionStart ? Math.max(0, Date.now() - state.sessionStart) : 0; }
  function ensureSession() {
    if (!state.sessionActive) { state.sessionActive = true; state.sessionStart = Date.now(); }
  }
  function confStats() {
    const cs = state.chars.filter((c) => typeof c.conf === 'number' && isFinite(c.conf));
    if (!cs.length) return { avg: null, min: null, n: 0 };
    let sum = 0, min = 1;
    for (const c of cs) { sum += c.conf; if (c.conf < min) min = c.conf; }
    return { avg: sum / cs.length, min, n: cs.length };
  }
  function wordCount() {
    const t = (state.message || '').trim();
    return t ? t.split(/\s+/).filter(Boolean).length : 0;
  }
  function wpm() {
    const el = elapsed(), w = wordCount();
    if (!state.sessionActive || el < 2000 || !w) return null;
    return Math.min(999, Math.round(w / (el / 60000)));
  }
  function charCount() { return Array.from(state.message || '').length; }

  /* ---------- idioma estimado (heurística local, se explica en la ficha) ---------- */
  const ES_WORDS = new Set(('el los las de que y en un una por con para se del al es como más pero sus le ya este esta entre cuando todo ser libertad manos palabras hacia desde sobre también porque donde escribe hola gracias buenos días pueblo lucha vida tierra agua trabajo dignidad trazo papel libro mensaje escribe leer').split(' '));
  const EN_WORDS = new Set(('the and to of in is that it for you with on this are as be at or from by not but have was all were when we there can an your which their said if do will each about how up out them then she many some so these would other into has more her two like him see time could make than first been its who now people my made over did down only way find use may water long little very after words called just where most know freedom hands read book message write').split(' '));
  function detectLanguage(text) {
    const raw = text || '';
    const t = raw.toLowerCase();
    const letters = t.replace(/[^a-záéíóúüñç]/g, '');
    if (!letters) return { code: 'none', label: 'neutro (sin letras)', why: 'solo cifras, espacios o signos' };
    const strongEs = (t.match(/[ñ¿¡]/g) || []).length;
    const tildes = (t.match(/[áéíóúü]/g) || []).length;
    const words = t.split(/[^a-záéíóúüñç']+/).filter(Boolean);
    let es = 0, en = 0; const esHits = [], enHits = [];
    for (const w of words) {
      if (ES_WORDS.has(w)) { es++; if (esHits.length < 3 && !esHits.includes(w)) esHits.push(w); }
      else if (EN_WORDS.has(w)) { en++; if (enHits.length < 3 && !enHits.includes(w)) enHits.push(w); }
    }
    const esEv = [];
    if (strongEs) esEv.push('ñ/¿/¡ ×' + strongEs);
    if (tildes) esEv.push('tildes ×' + tildes);
    if (es) esEv.push('palabras ' + esHits.map((w) => '«' + w + '»').join(', '));
    if (strongEs > 0 || es > en) {
      return { code: 'es', label: 'español (probable)', why: esEv.length ? 'marcas del español: ' + esEv.join(' · ') : 'palabras frecuentes en español' };
    }
    if (en > es) {
      return { code: 'en', label: 'inglés (probable)', why: 'palabras frecuentes en inglés: ' + enHits.map((w) => '«' + w + '»').join(', ') };
    }
    if (words.length <= 2) return { code: 'und', label: 'sin marcas claras', why: 'texto corto (' + words.length + (words.length === 1 ? ' palabra' : ' palabras') + '); no hay suficientes pistas' };
    return { code: 'und', label: 'sin marcas claras', why: 'no aparecen palabras frecuentes ni marcas de idioma' };
  }

  /* ---------- resúmenes de ficha ---------- */
  function layoutLabel(kind) { return state.layouts[state.selected[kind]].label; }
  function sourceSummary() {
    if (!state.sourceActive) return 'Sin fuente (entrada directa)';
    const m = state.sourceMeta || {};
    if (state.sourceType === 'camera') return 'Cámara en vivo · ' + (m.width || video.videoWidth || '?') + '×' + (m.height || video.videoHeight || '?');
    const dur = (typeof m.duration === 'number' && isFinite(m.duration)) ? ' · ' + fmtNum(m.duration) + ' s' : '';
    const size = m.size ? ' · ' + fmtNum(m.size / 1048576) + ' MB' : '';
    return 'Video «' + state.sourceName + '» · ' + (m.width || '?') + '×' + (m.height || '?') + dur + size;
  }
  function currentMethod() {
    if (state.mode === 'lapiz') {
      return state.selected.lapizSub === 'aire'
        ? 'Mano en el aire · CNN Trazo 36 clases · trazo invisible'
        : 'Papel · OCR Tesseract.js LSTM (' + state.selected.ocrLang + ')';
    }
    if (state.mode === 'fisico') {
      const snd = state.selected.fisSound;
      const cal = state.blind.fisico && state.blind.fisico.layout === state.selected.fisLayout ? '3 poses' : 'sin calibrar';
      return 'Físico ' + layoutLabel('fisLayout') + ' a ciegas · ' + cal + ' + pulsación de yema' +
        (snd === 'off' ? '' : (snd === 'mic' ? ' · clics de micrófono' : ' · clics del audio'));
    }
    const cal = state.blind.pantalla && state.blind.pantalla.layout === state.selected.panLayout ? '4 esquinas' : 'sin calibrar';
    return 'Pantalla ' + layoutLabel('panLayout') + ' a ciegas · ' + cal + ' + toque';
  }
  function charsMethodSummary() {
    const kinds = {};
    for (const c of state.chars) {
      if (c.kind === 'letra') kinds['CNN Trazo (aire)'] = (kinds['CNN Trazo (aire)'] || 0) + 1;
      else if (c.kind === 'ocr') kinds['OCR Tesseract'] = (kinds['OCR Tesseract'] || 0) + 1;
      else if (c.kind === 'tecla') { const k = 'Teclas (' + (c.method || 'teclado') + ')'; kinds[k] = (kinds[k] || 0) + 1; }
      else if (c.kind === 'espacio') kinds['Espacios'] = (kinds['Espacios'] || 0) + 1;
      else if (c.kind === 'especial') kinds['Saltos / especiales'] = (kinds['Saltos / especiales'] || 0) + 1;
    }
    return Object.keys(kinds).map((k) => k + ' ×' + kinds[k]).join(' · ');
  }
  function currentLayoutFact() {
    if (state.mode === 'lapiz') return state.selected.lapizSub === 'aire' ? 'Trazo libre · 36 clases (0-9, A-Z)' : 'Papel · OCR sin layout';
    if (state.mode === 'fisico') {
      const f = state.blind.fisico;
      return 'Físico ' + layoutLabel('fisLayout') + (f && f.layout === state.selected.fisLayout ? ' · calibración de 3 poses' : ' · sin calibrar');
    }
    const p = state.blind.pantalla;
    return 'Pantalla QWERTY ' + layoutLabel('panLayout') + (p && p.layout === state.selected.panLayout ? ' · calibración de 4 esquinas' : ' · sin calibrar');
  }
  function currentMotorFact() {
    if (state.mode === 'lapiz') return state.selected.lapizSub === 'aire' ? 'MediaPipe Hands (2 manos, 21 puntos) + CNN Trazo propia en JS' : 'Tesseract.js 7 (WASM SIMD LSTM) + spa/eng locales';
    if (state.mode === 'fisico') return 'MediaPipe Hands + ajuste afín de 3 poses + detector de pulsaciones por yema';
    return 'MediaPipe Hands + homografía de 4 esquinas + detector de toques';
  }
  function engineStateText() {
    const hs = handState === 'ready' ? 'listo' : handState === 'loading' ? 'cargando…' : handState === 'error' ? 'no disponible' : 'sin usar';
    const ms = trazoState === 'ready' ? 'listo' : trazoState === 'loading' ? 'cargando…' : trazoState === 'error' ? 'error' : 'perezoso';
    const ts = tessState === 'ready' ? 'listo' : tessState === 'loading' ? 'cargando…' : tessState === 'error' ? 'error' : 'perezoso';
    return 'MediaPipe: ' + hs + ' · CNN Trazo: ' + ms + ' · Tesseract: ' + ts + ' · 100 % local';
  }
  function updateEngineState() { setText($('engine-state'), engineStateText()); }
  function setTextSafe(id, text) { setText($(id), text); }

  /* ---------- añadir / quitar caracteres y eventos ---------- */
  function addEvent(kind, title, detail) {
    if (!state.sessionActive) { state.sessionActive = true; state.sessionStart = Date.now(); }
    const ev = { t: Math.max(0, Date.now() - state.sessionStart), kind: kind || 'info', title: title || '', detail: detail || '', mode: state.mode };
    state.events.push(ev);
    if (state.events.length > 600) state.events.shift();
    renderTimeline(); renderStats();
  }
  function addChar(ch, rec) {
    ensureSession();
    const r = Object.assign({ i: state.chars.length, ch, t: Math.max(0, Date.now() - state.sessionStart), kind: 'tecla', conf: null, method: '', alts: [], reason: '' }, rec || {});
    state.message += ch;
    state.chars.push(r);
    if (r.kind === 'letra') state.stats.airLetters++;
    if (r.kind === 'tecla' || r.kind === 'espacio') state.stats.keys++;
    refresh();
  }
  function deleteLastChar() {
    if (!state.message.length) return null;
    const arr = Array.from(state.message);
    const removed = arr.pop();
    state.message = arr.join('');
    state.chars.pop();
    if (state.lastAir && state.lastAir.index >= state.chars.length) state.lastAir = null;
    return removed == null ? null : removed;
  }
  function clearAll() {
    if (!state.chars.length && !state.message) { toast('No hay mensaje que borrar'); return; }
    state.message = ''; state.chars = []; state.lastAir = null; state.lastWhy = 'Mensaje borrado por el usuario; se conservan la fuente, los ajustes y la línea de tiempo.';
    state.stats.airLetters = 0; state.stats.keys = 0; state.stats.ocrRuns = 0; state.stats.pressedKeys = 0; state.lastOcr = null;
    resetAirState(); resetPanState();
    addEvent('borrar', 'Mensaje borrado', 'se conservan la fuente, los ajustes y los contadores de audio');
    refresh();
  }

  /* ---------- render ---------- */
  function refresh() {
    renderMessage(); renderFacts(); renderAlts(); renderStats(); renderChars();
  }
  function renderMessage() {
    const el = $('message');
    if (!el) return;
    if (state.message) { el.textContent = state.message; el.classList.remove('empty'); }
    else { el.textContent = 'Aún no hay mensaje…'; el.classList.add('empty'); }
  }
  function renderAlts() {
    const el = $('air-alts');
    const la = state.lastAir;
    if (!el) return;
    if (!la || !state.chars.length || state.chars.length - 1 !== la.index || state.chars[la.index].ch !== la.char) { el.hidden = true; el.innerHTML = ''; return; }
    let html = '<span class="lbl">Última letra «' + esc(la.char) + '» (' + Math.round(la.p * 100) + ' %): ¿era otra?</span>';
    if (la.alts && la.alts.length) {
      la.alts.forEach((a) => {
        html += '<button type="button" class="alt-btn" data-alt="' + esc(a.char) + '" data-p="' + a.p + '">' + esc(a.char) + ' · ' + Math.round(a.p * 100) + ' %</button>';
      });
    } else html += '<span class="lbl">sin alternativas claras</span>';
    html += '<button type="button" class="alt-btn" data-alt="" data-del="1">Borrar letra</button>';
    el.innerHTML = html; el.hidden = false;
  }
  function renderFacts() {
    if (!state.sessionActive && !state.chars.length) {
      const cs0 = { avg: null, min: null, n: 0 };
      $('fact-conf').innerHTML = '<span class="badge none">—</span>';
    }
    const cs = confStats();
    if (cs.avg === null) $('fact-conf').innerHTML = '<span class="badge none">sin datos</span>';
    else {
      const cls = cs.avg >= 0.85 ? 'ok' : cs.avg >= 0.65 ? 'mid' : 'low';
      $('fact-conf').innerHTML = '<span class="badge ' + cls + '">' + pct(cs.avg) + ' media</span><span class="sub">mínima ' + pct(cs.min) + ' · ' + cs.n + (cs.n === 1 ? ' carácter' : ' caracteres') + '</span>';
    }
    const metres = charsMethodSummary();
    $('fact-metodo').innerHTML = esc(currentMethod()) + (metres ? '<span class="sub">Letras en el mensaje: ' + esc(metres) + '</span>' : '');
    $('fact-fuente').textContent = sourceSummary();
    const lang = detectLanguage(state.message);
    $('fact-idioma').innerHTML = esc(lang.label) + '<span class="sub">' + esc(lang.why) + ' · estimación local</span>';
    $('fact-layout').textContent = currentLayoutFact();
    $('fact-motor').textContent = currentMotorFact();
    $('fact-why').textContent = state.lastWhy || 'Todavía no hay inferencias. Activa la cámara o sube un video; Trazo solo necesita ver tus manos, no el teclado ni la pantalla.';
  }
  function renderStats() {
    const nChars = charCount();
    setText($('st-chars'), String(nChars));
    setText($('st-words'), String(wordCount()));
    const w = wpm(); setText($('st-wpm'), w === null ? '—' : String(w));
    setText($('st-elapsed'), fmtTime(elapsed()));
    const cs = confStats();
    setText($('st-conf'), cs.avg === null ? '—' : pct(cs.avg));
    setText($('st-confmin'), cs.min === null ? '—' : pct(cs.min));
    setText($('st-letters'), String(state.stats.airLetters));
    setText($('st-keys'), String(state.stats.keys));
    setText($('st-clicks'), state.stats.taps + (state.stats.clicks ? ' · ' + state.stats.clicksUsed + '♪' : ''));
    setText($('st-hand'), hand.hands.length ? hand.hands.length + ' · ' +
      (state.stats.detectFrames > 0 ? Math.round(state.stats.handFrames / state.stats.detectFrames * 100) : 0) + ' %' : '—');
    const fit = activeFit(state.mode);
    setText($('st-calerr'), fit ? (fit.residual ? fmtNum(fit.residual, 1) + ' px' : '4 esq.') : '—');
    setText($('st-fps'), state.sourceActive ? String(Math.round(state.fps || 0)) : '—');
    setText($('st-events'), String(state.events.length));
  }
  function visChar(ch) {
    if (ch === ' ') return '␣';
    if (ch === '\n') return '↵';
    if (ch === '\t') return '⇥';
    const code = ch.codePointAt(0);
    return (code < 32 || code === 127) ? '·' : ch;
  }
  function renderChars() {
    const body = $('chars-body');
    if (!body) return;
    if (!state.chars.length) { body.innerHTML = '<tr><td class="emptycell" colspan="5">Sin caracteres todavía.</td></tr>'; return; }
    const list = state.chars.slice(-80).reverse();
    let html = '';
    for (const c of list) {
      const cls = typeof c.conf !== 'number' ? '' : c.conf >= 0.85 ? 'ok' : c.conf >= 0.65 ? 'mid' : 'low';
      const conf = typeof c.conf === 'number' ? '<span class="badge ' + cls + '">' + pct(c.conf) + '</span>' : '—';
      const alts = c.alts && c.alts.length ? 'Alt: ' + altText(c.alts) : (c.kind === 'letra' ? 'Alt: sin alternativas claras' : '');
      let meta = alts;
      if (c.original) meta = (meta ? meta + ' · ' : '') + 'Original: «' + c.original.char + '» (' + pct(c.original.p) + ')';
      if (c.kind === 'letra' && c.strokes) meta += (meta ? ' · ' : '') + c.strokes + (c.strokes === 1 ? ' trazo' : ' trazos') + ' · ' + c.points + ' pts';
      if (c.kind === 'tecla' && c.source) meta += (meta ? ' · ' : '') + (c.source === 'mano' ? 'yema/mano' : c.source === 'toque' ? 'toque' : 'puntero');
      html += '<tr><td class="idx">' + (c.i + 1) + '</td><td class="ch">' + esc(visChar(c.ch)) + '</td><td class="conf">' + conf + '</td><td class="meth">' + esc(c.method || '—') + '</td><td class="alt">' + esc(meta || '—') + '<span class="why-cell">' + esc(c.reason || '') + '</span></td></tr>';
    }
    body.innerHTML = html;
  }
  function renderTimeline() {
    const ol = $('timeline');
    if (!ol) return;
    if (!state.events.length) { ol.innerHTML = '<li class="empty">Sin eventos todavía.</li>'; return; }
    const list = state.events.slice(-160);
    let html = '';
    for (const e of list) {
      const k = String(e.kind || 'info').replace(/[^a-z]/g, '');
      html += '<li class="k-' + k + '"><time>' + fmtTime(e.t) + '</time><div><b>' + esc(e.title) + '</b>' + (e.detail ? '<span>' + esc(e.detail) + '</span>' : '') + '</div></li>';
    }
    ol.innerHTML = html;
    ol.scrollTop = ol.scrollHeight;
  }

  /* ---------- corrección manual de la última letra del aire ---------- */
  function applyAirCorrection(alt) {
    const la = state.lastAir;
    if (!la || state.chars.length - 1 !== la.index) return;
    const rec = state.chars[state.chars.length - 1];
    if (rec.ch !== la.char) return;
    const arr = Array.from(state.message);
    if (!arr.length) return;
    if (alt === '') {
      deleteLastChar();
      state.lastWhy = 'Letra «' + la.char + '» borrada por el usuario desde las alternativas.';
      addEvent('correccion', 'Letra «' + la.char + '» descartada', 'corrección manual tras la inferencia CNN');
      refresh(); return;
    }
    arr[arr.length - 1] = alt;
    state.message = arr.join('');
    const old = rec.ch;
    rec.original = { char: old, p: la.p };
    rec.ch = alt; rec.conf = 0.99; rec.method = (rec.method || 'CNN Trazo (aire)') + ' + corrección';
    rec.reason = (rec.reason ? rec.reason + ' ' : '') + 'Corregido a mano de «' + old + '» a «' + alt + '».';
    state.stats.corrections++;
    state.lastAir = null;
    state.lastWhy = 'Corrección manual: «' + old + '» → «' + alt + '». Se conserva el original en el detalle del carácter y se registra en la línea de tiempo.';
    addEvent('correccion', 'Letra corregida: «' + old + '» → «' + alt + '»', 'antes CNN ' + pct(la.p) + ' · ahora confianza manual 99 %');
    refresh();
  }

  /* ---------- informe y exportaciones ---------- */
  function buildReport() {
    const cs = confStats(), lang = detectLanguage(state.message);
    return {
      app: 'Trazo', version: '1.0', site: 'utils.antarquia.cl', generatedAt: new Date().toISOString(),
      mode: state.mode, modeLabel: modeName(state.mode),
      submodo: state.mode === 'lapiz' ? state.selected.lapizSub : null,
      source: { type: state.sourceType, name: state.sourceName, active: state.sourceActive, summary: sourceSummary(), meta: state.sourceMeta },
      config: {
        mirror: state.mirror, layout: state.mode === 'fisico' ? layoutLabel('fisLayout') : state.mode === 'pantalla' ? layoutLabel('panLayout') : null,
        airGesture: state.selected.lapizGesto, airPauseMs: AIR_PAUSE, airTraceVisible: state.selected.airTrace,
        physicalSound: state.selected.fisSound, physicalSensitivity: state.selected.fisSens,
        panSensitivity: state.selected.panSens, ocrLang: state.selected.ocrLang,
        calibration: {
          fisico: state.blind.fisico ? { layout: state.blind.fisico.layout, residualPx: state.blind.fisico.residual, points: state.blind.fisico.n } : null,
          pantalla: state.blind.pantalla ? { layout: state.blind.pantalla.layout, corners: state.blind.pantalla.corners } : null
        }
      },
      message: state.message,
      confidence: { average: cs.avg, minimum: cs.min, samples: cs.n },
      language: lang, method: currentMethod(), layout: currentLayoutFact(), engine: currentMotorFact(),
      lastReason: state.lastWhy,
      stats: Object.assign({}, state.stats, { characters: charCount(), words: wordCount(), elapsedMs: elapsed(), wpm: wpm(), fps: Math.round(state.fps || 0), events: state.events.length, mouseWords: undefined }),
      characters: state.chars.map((c) => Object.assign({}, c)),
      events: state.events.map((e) => Object.assign({}, e)),
      notes: ['Inferencias locales con su confianza; no son certeza. La estimación de idioma es heurística.', 'El OCR añade el texto tal cual; no corrige automáticamente.']
    };
  }
  function reportMarkdown() {
    const r = buildReport(), cs = r.confidence;
    const lines = [];
    lines.push('# Trazo — ' + r.modeLabel + (r.submodo ? ' · ' + r.submodo : ''));
    lines.push('');
    lines.push('- **Generado:** ' + fmtDateTime(new Date()) + ' (' + r.site + ')');
    lines.push('- **Fuente:** ' + r.source.summary);
    lines.push('- **Método:** ' + r.method);
    lines.push('- **Layout:** ' + r.layout);
    lines.push('- **Motor:** ' + r.engine);
    lines.push('- **Idioma estimado:** ' + r.language.label + ' — ' + r.language.why);
    lines.push('- **Confianza:** ' + (cs.average === null ? 'sin datos' : 'media ' + pct(cs.average) + ' · mínima ' + pct(cs.minimum) + ' · ' + cs.samples + ' caracteres'));
    lines.push('- **Estadísticas:** ' + r.stats.characters + ' caracteres · ' + r.stats.words + ' palabras · ' + fmtTime(r.stats.elapsedMs) + ' · WPM ' + (r.stats.wpm === null ? '—' : r.stats.wpm) + ' · clics ' + r.stats.clicksUsed + '/' + r.stats.clicks + ' · mano ' + (r.stats.detectFrames ? Math.round(r.stats.handFrames / r.stats.detectFrames * 100) + ' %' : '—'));
    lines.push('');
    lines.push('## Mensaje');
    lines.push('');
    lines.push('```text');
    lines.push(r.message || '(vacío)');
    lines.push('```');
    lines.push('');
    lines.push('## Por qué');
    lines.push('');
    lines.push(r.lastReason || '(sin inferencias)');
    lines.push('');
    lines.push('## Detalle por carácter');
    lines.push('');
    lines.push('| # | Car. | Conf. | Método | Alternativas / motivo |');
    lines.push('|---:|---:|---:|---|---|');
    for (const c of r.characters.slice(-120)) {
      const alts = c.alts && c.alts.length ? altText(c.alts) + ' · ' : '';
      const orig = c.original ? 'Original «' + c.original.char + '» (' + pct(c.original.p) + ') · ' : '';
      lines.push('| ' + (c.i + 1) + ' | `' + visChar(c.ch) + '` | ' + (typeof c.conf === 'number' ? pct(c.conf) : '—') + ' | ' + (c.method || '—') + ' | ' + (orig + alts + (c.reason || '')).replace(/\|/g, '\\|').replace(/\n/g, ' ') + ' |');
    }
    lines.push('');
    lines.push('## Línea de tiempo');
    lines.push('');
    for (const e of r.events) lines.push('- `' + fmtTime(e.t) + '` **' + e.title + '**' + (e.detail ? ' — ' + e.detail : ''));
    lines.push('');
    lines.push('> ' + r.notes.join(' '));
    lines.push('');
    return lines.join('\n');
  }
  function exportTxt() { download('trazo-' + fileStamp() + '.txt', state.message + (state.message ? '\n' : ''), 'text/plain;charset=utf-8'); toast(state.message ? 'TXT descargado' : 'TXT vacío descargado'); }
  function exportMd() { download('trazo-' + fileStamp() + '.md', reportMarkdown(), 'text/markdown;charset=utf-8'); toast('Markdown descargado'); }
  function exportJson() { download('trazo-' + fileStamp() + '.json', JSON.stringify(buildReport(), null, 2), 'application/json;charset=utf-8'); toast('JSON descargado'); }

  /* ============================================================
     PARTE 2 · motores locales: CNN Trazo, rasterizado de trazos,
     modo lápiz en el aire (puntero + mano) y OCR de papel
     ============================================================ */

  let handState = 'idle', trazoState = 'idle', tessState = 'idle';
  const VENDOR = new URL('../assets/vendor/trazo/', location.href).href;

  function loadScriptOnce(id, src) {
    return new Promise((res, rej) => {
      const ex = document.querySelector('script[data-trazo-lib="' + id + '"]');
      if (ex) {
        if (ex.dataset.loaded === '1') return res();
        ex.addEventListener('load', () => res());
        ex.addEventListener('error', () => rej(new Error('no se pudo cargar ' + src)));
        return;
      }
      const s = document.createElement('script');
      s.src = src; s.dataset.trazoLib = id;
      s.onload = () => { s.dataset.loaded = '1'; res(); };
      s.onerror = () => rej(new Error('no se pudo cargar ' + src));
      document.head.appendChild(s);
    });
  }
  function b64ToF32(b64) {
    const bin = atob(b64), len = bin.length, u8 = new Uint8Array(len);
    for (let i = 0; i < len; i++) u8[i] = bin.charCodeAt(i);
    const dv = new DataView(u8.buffer), out = new Float32Array(len / 4);
    for (let i = 0; i < out.length; i++) out[i] = dv.getFloat32(i * 4, true);
    return out;
  }

  /* ---------- CNN propia Trazo (36 clases: 0-9, A-Z) ---------- */
  const cnn = { model: null, loading: null };
  function ensureCNN() {
    if (trazoState === 'ready' && cnn.model) return Promise.resolve(cnn.model);
    if (cnn.loading) return cnn.loading;
    trazoState = 'loading'; updateEngineState();
    cnn.loading = (async () => {
      await loadScriptOnce('trazo-model', VENDOR + 'trazo-model.js');
      const M = window.TRAZO_MODEL;
      if (!M || !M.layers || !M.data) throw new Error('modelo CNN ausente');
      const f32 = b64ToF32(M.data);
      const layers = M.layers.map((l) => Object.assign({}, l, {
        w: f32.subarray(l.wOffset, l.wOffset + l.wLen),
        b: f32.subarray(l.bOffset, l.bOffset + l.bLen)
      }));
      cnn.model = { chars: M.chars, size: M.size, fit: M.fit, metrics: M.metrics, layers };
      trazoState = 'ready'; updateEngineState();
      return cnn.model;
    })().catch((err) => {
      trazoState = 'error'; cnn.loading = null; updateEngineState();
      addEvent('error', 'CNN Trazo no cargó', describeError(err));
      throw err;
    });
    return cnn.loading;
  }

  function forwardCNN(model, input) {
    let C = 1, H = model.size, W = model.size, x = input;
    for (const L of model.layers) {
      if (L.type === 'conv') {
        const outC = L.outC, k = L.k || 3, pad = L.pad == null ? 1 : L.pad;
        const oH = H, oW = W, tmp = new Float32Array(outC * oH * oW);
        const w = L.w, b = L.b;
        for (let oc = 0; oc < outC; oc++) {
          const wBase = oc * C * k * k, bv = b[oc], tBase = oc * oH * oW;
          for (let y = 0; y < oH; y++) {
            for (let xx = 0; xx < oW; xx++) {
              let sum = bv;
              for (let ic = 0; ic < C; ic++) {
                const xBase = ic * H * W, wk = wBase + ic * k * k;
                for (let ky = 0; ky < k; ky++) {
                  const iy = y + ky - pad;
                  if (iy < 0 || iy >= H) continue;
                  for (let kx = 0; kx < k; kx++) {
                    const ix = xx + kx - pad;
                    if (ix < 0 || ix >= W) continue;
                    sum += x[xBase + iy * W + ix] * w[wk + ky * k + kx];
                  }
                }
              }
              tmp[tBase + y * oW + xx] = sum > 0 ? sum : 0;
            }
          }
        }
        const pH = oH >> 1, pW = oW >> 1, out = new Float32Array(outC * pH * pW);
        for (let oc = 0; oc < outC; oc++) {
          const base = oc * oH * oW, ob = oc * pH * pW;
          for (let y = 0; y < pH; y++) {
            for (let xx = 0; xx < pW; xx++) {
              const i = base + (2 * y) * oW + 2 * xx;
              let m = tmp[i];
              const v1 = tmp[i + 1], v2 = tmp[i + oW], v3 = tmp[i + oW + 1];
              if (v1 > m) m = v1; if (v2 > m) m = v2; if (v3 > m) m = v3;
              out[ob + y * pW + xx] = m;
            }
          }
        }
        x = out; C = outC; H = pH; W = pW;
      } else {
        const inF = L.inF, outF = L.outF, out = new Float32Array(outF);
        for (let o = 0; o < outF; o++) {
          let s = L.b[o];
          const wb = o * inF;
          for (let i = 0; i < inF; i++) s += x[i] * L.w[wb + i];
          if (L.act === 'relu' && s < 0) s = 0;
          out[o] = s;
        }
        x = out; C = 1; H = 1; W = 1;
      }
    }
    let mx = -Infinity;
    for (let i = 0; i < x.length; i++) if (x[i] > mx) mx = x[i];
    let sum = 0; const probs = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) { const e = Math.exp(x[i] - mx); probs[i] = e; sum += e; }
    for (let i = 0; i < x.length; i++) probs[i] /= sum;
    return probs;
  }
  function classifyGlyph(input, model) {
    const probs = forwardCNN(model, input);
    const order = Array.from(probs).map((p, i) => ({ char: model.chars[i], p })).sort((a, b) => b.p - a.p);
    const top = order[0];
    const alts = order.slice(1, 5).filter((a) => a.p >= Math.max(0.012, top.p * 0.06)).slice(0, 3);
    return { char: top.char, p: top.p, alts, probs };
  }

  /* ---------- rasterizado de trazos a 32×32 (como en el entrenamiento) ---------- */
  const GLYPH_S = 160;
  const glyphCanvas = document.createElement('canvas'); glyphCanvas.width = glyphCanvas.height = GLYPH_S;
  const glyphCtx = glyphCanvas.getContext('2d', { willReadFrequently: true });
  const smallCanvas = document.createElement('canvas'); smallCanvas.width = smallCanvas.height = 32;
  const smallCtx = smallCanvas.getContext('2d', { willReadFrequently: true });

  function rasterizeStrokes(strokes) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, n = 0;
    for (const s of strokes) for (const p of s.pts) {
      if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y; n++;
    }
    if (n < 2) return null;
    const w = maxX - minX, h = maxY - minY, span = Math.max(w, h);
    if (span < 7) return null;
    const fitPx = GLYPH_S * 24 / 32;
    const scale = fitPx / span;
    const ox = (GLYPH_S - w * scale) / 2 - minX * scale;
    const oy = (GLYPH_S - h * scale) / 2 - minY * scale;
    const g = glyphCtx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000'; g.fillRect(0, 0, GLYPH_S, GLYPH_S);
    g.strokeStyle = '#fff'; g.fillStyle = '#fff';
    g.lineWidth = Math.max(4.2, fitPx * 0.085);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const s of strokes) {
      const pts = s.pts; if (!pts.length) continue;
      if (pts.length === 1) {
        g.beginPath(); g.arc(ox + pts[0].x * scale, oy + pts[0].y * scale, g.lineWidth / 2, 0, TAU); g.fill();
        continue;
      }
      g.beginPath();
      g.moveTo(ox + pts[0].x * scale, oy + pts[0].y * scale);
      for (let i = 1; i < pts.length; i++) g.lineTo(ox + pts[i].x * scale, oy + pts[i].y * scale);
      g.stroke();
    }
    const sd = smallCtx;
    sd.setTransform(1, 0, 0, 1, 0, 0);
    sd.fillStyle = '#000'; sd.fillRect(0, 0, 32, 32);
    sd.imageSmoothingEnabled = true; sd.imageSmoothingQuality = 'high';
    sd.drawImage(glyphCanvas, 0, 0, 32, 32);
    const data = sd.getImageData(0, 0, 32, 32).data;
    const f = new Float32Array(32 * 32);
    let mx = 0;
    for (let i = 0; i < 1024; i++) { const v = data[i * 4] / 255; f[i] = v; if (v > mx) mx = v; }
    if (mx < 0.06) return null;
    for (let i = 0; i < 1024; i++) f[i] = f[i] / mx;
    return f;
  }

  /* ---------- estado del lápiz en el aire ---------- */
  const air = {
    strokes: [], pauseTimer: 0, epoch: 0, queue: Promise.resolve(), processing: 0,
    ptrDown: false, handDown: false, ptrStroke: null, handStroke: null
  };
  function resetAirState() {
    clearTimeout(air.pauseTimer); air.pauseTimer = 0;
    air.epoch++;
    air.strokes = [];
    air.ptrDown = false; air.handDown = false; air.ptrStroke = null; air.handStroke = null;
    setText($('lapiz-live'), 'Sin trazos todavía.');
    state.lastAir = null;
    renderAlts();
  }
  function scheduleAirPause() {
    clearTimeout(air.pauseTimer);
    if (!air.strokes.length) return;
    air.pauseTimer = setTimeout(() => finishAirGlyph(true), AIR_PAUSE);
  }
  function airQueue(fn) {
    air.queue = air.queue.then(fn).catch((err) => {
      console.warn(err);
      addEvent('error', 'Trazo no reconocido', describeError(err));
      toast('No se pudo reconocer el trazo');
    });
    return air.queue;
  }
  function beginAirStroke(x, y, src) {
    clearTimeout(air.pauseTimer); air.pauseTimer = 0;
    const s = { src: src || 'puntero', pts: [{ x, y }] };
    air.strokes.push(s);
    return s;
  }
  function extendAirStroke(s, x, y) {
    if (!s || !s.pts.length) return;
    const last = s.pts[s.pts.length - 1];
    if (Math.hypot(x - last.x, y - last.y) >= 1.4) s.pts.push({ x, y });
  }
  function finishAirGlyph(auto) {
    clearTimeout(air.pauseTimer); air.pauseTimer = 0;
    const sourceStrokes = air.strokes;
    air.strokes = [];
    const strokes = sourceStrokes.filter((s) => s.pts.length);
    if (!strokes.length) return;
    let nPts = 0; for (const s of strokes) nPts += s.pts.length;
    const img = rasterizeStrokes(strokes);
    if (!img) {
      setText($('lapiz-live'), 'Trazo demasiado pequeño: no se reconoció. Dibuja la letra más grande.');
      return;
    }
    const epoch = air.epoch, nStrokes = strokes.length;
    air.processing++;
    setText($('lapiz-live'), 'Reconociendo glifo (' + nStrokes + (nStrokes === 1 ? ' trazo' : ' trazos') + '…');
    airQueue(async () => {
      if (epoch !== air.epoch) return;
      try {
        const model = await ensureCNN();
        const res = classifyGlyph(img, model);
        if (!res) return;
        const altTxt = altText(res.alts);
        const rec = {
          kind: 'letra', conf: res.p, alts: res.alts, method: 'CNN Trazo (aire)',
          strokes: nStrokes, points: nPts,
          reason: 'Red propia 36 clases sobre el glifo rasterizado (32×32, ajuste 24 px). ' +
            (auto ? 'Cierre automático tras ' + AIR_PAUSE + ' ms sin dibujar. ' : 'Cierre manual. ') +
            'Alternativas: ' + altTxt + '.'
        };
        const idx = state.chars.length;
        addChar(res.char, rec);
        state.lastAir = { index: idx, char: res.char, p: res.p, alts: res.alts };
        state.lastWhy = 'Glifo del aire (' + nStrokes + (nStrokes === 1 ? ' trazo' : ' trazos') + ', ' + nPts +
          ' puntos) → «' + res.char + '» con confianza ' + pct(res.p) + '. Alternativas: ' + altTxt + '. ' +
          (auto ? 'Cierre automático tras ' + AIR_PAUSE + ' ms sin dibujar.' : 'Reconocimiento manual.') +
          ' Es una inferencia de la CNN: si no es esa letra, elige otra en las alternativas.';
        addEvent('letra', 'Letra «' + res.char + '» (' + pct(res.p) + ')',
          nStrokes + (nStrokes === 1 ? ' trazo' : ' trazos') + ' · ' + nPts + ' pts · ' +
          (auto ? 'cierre por pausa' : 'cierre manual') + ' · alternativas: ' +
          (res.alts.length ? res.alts.map((a) => a.char + ' ' + pct(a.p)).join(', ') : 'ninguna'));
        setText($('lapiz-live'), 'Último glifo: «' + res.char + '» · ' + pct(res.p) + ' · ' + nStrokes +
          (nStrokes === 1 ? ' trazo' : ' trazos') + '. Sigue dibujando o espera la pausa.');
        renderAlts(); renderFacts();
      } finally { air.processing--; }
    });
  }
  function airAddSpace() {
    if (air.strokes.length) finishAirGlyph(false);
    airQueue(() => {
      addChar(' ', { kind: 'especial', method: 'Espacio (aire)', conf: null, reason: 'Separador insertado con el botón Espacio del modo aire.' });
      addEvent('espacio', 'Espacio añadido', 'separador manual en modo lápiz/aire');
    });
  }

  /* ---------- OCR de papel con Tesseract.js local ---------- */
  const tess = { worker: null, lang: '', loading: null, busy: false };
  async function ensureOcrWorker() {
    const want = state.selected.ocrLang;
    if (tess.worker && tess.lang === want) { tessState = 'ready'; updateEngineState(); return tess.worker; }
    if (tess.worker) {
      try { await tess.worker.terminate(); } catch (e) { /* ya cerrado */ }
      tess.worker = null; tess.lang = '';
    }
    tessState = 'loading'; updateEngineState();
    setText($('ocr-status'), 'Cargando OCR (' + want + ')…');
    $('ocr-progress').style.width = '1%';
    try {
      await loadScriptOnce('tesseract', VENDOR + 'tesseract/tesseract.min.js');
      if (!window.Tesseract) throw new Error('Tesseract.js no disponible');
      const B = VENDOR + 'tesseract/';
      const worker = await Tesseract.createWorker(want.split('+'), 1, {
        workerPath: B + 'worker.min.js',
        corePath: B + 'core/tesseract-core-simd-lstm.wasm.js',
        langPath: B + 'lang',
        logger: (m) => {
          if (m.status) setText($('ocr-status'), 'OCR: ' + m.status + (typeof m.progress === 'number' ? ' · ' + Math.round(m.progress * 100) + ' %' : ''));
          if (typeof m.progress === 'number') $('ocr-progress').style.width = Math.round(clamp(m.progress, 0, 1) * 100) + '%';
        },
        errorHandler: (e) => { addEvent('error', 'OCR error', String((e && e.message) || e)); }
      });
      tess.worker = worker; tess.lang = want; tessState = 'ready'; updateEngineState();
      setText($('ocr-status'), 'OCR listo (' + want + ').');
      return worker;
    } catch (err) {
      tessState = 'error'; updateEngineState();
      setText($('ocr-status'), 'OCR no disponible: ' + describeError(err));
      addEvent('error', 'Tesseract no cargó', describeError(err));
      throw err;
    }
  }
  function ocrLangLabel(lang) {
    return lang === 'spa' ? 'español' : lang === 'eng' ? 'inglés' : 'español + inglés';
  }
  function appendOcrText(raw, conf, label, ms, lang) {
    ensureSession();
    let added = 0;
    for (const ch of Array.from(raw)) {
      const base = {
        i: state.chars.length, t: Math.max(0, Date.now() - state.sessionStart),
        method: 'OCR Tesseract (' + lang + ')', source: 'ocr'
      };
      let rec;
      if (ch === '\n') rec = Object.assign(base, { kind: 'especial', ch: '\n', conf: null, alts: [], reason: 'Salto de línea detectado por el OCR sobre ' + label + '.' });
      else if (ch === ' ') rec = Object.assign(base, { kind: 'espacio', ch: ' ', conf: null, alts: [], reason: 'Espacio separado por el OCR.' });
      else rec = Object.assign(base, { kind: 'ocr', ch, conf, alts: [], reason: 'OCR global ' + pct(conf) + ' sobre «' + label + '» (' + ms + ' ms, ' + ocrLangLabel(lang) + '); sin corrección automática.' });
      state.message += ch;
      state.chars.push(rec);
      added++;
    }
    return added;
  }
  async function runOcr(canvas, label) {
    if (tess.busy) { toast('El OCR ya está trabajando'); return; }
    tess.busy = true;
    const t0 = performance.now();
    try {
      const worker = await ensureOcrWorker();
      state.stats.ocrRuns++;
      setText($('ocr-status'), 'OCR leyendo ' + label + '…');
      const { data } = await worker.recognize(canvas);
      const ms = Math.round(performance.now() - t0);
      const raw = (data.text || '').replace(/\r/g, '').trim();
      const conf = typeof data.confidence === 'number' && isFinite(data.confidence) ? data.confidence / 100 : null;
      state.lastOcr = { text: raw, conf, ms, lang: tess.lang, source: label };
      if (!raw) {
        setText($('ocr-status'), 'OCR sin texto reconocible (' + ms + ' ms).');
        state.lastWhy = 'OCR local (' + ocrLangLabel(tess.lang) + ') sobre ' + label + ' en ' + ms + ' ms: no se reconoció texto con confianza suficiente.';
        addEvent('aviso', 'OCR sin texto', label + ' · ' + ms + ' ms · confianza ' + pct(conf));
        refresh(); toast('No se reconoció texto');
        return;
      }
      const added = appendOcrText(raw, conf, label, ms, tess.lang);
      state.lastWhy = 'OCR local Tesseract.js (' + ocrLangLabel(tess.lang) + ') sobre ' + label + ': ' + added +
        ' caracteres añadidos tal cual, confianza global ' + pct(conf) + ' en ' + ms + ' ms. El OCR no corrige ni completa palabras.';
      setText($('ocr-status'), 'OCR: ' + added + ' car. · ' + pct(conf) + ' · ' + ms + ' ms · ' + label);
      addEvent('ocr', 'Texto OCR añadido (' + added + ' caracteres)',
        label + ' · ' + ocrLangLabel(tess.lang) + ' · confianza ' + pct(conf) + ' · ' + ms + ' ms');
      refresh();
    } catch (err) {
      setText($('ocr-status'), 'OCR falló: ' + describeError(err));
      addEvent('error', 'OCR falló', describeError(err));
      toast('El OCR falló');
    } finally {
      tess.busy = false;
      $('ocr-progress').style.width = '0%';
    }
  }
  function showOcrPreview(canvas) {
    const pv = $('ocr-preview');
    if (!pv) return;
    pv.width = canvas.width; pv.height = canvas.height;
    const g = pv.getContext('2d');
    g.drawImage(canvas, 0, 0);
    pv.hidden = false;
  }
  function makeOcrCanvas(w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  }
  function sampleSheetCanvas() {
    const c = makeOcrCanvas(900, 270), g = c.getContext('2d');
    g.fillStyle = '#f5f1e6'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(80,60,30,.08)';
    for (let i = 0; i < 240; i++) g.fillRect((i * 97) % 900, (i * 53) % 270, 2, 2);
    g.fillStyle = '#171310';
    g.font = 'bold 54px "DejaVu Sans", Arial, sans-serif';
    g.textBaseline = 'alphabetic';
    g.fillText('La libertad se escribe', 56, 108);
    g.fillText('con manos y palabras.', 56, 190);
    return c;
  }
  function sampleOcrSheet() {
    const c = sampleSheetCanvas();
    showOcrPreview(c);
    setText($('ocr-status'), 'Hoja de ejemplo preparada: «La libertad se escribe / con manos y palabras.».');
    return runOcr(c, 'hoja de ejemplo');
  }
  function captureVideoFrameForOcr() {
    if (!state.sourceActive || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      toast('Activa la cámara o sube un video para capturar un fotograma');
      return null;
    }
    const maxW = 1280, scale = Math.min(1, maxW / video.videoWidth);
    const c = makeOcrCanvas(Math.round(video.videoWidth * scale), Math.round(video.videoHeight * scale));
    const g = c.getContext('2d');
    if (state.mirror) { g.translate(c.width, 0); g.scale(-1, 1); }
    g.drawImage(video, 0, 0, c.width, c.height);
    return c;
  }
  async function ocrFromVideoFrame() {
    const c = captureVideoFrameForOcr();
    if (!c) return;
    showOcrPreview(c);
    await runOcr(c, 'fotograma de ' + (state.sourceType === 'camera' ? 'cámara' : 'video'));
  }
  async function ocrFromImageFile(file) {
    if (!file) return;
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('no se pudo abrir la imagen')); img.src = url; });
      let w = img.naturalWidth, h = img.naturalHeight;
      const maxDim = 1800;
      let scale = Math.min(1, maxDim / Math.max(w, h));
      if (w * scale < 650) scale = Math.min(2.2, 650 / w, maxDim / Math.max(w, h) * 1.5);
      const c = makeOcrCanvas(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      showOcrPreview(c);
      await runOcr(c, 'imagen «' + file.name + '»');
    } catch (err) {
      setText($('ocr-status'), 'No se pudo leer la imagen: ' + describeError(err));
      addEvent('error', 'Imagen OCR falló', describeError(err));
      toast('No se pudo abrir la imagen');
    }
  }

  /* ============================================================
     PARTE 3 · MediaPipe Hands, homografía y calibración,
     teclado físico (permanencia o clics de audio)
     ============================================================ */

  /* ---------- seguimiento de manos (MediaPipe local) ---------- */
  const hand = {
    landmarker: null, loading: null, lastDetect: 0,
    hands: [], landmarks: null, pts: null,
    tip: null, pinch: false, near: 1, indexExt: false, prevPinch: false, t: 0,
    warned: false, wasPresent: false
  };
  const HAND_LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

  function ensureHand() {
    if (handState === 'ready' && hand.landmarker) return Promise.resolve(hand.landmarker);
    if (hand.loading) return hand.loading;
    handState = 'loading'; updateEngineState();
    hand.loading = (async () => {
      const mp = await import(VENDOR + 'mediapipe/vision_bundle.js');
      const fileset = await mp.FilesetResolver.forVisionTasks(VENDOR + 'mediapipe/wasm');
      const landmarker = await mp.HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: VENDOR + 'mediapipe/hand_landmarker.task', delegate: 'CPU' },
        runningMode: 'VIDEO', numHands: 2,
        minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5
      });
      hand.landmarker = landmarker;
      handState = 'ready'; updateEngineState();
      return landmarker;
    })().catch((err) => {
      handState = 'error'; hand.loading = null; updateEngineState();
      addEvent('error', 'MediaPipe Hands no cargó', describeError(err));
      throw err;
    });
    return hand.loading;
  }
  function videoNormToStage(nx, ny) {
    let x = nx;
    if (state.mirror) x = 1 - x;
    const vw = video.videoWidth || 1280, vh = video.videoHeight || 720;
    const w = stageW || 640, h = stageH || 360;
    const va = vw / vh, sa = w / h;
    let dw, dh, ox, oy;
    if (va > sa) { dw = w; dh = w / va; ox = 0; oy = (h - dh) / 2; }
    else { dh = h; dw = h * va; ox = (w - dw) / 2; oy = 0; }
    return { x: ox + x * dw, y: oy + ny * dh };
  }
  function detectHand(now) {
    if (!state.sourceActive || handState !== 'ready' || !hand.landmarker) return;
    if (!modeUsesHands()) return;
    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
    if (state.sourceType === 'video' && video.paused) {
      if (air.handDown) { air.handDown = false; air.handStroke = null; scheduleAirPause(); }
      return;
    }
    if (now - hand.lastDetect < 45) return;
    hand.lastDetect = now;
    let res;
    try {
      let source = video;
      if (video.videoWidth > 640) {
        if (!hand.canvas) { hand.canvas = document.createElement('canvas'); hand.cctx = hand.canvas.getContext('2d'); }
        const sw = 640, sh = Math.max(1, Math.round(video.videoHeight * 640 / video.videoWidth));
        if (hand.canvas.width !== sw || hand.canvas.height !== sh) { hand.canvas.width = sw; hand.canvas.height = sh; }
        try { hand.cctx.drawImage(video, 0, 0, sw, sh); source = hand.canvas; } catch (e) { source = video; }
      }
      res = hand.landmarker.detectForVideo(source, now);
    }
    catch (err) {
      if (!hand.warned) { hand.warned = true; addEvent('error', 'MediaPipe falló', describeError(err)); }
      return;
    }
    state.stats.detectFrames++;
    processHandResult(res, now);
  }

  function meanX(pts) {
    let s = 0;
    for (const p of pts) s += p.x;
    return s / Math.max(1, pts.length);
  }
  function handCategory(res, i) {
    const arr = (res && (res.handednesses || res.handedness)) || [];
    const cat = arr[i] && (arr[i][0] || arr[i]);
    if (!cat) return '';
    const raw = String(cat.categoryName || cat.displayName || cat.label || cat.category || '').toLowerCase();
    return raw.indexOf('left') >= 0 ? 'left' : raw.indexOf('right') >= 0 ? 'right' : '';
  }
  function pickPrimaryHand(list) {
    if (!list.length) return null;
    const ext = list.filter((h) => h.indexExt);
    if (ext.length === 1) return ext[0];
    if (ext.length > 1) return ext.find((h) => h.role === 'right') || ext[0];
    return list.find((h) => h.role === 'right') || list[0];
  }
  function processHandResult(res, now) {
    const arr = (res && res.landmarks) || [];
    const list = [];
    for (let i = 0; i < arr.length; i++) {
      const lm = arr[i];
      if (!lm || lm.length < 21) continue;
      const pts = lm.map((p) => videoNormToStage(p.x, p.y));
      const scale = Math.max(18, Math.hypot(pts[0].x - pts[9].x, pts[0].y - pts[9].y));
      const wristIndex = Math.hypot(pts[0].x - pts[8].x, pts[0].y - pts[8].y);
      const wristMcp = Math.max(1, Math.hypot(pts[0].x - pts[5].x, pts[0].y - pts[5].y));
      const indexExt = wristIndex > 1.3 * wristMcp;
      const near = Math.hypot(pts[4].x - pts[8].x, pts[4].y - pts[8].y) / scale;
      const cat = handCategory(res, i);
      const h = {
        lm, pts, scale, near, indexExt, cat,
        pinch: false, prevPinch: false,
        tip: { x: pts[8].x, y: pts[8].y, z: lm[8].z || 0, t: now }
      };
      h.pinch = near < 0.5;
      list.push(h);
    }
    // Rol del usuario: al mirar de frente a la cámara, su mano derecha aparece a la izquierda.
    if (list.length >= 2) {
      const sorted = list.slice().sort((a, b) => meanX(a.pts) - meanX(b.pts));
      sorted[0].role = 'right'; sorted[0].roleWhy = 'mano a la izquierda de la imagen';
      for (let i = 1; i < sorted.length; i++) { sorted[i].role = 'left'; sorted[i].roleWhy = 'mano a la derecha de la imagen'; }
    } else if (list.length === 1) {
      const h = list[0];
      const byThumb = h.lm[4].x < h.lm[17].x ? 'right' : 'left';
      h.role = h.cat || byThumb;
      h.roleWhy = h.cat ? 'MediaPipe' : 'pulgar frente al meñique';
    }
    hand.hands = list;
    if (list.length) {
      state.stats.handFrames++;
      const primary = pickPrimaryHand(list);
      hand.landmarks = primary.lm; hand.pts = primary.pts; hand.tip = primary.tip;
      hand.pinch = primary.pinch; hand.near = primary.near; hand.indexExt = primary.indexExt;
      hand.t = now; hand.wasPresent = true;
    } else {
      hand.landmarks = null; hand.pts = null; hand.tip = null;
      hand.pinch = false; hand.indexExt = false; hand.wasPresent = false;
      if (air.handDown) { air.handDown = false; air.handStroke = null; scheduleAirPause(); }
    }
    handleHandResult(now);
    blindOnFrame(now);
    if (list.length) hand.prevPinch = hand.pinch;
  }
  function drawHandSkeleton(ctx, now) {
    if (!hand.hands || !hand.hands.length) return;
    for (const h of hand.hands) {
      const pts = h.pts;
      if (!pts || now - h.tip.t > 360) continue;
      ctx.save();
      ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(143,214,194,.55)';
      for (const [a, b] of HAND_LINKS) {
        ctx.beginPath(); ctx.moveTo(pts[a].x, pts[a].y); ctx.lineTo(pts[b].x, pts[b].y); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,200,0,.7)';
      for (const p of pts) { ctx.beginPath(); ctx.arc(p.x, p.y, 1.9, 0, TAU); ctx.fill(); }
      // Las cinco yemas: son lo único que Trazo necesita para teclear.
      for (const idx of [4, 8, 12, 16, 20]) {
        ctx.beginPath(); ctx.arc(pts[idx].x, pts[idx].y, 3, 0, TAU);
        ctx.fillStyle = idx === 8 ? '#ffc800' : 'rgba(255,200,0,.55)'; ctx.fill();
      }
      ctx.restore();
    }
  }

  /* ============================================================
     PARTE 3B · inferencia a ciegas
     Calibración sin ver el teclado/pantalla y detección de pulsaciones
     por el descenso de cada yema. Nada de esto lee la referencia.
     ============================================================ */

  const BLIND_KEY = 'trazo.blind.v2';
  const FINGER_TIPS = [4, 8, 12, 16, 20];
  const FINGER_NAMES = ['pulgar', 'índice', 'corazón', 'anular', 'meñique'];
  const Z_WEIGHT = 0.28;
  const CAL_STABLE_MS = 900;
  const blind = {
    cal: { kind: null, active: false, step: 0, stable: 0, lastT: 0, samples: [], lastSig: null, captures: [], corners: [] },
    tracks: new Map(),
    lastTap: null,
    flashTip: null,
    liveT: 0
  };

  function median(nums) {
    if (!nums.length) return 0;
    const a = nums.slice().sort((x, y) => x - y);
    const m = a.length >> 1;
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }
  function loadBlindStore() {
    let raw = null;
    try { raw = localStorage.getItem(BLIND_KEY); } catch (e) { raw = null; }
    if (!raw) return;
    try {
      const o = JSON.parse(raw) || {};
      if (o.fisico && Array.isArray(o.fisico.affine) && o.fisico.affine.length === 6) state.blind.fisico = o.fisico;
      if (o.pantalla && Array.isArray(o.pantalla.H) && o.pantalla.H.length === 9) state.blind.pantalla = o.pantalla;
    } catch (e) { /* almacenamiento corrupto: se ignora */ }
  }
  function saveBlindStore() {
    try { localStorage.setItem(BLIND_KEY, JSON.stringify({ fisico: state.blind.fisico, pantalla: state.blind.pantalla })); } catch (e) { /* modo privado */ }
  }
  function activeFit(kind) {
    const raw = kind === 'fisico' ? state.blind.fisico : kind === 'pantalla' ? state.blind.pantalla : null;
    if (!raw) return null;
    if (kind === 'fisico') {
      if (raw.layout !== state.selected.fisLayout || !Array.isArray(raw.affine)) return null;
    } else if (raw.layout !== state.selected.panLayout || !Array.isArray(raw.H)) return null;
    // La calibración se guarda en píxeles del escenario; si la ventana cambia de
    // tamaño, se reescala para que el teclado inferido siga en su sitio.
    if (!raw.sw || !raw.sh || !stageW || !stageH) return raw;
    const sx = stageW / raw.sw, sy = stageH / raw.sh;
    if (Math.abs(sx - 1) < 0.002 && Math.abs(sy - 1) < 0.002) return raw;
    if (kind === 'fisico') {
      const A = raw.affine;
      return Object.assign({}, raw, { affine: [A[0] / sx, A[1] / sy, A[2], A[3] / sx, A[4] / sy, A[5]] });
    }
    const H = raw.H;
    return Object.assign({}, raw, { H: [H[0] / sx, H[1] / sy, H[2], H[3] / sx, H[4] / sy, H[5], H[6] / sx, H[7] / sy, H[8]] });
  }
  function applyAffine(A, x, y) {
    return { u: A[0] * x + A[1] * y + A[2], v: A[3] * x + A[4] * y + A[5] };
  }
  function invertAffine(A) {
    const a = A[0], b = A[1], c = A[2], d = A[3], e = A[4], f = A[5];
    const det = a * e - b * d;
    if (Math.abs(det) < 1e-12) return null;
    return [e / det, -b / det, (b * f - c * e) / det, -d / det, a / det, (c * d - a * f) / det];
  }
  function affineResidual(A, pts) {
    const inv = invertAffine(A);
    if (!inv) return 999;
    let sum = 0;
    for (const p of pts) {
      const q = applyAffine(inv, p.u, p.v);
      sum += Math.hypot(q.u - p.x, q.v - p.y);
    }
    return sum / Math.max(1, pts.length);
  }
  function fitAffine(pts) {
    let Sxx = 0, Sxy = 0, Sx = 0, Syy = 0, Sy = 0, n = 0;
    let Sxu = 0, Syu = 0, Su = 0, Sxv = 0, Syv = 0, Sv = 0;
    for (const p of pts) {
      Sxx += p.x * p.x; Sxy += p.x * p.y; Sx += p.x;
      Syy += p.y * p.y; Sy += p.y; n++;
      Sxu += p.x * p.u; Syu += p.y * p.u; Su += p.u;
      Sxv += p.x * p.v; Syv += p.y * p.v; Sv += p.v;
    }
    if (n < 5) return null;
    const M = [[Sxx, Sxy, Sx], [Sxy, Syy, Sy], [Sx, Sy, n]];
    const au = solveLinear(M.map((r) => r.slice()), [Sxu, Syu, Su]);
    const av = solveLinear(M.map((r) => r.slice()), [Sxv, Syv, Sv]);
    if (!au || !av) return null;
    const A = [au[0], au[1], au[2], av[0], av[1], av[2]];
    return { A, residual: affineResidual(A, pts), n };
  }
  function keyByChar(layout, ch) {
    for (const row of layout.rows) for (const k of row) if (k.kind === 'char' && k.lower === ch) return k;
    return null;
  }
  function poseSpecs(layout) {
    const en = layout.id === 'en';
    return [
      { id: 'home', label: 'fila central', hint: en ? 'A S D F · J K L ;' : 'A S D F · J K L Ñ', left: ['a', 's', 'd', 'f'], right: en ? ['j', 'k', 'l', ';'] : ['j', 'k', 'l', 'ñ'] },
      { id: 'top', label: 'fila superior', hint: 'Q W E R · U I O P', left: ['q', 'w', 'e', 'r'], right: ['u', 'i', 'o', 'p'] },
      { id: 'bottom', label: 'fila inferior', hint: 'Z X C V · N M , .', left: ['z', 'x', 'c', 'v'], right: ['n', 'm', ',', '.'] }
    ];
  }
  function roleTips(role) { return role === 'left' ? [20, 16, 12, 8] : [8, 12, 16, 20]; }
  function keyCenter(k) { return { u: k.x + k.w / 2, v: k.row + 0.5 }; }
  function rectDistance(k, u, v) {
    const dx = Math.max(k.x - u, 0, u - (k.x + k.w));
    const dy = Math.max(k.row - v, 0, v - (k.row + 1));
    return Math.hypot(dx, dy);
  }
  function keyCandidates(layout, u, v, sigma) {
    const all = [];
    for (const row of layout.rows) {
      for (const k of row) {
        const d = rectDistance(k, u, v);
        const inside = d === 0;
        // Margen al borde: positivo dentro de la tecla, negativo fuera.
        const margin = inside
          ? Math.min(u - k.x, k.x + k.w - u, v - k.row, k.row + 1 - v)
          : -d;
        const s = Math.exp(-(d * d) / (2 * sigma * sigma));
        all.push({ key: k, d, s, inside, margin });
      }
    }
    // La tecla que contiene el punto manda; el resto se ordena por cercanía.
    all.sort((a, b) => (a.inside !== b.inside) ? (a.inside ? -1 : 1) : (a.inside ? b.margin - a.margin : (b.s - a.s) || (a.d - b.d)));
    return all.slice(0, 4);
  }
  function blindSig(now) {
    let sum = 0;
    for (const h of hand.hands) sum += h.scale;
    return Math.max(20, sum / Math.max(1, hand.hands.length));
  }
  function pressSignal(h, idx) {
    const p = h.pts[idx];
    const z = (h.lm[idx] && h.lm[idx].z) || 0;
    return p.y + z * (stageW || 640) * Z_WEIGHT;
  }
  function fingerName(i) { return FINGER_NAMES[i] || ('dedo ' + (i + 1)); }
  function resetBlindTracks() {
    blind.tracks.clear();
    blind.lastTap = null;
    blind.flashTip = null;
  }

  /* ---------- calibración guiada ---------- */
  function blindCalPrompt() {
    const c = blind.cal;
    if (!c.active) {
      if (state.mode === 'fisico') {
        const f = activeFit('fisico');
        return f ? 'Calibrado ' + layoutLabel('fisLayout') + ' · error medio ' + fmtNum(f.residual, 1) + ' px · 3 poses'
          : 'Sin calibrar · pulsa «Calibrar a ciegas»';
      }
      const p = activeFit('pantalla');
      return p ? 'Calibrado ' + layoutLabel('panLayout') + ' · 4 esquinas · listo para tocar'
        : 'Sin calibrar · toca «Calibrar pantalla» y sigue las cuatro esquinas';
    }
    if (c.kind === 'fisico') {
      const layout = state.layouts[state.selected.fisLayout];
      const poses = poseSpecs(layout);
      const pose = poses[c.step];
      if (!pose) return 'Calculando calibración…';
      return 'Paso ' + (c.step + 1) + '/3 · apoya los dedos en la ' + pose.label + ' (' + pose.hint + ') · mantén 1 s';
    }
    const names = ['arriba-izquierda', 'arriba-derecha', 'abajo-derecha', 'abajo-izquierda'];
    return 'Esquina ' + (c.step + 1) + '/4 · mantén el índice en la esquina ' + names[c.step] + ' del teclado en pantalla';
  }
  function updateBlindUI(force) {
    const btnF = $('btn-fis-cal'), btnP = $('btn-pan-cal');
    if (btnF) setText(btnF, blind.cal.active && blind.cal.kind === 'fisico' ? 'Cancelar calibración' : 'Calibrar a ciegas');
    if (btnP) setText(btnP, blind.cal.active && blind.cal.kind === 'pantalla' ? 'Cancelar calibración' : 'Calibrar pantalla');
    setText($('cal-status'), blindCalPrompt());
    const f = activeFit('fisico');
    const p = activeFit('pantalla');
    if (state.mode === 'fisico' && !blind.cal.active && !f) {
      setText($('fis-live'), 'La cámara solo necesita ver tus manos. Calibra con tres poses y luego teclea.');
    }
    if (state.mode === 'pantalla' && !blind.cal.active && !p) {
      setText($('pan-live'), 'La cámara no lee la pantalla: calibra sus cuatro esquinas y toca.');
    }
    if (force) renderStats();
  }
  function startBlindCal(kind) {
    if (!state.sourceActive) { toast('Activa la cámara o un video para calibrar'); return; }
    if (blind.cal.active && blind.cal.kind === kind) { cancelBlindCal('cancelada por el usuario'); return; }
    if (blind.cal.active) cancelBlindCal('cambió el modo de calibración');
    blind.cal = { kind, active: true, step: 0, stable: 0, lastT: 0, samples: [], lastSig: null, captures: [], corners: [] };
    resetBlindTracks();
    addEvent('calibracion', kind === 'fisico' ? 'Calibración física iniciada' : 'Calibración táctil iniciada',
      kind === 'fisico' ? 'tres poses: fila central, superior e inferior; el teclado no necesita verse' : 'cuatro esquinas del teclado en pantalla; la pantalla no se lee');
    updateBlindUI(true);
    toast(kind === 'fisico' ? 'Apoya los dedos como te indica la barra de estado' : 'Sigue las cuatro esquinas');
  }
  function cancelBlindCal(reason) {
    if (!blind.cal.active) return;
    const kind = blind.cal.kind;
    blind.cal.active = false; blind.cal.step = 0; blind.cal.samples = []; blind.cal.lastSig = null;
    addEvent('calibracion', 'Calibración cancelada', (reason || 'sin completar') + ' · no se cambió la calibración guardada');
    updateBlindUI(true);
    const bar = kind === 'fisico' ? $('fis-progress') : $('pan-progress');
    if (bar) bar.style.width = '0%';
  }
  function forgetBlind(kind) {
    state.blind[kind] = null;
    saveBlindStore();
    resetBlindTracks();
    addEvent('calibracion', 'Calibración olvidada', kind === 'fisico' ? 'el teclado físico vuelve a estar sin calibrar' : 'la pantalla táctil vuelve a estar sin calibrar');
    updateBlindUI(true);
    toast('Calibración olvidada');
  }
  function calibratePhysical(now, dt) {
    const layout = state.layouts[state.selected.fisLayout];
    const poses = poseSpecs(layout);
    const pose = poses[blind.cal.step];
    if (!pose) return;
    const found = {};
    for (const h of hand.hands) if (h.role && !found[h.role]) found[h.role] = h;
    if (!found.left || !found.right) {
      blind.cal.stable = 0; blind.cal.samples = []; blind.cal.lastSig = null;
      setText($('cal-status'), 'Paso ' + (blind.cal.step + 1) + '/3 · necesito las dos manos visibles · ' + pose.hint);
      return;
    }
    const sig = [];
    const pointMap = {};
    for (const role of ['left', 'right']) {
      const h = found[role];
      pointMap[role] = {};
      for (const idx of [20, 16, 12, 8]) {
        const p = h.pts[idx];
        pointMap[role][idx] = { x: p.x, y: p.y };
        sig.push({ x: p.x, y: p.y });
      }
    }
    let move = 999;
    if (blind.cal.lastSig && blind.cal.lastSig.length === sig.length) {
      let sum = 0;
      for (let i = 0; i < sig.length; i++) sum += Math.hypot(sig[i].x - blind.cal.lastSig[i].x, sig[i].y - blind.cal.lastSig[i].y);
      move = sum / sig.length;
    }
    blind.cal.lastSig = sig;
    blind.cal.samples.push(pointMap);
    if (blind.cal.samples.length > 22) blind.cal.samples.shift();
    if (move < 1.4) blind.cal.stable += dt; else blind.cal.stable = 0;
    const bar = $('fis-progress');
    if (bar) bar.style.width = Math.round(clamp(blind.cal.stable / CAL_STABLE_MS, 0, 1) * 100) + '%';
    setText($('cal-status'), 'Paso ' + (blind.cal.step + 1) + '/3 · ' + pose.label + ' · mantén (' +
      Math.round(clamp(blind.cal.stable / CAL_STABLE_MS, 0, 1) * 100) + ' %) · ' + pose.hint);
    if (blind.cal.stable < CAL_STABLE_MS) return;
    // Captura: mediana de las últimas muestras para cada yema.
    const captured = { rolePoints: { left: {}, right: {} }, pose };
    for (const role of ['left', 'right']) {
      for (const idx of [20, 16, 12, 8]) {
        captured.rolePoints[role][idx] = {
          x: median(blind.cal.samples.map((s) => s[role][idx].x)),
          y: median(blind.cal.samples.map((s) => s[role][idx].y))
        };
      }
    }
    blind.cal.captures.push(captured);
    blind.cal.step++;
    blind.cal.stable = 0; blind.cal.samples = []; blind.cal.lastSig = null;
    if (bar) bar.style.width = '0%';
    if (blind.cal.step >= poses.length) finishPhysicalCal();
    else updateBlindUI(false);
  }
  function finishPhysicalCal() {
    const layout = state.layouts[state.selected.fisLayout];
    const poses = poseSpecs(layout);
    for (let i = 0; i < blind.cal.captures.length; i++) blind.cal.captures[i].pose = poses[i];
    const build = (swap) => {
      const pts = [];
      for (const cap of blind.cal.captures) {
        for (const spatial of ['left', 'right']) {
          const eff = swap ? (spatial === 'left' ? 'right' : 'left') : spatial;
          const chars = eff === 'left' ? cap.pose.left : cap.pose.right;
          const order = roleTips(eff);
          for (let i = 0; i < 4; i++) {
            const key = keyByChar(layout, chars[i]);
            const p = cap.rolePoints[spatial][order[i]];
            if (!key || !p) continue;
            const c = keyCenter(key);
            pts.push({ x: p.x, y: p.y, u: c.u, v: c.v });
          }
        }
      }
      return { pts, fit: fitAffine(pts) };
    };
    let best = build(false);
    let swapped = false;
    // El intercambio de manos es un rescate, no una optimización: si los roles
    // de MediaPipe ya encajan, no se permutan aunque el ajuste especular empate.
    if (!best.fit || best.pts.length < 8 || best.fit.residual > 14) {
      const alt = build(true);
      if (alt.fit && (!best.fit || alt.fit.residual + 2 < best.fit.residual)) { best = alt; swapped = true; }
    }
    if (!best.fit || best.pts.length < 8) {
      blind.cal.active = false;
      addEvent('error', 'Calibración física incompleta', 'no se pudieron emparejar las yemas con las teclas de las tres poses');
      setText($('cal-status'), 'Calibración incompleta · repite las tres poses con las dos manos');
      updateBlindUI(true);
      return;
    }
    const fit = best.fit;
    if (fit.residual > 22) {
      blind.cal.active = false;
      addEvent('error', 'Calibración física imprecisa', 'error medio ' + fmtNum(fit.residual, 1) + ' px · repite las poses más quieto y con las manos completas');
      setText($('cal-status'), 'Calibración imprecisa (' + fmtNum(fit.residual, 1) + ' px) · repite las tres poses');
      updateBlindUI(true);
      return;
    }
    state.blind.fisico = {
      layout: layout.id, affine: fit.A, residual: fit.residual, n: fit.n,
      sw: stageW, sh: stageH, swapped, ts: Date.now()
    };
    blind.cal.active = false;
    saveBlindStore();
    resetBlindTracks();
    addEvent('calibracion', 'Calibración física lista',
      '3 poses · ' + fit.n + ' yemas · error medio ' + fmtNum(fit.residual, 1) + ' px' + (swapped ? ' · manos intercambiadas' : ''));
    setText($('fis-live'), 'Calibrado · teclea normal; cada descenso de una yema se convierte en una tecla.');
    updateBlindUI(true);
    toast('Calibración física lista');
  }
  function calibrateDigital(now, dt) {
    const primary = pickPrimaryHand(hand.hands);
    if (!primary) {
      blind.cal.stable = 0; blind.cal.samples = []; blind.cal.lastSig = null;
      return;
    }
    const p = primary.pts[8];
    const sig = { x: p.x, y: p.y };
    let move = 999;
    if (blind.cal.lastSig) move = Math.hypot(sig.x - blind.cal.lastSig.x, sig.y - blind.cal.lastSig.y);
    blind.cal.lastSig = sig;
    blind.cal.samples.push(sig);
    if (blind.cal.samples.length > 22) blind.cal.samples.shift();
    if (move < 1.4) blind.cal.stable += dt; else blind.cal.stable = 0;
    const bar = $('pan-progress');
    if (bar) bar.style.width = Math.round(clamp(blind.cal.stable / CAL_STABLE_MS, 0, 1) * 100) + '%';
    setText($('pan-live'), blindCalPrompt() + ' · ' + Math.round(clamp(blind.cal.stable / CAL_STABLE_MS, 0, 1) * 100) + ' %');
    if (blind.cal.stable < CAL_STABLE_MS) return;
    blind.cal.corners.push({
      x: median(blind.cal.samples.map((s) => s.x)),
      y: median(blind.cal.samples.map((s) => s.y))
    });
    blind.cal.step++;
    blind.cal.stable = 0; blind.cal.samples = []; blind.cal.lastSig = null;
    if (bar) bar.style.width = '0%';
    if (blind.cal.step >= 4) finishDigitalCal();
    else updateBlindUI(false);
  }
  function polygonArea(pts) {
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      a += p.x * q.y - q.x * p.y;
    }
    return Math.abs(a) / 2;
  }
  function finishDigitalCal() {
    const c = blind.cal.corners;
    const area = polygonArea(c);
    if (area < (stageW * stageH) * 0.012) {
      blind.cal.active = false;
      setText($('pan-live'), 'Calibración demasiado pequeña · repite las cuatro esquinas del teclado');
      addEvent('error', 'Calibración táctil descartada', 'el área de las cuatro esquinas es demasiado pequeña');
      updateBlindUI(true);
      return;
    }
    const H = computeHomography(c, [{ x: 0, y: 0 }, { x: COLS, y: 0 }, { x: COLS, y: ROWS }, { x: 0, y: ROWS }]);
    state.blind.pantalla = { layout: state.selected.panLayout, H, corners: c, area, sw: stageW, sh: stageH, ts: Date.now() };
    blind.cal.active = false;
    saveBlindStore();
    resetBlindTracks();
    addEvent('calibracion', 'Calibración táctil lista',
      '4 esquinas · área ' + Math.round(area) + ' px² · teclado ' + layoutLabel('panLayout'));
    setText($('pan-live'), 'Calibrado · toca tu pantalla; cada toque se convierte en la tecla de esa zona.');
    updateBlindUI(true);
    toast('Calibración táctil lista');
  }

  /* ---------- detector de pulsaciones ---------- */
  function sensFor(kind) { return kind === 'fisico' ? state.selected.fisSens : state.selected.panSens; }
  function updateTapTracks(now) {
    const kind = state.mode;
    if (kind !== 'fisico' && kind !== 'pantalla') return;
    if (!activeFit(kind)) { blind.tracks.clear(); return; }
    const sens = sensFor(kind) / 100;
    const seen = new Set();
    for (const h of hand.hands) {
      const role = h.role || 'mano';
      const th = clamp(h.scale * sens, 3.5, 46);
      for (let fi = 0; fi < FINGER_TIPS.length; fi++) {
        const idx = FINGER_TIPS[fi];
        const key = role + ':' + idx;
        seen.add(key);
        const p = h.pts[idx];
        const s = pressSignal(h, idx);
        let tr = blind.tracks.get(key);
        if (!tr) {
          tr = { base: s, prev: s, state: 'idle', peak: null, tDown: 0, downX: 0, downY: 0, last: 0, role, idx };
          blind.tracks.set(key, tr);
        }
        tr.role = role;
        if (tr.state === 'idle') {
          if (s - tr.base > th && s >= tr.prev) {
            tr.state = 'down'; tr.tDown = now;
            tr.downX = p.x; tr.downY = p.y;
            tr.peak = { s, x: p.x, y: p.y, t: now };
          } else {
            // Subir la mano (la yema queda por encima de la línea base) no es una
            // pulsación: la base se recoloca rápido. Bajar sí se adapta despacio.
            tr.base += (s - tr.base) * (s < tr.base ? 0.3 : 0.05);
          }
        } else if (tr.state === 'down') {
          if (s > tr.peak.s) tr.peak = { s, x: p.x, y: p.y, t: now };
          if (s - tr.base < th * 0.42) {
            const dur = now - tr.tDown;
            const dx = tr.peak.x - tr.downX;
            if (dur >= 45 && dur <= 720 && Math.abs(dx) < h.scale * 1.7) {
              blindTap(kind, h, fi, tr, dur, th);
            }
            tr.state = 'refractory'; tr.last = now;
            tr.base = tr.peak.s - th * 0.85;
          } else if (now - tr.tDown > 800) {
            tr.state = 'refractory'; tr.last = now;
            tr.base = s - th * 0.5;
          }
        } else if (tr.state === 'refractory') {
          tr.base += (s - tr.base) * 0.14;
          if (now - tr.last > 170 && Math.abs(s - tr.base) < th * 0.55) tr.state = 'idle';
        }
        tr.prev = s;
      }
    }
    for (const k of Array.from(blind.tracks.keys())) if (!seen.has(k)) blind.tracks.delete(k);
  }
  function pressDepth() {
    let best = null;
    for (const tr of blind.tracks.values()) {
      if (!tr.peak && tr.state !== 'down') continue;
      const d = (tr.peak ? tr.peak.s : 0) - tr.base;
      if (!best || d > best.d) best = { d, x: tr.peak ? tr.peak.x : 0, y: tr.peak ? tr.peak.y : 0, tr };
    }
    return best;
  }
  function blindTap(kind, h, fi, tr, dur, th) {
    const peak = tr.peak;
    // La tecla es la que había bajo la yema al empezar el descenso; se pesa más
    // el inicio que el fondo para no caer en la fila siguiente.
    const x = tr.downX * 0.7 + peak.x * 0.3;
    const y = tr.downY * 0.7 + peak.y * 0.3;
    const info = blindTypeAt(kind, x, y, {
      finger: fi, role: h.role, dur, depth: th, motion: true, at: peak.t,
      from: { x: tr.downX, y: tr.downY }, peak: { x: peak.x, y: peak.y }
    });
    if (!info) return;
    state.stats.taps++;
    blind.flashTip = { x, y, t: performance.now(), role: h.role, finger: fi };
    renderStats();
  }
  function blindTypeAt(kind, x, y, meta) {
    const fit = activeFit(kind);
    if (!fit) {
      if (kind === 'fisico') setText($('fis-live'), 'Sin calibrar · pulsa «Calibrar a ciegas» y apoya los dedos en las tres filas.');
      else setText($('pan-live'), 'Sin calibrar · toca «Calibrar pantalla» y marca las cuatro esquinas.');
      return null;
    }
    if (meta && meta.at && blind.lastTap && meta.at - blind.lastTap.t < 140) return null;
    const g = kind === 'fisico'
      ? applyAffine(fit.affine, x, y)
      : (() => { const q = applyH(fit.H, x, y); return { u: q.x, v: q.y }; })();
    if (!g || g.u < -0.4 || g.u > COLS + 0.4 || g.v < -0.4 || g.v > ROWS + 0.4) {
      if (kind === 'fisico') setText($('fis-live'), 'Pulsación fuera de la zona calibrada · recoloca las manos o repite la calibración.');
      return null;
    }
    const layout = state.layouts[kind === 'fisico' ? state.selected.fisLayout : state.selected.panLayout];
    const residual = fit.residual || 0;
    const sigma = clamp(0.48 + residual / Math.max(1, stageW) * 8, 0.45, 0.95);
    const cands = keyCandidates(layout, g.u, g.v, sigma);
    if (!cands.length || cands[0].d > 1.15) {
      if (kind === 'fisico') setText($('fis-live'), 'La yema quedó entre teclas · toca más cerca del centro o recalibra.');
      return null;
    }
    const keyName = (k) => (k.kind === 'char' ? k.lower : k.kind === 'space' ? ' ' : k.label);
    const quality = clamp(1 - residual / 26, 0.62, 1);
    const top = cands[0];
    const rest = cands.slice(1, 4);
    let conf, alts;
    if (top.inside) {
      // Si el punto cae dentro de una tecla, esa tecla gana; la confianza mide
      // cuánto se aleja del borde, que es lo que realmente puede fallar.
      const depth = clamp(top.margin / (1.15 * sigma), 0, 1);
      conf = clamp((0.52 + 0.46 * depth) * quality, 0.1, 0.98);
      const wsum = rest.reduce((acc, c) => acc + c.s, 0) || 1;
      alts = rest.map((c) => ({ char: keyName(c.key), p: clamp((1 - conf) * c.s / wsum, 0.01, 0.9) }));
    } else {
      const wsum = cands.reduce((acc, c) => acc + c.s, 0) || 1;
      conf = clamp((top.s / wsum) * quality, 0.08, 0.9);
      const restSum = (wsum - top.s) || 1;
      alts = rest.map((c) => ({ char: keyName(c.key), p: clamp((1 - conf) * c.s / restSum, 0.01, 0.9) }));
    }
    const key = top.key;
    const shift = kind === 'fisico' ? phys.shift : virtualShift;
    const label = key.kind === 'char' ? (shift ? key.upper : key.lower) : key.kind === 'space' ? 'espacio' : key.label;
    const finger = meta && typeof meta.finger === 'number' ? fingerName(meta.finger) : 'dedo';
    const handTxt = meta && meta.role === 'right' ? 'mano derecha' : meta && meta.role === 'left' ? 'mano izquierda' : 'mano';
    const method = kind === 'fisico'
      ? 'Físico ' + layout.label + ' · yema del ' + finger + ' (' + handTxt + ') · a ciegas' + (meta && meta.audio ? ' + clic' : '')
      : 'Pantalla ' + layout.label + ' · toque del ' + finger + ' · a ciegas';
    const reason = 'La yema descendió ' + (meta && meta.dur ? Math.round(meta.dur) + ' ms' : 'brevemente') +
      ' y el punto de la pulsación cayó en (' + fmtNum(g.u, 2) + ', ' + fmtNum(g.v, 2) + ') de la rejilla 15×5.' +
      ' Tecla más probable: «' + label + '»' +
      (top.inside ? ' con ' + fmtNum(top.margin, 2) + ' u de margen dentro de la tecla.' : ' a ' + fmtNum(top.d, 2) + ' u del borde de la tecla.') +
      ' Confianza ' + pct(conf) + '; alternativas: ' + altText(alts) + '.' +
      ' Calibración de ' + (kind === 'fisico' ? '3 poses' : '4 esquinas') +
      (residual ? ' con error medio ' + fmtNum(residual, 1) + ' px' : '') + '.' +
      (meta && meta.audio ? ' Se confirmó con un clic de audio.' : ' Solo movimiento.');
    blind.lastTap = { kind, u: g.u, v: g.v, keyId: key.id, t: meta && meta.at ? meta.at : performance.now(), p: conf, finger, role: meta && meta.role };
    typeKey(key, {
      mode: kind, source: 'mano', method, layoutLabel: layout.label,
      conf, alts, reason, finger: meta && meta.finger, role: meta && meta.role,
      grid: g, audio: !!(meta && meta.audio)
    });
    if (kind === 'fisico') {
      setText($('fis-live'), 'Última tecla «' + label + '» · ' + pct(conf) + ' · ' + finger + ' · ' +
        (shift ? 'Mayús activa · ' : '') + 'sigue tecleando.');
    } else {
      setText($('pan-live'), 'Última tecla «' + label + '» · ' + pct(conf) + ' · ' + finger + ' · sigue tocando.');
    }
    return { key, g, conf };
  }
  function blindOnFrame(now) {
    if (blind.cal.active) {
      const dt = blind.cal.lastT ? clamp(now - blind.cal.lastT, 0, 120) : 16;
      blind.cal.lastT = now;
      if (blind.cal.kind === 'fisico') calibratePhysical(now, dt);
      else calibrateDigital(now, dt);
      return;
    }
    if (state.mode !== 'fisico' && state.mode !== 'pantalla') return;
    updateTapTracks(now);
    if (now - blind.liveT > 180) {
      blind.liveT = now;
      const f = activeFit(state.mode);
      if (state.mode === 'fisico' && f && !blind.lastTap) {
        setText($('fis-live'), 'Calibrado · teclea normal; sigo las cinco yemas de cada mano.');
      }
    }
  }

  /* ---------- dibujo de zonas y yemas (solo si se pide) ---------- */
  const MONO_FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';
  function drawBlindZones(ctx, now) {
    const kind = state.mode;
    const show = (kind === 'fisico' && state.selected.fisZones) || (kind === 'pantalla' && state.selected.panKeys);
    if (!show) return;
    const fit = activeFit(kind);
    if (!fit) return;
    const layout = state.layouts[kind === 'fisico' ? state.selected.fisLayout : state.selected.panLayout];
    const inv = kind === 'fisico' ? invertAffine(fit.affine) : invert3(fit.H);
    if (!inv) return;
    const map = kind === 'fisico'
      ? (u, v) => applyAffine(inv, u, v)
      : (u, v) => { const p = applyH(inv, u, v); return { u: p.x, v: p.y }; };
    const flashId = blind.lastTap && now - blind.lastTap.t < 260 ? blind.lastTap.keyId : null;
    ctx.save();
    ctx.lineWidth = 1;
    for (const row of layout.rows) {
      for (const k of row) {
        const c0 = map(k.x, k.row), c1 = map(k.x + k.w, k.row), c2 = map(k.x + k.w, k.row + 1), c3 = map(k.x, k.row + 1);
        ctx.beginPath();
        ctx.moveTo(c0.u, c0.v); ctx.lineTo(c1.u, c1.v); ctx.lineTo(c2.u, c2.v); ctx.lineTo(c3.u, c3.v); ctx.closePath();
        const on = k.id === flashId;
        ctx.fillStyle = on ? 'rgba(255,200,0,.42)' : 'rgba(8,8,8,.16)';
        ctx.fill();
        ctx.strokeStyle = on ? 'rgba(255,240,180,.98)' : 'rgba(255,200,0,.34)';
        ctx.stroke();
        const cx = (c0.u + c1.u + c2.u + c3.u) / 4, cy = (c0.v + c1.v + c2.v + c3.v) / 4;
        if (Math.hypot(c1.u - c0.u, c1.v - c0.v) > 17) {
          ctx.font = '700 9px ' + MONO_FONT;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = on ? '#fff6c9' : 'rgba(255,200,0,.7)';
          ctx.fillText(k.kind === 'space' ? '␣' : (k.kind === 'char' ? k.lower : '·'), cx, cy);
        }
      }
    }
    ctx.restore();
  }
  function drawTapFlash(ctx, now) {
    if (!blind.flashTip || now - blind.flashTip.t > 280) return;
    const age = (now - blind.flashTip.t) / 280;
    ctx.save();
    ctx.beginPath(); ctx.arc(blind.flashTip.x, blind.flashTip.y, 10 + age * 22, 0, TAU);
    ctx.strokeStyle = 'rgba(255,200,0,' + (1 - age) * 0.9 + ')';
    ctx.lineWidth = 2.5; ctx.stroke();
    ctx.restore();
  }

  /* ---------- homografía de 4 esquinas y calibración ---------- */
  function solveLinear(A, b) {
    const n = b.length;
    for (let c = 0; c < n; c++) {
      let piv = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
      if (Math.abs(A[piv][c]) < 1e-12) return null;
      if (piv !== c) { const ta = A[c]; A[c] = A[piv]; A[piv] = ta; const tb = b[c]; b[c] = b[piv]; b[piv] = tb; }
      const div = A[c][c];
      for (let j = c; j < n; j++) A[c][j] /= div;
      b[c] /= div;
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = A[r][c]; if (!f) continue;
        for (let j = c; j < n; j++) A[r][j] -= f * A[c][j];
        b[r] -= f * b[c];
      }
    }
    return b;
  }
  function computeHomography(from, to) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const x = from[i].x, y = from[i].y, u = to[i].x, v = to[i].y;
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    const h = solveLinear(A, b);
    if (!h) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
    return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
  }
  function applyH(H, x, y) {
    const w = H[6] * x + H[7] * y + H[8];
    const d = Math.abs(w) < 1e-9 ? (w < 0 ? -1e-9 : 1e-9) : w;
    return { x: (H[0] * x + H[1] * y + H[2]) / d, y: (H[3] * x + H[4] * y + H[5]) / d };
  }
  function invert3(m) {
    const a = m[0], b = m[1], c = m[2], d = m[3], e = m[4], f = m[5], g = m[6], h = m[7], i = m[8];
    const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
    const det = a * A + b * B + c * C;
    if (Math.abs(det) < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const inv = [
      A / det, -(b * i - c * h) / det, (b * f - c * e) / det,
      B / det, (a * i - c * g) / det, -(a * f - c * d) / det,
      C / det, -(a * h - b * g) / det, (a * e - b * d) / det
    ];
    return inv;
  }
  /* ---------- estado del teclado físico ---------- */
  const phys = {
    shift: false, hoverKey: null, hoverSource: null, dwellKey: null, dwellAcc: 0,
    lockKey: null, flash: null, pointer: null, input: null, lastLiveT: 0
  };
  function resetPhysState() {
    phys.shift = false; phys.hoverKey = null; phys.hoverSource = null;
    phys.dwellKey = null; phys.dwellAcc = 0; phys.lockKey = null;
    phys.flash = null; phys.pointer = null; phys.input = null;
    const fp = $('fis-progress'); if (fp) fp.style.width = '0%';
    setText($('fis-live'), 'La cámara solo necesita ver tus manos.');
    setText($('cal-status'), blindCalPrompt());
  }
  /* ---------- audio: detección de clics por transitorios RMS ---------- */
  const audio = {
    mult: 3.2, ctx: null, analyser: null, worklet: null, gain: null, usingWorklet: false,
    node: null, stream: null, buf: null,
    floor: 0.004, threshold: 0.055, level: 0, lastLevel: 0, lastClickT: 0,
    running: false, source: 'off'
  };
  function updateAudioMeters() {
    const lv = $('sound-level'), th = $('sound-thresh');
    if (lv) lv.style.width = clamp(audio.level / 0.6, 0, 1) * 100 + '%';
    if (th) th.style.left = clamp((audio.threshold || 0) / 0.6, 0, 1) * 100 + '%';
  }
  function stopAudio() {
    audio.running = false; audio.usingWorklet = false;
    try { if (audio.worklet) { audio.worklet.port.onmessage = null; audio.worklet.disconnect(); } } catch (e) { /* nada */ }
    try { if (audio.gain) audio.gain.disconnect(); } catch (e) { /* nada */ }
    try { if (audio.node) audio.node.disconnect(); } catch (e) { /* nada */ }
    try { if (audio.stream) audio.stream.getTracks().forEach((t) => t.stop()); } catch (e) { /* nada */ }
    try { if (audio.ctx && audio.ctx.state !== 'closed') audio.ctx.close(); } catch (e) { /* nada */ }
    audio.ctx = null; audio.analyser = null; audio.worklet = null; audio.gain = null;
    audio.node = null; audio.stream = null; audio.buf = null;
    audio.source = 'off'; audio.level = 0; audio.lastLevel = 0; audio.threshold = 0;
    updateAudioMeters();
    setText($('sound-status'), 'Audio inactivo · el movimiento de los dedos basta');
  }
  async function setAudioSource(kind) {
    stopAudio();
    state.selected.fisSound = kind;
    if (kind === 'off') { state.selected.fisSound = 'off'; return; }
    if (state.mode !== 'fisico') return;
    try {
      if (kind === 'mic') {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('getUserMedia no está disponible');
        audio.stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
        });
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error('Web Audio no está disponible');
      const ctx = new AC();
      try { await ctx.resume(); } catch (e) { /* requiere gesto */ }
      let node;
      if (kind === 'video') {
        if (!state.sourceActive || state.sourceType !== 'video') throw new Error('primero sube un video con audio');
        let attached = false;
        try {
          const vs = video.captureStream ? video.captureStream() : (video.mozCaptureStream ? video.mozCaptureStream() : null);
          const at = vs ? vs.getAudioTracks() : [];
          if (at && at.length) {
            audio.stream = new MediaStream(at);
            node = ctx.createMediaStreamSource(audio.stream);
            attached = true;
          }
        } catch (e) { attached = false; }
        if (!attached) {
          try { node = ctx.createMediaElementSource(video); attached = true; } catch (e) { attached = false; }
        }
        if (!attached) { try { await ctx.close(); } catch (e) { /* nada */ } throw new Error('el video no tiene pista de audio accesible'); }
      } else {
        node = ctx.createMediaStreamSource(audio.stream);
      }
      audio.ctx = ctx; audio.node = node;
      audio.source = kind; audio.running = true;
      audio.floor = 0.004; audio.threshold = 0.055; audio.level = 0; audio.lastLevel = 0; audio.lastClickT = 0;
      let engine = 'AnalyserNode';
      if (ctx.audioWorklet && ctx.audioWorklet.addModule) {
        try {
          await ctx.audioWorklet.addModule(VENDOR + 'clicks-worklet.js');
          const wnode = new AudioWorkletNode(ctx, 'trazo-clicks', {
            numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1,
            processorOptions: { mult: audio.mult }
          });
          const gain = ctx.createGain(); gain.gain.value = 0;
          node.connect(wnode); wnode.connect(gain); gain.connect(ctx.destination);
          wnode.port.onmessage = (ev) => {
            const m = ev.data;
            if (!m || !audio.running) return;
            if (typeof m.level === 'number') audio.level = m.level;
            if (typeof m.floor === 'number') audio.floor = m.floor;
            if (typeof m.threshold === 'number') audio.threshold = m.threshold;
            updateAudioMeters();
            if (m.type === 'click') handleSoundClick();
          };
          audio.worklet = wnode; audio.gain = gain; audio.usingWorklet = true;
          audio.analyser = null; audio.buf = null;
          engine = 'AudioWorklet';
        } catch (err) {
          console.warn('Trazo: AudioWorklet no disponible; uso AnalyserNode', err);
          audio.usingWorklet = false;
        }
      }
      if (!audio.usingWorklet) {
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024; analyser.smoothingTimeConstant = 0;
        node.connect(analyser);
        audio.analyser = analyser;
        audio.buf = new Uint8Array(analyser.fftSize);
      }
      const el = kind === 'mic' ? 'Micrófono' : 'Audio del video';
      setText($('sound-status'), el + ' activo · umbral adaptable ×' + audio.mult + ' · esperando clics (' + engine + ')');
      addEvent('audio', 'Detección de clics activada', el + ' · transitorios RMS sobre ruido de fondo ×' + audio.mult + ' · motor ' + engine);
      updateAudioMeters();
    } catch (err) {
      stopAudio();
      state.selected.fisSound = 'off';
      const sel = $('fis-sound'); if (sel) sel.value = 'off';
      setText($('sound-status'), 'Audio no disponible: ' + describeError(err));
      addEvent('error', 'Audio de clics no disponible', describeError(err));
      toast('No se pudo activar el audio');
    }
  }
  function handleSoundClick() {
    const now = performance.now();
    audio.lastClickT = now;
    state.stats.clicks++;
    if (state.mode !== 'fisico' || !activeFit('fisico')) {
      state.stats.clicksSkipped++;
      addEvent('aviso', 'Clic sin teclado calibrado', 'el audio solo confirma pulsaciones cuando el teclado físico está calibrado · clic #' + state.stats.clicks);
      renderStats();
      return;
    }
    let best = null;
    for (const h of hand.hands) {
      for (let fi = 0; fi < FINGER_TIPS.length; fi++) {
        const idx = FINGER_TIPS[fi];
        const tr = blind.tracks.get((h.role || 'mano') + ':' + idx);
        if (!tr) continue;
        const d = pressSignal(h, idx) - tr.base;
        if (!best || d > best.d) best = { d, x: h.pts[idx].x, y: h.pts[idx].y, fi, role: h.role };
      }
    }
    if (!best && hand.hands.length) {
      const h = hand.hands[0];
      best = { d: 0, x: h.pts[8].x, y: h.pts[8].y, fi: 1, role: h.role };
    }
    if (!best) {
      state.stats.clicksSkipped++;
      addEvent('aviso', 'Clic sin mano', 'no hay yemas visibles para asignar el clic · nivel ' + fmtNum(audio.level, 3));
      renderStats();
      return;
    }
    const info = blindTypeAt('fisico', best.x, best.y, {
      finger: best.fi, role: best.role, audio: true, at: now
    });
    if (info) {
      state.stats.clicksUsed++;
      addEvent('audio', 'Clic → tecla «' + (info.key.kind === 'space' ? 'espacio' : overlayKeyLabel(info.key)) + '»',
        'nivel ' + fmtNum(audio.level, 3) + ' · umbral ' + fmtNum(audio.threshold, 3) +
        ' · ruido ' + fmtNum(audio.floor, 3) + ' · clic #' + state.stats.clicks + ' · ' +
        (audio.source === 'mic' ? 'micrófono' : 'audio del video'));
    } else {
      state.stats.clicksSkipped++;
    }
    renderStats();
  }
  function processAudio() {
    if (!audio.running || audio.usingWorklet || !audio.analyser || !audio.buf) return;
    audio.analyser.getByteTimeDomainData(audio.buf);
    let sum = 0;
    for (let i = 0; i < audio.buf.length; i++) { const v = (audio.buf[i] - 128) / 128; sum += v * v; }
    const rms = Math.sqrt(sum / audio.buf.length);
    audio.level = rms;
    if (rms < audio.floor) audio.floor = audio.floor * 0.8 + rms * 0.2;
    else audio.floor = audio.floor * 0.995 + rms * 0.005;
    audio.floor = clamp(audio.floor, 0.0015, 0.035);
    audio.threshold = Math.max(0.05, audio.floor * audio.mult + 0.018);
    updateAudioMeters();
    const now = performance.now();
    if (rms > audio.threshold && audio.lastLevel <= audio.threshold * 0.82 && now - audio.lastClickT > 110) {
      handleSoundClick();
    }
    audio.lastLevel = rms;
  }
  setInterval(() => {
    if (!audio.running) return;
    setText($('sound-status'), (audio.source === 'mic' ? 'Micrófono' : 'Audio del video') + ' activo · nivel ' +
      fmtNum(audio.level, 3) + ' · umbral ' + fmtNum(audio.threshold, 3) + ' · clics ' +
      state.stats.clicksUsed + '/' + state.stats.clicks + ' usados');
  }, 350);

  /* ---------- teclas: aplicar a mensaje, estadísticas y eventos ---------- */
  function pulseKey(key) {
    if (!key) return;
    const btn = vkeysEl && vkeysEl.querySelector('.vkey[data-id="' + key.id + '"]');
    if (!btn) return;
    btn.classList.remove('pulse');
    void btn.offsetWidth;
    btn.classList.add('pulse');
    setTimeout(() => btn.classList.remove('pulse'), 220);
  }
  function typeKey(key, opts) {
    if (!key) return;
    const method = opts.method || 'teclado';
    const conf = typeof opts.conf === 'number' ? opts.conf : 1;
    const alts = opts.alts || [];
    const why = opts.reason || '';
    if (why) state.lastWhy = why;
    if (key.kind === 'shift') {
      let on;
      if (opts.mode === 'fisico') { phys.shift = !phys.shift; on = phys.shift; }
      else { virtualShift = !virtualShift; on = virtualShift; updateVirtualLabels(); }
      addEvent('tecla', 'Mayús ' + (on ? 'activada' : 'desactivada'), method + ' · ' + (opts.mode === 'fisico' ? 'layout físico' : 'teclado de referencia'));
      return;
    }
    if (key.kind === 'backspace') {
      const removed = deleteLastChar();
      addEvent('tecla', removed == null ? 'Borrar sin efecto' : 'Borrar «' + visChar(removed) + '»', method);
      refresh();
      return;
    }
    if (key.kind === 'enter') {
      addChar('\n', {
        kind: 'especial', method, conf, alts, source: opts.source || 'tecla',
        reason: why || ('Tecla Enter · ' + method + '.')
      });
      addEvent('tecla', 'Enter', method + ' · confianza ' + pct(conf));
      if (opts.mode === 'fisico' && phys.shift) phys.shift = false;
      if (opts.mode === 'pantalla' && virtualShift) { virtualShift = false; updateVirtualLabels(); }
      return;
    }
    if (key.kind === 'space') {
      addChar(' ', {
        kind: 'espacio', method, conf, alts, source: opts.source || 'tecla',
        reason: why || ('Barra espaciadora · ' + method + '.')
      });
      addEvent('tecla', 'Espacio', method + ' · confianza ' + pct(conf));
      return;
    }
    if (key.kind === 'char') {
      const shift = opts.mode === 'fisico' ? phys.shift : virtualShift;
      const ch = keyOut(key, shift) || key.lower;
      addChar(ch, {
        kind: 'tecla', method, conf, alts, source: opts.source || 'tecla',
        reason: why || ('Tecla «' + (shift ? key.upper : key.lower) + '» del layout ' +
          (opts.layoutLabel || layoutLabel(opts.mode === 'fisico' ? 'fisLayout' : 'panLayout')) +
          ' · ' + method + '. La certeza del carácter depende de la calibración y de la posición de la yema.')
      });
      addEvent('tecla', 'Tecla «' + ch + '»', method + ' · confianza ' + pct(conf) +
        (alts.length ? ' · alternativas: ' + altText(alts) : ''));
      if (shift && /[a-zñ]/.test(key.lower)) {
        if (opts.mode === 'fisico') phys.shift = false;
        else { virtualShift = false; updateVirtualLabels(); }
      }
      return;
    }
  }

  /* ============================================================
     PARTE 4 · teclado en pantalla, fuentes, bucle de análisis,
     interfaz, eventos e inicio
     ============================================================ */

  let virtualShift = false;
  let vkeysLayout = null;
  let mediaStream = null, videoUrl = null, ptrStroke = null;

  /* ---------- teclado en pantalla QWERTY ---------- */
  function buildVirtualKeyboard() {
    const layout = state.layouts[state.selected.panLayout];
    vkeysLayout = layout;
    vkeysEl.innerHTML = '';
    layout.rows.forEach((row, r) => {
      const rowEl = document.createElement('div');
      rowEl.className = 'vrow'; rowEl.dataset.row = String(r);
      for (const key of row) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'vkey' + (key.kind === 'char' || key.kind === 'space' ? '' : ' special');
        btn.dataset.id = key.id;
        btn.dataset.kind = key.kind;
        btn.style.flexGrow = String(key.w);
        btn.style.flexBasis = '0';
        btn.setAttribute('aria-label', keyAria(key));
        btn.title = keyAria(key);
        const lab = document.createElement('span');
        lab.className = 'klabel'; lab.textContent = virtualKeyLabel(key);
        const dw = document.createElement('span');
        dw.className = 'kdwell'; dw.setAttribute('aria-hidden', 'true');
        btn.appendChild(lab); btn.appendChild(dw);
        btn.addEventListener('click', () => {
          if (state.mode !== 'pantalla') return;
          const k = layout.byId[btn.dataset.id];
          typeKey(k, { mode: 'pantalla', source: 'toque', method: 'Pantalla ' + layout.label + ' · toque', layoutLabel: layout.label });
        });
        rowEl.appendChild(btn);
      }
      vkeysEl.appendChild(rowEl);
    });
    updateVirtualLabels();
  }
  function updateVirtualLabels() {
    if (!vkeysEl) return;
    const layout = state.layouts[state.selected.panLayout];
    if (vkeysLayout !== layout) { buildVirtualKeyboard(); return; }
    const btns = vkeysEl.querySelectorAll('.vkey');
    btns.forEach((btn) => {
      const k = layout.byId[btn.dataset.id];
      if (!k) return;
      const lab = btn.querySelector('.klabel');
      const txt = virtualKeyLabel(k);
      if (lab) setText(lab, txt);
      btn.setAttribute('aria-label', keyAria(k));
    });
  }

  /* ---------- estado del teclado en pantalla con mano ---------- */
  const pan = { hoverBtn: null, dwellId: null, dwellAcc: 0, lockId: null, lastLiveT: 0 };
  function setDwellBar(btn, frac) {
    if (btn) btn.style.setProperty('--p', Math.round(clamp(frac, 0, 1) * 100) + '%');
  }
  function resetPanState() {
    if (pan.hoverBtn) {
      pan.hoverBtn.classList.remove('hover');
      setDwellBar(pan.hoverBtn, 0);
    }
    pan.hoverBtn = null; pan.dwellId = null; pan.dwellAcc = 0; pan.lockId = null;
    const pp = $('pan-progress'); if (pp) pp.style.width = '0%';
    setText($('pan-live'), 'La cámara no lee la pantalla: calibra sus cuatro esquinas y toca.');
    if (vkeysEl) vkeysEl.querySelectorAll('.vkey.hover').forEach((b) => { b.classList.remove('hover'); setDwellBar(b, 0); });
  }
  function handleHandResult(now) {
    const tip = hand.tip;
    if (!tip) return;
    if (state.mode === 'lapiz' && state.selected.lapizSub === 'aire') {
      const active = state.selected.lapizGesto === 'pinza' ? hand.pinch : (hand.indexExt && !hand.pinch);
      if (active) {
        if (!air.handDown) {
          air.handDown = true;
          air.handStroke = beginAirStroke(tip.x, tip.y, 'mano');
        } else if (air.handStroke) {
          extendAirStroke(air.handStroke, tip.x, tip.y);
        }
      } else if (air.handDown) {
        air.handDown = false; air.handStroke = null; scheduleAirPause();
      }
    } else if (air.handDown) {
      air.handDown = false; air.handStroke = null;
    }
  }

  /* ---------- dibujo sobre el escenario ---------- */
  function resizeOverlay() {
    const r = stage.getBoundingClientRect();
    stageW = Math.max(1, r.width); stageH = Math.max(1, r.height);
    overlayDpr = Math.min(2, window.devicePixelRatio || 1);
    overlay.width = Math.round(stageW * overlayDpr);
    overlay.height = Math.round(stageH * overlayDpr);
  }
  function drawAirStrokes(ctx) {
    if (!air.strokes.length) return;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let pass = 0; pass < 2; pass++) {
      for (const s of air.strokes) {
        const pts = s.pts; if (!pts.length) continue;
        ctx.beginPath();
        if (pts.length === 1) {
          ctx.arc(pts[0].x, pts[0].y, pass ? 2.6 : 6, 0, TAU);
          ctx.fillStyle = pass ? '#ffc800' : 'rgba(255,200,0,.25)';
          ctx.fill(); continue;
        }
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.strokeStyle = pass ? '#ffc800' : 'rgba(255,200,0,.22)';
        ctx.lineWidth = pass ? 4 : 12;
        ctx.stroke();
      }
    }
    const last = air.strokes[air.strokes.length - 1];
    const lp = last && last.pts[last.pts.length - 1];
    if (lp) {
      ctx.beginPath(); ctx.arc(lp.x, lp.y, 5, 0, TAU);
      ctx.fillStyle = '#fff6c9'; ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    ctx.restore();
  }
  function drawStageOverlay(now) {
    if (!octx || !overlay.width) return;
    octx.setTransform(overlayDpr, 0, 0, overlayDpr, 0, 0);
    octx.clearRect(0, 0, stageW, stageH);
    const handNeeded = !(state.mode === 'lapiz' && state.selected.lapizSub === 'papel');
    if (state.sourceActive && hand.hands.length && handNeeded) drawHandSkeleton(octx, now);
    if (state.mode === 'lapiz' && state.selected.lapizSub === 'aire' && state.selected.airTrace) drawAirStrokes(octx);
    if (state.mode === 'fisico' || state.mode === 'pantalla') {
      drawBlindZones(octx, now);
      drawTapFlash(octx, now);
    }
  }

  /* ---------- fuentes: cámara y video ---------- */
  function setStageEmpty() {
    const se = $('stage-empty');
    if (!se) return;
    const show = !state.sourceActive && state.mode !== 'pantalla';
    se.hidden = !show;
  }
  function syncSourceUI() {
    const bp = $('btn-play'), bs = $('btn-stop');
    if (bp) {
      bp.disabled = !(state.sourceActive && state.sourceType === 'video');
      setText(bp, video.paused ? '▶ Reproducir' : '⏸ Pausar');
    }
    if (bs) bs.disabled = !state.sourceActive;
    const oc = $('btn-ocr-capture'); if (oc) oc.disabled = !state.sourceActive;
    const st = $('source-state');
    if (st) {
      if (!state.sourceActive) setText(st, 'Sin fuente · activa la cámara o sube un video para seguir tus manos');
      else if (state.sourceType === 'camera') {
        const m = state.sourceMeta || {};
        setText(st, 'Cámara en vivo · ' + (m.width || video.videoWidth || '?') + '×' + (m.height || video.videoHeight || '?') + (state.mirror ? ' · espejo' : ''));
      } else {
        const m = state.sourceMeta || {};
        const cur = isFinite(video.currentTime) ? video.currentTime : 0;
        const dur = isFinite(video.duration) ? video.duration : m.duration;
        setText(st, 'Video «' + state.sourceName + '» · ' + (m.width || video.videoWidth || '?') + '×' + (m.height || video.videoHeight || '?') + ' · ' +
          fmtNum(cur) + ' / ' + (typeof dur === 'number' && isFinite(dur) ? fmtNum(dur) : '?') + ' s · ' + (video.paused ? 'en pausa' : 'reproduciendo'));
      }
    }
    setStageEmpty();
  }
  function modeUsesHands() {
    if (state.mode === 'fisico' || state.mode === 'pantalla') return true;
    return state.mode === 'lapiz' && state.selected.lapizSub === 'aire';
  }
  function ensureEnginesForMode() {
    if (state.sourceActive && modeUsesHands() && handState !== 'error') ensureHand().catch(() => {});
    updateEngineState();
  }
  function modeName(mode) {
    return mode === 'lapiz' ? 'Mano' : mode === 'fisico' ? 'Teclado físico' : 'Pantalla táctil';
  }
  function modeDesc(mode) {
    if (mode === 'lapiz') return state.selected.lapizSub === 'aire' ? 'escritura en el aire con el índice; el trazo no se dibuja; CNN Trazo local' : 'OCR Tesseract.js local sobre video o imagen';
    if (mode === 'fisico') return 'calibración de 3 poses y pulsaciones por yema; el teclado no necesita verse';
    return 'calibración de 4 esquinas y toques; la pantalla no se lee';
  }
  function updateHud() {
    const el = $('hud'); if (!el) return;
    let t;
    if (!state.sourceActive) {
      t = 'Sin fuente · ' + (state.mode === 'pantalla' ? 'calibra la pantalla y toca' : state.mode === 'fisico' ? 'calibra con 3 poses y teclea' : 'escribe en el aire con el índice');
    } else {
      const src = state.sourceType === 'camera' ? 'Cámara en vivo' : 'Video «' + state.sourceName + '»';
      let h;
      if (handState === 'error') h = 'manos no disponibles';
      else if (hand.hands.length === 2) h = '2 manos';
      else if (hand.hands.length === 1) h = '1 mano (' + (hand.indexExt ? 'índice extendido' : 'relajada') + ')';
      else if (handState === 'ready') h = 'buscando manos';
      else if (handState === 'loading') h = 'cargando manos';
      else h = 'manos sin usar';
      const cal = state.mode === 'fisico'
        ? (activeFit('fisico') ? ' · calibrado' : ' · sin calibrar')
        : state.mode === 'pantalla' ? (activeFit('pantalla') ? ' · calibrado' : ' · sin calibrar') : '';
      t = src + ' · ' + state.mode.toUpperCase() + (state.mode === 'lapiz' ? '/' + state.selected.lapizSub : '') + ' · ' + h + cal;
    }
    setText(el, t);
    el.classList.toggle('bad', state.sourceActive && handState === 'error');
  }
  function stopSource(fromSwitch) {
    const had = state.sourceActive;
    state.sourceActive = false;
    if (mediaStream) { try { mediaStream.getTracks().forEach((t) => t.stop()); } catch (e) { /* nada */ } mediaStream = null; }
    stopAudio();
    state.selected.fisSound = 'off';
    const sndSel = $('fis-sound'); if (sndSel) sndSel.value = 'off';
    try { video.pause(); } catch (e) { /* nada */ }
    if (video.srcObject) video.srcObject = null;
    if (videoUrl) { try { URL.revokeObjectURL(videoUrl); } catch (e) { /* nada */ } videoUrl = null; }
    try { video.removeAttribute('src'); video.load(); } catch (e) { /* nada */ }
    state.sourceType = null; state.sourceName = ''; state.sourceMeta = null; state.fps = 0;
    hand.hands = []; hand.landmarks = null; hand.pts = null; hand.tip = null; hand.pinch = false; hand.prevPinch = false;
    hand.t = 0; hand.lastDetect = 0; hand.indexExt = false;
    air.handDown = false; air.handStroke = null;
    if (blind.cal.active) cancelBlindCal('se detuvo la fuente');
    resetBlindTracks();
    resetPhysState(); resetPanState();
    syncSourceUI();
    if (had && !fromSwitch) {
      state.lastWhy = 'Fuente detenida por el usuario; el mensaje y su detalle se conservan.';
      addEvent('fuente', 'Fuente detenida', 'cámara o video cerrados; el mensaje se conserva');
    }
    updateEngineState(); updateHud(); refresh();
  }
  function onSourceChanged(title) {
    syncSourceUI();
    ensureEnginesForMode();
    state.lastWhy = 'Fuente activa: ' + sourceSummary() + '. El análisis local se aplica al fotograma en vivo según el modo.';
    addEvent('fuente', title || 'Fuente activa', sourceSummary());
    renderFacts(); updateHud();
  }
  async function startCamera() {
    stopSource(true);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setText($('source-state'), 'Sin fuente · cámara no disponible (requiere HTTPS o localhost)');
      addEvent('error', 'Cámara no disponible', 'getUserMedia no existe en este contexto');
      toast('La cámara no está disponible aquí');
      return;
    }
    setText($('source-state'), 'Pidiendo permiso de cámara…');
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false
      });
      video.srcObject = mediaStream; video.muted = true;
      state.mirror = true;
      const cm = $('chk-mirror'); if (cm) cm.checked = true;
      stage.classList.add('mirror');
      await video.play().catch(() => {});
      const track = mediaStream.getVideoTracks()[0];
      const st = track && track.getSettings ? track.getSettings() : {};
      state.sourceType = 'camera'; state.sourceName = 'Cámara';
      state.sourceMeta = { width: st.width || video.videoWidth, height: st.height || video.videoHeight, facing: st.facingMode || 'user' };
      state.sourceActive = true;
      state.mirror = true;
      state.lastOcr = null;
      resetAirState(); resetPhysState(); resetPanState();
      onSourceChanged('Cámara en vivo activada');
    } catch (err) {
      stopSource(true);
      setText($('source-state'), 'Sin fuente · no se pudo usar la cámara: ' + describeError(err));
      addEvent('error', 'Cámara no disponible', describeError(err));
      toast('No se pudo activar la cámara');
    }
  }
  async function loadVideoFile(file) {
    if (!file) return;
    if (!/^video\//.test(file.type || '') && !/\.(mp4|webm|mov|m4v|ogg|ogv|mkv)$/i.test(file.name)) {
      toast('Elige un archivo de video');
      return;
    }
    stopSource(true);
    videoUrl = URL.createObjectURL(file);
    video.srcObject = null; video.src = videoUrl; video.muted = true;
    state.mirror = false;
    const cm = $('chk-mirror'); if (cm) cm.checked = false;
    stage.classList.remove('mirror');
    state.sourceType = 'video'; state.sourceName = file.name;
    state.sourceMeta = { size: file.size, width: 0, height: 0, duration: NaN };
    try { video.load(); } catch (e) { /* nada */ }
    state.sourceActive = true;
    resetAirState(); resetPhysState(); resetPanState();
    try { await video.play(); } catch (e) { /* autoplay bloqueado: queda en pausa */ }
    const m = state.sourceMeta;
    m.width = video.videoWidth || 0; m.height = video.videoHeight || 0; m.duration = isFinite(video.duration) ? video.duration : NaN;
    syncSourceUI();
    onSourceChanged('Video cargado: ' + file.name);
  }
  function togglePlay() {
    if (!state.sourceActive || state.sourceType !== 'video') return;
    if (video.paused) video.play().catch(() => toast('No se pudo reproducir el video'));
    else video.pause();
  }

  /* ---------- modos ---------- */
  function syncModeUI(fireEvent) {
    const mode = state.mode;
    const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
    tabs.forEach((tab) => {
      const on = tab.dataset.mode === mode;
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.tabIndex = on ? 0 : -1;
      const p = $(tab.getAttribute('aria-controls')); if (p) p.hidden = !on;
    });
    stage.classList.remove('mode-lapiz', 'mode-fisico', 'mode-pantalla');
    stage.classList.add('mode-' + mode);
    if (vkeysEl) vkeysEl.hidden = true;
    if (blind.cal.active) cancelBlindCal('cambio de modo');
    if (mode !== 'fisico' && audio.running) {
      stopAudio(); state.selected.fisSound = 'off';
      const s = $('fis-sound'); if (s) s.value = 'off';
    }
    if (mode === 'pantalla') buildVirtualKeyboard();
    resizeOverlay();
    ensureEnginesForMode();
    updateHud();
    updateBlindUI(false);
    syncSourceUI();
    if (fireEvent) {
      addEvent('modo', 'Modo: ' + modeName(mode), modeDesc(mode));
      state.lastWhy = 'Modo activo: ' + modeName(mode) + ' — ' + modeDesc(mode) + '.';
      refresh();
    }
  }
  function setMode(mode) {
    if (!mode || state.mode === mode) return;
    state.mode = mode;
    resetAirState(); resetPhysState(); resetPanState();
    syncModeUI(true);
  }
  function setLapizSub(sub) {
    if (state.selected.lapizSub === sub) return;
    state.selected.lapizSub = sub;
    document.querySelectorAll('[data-lapiz-sub]').forEach((b) => {
      const on = b.dataset.lapizSub === sub;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const a = $('sub-aire'), p = $('sub-papel');
    if (a) a.hidden = sub !== 'aire';
    if (p) p.hidden = sub !== 'papel';
    resetAirState();
    ensureEnginesForMode();
    addEvent('modo', 'Mano: ' + (sub === 'aire' ? 'escritura en el aire sin trazo visible' : 'papel con OCR'),
      sub === 'aire' ? 'la yema del índice se sigue, pero la letra no se dibuja; CNN Trazo local' : 'OCR Tesseract.js local sobre el fotograma o una imagen');
    state.lastWhy = 'Modo mano · ' + (sub === 'aire' ? 'glifos escritos en el aire con cierre por pausa de ' + AIR_PAUSE + ' ms; el trazo no se dibuja; red CNN local de 36 clases.' : 'texto de papel leído con OCR local Tesseract.js; se añade tal cual.');
    refresh(); updateHud();
  }

  /* ---------- bucle principal ---------- */
  let lastFrameT = 0, fpsFrames = 0, fpsAcc = 0, uiT = 0;
  function frameLoop(now) {
    requestAnimationFrame(frameLoop);
    const dt = lastFrameT ? clamp(now - lastFrameT, 0, 500) : 16;
    lastFrameT = now;
    if (!overlay.width || !overlay.height) resizeOverlay();
    if (state.sourceActive) {
      detectHand(now);
      fpsFrames++; fpsAcc += dt;
      if (fpsAcc >= 500) { state.fps = fpsFrames * 1000 / fpsAcc; fpsFrames = 0; fpsAcc = 0; }
    } else { state.fps = 0; }
    if (state.mode === 'fisico') processAudio();
    drawStageOverlay(now);
    if (now - uiT > 400) {
      uiT = now;
      renderStats();
      updateHud();
      if (state.sourceActive) syncSourceUI();
    }
  }

  /* ---------- controles y eventos ---------- */
  function syncControlValues() {
    const set = (id, v) => { const el = $(id); if (el) el.value = v; };
    set('lapiz-gesto', state.selected.lapizGesto);
    set('ocr-lang', state.selected.ocrLang);
    set('fis-layout', state.selected.fisLayout);
    set('fis-sound', state.selected.fisSound);
    set('fis-sens', state.selected.fisSens);
    set('pan-layout', state.selected.panLayout);
    set('pan-sens', state.selected.panSens);
    setText($('fis-sens-out'), state.selected.fisSens + ' %');
    setText($('pan-sens-out'), state.selected.panSens + ' %');
    const cb = (id, v) => { const el = $(id); if (el) el.checked = !!v; };
    cb('chk-air-trace', state.selected.airTrace);
    cb('chk-fis-zones', state.selected.fisZones);
    cb('chk-pan-keys', state.selected.panKeys);
    setText($('sound-status'), 'Audio inactivo · el movimiento de los dedos basta');
    document.querySelectorAll('[data-lapiz-sub]').forEach((b) => {
      const on = b.dataset.lapizSub === state.selected.lapizSub;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const a = $('sub-aire'), p = $('sub-papel');
    if (a) a.hidden = state.selected.lapizSub !== 'aire';
    if (p) p.hidden = state.selected.lapizSub !== 'papel';
    const cm = $('chk-mirror'); if (cm) cm.checked = state.mirror;
  }
  function wireEvents() {
    document.querySelectorAll('[role="tab"]').forEach((tab, i, arr) => {
      tab.addEventListener('click', () => setMode(tab.dataset.mode));
      tab.addEventListener('keydown', (e) => {
        let ni = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') ni = (i + 1) % arr.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') ni = (i - 1 + arr.length) % arr.length;
        else if (e.key === 'Home') ni = 0;
        else if (e.key === 'End') ni = arr.length - 1;
        if (ni === null) return;
        e.preventDefault();
        arr[ni].focus();
        setMode(arr[ni].dataset.mode);
      });
    });
    document.querySelectorAll('[data-lapiz-sub]').forEach((b) => {
      b.addEventListener('click', () => setLapizSub(b.dataset.lapizSub));
    });

    /* fuente */
    $('btn-cam').addEventListener('click', startCamera);
    $('file-video').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) loadVideoFile(f);
    });
    $('btn-play').addEventListener('click', togglePlay);
    $('btn-stop').addEventListener('click', () => { stopSource(false); toast('Fuente detenida'); });
    $('chk-mirror').addEventListener('change', (e) => {
      state.mirror = !!e.target.checked;
      stage.classList.toggle('mirror', state.mirror);
      addEvent('fuente', 'Espejo ' + (state.mirror ? 'activado' : 'desactivado'),
        state.sourceType === 'camera' ? 'la cámara se muestra y se interpreta en espejo' : 'el video se invierte horizontalmente (texto en espejo)');
      syncSourceUI(); refresh(); updateHud();
    });
    video.addEventListener('play', () => { syncSourceUI(); if (state.sourceActive && state.sourceType === 'video') addEvent('fuente', 'Video en reproducción', state.sourceName); });
    video.addEventListener('pause', () => { syncSourceUI(); if (state.sourceActive && state.sourceType === 'video') addEvent('fuente', 'Video en pausa', state.sourceName); });
    video.addEventListener('ended', () => { syncSourceUI(); if (state.sourceActive) addEvent('fuente', 'Video terminado', state.sourceName); });

    /* lápiz */
    $('lapiz-gesto').addEventListener('change', (e) => {
      state.selected.lapizGesto = e.target.value;
      resetAirState();
      addEvent('ajuste', 'Gesto de aire: ' + (e.target.value === 'pinza' ? 'pinza pulgar-índice' : 'solo índice extendido'),
        'cambia cómo la mano empieza y termina cada trazo del aire');
      refresh();
    });
    $('chk-air-trace').addEventListener('change', (e) => {
      state.selected.airTrace = !!e.target.checked;
      addEvent('ajuste', state.selected.airTrace ? 'Trazo visible' : 'Trazo invisible',
        state.selected.airTrace ? 'se dibuja la trayectoria del índice para depurar' : 'la letra no se dibuja; solo se sigue la yema');
      refresh();
    });
    $('btn-air-rec').addEventListener('click', () => {
      if (!air.strokes.length) { toast('No hay trazos pendientes'); return; }
      finishAirGlyph(false);
    });
    $('btn-air-space').addEventListener('click', airAddSpace);

    /* papel / OCR */
    $('ocr-lang').addEventListener('change', async (e) => {
      state.selected.ocrLang = e.target.value;
      if (tess.worker) {
        const w = tess.worker; tess.worker = null; tess.lang = '';
        try { await w.terminate(); } catch (err) { /* nada */ }
      }
      tessState = 'idle'; updateEngineState();
      setText($('ocr-status'), 'Idioma OCR: ' + ocrLangLabel(state.selected.ocrLang) + ' · se cargará al reconocer.');
      addEvent('ocr', 'Idioma OCR cambiado', ocrLangLabel(state.selected.ocrLang) + ' · Tesseract local se recargará en el siguiente reconocimiento');
      refresh();
    });
    $('btn-ocr-capture').addEventListener('click', ocrFromVideoFrame);
    $('file-image').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) ocrFromImageFile(f);
    });
    $('btn-ocr-sample').addEventListener('click', sampleOcrSheet);

    /* teclado físico a ciegas */
    $('fis-layout').addEventListener('change', (e) => {
      state.selected.fisLayout = e.target.value;
      resetBlindTracks();
      addEvent('ajuste', 'Layout físico: ' + layoutLabel('fisLayout'),
        activeFit('fisico') ? 'la calibración de este layout está disponible' : 'este layout aún no está calibrado');
      updateBlindUI(true);
      refresh(); updateHud();
    });
    $('fis-sound').addEventListener('change', async (e) => {
      const v = e.target.value;
      if (v === 'off') {
        stopAudio(); state.selected.fisSound = 'off';
        addEvent('audio', 'Audio de clics desactivado', 'la pulsación se infiere solo por el movimiento de las yemas');
        refresh(); updateHud();
      } else {
        await setAudioSource(v);
        refresh();
      }
    });
    $('fis-sens').addEventListener('input', (e) => {
      state.selected.fisSens = Number(e.target.value) || 13;
      setText($('fis-sens-out'), state.selected.fisSens + ' %');
      resetBlindTracks();
    });
    $('fis-sens').addEventListener('change', () => {
      addEvent('ajuste', 'Sensibilidad física: ' + state.selected.fisSens + ' %', 'recorrido mínimo de la yema para contar como pulsación, relativo al tamaño de la mano');
    });
    $('chk-fis-zones').addEventListener('change', (e) => {
      state.selected.fisZones = !!e.target.checked;
      addEvent('ajuste', state.selected.fisZones ? 'Zonas físicas visibles' : 'Zonas físicas ocultas',
        state.selected.fisZones ? 'se dibuja la rejilla inferida para comprobar la calibración' : 'no se dibuja nada sobre el teclado: solo se siguen las manos');
    });
    $('btn-fis-cal').addEventListener('click', () => startBlindCal('fisico'));
    $('btn-fis-forget').addEventListener('click', () => forgetBlind('fisico'));

    /* pantalla táctil a ciegas */
    $('pan-layout').addEventListener('change', (e) => {
      state.selected.panLayout = e.target.value;
      resetBlindTracks(); buildVirtualKeyboard();
      addEvent('ajuste', 'Layout de pantalla: ' + layoutLabel('panLayout'),
        activeFit('pantalla') ? 'la calibración de este layout está disponible' : 'este layout aún no está calibrado');
      updateBlindUI(true);
      refresh(); updateHud();
    });
    $('pan-sens').addEventListener('input', (e) => {
      state.selected.panSens = Number(e.target.value) || 12;
      setText($('pan-sens-out'), state.selected.panSens + ' %');
      resetBlindTracks();
    });
    $('pan-sens').addEventListener('change', () => {
      addEvent('ajuste', 'Sensibilidad táctil: ' + state.selected.panSens + ' %', 'recorrido mínimo del dedo hacia la pantalla para contar como toque');
    });
    $('chk-pan-keys').addEventListener('change', (e) => {
      state.selected.panKeys = !!e.target.checked;
      addEvent('ajuste', state.selected.panKeys ? 'Zonas táctiles visibles' : 'Zonas táctiles ocultas',
        state.selected.panKeys ? 'se dibuja la rejilla inferida para comprobar la calibración' : 'la pantalla no se lee ni se dibuja');
    });
    $('btn-pan-cal').addEventListener('click', () => startBlindCal('pantalla'));
    $('btn-pan-forget').addEventListener('click', () => forgetBlind('pantalla'));

    /* resultado */
    $('btn-copy-msg').addEventListener('click', () => copyText(state.message, 'Mensaje copiado'));
    $('btn-export-txt').addEventListener('click', exportTxt);
    $('btn-export-md').addEventListener('click', exportMd);
    $('btn-export-json').addEventListener('click', exportJson);
    $('btn-clear').addEventListener('click', clearAll);
    $('air-alts').addEventListener('click', (e) => {
      const btn = e.target.closest ? e.target.closest('.alt-btn') : null;
      if (!btn) return;
      applyAirCorrection(btn.dataset.alt || '');
    });

    /* puntero sobre el escenario */
    const stagePoint = (e) => {
      const r = stage.getBoundingClientRect();
      return { x: clamp(e.clientX - r.left, 0, r.width), y: clamp(e.clientY - r.top, 0, r.height) };
    };
    overlay.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const p = stagePoint(e);
      if (state.mode === 'lapiz' && state.selected.lapizSub === 'aire') {
        e.preventDefault();
        air.ptrDown = true;
        ptrStroke = beginAirStroke(p.x, p.y, 'puntero');
        air.ptrStroke = ptrStroke;
        try { overlay.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }
      } else if (state.mode === 'fisico') {
        phys.pointer = { x: p.x, y: p.y, t: performance.now() };
      }
    });
    overlay.addEventListener('pointermove', (e) => {
      const p = stagePoint(e);
      phys.pointer = { x: p.x, y: p.y, t: performance.now() };
      if (air.ptrDown && ptrStroke && state.mode === 'lapiz' && state.selected.lapizSub === 'aire') {
        extendAirStroke(ptrStroke, p.x, p.y);
      }
    });
    const endPtr = () => {
      if (!air.ptrDown) return;
      air.ptrDown = false; ptrStroke = null; air.ptrStroke = null;
      if (state.mode === 'lapiz' && state.selected.lapizSub === 'aire') scheduleAirPause();
    };
    overlay.addEventListener('pointerup', endPtr);
    overlay.addEventListener('pointercancel', endPtr);
    overlay.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse' && !air.ptrDown) phys.pointer = null;
    });
  }

  /* ---------- gancho de pruebas (solo con ?test=1) ---------- */
  function exposeTestHook() {
    if (!/[?&]test=1(?:&|$)/.test(location.search)) return;
    window.__trazoTest = {
      feed(hands, now) {
        const res = {
          landmarks: hands.map((h) => h.lm || h.landmarks || h),
          handednesses: hands.map((h) => [{ categoryName: h.role === 'left' ? 'Left' : 'Right', score: 1 }])
        };
        processHandResult(res, typeof now === 'number' ? now : performance.now());
      },
      processHandResult, hand, state, blind, air, typeKey, startBlindCal, cancelBlindCal,
      activeFit, applyAffine, applyH, fitAffine, keyByChar, poseSpecs, keyCandidates,
      videoNormToStage, stageSize: () => ({ w: stageW, h: stageH }),
      setMode, updateBlindUI, refresh, renderStats
    };
  }

  /* ---------- inicio ---------- */
  function init() {
    loadBlindStore();
    buildVirtualKeyboard();
    syncControlValues();
    wireEvents();
    resizeOverlay();
    if (window.ResizeObserver) new ResizeObserver(() => resizeOverlay()).observe(stage);
    else window.addEventListener('resize', resizeOverlay);
    syncModeUI(false);
    updateEngineState();
    refresh();
    renderTimeline();
    updateHud();
    updateBlindUI(false);
    exposeTestHook();
    requestAnimationFrame(frameLoop);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
