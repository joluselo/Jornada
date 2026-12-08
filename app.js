/* Jornada · control horario e imputación de horas
   Datos guardados en este navegador (localStorage) y, si quieres, en un archivo .json (Archivo › Guardar). */
(function () {
  'use strict';

  const APP_VERSION = '21';
  // ───────────────────────── Utilidades ─────────────────────────
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const todayISO = () => iso(new Date());
  const dow = (s) => parse(s).getDay(); // 0 domingo
  const isWeekday = (s) => { const w = dow(s); return w >= 1 && w <= 5; };
  const monday = (s) => { const w = dow(s); return addDays(s, w === 0 ? -6 : 1 - w); };
  const round2 = (x) => Math.round(x * 100) / 100;
  const fnum = (x, dec) => { const f = Math.pow(10, dec == null ? 2 : dec); return (Math.round(x * f) / f).toLocaleString('es-ES', { maximumFractionDigits: dec == null ? 2 : dec }); };
  const fh = (x, dec) => fnum(x || 0, dec) + ' h';
  const sg = (x, dec) => { const r = Math.round(x * 100) / 100; return (r > 0 ? '+' : r < 0 ? '−' : '±') + fh(Math.abs(r), dec); };
  const signCls = (x) => (x > 0.001 ? 'pos' : x < -0.001 ? 'neg' : '');
  const hm = (x) => { let h = Math.floor(x + 1e-9); let m = Math.round((x - h) * 60); if (m === 60) { h++; m = 0; } return h + ':' + pad(m); };
  const hm2 = (x) => { const s = hm(x); return s.length === 4 ? '0' + s : s; };
  const toH = (str) => { if (!str) return NaN; const [h, m] = str.split(':').map(Number); return h + (m || 0) / 60; };
  const dur = (x) => { const h = Math.floor(x); const m = Math.round((x - h) * 60); return h + ' h ' + pad(m) + ' min'; };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const DIAS3 = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const DIA1 = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const MES1 = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  const COLL = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const longDate = (s) => { const d = parse(s); return cap(DIAS[d.getDay()]) + ', ' + d.getDate() + ' de ' + MESES[d.getMonth()]; };
  const shortDate = (s) => { const d = parse(s); return d.getDate() + ' ' + MESES[d.getMonth()].slice(0, 3); };
  const isoWeek = (s) => { const d = parse(s); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7)); const w1 = new Date(d.getFullYear(), 0, 4); return 1 + Math.round(((d - w1) / 864e5 - 3 + ((w1.getDay() + 6) % 7)) / 7); };

  const PALETTE = ['#7C8A64', '#B5835A', '#6F7C8C', '#C2A878', '#8C7480', '#9AA38A', '#A07060', '#5F7A78', '#B49A6A', '#7A6A58', '#8E9C7A', '#A88B7A', '#6B7F95', '#9C8C5C'];
  const hash = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };

  // ───────────────────────── Estado ─────────────────────────
  const KEY = 'jornada.datos.v1';
  const DEFAULT_TASKS = ['Proyecto de Ejecución', 'Proyecto de Ejecución - Planos', 'Proyecto Básico', 'Proyecto Básico - Planos', 'Anteproyecto - Planos', '3D Exterior', '3D Interior', 'Comercialización', 'Comercialización - Fichas', 'Dirección de Obra', 'Proyecto de Actividad', 'Levantamiento', 'Reunión', 'Varios'];
  const DEFAULT_ABS = [
    { name: 'Vacaciones', subtract: false, abbr: 'VAC', color: '#5E6B48' },
    { name: 'Festivo', subtract: false, abbr: 'FES', color: '#9A5634' },
    { name: 'Enfermo', subtract: false, abbr: 'ENF', color: '#7A5F6C' },
    { name: 'Médico', subtract: false, abbr: 'MED', color: '#55657A' },
    { name: 'Asuntos propios', subtract: true, abbr: 'AP', color: '#8A6237' }
  ];
  const ABS_EXTRA = ['#6B6B4A', '#5F7A78', '#7A6A58', '#6B5E7A'];
  function absLook(name) {
    const t = (S.settings.absTypes || []).find((x) => x.name === name) || {};
    const d = DEFAULT_ABS.find((x) => x.name === name) || {};
    return { abbr: (t.abbr || d.abbr || name.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '').slice(0, 3)).toUpperCase(), color: t.color || d.color || ABS_EXTRA[hash(name) % ABS_EXTRA.length] };
  }
  const absPill = (name) => { const l = absLook(name); return `<span class="pill" style="background:${l.color}" title="${esc(name)}">${esc(l.abbr)}</span>`; };
  function defaults() {
    return {
      app: 'Jornada', version: 1,
      settings: {
        jornada: [{ from: '2000-01-01', h: 8 }],
        vacDays: 22, vacByYear: {},
        horario: { m1: '09:00', m2: '14:00', t1: '15:30', t2: '18:30' },
        absTypes: DEFAULT_ABS.map((x) => Object.assign({}, x)),
        tasks: DEFAULT_TASKS.slice(), tasksArchived: [],
        round: 15, timerMax: 6,
        autosave: true
      },
      entries: [], absences: [], adjustments: [], searches: [], projects: {}, running: null
    };
  }
  let S = load();
  let fileHandle = null, fileName = null, dirty = false;

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return normalize(JSON.parse(raw));
    } catch (e) { console.warn(e); }
    return defaults();
  }
  function normalize(d) {
    const def = defaults();
    const out = Object.assign(def, d);
    out.settings = Object.assign(defaults().settings, d.settings || {});
    out.settings.horario = Object.assign(defaults().settings.horario, (d.settings || {}).horario || {});
    if (!Array.isArray(out.settings.jornada) || !out.settings.jornada.length) out.settings.jornada = defaults().settings.jornada;
    out.settings.round = 15; // registros siempre en múltiplos de 15 min
    if (!Array.isArray(out.settings.tasksArchived)) out.settings.tasksArchived = [];
    out.entries = Array.isArray(d.entries) ? d.entries : [];
    out.absences = Array.isArray(d.absences) ? d.absences : [];
    out.adjustments = Array.isArray(d.adjustments) ? d.adjustments : [];
    out.searches = Array.isArray(d.searches) ? d.searches : [];
    for (const t of DEFAULT_ABS) if (!out.settings.absTypes.some((x) => x.name === t.name)) out.settings.absTypes.push(Object.assign({}, t));
    out.projects = d.projects && typeof d.projects === 'object' ? d.projects : {};
    return out;
  }
  let IDX = null;
  function persist(opts) {
    IDX = null;
    if (opts && opts.clean) resetBaseline(); else stamp();
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('No se pudo guardar en el navegador: ' + e.message); }
    if (!(opts && opts.clean)) { dirty = true; maybeAutosave(); scheduleSync(); }
    updateFileBadge();
  }

  // ───────────────────────── Índices y cálculos ─────────────────────────
  function index() {
    if (IDX) return IDX;
    const byDate = new Map();
    const get = (d) => { let o = byDate.get(d); if (!o) { o = { entries: [], abs: [], adj: [] }; byDate.set(d, o); } return o; };
    for (const e of S.entries) get(e.date).entries.push(e);
    for (const a of S.absences) get(a.date).abs.push(a);
    for (const j of S.adjustments || []) get(j.date).adj.push(j);
    for (const o of byDate.values()) o.entries.sort((a, b) => a.start - b.start);
    const years = new Set();
    for (const d of byDate.keys()) years.add(+d.slice(0, 4));
    years.add(new Date().getFullYear());
    IDX = { byDate, years: [...years].sort() };
    return IDX;
  }
  const absType = (name) => S.settings.absTypes.find((t) => t.name === name) || { name, subtract: false };
  function jornadaFor(date) {
    let h = 8;
    const list = S.settings.jornada.slice().sort((a, b) => (a.from < b.from ? -1 : 1));
    for (const j of list) if (j.from <= date) h = j.h;
    return h;
  }
  const curJornada = () => jornadaFor(todayISO());
  const entryHours = (e) => Math.max(0, e.end - e.start);

  /* Bolsa del día = horas trabajadas − horas esperadas.
     Esperadas = jornada en laborables (L–V), 0 en fin de semana.
     Ausencia de día completo que no resta → esperadas 0. Ausencia parcial → resta sus horas de las esperadas.
     Ausencia marcada «resta de la bolsa» (p. ej. Asuntos propios) → no cambia las esperadas. */
  function day(date) {
    const o = index().byDate.get(date) || { entries: [], abs: [], adj: [] };
    const worked = o.entries.reduce((a, e) => a + entryHours(e), 0);
    let expected = isWeekday(date) ? jornadaFor(date) : 0;
    let fullAbs = false;
    for (const a of o.abs) {
      const t = absType(a.type);
      if (t.subtract) continue;
      if (a.hours == null) { expected = 0; fullAbs = true; } else expected = Math.max(0, expected - a.hours);
    }
    const has = o.entries.length > 0 || o.abs.length > 0;
    const adjH = o.adj.reduce((a, j) => a + (+j.hours || 0), 0);
    return { date, entries: o.entries, abs: o.abs, adj: o.adj, adjH, worked, expected, has, fullAbs, bolsa: (has ? worked - expected : 0) + adjH };
  }
  function yearStats(y, until) {
    const end = until || (y === new Date().getFullYear() ? todayISO() : y + '-12-31');
    let bolsa = 0, worked = 0, days = 0;
    const months = Array.from({ length: 12 }, () => ({ worked: 0, bolsa: 0, expected: 0, has: false }));
    const missing = [];
    const first = [...index().byDate.keys()].sort()[0] || todayISO();
    for (let d = y + '-01-01'; d <= end && d.slice(0, 4) === String(y); d = addDays(d, 1)) {
      const x = day(d);
      const m = +d.slice(5, 7) - 1;
      if (x.adjH) { months[m].has = true; }
      if (x.has || x.adjH) { bolsa += x.bolsa; months[m].bolsa += x.bolsa; }
      if (x.has) {
        months[m].has = true;
        worked += x.worked; months[m].worked += x.worked;
        if (x.worked > 0) days++;
        months[m].expected += x.expected;
      } else if (isWeekday(d) && d < todayISO() && d >= first) {
        missing.push(d);
        months[m].expected += jornadaFor(d);
      }
    }
    return { bolsa, worked, days, months, missing };
  }
  function vacTotal(y) { return S.settings.vacByYear[y] != null ? S.settings.vacByYear[y] : S.settings.vacDays; }
  function vacUsed(y) {
    let n = 0; const dates = [];
    for (const a of S.absences) {
      if (a.type !== 'Vacaciones') continue;
      const vy = a.vacYear || +a.date.slice(0, 4);
      if (vy !== y || !isWeekday(a.date)) continue;
      const amt = a.hours == null ? 1 : a.hours / jornadaFor(a.date);
      n += amt; dates.push(a.date);
    }
    return { n: round2(n), dates: dates.sort() };
  }
  function projectNames() {
    const set = new Map();
    for (const e of S.entries) { const p = set.get(e.project) || { name: e.project, hours: 0, last: '' }; p.hours += entryHours(e); if (e.date > p.last) p.last = e.date; set.set(e.project, p); }
    for (const n of Object.keys(S.projects)) if (!set.has(n)) set.set(n, { name: n, hours: 0, last: '' });
    return [...set.values()];
  }
  function activeProjects() {
    return projectNames().filter((p) => !(S.projects[p.name] && S.projects[p.name].archived)).sort((a, b) => (b.last > a.last ? 1 : b.last < a.last ? -1 : a.name.localeCompare(b.name)));
  }
  function colorOf(name) {
    const meta = S.projects[name];
    if (meta && meta.color) return meta.color;
    return PALETTE[hash(name || '') % PALETTE.length];
  }
  function taskNames() {
    const c = new Map();
    for (const t of S.settings.tasks) c.set(t, 0);
    for (const e of S.entries) if (e.task) c.set(e.task, (c.get(e.task) || 0) + 1);
    const arch = new Set(S.settings.tasksArchived || []);
    return [...c.entries()].filter((x) => !arch.has(x[0])).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  }
  function recentCombos(n) {
    const seen = new Set(); const out = [];
    const list = S.entries.slice().sort((a, b) => (a.date + hm2(a.start) < b.date + hm2(b.start) ? 1 : -1));
    for (const e of list) {
      const k = e.project + '|' + (e.task || '');
      if (seen.has(k) || (S.projects[e.project] && S.projects[e.project].archived) || (S.settings.tasksArchived || []).includes(e.task)) continue;
      seen.add(k); out.push({ project: e.project, task: e.task || '' });
      if (out.length >= n) break;
    }
    return out;
  }
  const shortProj = (p) => p.replace(/^\d{2}-\d{3}\s+/, '');
  const shortTask = (t) => (t || '').replace(/^Proyecto (de )?/, '').replace(/ - Planos$/, '');

  // ───────────────────────── Archivo (Nuevo / Abrir / Guardar) ─────────────────────────
  const hasFS = 'showSaveFilePicker' in window && 'showOpenFilePicker' in window;
  const FILE_TYPES = [{ description: 'Registro de jornada (JSON)', accept: { 'application/json': ['.json'] } }];

  // Guardar el «handle» del archivo en IndexedDB para recordarlo entre sesiones
  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('jornada', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function kvSet(k, v) { try { const db = await idb(); await new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); } catch (e) { /* sin IndexedDB */ } }
  async function kvGet(k) { try { const db = await idb(); return await new Promise((res) => { const r = db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }); } catch (e) { return null; } }

  function snapshot() {
    return JSON.stringify(Object.assign({}, S, { app: 'Jornada', version: 1, savedAt: new Date().toISOString() }), null, 1);
  }
  async function writeTo(handle) {
    if (handle.queryPermission && (await handle.queryPermission({ mode: 'readwrite' })) !== 'granted') {
      if ((await handle.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('Sin permiso para escribir en el archivo.');
    }
    const w = await handle.createWritable();
    await w.write(snapshot());
    await w.close();
  }
  function download(name, text, type) {
    const blob = new Blob([text], { type: type || 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function fileSave() {
    if (fileHandle) {
      try { await writeTo(fileHandle); dirty = false; updateFileBadge(); toast('Guardado en ' + fileName); return; }
      catch (e) { if (e.name === 'AbortError') return; toast(e.message); }
    }
    return fileSaveAs();
  }
  async function fileSaveAs() {
    const suggested = 'ControlHoras_' + todayISO() + '.json';
    if (hasFS) {
      try {
        const h = await window.showSaveFilePicker({ suggestedName: suggested, types: FILE_TYPES });
        await writeTo(h);
        fileHandle = h; fileName = h.name; dirty = false; kvSet('file', h);
        updateFileBadge(); toast('Guardado en ' + fileName);
      } catch (e) { if (e.name !== 'AbortError') toast('No se pudo guardar: ' + e.message); }
    } else {
      download(suggested, snapshot());
      fileName = suggested; dirty = false; updateFileBadge();
      toast('Archivo descargado: ' + suggested);
    }
  }
  function loadData(obj, name, handle) {
    if (!obj || typeof obj !== 'object' || (!Array.isArray(obj.entries) && !obj.settings)) throw new Error('El archivo no es un registro de Jornada.');
    S = normalize(obj);
    if (DC.enabled) { DC.enabled = false; saveDC(); setDS('idle', ''); }
    fileHandle = handle || null; fileName = name; dirty = false;
    if (handle) kvSet('file', handle); else kvSet('file', null);
    persist({ clean: true });
    route();
    toast('Abierto: ' + name + ' · ' + S.entries.length + ' registros');
  }
  async function fileOpen() {
    if (DC.enabled && !confirm('Abrir un archivo sustituye los datos de este dispositivo y desconecta aquí Google Drive. Para unir datos usa «Combinar». ¿Continuar?')) return;
    if (dirty && !confirm('Hay cambios sin guardar en archivo. ¿Abrir otro archivo de todos modos? (Los datos actuales se sustituirán)')) return;
    if (hasFS) {
      try {
        const [h] = await window.showOpenFilePicker({ types: FILE_TYPES, multiple: false });
        const f = await h.getFile();
        loadData(JSON.parse(await f.text()), h.name, h);
      } catch (e) { if (e.name !== 'AbortError') toast('No se pudo abrir: ' + e.message); }
    } else {
      pickFile('.json,application/json', async (f) => {
        try { loadData(JSON.parse(await f.text()), f.name, null); } catch (e) { toast('No se pudo abrir: ' + e.message); }
      });
    }
  }
  function pickFile(accept, cb) {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept;
    i.onchange = () => { if (i.files[0]) cb(i.files[0]); };
    i.click();
  }

  /* Combinar: añade los datos de otro archivo (p. ej. del móvil) sin borrar nada ni duplicar */
  function mergeData(obj, name) {
    if (!obj || typeof obj !== 'object' || (!Array.isArray(obj.entries) && !Array.isArray(obj.absences))) throw new Error('El archivo no es un registro de Jornada.');
    const k = (e) => [e.date, round2(e.start), round2(e.end), (e.project || '').trim().toLowerCase(), (e.task || '').trim().toLowerCase()].join('|');
    const have = new Set(S.entries.map(k)), haveId = new Set(S.entries.map((e) => e.id));
    let addE = 0, overl = new Set();
    for (const e of obj.entries || []) {
      if (!e || !e.date || !(e.end > e.start) || have.has(k(e))) continue;
      if (S.entries.some((x) => x.date === e.date && e.start < x.end - 0.001 && e.end > x.start + 0.001)) overl.add(e.date);
      const n = Object.assign({}, e); if (!n.id || haveId.has(n.id)) n.id = uid();
      S.entries.push(n); have.add(k(e)); haveId.add(n.id); addE++;
    }
    const ka = (a) => a.date + '|' + a.type;
    const haveA = new Set(S.absences.map(ka));
    let addA = 0;
    for (const a of obj.absences || []) {
      if (!a || !a.date || haveA.has(ka(a))) continue;
      S.absences.push(Object.assign({}, a, { id: uid() })); haveA.add(ka(a)); addA++;
    }
    const kj = (j) => j.date + '|' + j.hours + '|' + (j.reason || '');
    const haveJ = new Set((S.adjustments || []).map(kj));
    for (const j of obj.adjustments || []) { if (!j || !j.date || haveJ.has(kj(j))) continue; S.adjustments.push(Object.assign({}, j, { id: uid() })); haveJ.add(kj(j)); addA++; }
    if (!Array.isArray(S.searches)) S.searches = [];
    for (const q of obj.searches || []) if (q && q.name && !S.searches.some((x) => x.name === q.name)) S.searches.push(Object.assign({}, q, { id: uid() }));
    let addP = 0;
    for (const [n, meta] of Object.entries(obj.projects || {})) { if (!S.projects[n]) { S.projects[n] = meta; addP++; } }
    if (!S.running && obj.running) S.running = obj.running;
    const tasks = new Set(S.settings.tasks); for (const t of ((obj.settings || {}).tasks || [])) tasks.add(t); S.settings.tasks = [...tasks];
    persist(); route();
    const ov = [...overl].sort();
    openDialog(`<h2>Combinado ${esc(name)}</h2>
      <p>Se han añadido <strong>${addE}</strong> registros de horas y <strong>${addA}</strong> ausencias${addP ? ' y ' + addP + ' proyectos' : ''}. Los que ya tenías no se han tocado y los repetidos se han saltado. Tus ajustes se mantienen.</p>
      ${ov.length ? `<p class="small"><strong class="neg">Revisa:</strong> ${ov.length === 1 ? 'el día' : 'los días'} ${ov.map((d) => `<a href="#/hoy?d=${d}" data-close>${shortDate(d)} ${d.slice(0, 4)}</a>`).join(', ')} ${ov.length === 1 ? 'tiene' : 'tienen'} horas que se solapan (quizá la misma tarea con horas distintas en cada dispositivo).</p>` : ''}
      <p class="small muted">Pulsa Guardar para dejar el resultado en tu archivo.</p>
      <div class="row end" style="margin-top:12px"><button class="btn primary" data-close>Entendido</button></div>`);
  }
  async function fileMerge() {
    const run = async (f, name) => { try { mergeData(JSON.parse(await f.text()), name); } catch (e) { toast('No se pudo combinar: ' + e.message); } };
    if (hasFS) {
      try { const [h] = await window.showOpenFilePicker({ types: FILE_TYPES, multiple: false }); await run(await h.getFile(), h.name); }
      catch (e) { if (e.name !== 'AbortError') toast('No se pudo combinar: ' + e.message); }
    } else pickFile('.json,application/json', (f) => run(f, f.name));
  }
  function fileNew() {
    openDialog(`
      <h2>Nuevo registro</h2>
      <p class="muted">Empieza un registro vacío. ${dirty ? '<strong class="neg">Hay cambios sin guardar en archivo:</strong> guárdalos antes si los quieres conservar.' : 'El registro actual seguirá en su archivo si lo guardaste.'}</p>
      <label class="switch"><input type="checkbox" id="nk" checked> Conservar ajustes (jornada, vacaciones, horario, tipos)</label>
      <label class="switch"><input type="checkbox" id="np"> Conservar la lista de proyectos</label>
      <div class="row end" style="margin-top:16px"><button class="btn ghost" data-close>Cancelar</button>${dirty ? '<button class="btn" id="nsave">Guardar primero</button>' : ''}<button class="btn primary" id="nok">Crear nuevo</button></div>`,
    (dlg) => {
      const ns = $('#nsave', dlg);
      if (ns) ns.onclick = async () => { await fileSave(); if (!dirty) ns.remove(); };
      $('#nok', dlg).onclick = () => {
        const keepS = $('#nk', dlg).checked, keepP = $('#np', dlg).checked;
        const n = defaults();
        if (keepS) n.settings = S.settings;
        if (keepP) { n.projects = Object.assign({}, S.projects); for (const p of projectNames()) n.projects[p.name] = n.projects[p.name] || {}; }
        if (DC.enabled) { DC.enabled = false; saveDC(); setDS('idle', ''); }
        S = n; fileHandle = null; fileName = null; kvSet('file', null);
        persist({ clean: true }); dirty = false; updateFileBadge();
        closeDialog(); go('#/hoy'); toast('Registro nuevo creado');
      };
    });
  }
  let autosaveTimer = null;
  function maybeAutosave() {
    if (!fileHandle || !S.settings.autosave) return;
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(async () => {
      try {
        if (fileHandle.queryPermission && (await fileHandle.queryPermission({ mode: 'readwrite' })) !== 'granted') return; // necesita un clic en Guardar
        await writeTo(fileHandle); dirty = false; updateFileBadge();
      } catch (e) { /* se queda como «sin guardar» */ }
    }, 800);
  }
  async function flushFile() {
    clearTimeout(autosaveTimer);
    if (!fileHandle || !S.settings.autosave || !dirty) return;
    try {
      if (fileHandle.queryPermission && (await fileHandle.queryPermission({ mode: 'readwrite' })) !== 'granted') return;
      await writeTo(fileHandle); dirty = false; updateFileBadge();
    } catch (e) { /* queda en el navegador */ }
  }
  function updateFileBadge() {
    const t = (fileName ? esc(fileName) : 'Sin archivo') + (dirty ? ' · <span class="neg">sin guardar</span>' : fileName ? ' · guardado' : '');
    document.querySelectorAll('[data-filebadge]').forEach((el) => { el.innerHTML = t; });
  }

  // ───────────────────────── Importar Excel ─────────────────────────
  const ABS_RE = /^(vacaciones|festivo|enfermo|m[eé]dico|asuntos propios|baja)\b/i;
  function absFromLabel(label) {
    const m = ABS_RE.exec(label.trim());
    if (!m) return null;
    const k = m[1].toLowerCase();
    const type = k === 'vacaciones' ? 'Vacaciones' : k === 'festivo' ? 'Festivo' : k.startsWith('enfermo') || k === 'baja' ? 'Enfermo' : k.startsWith('m') ? 'Médico' : 'Asuntos propios';
    const paren = /\(([^)]*)\)/.exec(label);
    const yr = /vacaciones\s+(\d{4})/i.exec(label);
    let note = paren ? paren[1].trim() : label.replace(ABS_RE, '').trim();
    if (yr) note = '';
    return { type, note, vacYear: yr ? +yr[1] : null };
  }
  const serialToISO = (n) => { const d = new Date(Math.round((n - 25569) * 864e5)); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
  const timeVal = (v) => { if (v == null || v === '') return null; if (typeof v === 'string') { if (v.includes(':')) return toH(v); v = Number(v.replace(',', '.')); } if (isNaN(v)) return null; return v > 0 && v < 1 ? round2(v * 24) : v; };

  async function parseExcel(buf) {
    const sheets = await window.XLSXLite.readWorkbook(buf);
    const entries = [], absences = [], skipped = [];
    let excelBolsa = 0, excelBolsaRows = 0;
    for (const sh of sheets) {
      const rows = sh.rows;
      let hi = rows.findIndex((r) => r && r.some((c) => typeof c === 'string' && /^fecha$/i.test(c.trim())));
      if (hi < 0) continue;
      const head = rows[hi].map((c) => String(c || '').trim().toLowerCase());
      const col = (re, def) => { const i = head.findIndex((h) => re.test(h)); return i >= 0 ? i : def; };
      const cF = col(/^fecha/, 0), cI = col(/inicio/, 2), cE = col(/fin/, 3), cH = col(/^horas/, 4), cP = col(/proyecto/, 5), cT = col(/tarea/, 6), cN = col(/nota/, 7), cB = col(/bolsa/, -1);
      const sheetRows = [];
      for (let i = hi + 1; i < rows.length; i++) {
        const r = rows[i]; if (!r) continue;
        let f = r[cF];
        if (f == null || f === '') continue;
        let date = null;
        if (typeof f === 'number') date = serialToISO(f);
        else { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(f) || /^(\d{4})-(\d{2})-(\d{2})/.exec(f); if (m) date = m[1].length === 4 ? m[1] + '-' + m[2] + '-' + m[3] : m[3] + '-' + pad(m[2]) + '-' + pad(m[1]); }
        if (!date) continue;
        const proj = r[cP] != null ? String(r[cP]).trim() : '';
        const task = r[cT] != null ? String(r[cT]).trim() : '';
        const notes = r[cN] != null ? String(r[cN]).trim() : '';
        const s = timeVal(r[cI]), e = timeVal(r[cE]);
        const hrs = typeof r[cH] === 'number' ? r[cH] : null;
        if (cB >= 0 && typeof r[cB] === 'number') { excelBolsa += r[cB]; excelBolsaRows++; }
        if (!proj && s == null && e == null) continue;
        sheetRows.push({ date, proj, task, notes, s, e, hrs, sheet: sh.name, row: i + 1 });
      }
      // días con trabajo
      const workDays = new Set(sheetRows.filter((x) => !absFromLabel(x.proj) && x.s != null && x.e != null).map((x) => x.date));
      for (const x of sheetRows) {
        const ab = x.proj ? absFromLabel(x.proj) : null;
        if (ab) {
          if (!isWeekday(x.date) && x.s == null) continue; // ausencias en fin de semana no cuentan
          const partial = workDays.has(x.date);
          absences.push({ id: uid(), date: x.date, type: ab.type, note: ab.note, vacYear: ab.type === 'Vacaciones' ? (ab.vacYear || +x.date.slice(0, 4)) : null, hours: partial ? 0 : null });
          if (x.s != null && x.e != null && x.e > x.s) entries.push({ id: uid(), date: x.date, start: x.s, end: x.e, project: 'Varios', task: x.task, notes: [x.proj, x.notes].filter(Boolean).join(' · ') });
          continue;
        }
        if (x.s == null || x.e == null || !(x.e > x.s)) { skipped.push(x); continue; }
        entries.push({ id: uid(), date: x.date, start: x.s, end: x.e, project: x.proj || 'Sin proyecto', task: x.task, notes: x.notes });
      }
    }
    return { entries, absences, skipped, excelBolsa, excelBolsaRows };
  }

  function importExcelFlow() {
    pickFile('.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', async (f) => {
      let res;
      try { toast('Leyendo ' + f.name + '…'); res = await parseExcel(await f.arrayBuffer()); }
      catch (e) { toast('No se pudo leer el Excel: ' + e.message); return; }
      const dates = new Set([...res.entries.map((e) => e.date), ...res.absences.map((a) => a.date)]);
      const sorted = [...dates].sort();
      const overlap = [...dates].filter((d) => index().byDate.has(d)).length;
      const hours = res.entries.reduce((a, e) => a + entryHours(e), 0);
      const byD = new Map();
      for (const e of res.entries) { const l = byD.get(e.date) || []; l.push(e); byD.set(e.date, l); }
      const overlaps = [...byD.entries()].filter(([, l]) => l.some((a, i) => l.some((b, j) => j > i && a.start < b.end - 0.001 && b.start < a.end - 0.001))).map(([d]) => d).sort();
      openDialog(`
        <h2>Importar ${esc(f.name)}</h2>
        <div class="fields" style="margin-bottom:12px">
          <div><div class="lbl">Registros de horas</div><div class="serif" style="font-size:24px;font-weight:600">${res.entries.length.toLocaleString('es-ES')}</div></div>
          <div><div class="lbl">Horas</div><div class="serif" style="font-size:24px;font-weight:600">${fh(hours, 1)}</div></div>
          <div><div class="lbl">Ausencias</div><div class="serif" style="font-size:24px;font-weight:600">${res.absences.length}</div></div>
          <div><div class="lbl">Días</div><div class="serif" style="font-size:24px;font-weight:600">${dates.size}</div></div>
        </div>
        <p class="muted small">Del ${sorted.length ? shortDate(sorted[0]) + ' ' + sorted[0].slice(0, 4) : '—'} al ${sorted.length ? shortDate(sorted[sorted.length - 1]) + ' ' + sorted[sorted.length - 1].slice(0, 4) : '—'}.
        ${overlap ? `<strong>${overlap} de esos días ya tienen datos aquí:</strong> se sustituirán por los del Excel.` : 'Ninguno de esos días tiene datos todavía.'}
        ${overlaps.length ? ` <strong class="neg">Aviso:</strong> ${overlaps.length === 1 ? 'el día' : 'los días'} ${overlaps.map((d) => shortDate(d) + ' ' + d.slice(0, 4)).join(', ')} ${overlaps.length === 1 ? 'tiene' : 'tienen'} horas solapadas en el Excel (¿fecha repetida?). Se importan igual; revísalos luego en Hoy.` : ''}
        ${res.skipped.length ? ` Se omiten ${res.skipped.length} filas sin hora de inicio o fin.` : ''}</p>
        <p class="muted small">Las filas «Vacaciones AAAA», «Festivo (…)», «Enfermo», «Médico» y «Asuntos propios» pasan a Ausencias. La bolsa se recalcula con las reglas de Ajustes.</p>
        <div class="row end" style="margin-top:16px"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="iok">Importar</button></div>`,
      (dlg) => {
        $('#iok', dlg).onclick = () => {
          S.entries = S.entries.filter((e) => !dates.has(e.date)).concat(res.entries);
          S.absences = S.absences.filter((a) => !dates.has(a.date)).concat(res.absences);
          persist(); closeDialog(); route();
          toast('Importados ' + res.entries.length + ' registros y ' + res.absences.length + ' ausencias');
        };
      });
    });
  }

  function exportCSV(from, to, name) {
    const rows = exportRows(from, to, false);
    const csv = '\uFEFF' + rows.map((r) => r.map((c) => { const s = String(c); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';')).join('\r\n');
    download(name, csv, 'text/csv;charset=utf-8');
  }
  function exportRows(from, to, numeric) {
    const rows = [['Fecha', 'Día', 'Hora inicio', 'Hora fin', 'Horas', 'Proyecto', 'Tipo de tarea', 'Notas', 'Bolsa']];
    const n = (x) => (x == null ? '' : numeric ? round2(x) : String(round2(x)).replace('.', ','));
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const x = day(d);
      if (!x.has && !x.adjH) continue;
      const lines = [];
      for (const j of x.adj) lines.push([d, DIAS[dow(d)], '', '', '', 'Ajuste de bolsa', '', j.reason || '', '']);
      for (const a of x.abs) lines.push([d, DIAS[dow(d)], '', '', a.hours ? n(a.hours) : '', a.type === 'Vacaciones' ? 'Vacaciones ' + (a.vacYear || d.slice(0, 4)) : a.type + (a.note ? ' (' + a.note + ')' : ''), '', '', '']);
      for (const e of x.entries) lines.push([d, DIAS[dow(d)], n(e.start), n(e.end), n(entryHours(e)), e.project, e.task || '', e.notes || '', '']);
      lines[lines.length - 1][8] = n(x.bolsa);
      rows.push(...lines);
    }
    return rows;
  }

  // ───────────────────────── UI genérica ─────────────────────────
  const ICON = {
    hoy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    semana: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
    proyectos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/></svg>',
    ausencias: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 19c3-6 13-6 16 0M12 4v9M8 8c1-3 7-3 8 0"/></svg>',
    analisis: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/></svg>',
    ajustes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
    edit: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
    del: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/></svg>',
    copy: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
    prev: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    next: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    logo: '<svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><circle cx="14" cy="14" r="12" fill="none" stroke="#2B2722" stroke-width="1.6" stroke-dasharray="62 14" transform="rotate(-50 14 14)"/><circle cx="14" cy="14" r="2.4" fill="#9A5634"/></svg>'
  };
  const NAV = [['hoy', 'Hoy'], ['semana', 'Semana'], ['proyectos', 'Proyectos'], ['ausencias', 'Ausencias'], ['analisis', 'Análisis e informes'], ['ajustes', 'Ajustes']];

  let toastT = null;
  function toast(msg) {
    let t = $('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200);
  }
  function openDialog(html, init) {
    let d = $('#dlg');
    d.innerHTML = '<form method="dialog" onsubmit="return false">' + html + '</form>';
    d.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => closeDialog(); });
    if (init) init(d);
    if (!d.open) d.showModal();
    const first = d.querySelector('input,select,textarea'); if (first) first.focus();
  }
  function closeDialog() { const d = $('#dlg'); if (d.open) d.close(); }
  function go(h) { if (location.hash === h) route(); else location.hash = h; }

  function qs() {
    const h = location.hash || '#/hoy';
    const [path, q] = h.slice(2).split('?');
    const p = new URLSearchParams(q || '');
    return { path: path || 'hoy', p };
  }

  // ───────────────────────── Marco ─────────────────────────
  function frame(active, content) {
    const y = new Date().getFullYear();
    const st = yearStats(y);
    const vu = vacUsed(y), vt = vacTotal(y);
    const nav = NAV.map(([k, l]) => `<a href="#/${k}" class="${active === k ? 'on' : ''}"${active === k ? ' aria-current="page"' : ''}>${ICON[k]}<span>${l}</span></a>`).join('');
    const bnav = NAV.filter(([k]) => k !== 'ajustes').map(([k, l]) => `<a href="#/${k}" class="${active === k ? 'on' : ''}">${ICON[k]}<span>${k === 'analisis' ? 'Análisis' : l}</span></a>`).join('') + `<a href="#/ajustes" class="${active === 'ajustes' ? 'on' : ''}">${ICON.ajustes}<span>Ajustes</span></a>`;
    return `
    <div class="shell">
      <aside class="side">
        <div class="brand">${ICON.logo}<span>Jornada</span></div>
        <nav class="nav" aria-label="Secciones">${nav}</nav>
        <div class="stat"><span class="upper">Bolsa de horas ${y}</span><span class="big num ${signCls(st.bolsa)}">${sg(st.bolsa, 1)}</span><span class="small muted">Jornada: ${fnum(curJornada(), 2)} h/día · <a href="#/ajustes">Ajustes</a></span></div>
        <div class="stat"><span class="upper">Vacaciones ${y}</span><span class="big num">${fnum(vu.n, 1)} <span style="font-family:var(--sans);font-size:15px;font-weight:400;color:var(--stone)">de ${vt} días</span></span><a class="small" href="#/ausencias">Ver ausencias</a></div>
        <div class="stat"><span class="upper">Archivo</span><span class="small" data-filebadge></span><span class="small" data-drivebadge></span><button class="btn sm moss" data-act="drive-connect" data-driveconnect hidden>Conectar con Drive</button>
          <div class="row" style="gap:6px"><button class="btn sm" data-act="file-new">Nuevo</button><button class="btn sm" data-act="file-open">Abrir</button><button class="btn sm primary" data-act="file-save">Guardar</button><button class="btn sm ghost" data-act="file-merge" title="Une los datos de otro archivo con los actuales">Combinar…</button></div>
        </div>
      </aside>
      <main class="main" id="main">${content}</main>
      <nav class="bottomnav" aria-label="Secciones">${bnav}</nav>
    </div>`;
  }

  // ───────────────────────── Vista: Hoy ─────────────────────────
  let form = null; // estado del formulario de imputación
  const DRAFT = 'jornada.borrador.v1';
  function saveDraft() { try { if (form) localStorage.setItem(DRAFT, JSON.stringify(form)); } catch (e) { /* lleno */ } }
  function loadDraft() { try { return JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch (e) { return null; } }
  function clearDraft() { try { localStorage.removeItem(DRAFT); } catch (e) { /* nada */ } }
  function suggestTimes(date) {
    const h = S.settings.horario;
    const x = day(date);
    const last = x.entries.length ? x.entries[x.entries.length - 1].end : null;
    let start = last != null ? last : toH(h.m1);
    if (last != null && Math.abs(last - toH(h.m2)) < 0.01) start = toH(h.t1);
    let end;
    if (start < toH(h.m2) - 0.01) end = toH(h.m2);
    else if (start < toH(h.t2) - 0.01) end = toH(h.t2);
    else end = Math.min(start + 1, 23.99);
    if (date === todayISO()) { const now = new Date(); const nh = now.getHours() + now.getMinutes() / 60; if (start < nh && end > nh + 0.25 && last != null) end = roundH(nh); }
    start = roundH(start); end = roundH(end); if (end <= start) end = start + 0.25;
    return { start: hm2(start), end: hm2(end) };
  }
  const roundH = (x) => { const r = (S.settings.round || 15) / 60; return Math.round(x / r) * r; };
  function resetForm(date, keep) {
    const t = suggestTimes(date);
    const rc = recentCombos(1)[0] || { project: '', task: '' };
    form = Object.assign({ date, project: rc.project, task: rc.task, notes: '' }, keep || {}, t, { notes: '' });
  }

  function viewHoy(p) {
    const date = p.get('d') || todayISO();
    if (!form) { const d = loadDraft(); if (d && d.date === date) form = d; }
    if (!form || form.date !== date) resetForm(date, form ? { project: form.project, task: form.task } : null);
    const x = day(date);
    const mon = monday(date);
    const week = Array.from({ length: 7 }, (_, i) => addDays(mon, i)).map((d) => {
      const y = day(d);
      let sub = '—', abs = false;
      let label = sub;
      if (y.abs.length && !y.worked) { sub = absPill(y.abs[0].type); label = y.abs.map((a) => a.type).join(', '); abs = true; }
      else if (y.worked) { sub = fnum(y.worked, 2); label = fh(y.worked); }
      return `<button class="wd ${d === date ? 'on' : ''} ${d === todayISO() ? 'today' : ''} ${isWeekday(d) ? '' : 'we'}" data-go="#/hoy?d=${d}" aria-label="${DIAS[dow(d)]} ${parse(d).getDate()}, ${esc(label)}" title="${esc(label)}"><span class="d">${DIA1[dow(d)]}</span><span class="n">${parse(d).getDate()}</span><span class="s ${abs ? 'abs' : ''}">${sub}</span></button>`;
    }).join('');

    const prog = x.expected ? Math.min(100, (x.worked / x.expected) * 100) : (x.worked ? 100 : 0);
    const r = S.running;
    let runH = 0;
    if (r) runH = (Date.now() - new Date(r.startTs).getTime()) / 36e5;
    const timerCard = r ? `
      <div class="card dark timer" aria-live="polite">
        <div class="row between"><span class="small muted">En curso desde ${hm(r.start)}${r.date !== todayISO() ? ' del ' + shortDate(r.date) : ''}</span><span class="pulse" aria-hidden="true"></span></div>
        <div style="font-weight:600;display:flex;gap:8px;align-items:center"><span class="dot" style="background:${colorOf(r.project)}"></span>${esc(r.project)}</div>
        <div class="small muted">${esc(r.task || '')}${r.notes ? ' · ' + esc(r.notes) : ''}</div>
        <div class="clock num" id="clock">${dur(runH)}</div>
        <div class="row"><button class="btn moss" data-act="stop">Detener y guardar</button><button class="btn sm ghost" style="color:#D9D0C2" data-act="cancel-run">Descartar</button></div>
      </div>` : `
      <div class="card timer">
        <span class="small muted">Cronómetro</span>
        <div class="muted">Nada en marcha. Elige proyecto y pulsa <strong>Iniciar ahora</strong>, o toca una tarea reciente.</div>
      </div>`;

    const combos = recentCombos(6);
    const quick = combos.map((c, i) => `<button class="chip" data-act="quick" data-i="${i}" title="${esc(c.project + ' · ' + c.task)}"><span class="dot" style="background:${colorOf(c.project)}"></span>${esc(shortProj(c.project))}${c.task ? ' · ' + esc(shortTask(c.task)) : ''}</button>`).join('');
    const projs = activeProjects();
    const fs = toH(form.start), fe = toH(form.end);
    const fdur = fe > fs ? fh(fe - fs) : '';

    const tlRun = r && r.date === date ? { start: r.start, end: Math.min(24, r.start + Math.max(runH, 0.1)), project: r.project } : null;
    const tl = tlBuild(date, x.entries, tlRun);
    const absRows = x.abs.map((a) => `
      <div class="entry abs"><span class="t">${a.hours == null ? 'Día completo' : fh(a.hours)}</span>
        <div style="min-width:0"><div class="p">${absPill(a.type)}<span>${esc(a.type)}${a.type === 'Vacaciones' ? ' ' + (a.vacYear || date.slice(0, 4)) : ''}</span></div><div class="sub">${esc(a.note || (absType(a.type).subtract ? 'Resta de la bolsa' : 'No resta de la bolsa'))}</div></div>
        <span></span>
        <div class="acts"><button class="btn ghost icon" data-act="edit-abs" data-id="${a.id}" aria-label="Editar ausencia">${ICON.edit}</button><button class="btn ghost icon" data-act="del-abs" data-id="${a.id}" aria-label="Quitar ausencia">${ICON.del}</button></div></div>`).join('');
    const rows = x.entries.map((e) => `
      <div class="entry"><span class="t num">${hm(e.start)} – ${hm(e.end)}</span>
        <div style="min-width:0"><div class="p"><span class="dot" style="background:${colorOf(e.project)}"></span><span>${esc(e.project)}</span></div><div class="sub">${esc(e.task || '')}${e.notes ? ' · ' + esc(e.notes) : ''}</div></div>
        <span class="h num">${fh(entryHours(e))}</span>
        <div class="acts"><button class="btn ghost icon" data-act="dup" data-id="${e.id}" aria-label="Repetir esta tarea" title="Repetir">${ICON.copy}</button><button class="btn ghost icon" data-act="edit" data-id="${e.id}" aria-label="Editar">${ICON.edit}</button><button class="btn ghost icon" data-act="del" data-id="${e.id}" aria-label="Borrar">${ICON.del}</button></div></div>`).join('');
    const d0 = parse(date);

    return `
      <div class="head">
        <div><p class="eyebrow">Semana ${isoWeek(date)} · ${MESES[d0.getMonth()]} ${d0.getFullYear()}</p><h1>${longDate(date)}</h1></div>
        <div class="row weekrow" style="gap:6px">
          <button class="btn icon ghost" data-go="#/hoy?d=${addDays(date, -7)}" aria-label="Semana anterior">${ICON.prev}</button>
          <div class="week">${week}</div>
          <button class="btn icon ghost" data-go="#/hoy?d=${addDays(date, 7)}" aria-label="Semana siguiente">${ICON.next}</button>
          <label class="hide-m" style="display:flex"><span class="sr" hidden>Ir a fecha</span><input class="input" type="date" value="${date}" data-act="pick-date" aria-label="Ir a fecha" style="width:150px"></label>
          <button class="btn sm hide-m" ${date !== todayISO() ? 'data-go="#/hoy"' : 'disabled'}>Hoy</button>
        </div>
      </div>

      <div class="note row between" data-driveconnect hidden><span>Google Drive está desconectado en este dispositivo: conéctalo para traer los últimos cambios.</span><button class="btn sm moss" data-act="drive-connect">Conectar</button></div>
      <div class="grid">
        <div class="card"><span class="small muted">Registrado ${date === todayISO() ? 'hoy' : 'este día'}</span><span class="val num">${fh(x.worked)} <small>de ${fh(x.expected)}</small></span><div class="bar"><i style="width:${prog}%"></i></div></div>
        <div class="card"><span class="small muted">Bolsa del día</span><span class="val num ${signCls(x.bolsa)}">${x.has || x.adjH ? sg(x.bolsa) : '—'}</span><span class="small muted">${x.fullAbs ? 'Ausencia: no resta' : !isWeekday(date) ? 'Fin de semana: todo suma' : 'Trabajado − jornada de ' + fh(jornadaFor(date))}</span></div>
        ${timerCard}
      </div>

      <div class="card pad">
        <div class="row between"><h2>Imputar horas</h2><span class="small muted hide-m">La hora de inicio continúa donde terminó el último registro</span></div>
        ${quick ? `<div><div class="lbl" style="margin-bottom:8px">${r && date === todayISO() ? 'Cambiar de tarea · un toque cierra la actual y empieza esta a la misma hora' : 'Recientes · un toque para empezar ahora'}</div><div class="chips scrollx">${quick}</div></div>` : ''}
        <div class="fields">
          <div class="field wide"><label for="f-p">Proyecto</label><input class="input" id="f-p" list="dl-p" value="${esc(form.project)}" placeholder="26-001 Nombre del proyecto" data-f="project" autocomplete="off"></div>
          <div class="field wide"><label for="f-t">Tipo de tarea</label><input class="input" id="f-t" list="dl-t" value="${esc(form.task)}" data-f="task" autocomplete="off"></div>
          <div class="field"><label for="f-s">Desde</label><input class="input num" id="f-s" type="time" step="900" value="${form.start}" data-f="start"></div>
          <div class="field"><label for="f-e">Hasta</label><input class="input num" id="f-e" type="time" step="900" value="${form.end}" data-f="end"></div>
        </div>
        <div class="field"><label for="f-n">Notas (opcional)</label><input class="input" id="f-n" value="${esc(form.notes)}" data-f="notes" placeholder="Qué has hecho"></div>
        <div class="row">
          <button class="btn primary" data-act="add" id="addbtn">Añadir <span id="fdur">${fdur}</span></button>
          ${date === todayISO() ? `<button class="btn" data-act="start"${r ? ' disabled title="Ya hay un cronómetro en marcha"' : ''}>Iniciar ahora</button>` : ''}
          <span style="flex:1"></span>
          <button class="btn ghost" data-act="absence">Marcar ausencia</button>
        </div>
        <datalist id="dl-p">${projs.map((q) => `<option value="${esc(q.name)}">`).join('')}</datalist>
        <datalist id="dl-t">${taskNames().map((t) => `<option value="${esc(t)}">`).join('')}</datalist>
      </div>

      <div class="card pad">
        <div class="row between"><h2>El día</h2><span class="small muted">${x.entries.length} registro${x.entries.length === 1 ? '' : 's'}</span></div>
        ${tl}
        ${(() => { const ov = x.entries.filter((a, i) => x.entries.some((b2, j) => j !== i && a.start < b2.end - EPS && b2.start < a.end - EPS)); return ov.length ? `<div class="note"><strong class="neg">Hay tramos que se solapan este día</strong> (${ov.map((o) => hm(o.start) + '–' + hm(o.end)).join(', ')}): suman horas de más. Edita uno y te propondré cómo ajustarlo.</div>` : ''; })()}
        <div class="list">${x.adj.map((j) => `<div class="entry abs"><span class="t">Ajuste de bolsa</span><div style="min-width:0"><div class="p"><span class="${signCls(j.hours)}">${sg(j.hours)}</span></div><div class="sub">${esc(j.reason || '')}</div></div><span></span><div class="acts"><button class="btn ghost icon" data-act="edit-adj" data-id="${j.id}" aria-label="Editar ajuste">${ICON.edit}</button></div></div>`).join('')}${absRows}${rows || (absRows ? '' : '<div class="empty">Aún no hay horas este día.</div>')}</div>
        ${x.entries.length ? '' : (() => { const prev = lastDayWithEntries(date); return prev ? `<div><button class="btn sm" data-act="copy-day" data-from="${prev}">Copiar las tareas del ${DIAS[dow(prev)]} ${shortDate(prev)}</button></div>` : ''; })()}
      </div>`;
  }
  function lastDayWithEntries(date) {
    let best = null;
    for (const [d, o] of index().byDate) if (d < date && o.entries.length && (!best || d > best)) best = d;
    return best;
  }

  function entryDialog(e, opts) {
    const isNew = !e;
    e = e || {};
    const projs = activeProjects();
    openDialog(`
      <h2>${isNew ? 'Nueva entrada' : 'Editar entrada'}</h2>
      <div class="fields">
        <div class="field"><label for="e-d">Fecha</label><input class="input" type="date" id="e-d" value="${e.date || todayISO()}"></div>
        <div class="field"><label for="e-s">Desde</label><input class="input num" type="time" step="900" id="e-s" value="${e.start != null ? hm2(e.start) : ''}"></div>
        <div class="field"><label for="e-e">Hasta</label><input class="input num" type="time" step="900" id="e-e" value="${e.end != null ? hm2(e.end) : ''}"></div>
      </div>
      <div class="field" style="margin-top:12px"><label for="e-p">Proyecto</label><input class="input" id="e-p" list="dl-p2" value="${esc(e.project || '')}"></div>
      <div class="field" style="margin-top:12px"><label for="e-t">Tipo de tarea</label><input class="input" id="e-t" list="dl-t2" value="${esc(e.task || '')}"></div>
      <div class="field" style="margin-top:12px"><label for="e-n">Notas</label><textarea class="input" id="e-n">${esc(e.notes || '')}</textarea></div>
      <datalist id="dl-p2">${projs.map((q) => `<option value="${esc(q.name)}">`).join('')}</datalist>
      <datalist id="dl-t2">${taskNames().map((t) => `<option value="${esc(t)}">`).join('')}</datalist>
      <p class="small neg" id="e-err" hidden></p>
      <div class="row end" style="margin-top:16px"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="e-ok">Guardar</button></div>`,
    (dlg) => {
      $('#e-ok', dlg).onclick = () => {
        const s = roundH(toH($('#e-s', dlg).value)), en = roundH(toH($('#e-e', dlg).value)), proj = $('#e-p', dlg).value.trim();
        const err = $('#e-err', dlg);
        if (!(en > s)) { err.textContent = 'La hora de fin debe ser posterior a la de inicio.'; err.hidden = false; return; }
        if (!proj) { err.textContent = 'Indica un proyecto.'; err.hidden = false; return; }
        const rec = { date: $('#e-d', dlg).value, start: round2(s), end: round2(en), project: proj, task: $('#e-t', dlg).value.trim(), notes: $('#e-n', dlg).value.trim() };
        closeDialog();
        saveEntry(rec, isNew ? null : e, () => { route(); if (opts && opts.after) opts.after(); });
      };
    });
  }

  function absenceDialog(date, ex) {
    const types = S.settings.absTypes.slice();
    if (ex && !types.some((t) => t.name === ex.type)) types.push({ name: ex.type });
    if (ex) date = ex.date;
    const y = +date.slice(0, 4);
    const vy = ex && ex.vacYear ? ex.vacYear : y;
    openDialog(`
      <h2>${ex ? 'Editar ausencia' : 'Marcar ausencia'}</h2>
      <div class="fields">
        <div class="field"><label for="a-t">Tipo</label><select class="input" id="a-t">${types.map((t) => `<option ${ex && ex.type === t.name ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
        <div class="field"><label for="a-f">Desde</label><input class="input" type="date" id="a-f" value="${date}"></div>
        <div class="field"><label for="a-u">Hasta</label><input class="input" type="date" id="a-u" value="${date}"></div>
      </div>
      <div class="fields" style="margin-top:12px">
        <div class="field"><label for="a-k">Duración</label><select class="input" id="a-k"><option value="full">Día completo</option><option value="part" ${ex && ex.hours != null ? 'selected' : ''}>Parte del día</option></select></div>
        <div class="field" id="a-hw" hidden><label for="a-h">Horas justificadas</label><input class="input num" type="number" min="0" max="12" step="0.25" id="a-h" value="${ex && ex.hours != null ? ex.hours : 2}"></div>
        <div class="field" id="a-vw"><label for="a-v">Vacaciones del año</label><select class="input" id="a-v">${[...new Set([y - 1, y, y + 1, vy])].sort().map((v) => `<option ${v === vy ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      </div>
      <div class="field" style="margin-top:12px"><label for="a-n">Nota (p. ej. nombre del festivo)</label><input class="input" id="a-n" value="${esc(ex ? ex.note || '' : '')}"></div>
      <p class="small muted">Solo se marcan días laborables (lunes a viernes). Las ausencias no restan de la bolsa salvo los tipos marcados así en Ajustes.</p>
      <div class="row end" style="margin-top:16px">${ex ? '<button class="btn danger" id="a-del" style="margin-right:auto">Quitar</button>' : ''}<button class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="a-ok">Guardar</button></div>`,
    (dlg) => {
      const del = $('#a-del', dlg);
      if (del) del.onclick = () => { S.absences = S.absences.filter((a) => a !== ex); persist(); closeDialog(); route(); toastUndo('Ausencia quitada', () => { S.absences.push(ex); persist(); route(); }); };
      const sync = () => { $('#a-vw', dlg).hidden = $('#a-t', dlg).value !== 'Vacaciones'; $('#a-hw', dlg).hidden = $('#a-k', dlg).value !== 'part'; };
      $('#a-t', dlg).onchange = sync; $('#a-k', dlg).onchange = sync; sync();
      $('#a-ok', dlg).onclick = () => {
        const type = $('#a-t', dlg).value, from = $('#a-f', dlg).value, to = $('#a-u', dlg).value || from;
        const part = $('#a-k', dlg).value === 'part';
        const hours = part ? Math.max(0, parseFloat($('#a-h', dlg).value) || 0) : null;
        if (to < from) { toast('«Hasta» no puede ser anterior a «Desde»'); return; }
        if (ex) S.absences = S.absences.filter((a) => a !== ex);
        let n = 0;
        for (let d = from; d <= to; d = addDays(d, 1)) {
          if (!isWeekday(d) && from !== to) continue;
          S.absences = S.absences.filter((a) => !(a.date === d && a.type === type));
          S.absences.push({ id: uid(), date: d, type, note: $('#a-n', dlg).value.trim(), vacYear: type === 'Vacaciones' ? +$('#a-v', dlg).value : null, hours });
          n++;
          if (n > 400) break;
        }
        persist(); closeDialog(); route(); toast(ex ? 'Ausencia actualizada' : n + ' día' + (n === 1 ? '' : 's') + ' de ' + type.toLowerCase());
      };
    });
  }

  /* Ajuste de bolsa: suma o resta horas sin tocar los registros (p. ej. horas pagadas en nómina) */
  function adjustDialog(date, ex) {
    ex = ex || null;
    openDialog(`<h2>${ex ? 'Editar ajuste de bolsa' : 'Ajustar la bolsa de horas'}</h2>
      <p class="small muted">Suma o resta horas de la bolsa sin cambiar tus registros. Por ejemplo, −10 h si te pagan horas extra en nómina, o +2 h si te reconocen horas que no apuntaste.</p>
      <div class="fields">
        <div class="field"><label for="j-d">Fecha</label><input class="input" type="date" id="j-d" value="${ex ? ex.date : date}"></div>
        <div class="field"><label for="j-s">Operación</label><select class="input" id="j-s"><option value="-1" ${!ex || ex.hours < 0 ? 'selected' : ''}>Restar horas (−)</option><option value="1" ${ex && ex.hours > 0 ? 'selected' : ''}>Sumar horas (+)</option></select></div>
        <div class="field"><label for="j-h">Horas</label><input class="input num" type="number" min="0.25" step="0.25" id="j-h" value="${ex ? Math.abs(ex.hours) : ''}" placeholder="10"></div>
      </div>
      <div class="field" style="margin-top:12px"><label for="j-r">Motivo</label><input class="input" id="j-r" value="${esc(ex ? ex.reason || '' : '')}" placeholder="Horas pagadas en la nómina de noviembre"></div>
      <p class="small neg" id="j-err" hidden></p>
      <div class="row end" style="margin-top:16px">${ex ? '<button class="btn danger" id="j-del" style="margin-right:auto">Quitar</button>' : ''}<button class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="j-ok">Guardar</button></div>`,
    (dlg) => {
      const del = $('#j-del', dlg);
      if (del) del.onclick = () => { S.adjustments = S.adjustments.filter((x) => x !== ex); persist(); closeDialog(); route(); toastUndo('Ajuste quitado', () => { S.adjustments.push(ex); persist(); route(); }); };
      $('#j-ok', dlg).onclick = () => {
        const h = Math.round((parseFloat(($('#j-h', dlg).value || '').replace(',', '.')) || 0) * 4) / 4;
        const d = $('#j-d', dlg).value;
        if (!(h > 0) || !d) { const e = $('#j-err', dlg); e.textContent = 'Indica la fecha y las horas (múltiplos de 15 min).'; e.hidden = false; return; }
        const rec = { date: d, hours: h * +$('#j-s', dlg).value, reason: $('#j-r', dlg).value.trim() };
        if (ex) Object.assign(ex, rec); else S.adjustments.push(Object.assign({ id: uid() }, rec));
        persist(); closeDialog(); route(); toast('Bolsa ' + (rec.hours > 0 ? '+' : '−') + fh(Math.abs(rec.hours)) + ' el ' + shortDate(d));
      };
    });
  }

  /* Solapes: nunca se guardan dos tramos que se pisen en el mismo día. */
  const EPS = 0.001;
  function conflicts(rec, excludeId) {
    return S.entries.filter((x) => x.date === rec.date && x.id !== excludeId && rec.start < x.end - EPS && rec.end > x.start + EPS).sort((a, b) => a.start - b.start);
  }
  // Ajusta el tramo nuevo a los huecos libres; null si queda dentro de otro tramo
  function fitNew(rec, excludeId) {
    const r = Object.assign({}, rec);
    for (const x of conflicts(r, excludeId)) {
      if (x.start <= r.start + EPS && x.end > r.start) r.start = x.end;
      else if (x.start < r.end && x.end >= r.end - EPS) r.end = x.start;
      else return null; // el otro tramo queda dentro: habría que partir el nuevo
      if (!(r.end > r.start + EPS)) return null;
    }
    return r;
  }
  // Recorta (o parte, o quita) los tramos existentes para dejar sitio al nuevo
  function trimOthers(rec, excludeId) {
    const removed = [];
    for (const x of conflicts(rec, excludeId)) {
      if (x.start >= rec.start - EPS && x.end <= rec.end + EPS) { S.entries = S.entries.filter((y) => y !== x); removed.push(x); }
      else if (x.start < rec.start && x.end > rec.end) { S.entries.push(Object.assign({}, x, { id: uid(), start: rec.end })); x.end = rec.start; }
      else if (x.start < rec.start) x.end = rec.start;
      else x.start = rec.end;
    }
    return removed;
  }
  /* ── Barra del día editable: manejadores en cada límite (saltos de 15 min) ── */
  function tlRange(entries, run) {
    const all = entries.concat(run ? [run] : []);
    let t0 = Math.min(7, ...all.map((e) => Math.floor(e.start)));
    let t1 = Math.max(21, ...all.map((e) => Math.ceil(e.end)));
    if (t0 % 2) t0 -= 1; if (t1 % 2) t1 += 1;
    return [Math.max(0, t0), Math.min(24, t1)];
  }
  function tlInner(entries, run, T0, T1) {
    const pc = (t) => ((Math.min(Math.max(t, T0), T1) - T0) / (T1 - T0)) * 100;
    const es = entries.slice().sort((a, b) => a.start - b.start);
    const segs = es.map((e) => `<i class="seg" data-id="${e.id}" title="${esc(hm(e.start) + '–' + hm(e.end) + ' ' + e.project)}" style="left:${pc(e.start)}%;width:${pc(e.end) - pc(e.start)}%;background:${colorOf(e.project)}"></i>`).join('')
      + (run ? `<i class="run" style="left:${pc(run.start)}%;width:${pc(run.end) - pc(run.start)}%;background:${colorOf(run.project)}"></i>` : '');
    const ts = [...new Set(es.flatMap((e) => [round2(e.start), round2(e.end)]))].sort((a, b) => a - b);
    const hds = ts.map((t) => `<b class="hd" data-t="${t}" tabindex="0" role="slider" aria-label="Mover el límite de las ${hm(t)}" aria-valuetext="${hm(t)}" style="left:${pc(t)}%"></b>`).join('');
    const lts = run ? [...new Set(ts.concat([round2(run.start)]))].sort((a, b) => a - b) : ts;
    const labels = lts.map((t) => `<span data-t="${t}" style="left:${pc(t)}%">${hm(t)}</span>`).join('');
    return { inner: segs + hds, labels };
  }
  function tlBuild(date, entries, run) {
    const [T0, T1] = tlRange(entries, run);
    const { inner, labels } = tlInner(entries, run, T0, T1);
    const ticks = []; for (let h = T0; h <= T1; h += 2) ticks.push(`<span style="left:${((h - T0) / (T1 - T0)) * 100}%">${h}:00</span>`);
    return `<div class="tlwrap" data-date="${date}" data-t0="${T0}" data-t1="${T1}">
      <div class="tlabels" aria-hidden="true">${labels}</div>
      <div class="timeline">${inner}</div>
      <div class="ticks" aria-hidden="true">${ticks.join('')}</div>
      <span class="tlbub" hidden></span></div>`;
  }
  // Coloca las etiquetas de hora sin que se pisen: segunda fila si hace falta; si tampoco cabe, se oculta
  function fitTlLabels() {
    document.querySelectorAll('.tlabels').forEach((box) => {
      const ends = [-1e9, -1e9]; let two = false;
      [...box.children].forEach((sp) => {
        sp.hidden = false; sp.classList.remove('r1');
        const r = sp.getBoundingClientRect();
        const k = ends.findIndex((e) => r.left > e + 4);
        if (k < 0) { sp.hidden = true; return; }
        if (k === 1) { sp.classList.add('r1'); two = true; }
        ends[k] = r.right;
      });
      box.classList.toggle('two', two);
    });
    // Eje: si las horas no caben, se muestran alternas
    document.querySelectorAll('.tlwrap .ticks').forEach((box) => {
      const sp = [...box.children]; sp.forEach((x) => { x.style.visibility = ''; });
      let end = -1e9;
      sp.forEach((x, i) => { const r = x.getBoundingClientRect(); if (r.left > end + 6) end = r.right; else x.style.visibility = 'hidden'; });
    });
  }
  function tlDayEntries(date) { return S.entries.filter((e) => e.date === date).sort((a, b) => a.start - b.start); }
  function tlRunFor(date) {
    const r = S.running;
    return r && r.date === date ? { start: r.start, end: Math.min(24, Math.max(r.start + 0.1, new Date().getHours() + new Date().getMinutes() / 60)), project: r.project } : null;
  }
  // Límites permitidos para un límite t (fin de A y/o inicio de B) o para mover un tramo entero
  function tlPlan(date, hd, seg) {
    const same = tlDayEntries(date);
    const run = tlRunFor(date);
    const others = (ex) => same.filter((e) => !ex.includes(e)).concat(run ? [run] : []);
    if (hd) {
      const t = +hd.dataset.t;
      const A = same.find((e) => Math.abs(e.end - t) < EPS), B = same.find((e) => Math.abs(e.start - t) < EPS);
      const rest = others([A, B].filter(Boolean));
      let min = A ? A.start + 0.25 : Math.max(0, ...rest.filter((e) => e.end <= t + EPS).map((e) => e.end));
      let max = B ? B.end - 0.25 : Math.min(24, ...rest.filter((e) => e.start >= t - EPS).map((e) => e.start));
      return { kind: 'b', t, A, B, min, max, list: same, run };
    }
    const e = same.find((x) => x.id === seg.dataset.id);
    if (!e) return null;
    const rest = others([e]);
    const prevEnd = Math.max(0, ...rest.filter((x) => x.end <= e.start + EPS).map((x) => x.end));
    const nextStart = Math.min(24, ...rest.filter((x) => x.start >= e.end - EPS).map((x) => x.start));
    return { kind: 'm', e, dmin: prevEnd - e.start, dmax: nextStart - e.end, list: same, run };
  }
  function tlPreview(pl, v) {
    // v: nuevo valor del límite (kind b) o desplazamiento en horas (kind m)
    return pl.list.map((e) => {
      if (pl.kind === 'b') {
        if (e === pl.A) return Object.assign({}, e, { end: v });
        if (e === pl.B) return Object.assign({}, e, { start: v });
      } else if (e === pl.e) return Object.assign({}, e, { start: e.start + v, end: e.end + v });
      return e;
    });
  }
  function tlCommit(pl, v) {
    const touched = pl.kind === 'b' ? [pl.A, pl.B].filter(Boolean) : [pl.e];
    const before = touched.map((e) => ({ e, start: e.start, end: e.end }));
    const next = tlPreview(pl, v);
    pl.list.forEach((e, i) => { if (touched.includes(e)) { e.start = round2(next[i].start); e.end = round2(next[i].end); } });
    if (before.every((b) => b.e.start === b.start && b.e.end === b.end)) return;
    persist(); rerender();
    const msg = pl.kind === 'b' ? 'Límite movido a ' + hm(v) : 'Tramo movido a ' + hm(pl.e.start) + '–' + hm(pl.e.end);
    toastUndo(msg, () => { before.forEach((b) => { b.e.start = b.start; b.e.end = b.end; }); persist(); rerender(); });
  }
  let TLD = null;
  function tlDown(ev) {
    const tl = ev.target.closest && ev.target.closest('.timeline');
    if (!tl || (ev.button != null && ev.button > 0)) return;
    let hd = ev.target.closest('.hd');
    let seg = hd ? null : ev.target.closest('.seg');
    if (hd) { // con zonas táctiles grandes pueden solaparse: el manejador más cercano al dedo
      let best = Infinity;
      tl.querySelectorAll('.hd').forEach((h) => { const r = h.getBoundingClientRect(); const d = Math.abs(r.left + r.width / 2 - ev.clientX); if (d < best) { best = d; hd = h; } });
      // si el dedo está claramente dentro de un tramo, se mueve el tramo entero
      const under = document.elementsFromPoint(ev.clientX, ev.clientY).find((el) => el.classList && el.classList.contains('seg'));
      if (best > 12 && under) { hd = null; seg = under; }
    }
    if (!hd && !seg) return;
    const wrap = tl.closest('.tlwrap');
    const pl = tlPlan(wrap.dataset.date, hd, seg);
    if (!pl) return;
    TLD = { tl, wrap, pl, x0: ev.clientX, w: tl.getBoundingClientRect().width, span: wrap.dataset.t1 - wrap.dataset.t0, moved: false, v: pl.kind === 'b' ? pl.t : 0, seg };
    try { tl.setPointerCapture(ev.pointerId); } catch (e) { /* nada */ }
    tl.classList.add('active');
    if (hd) ev.preventDefault();
  }
  function tlMove(ev) {
    if (!TLD) return;
    const { pl, wrap, tl } = TLD;
    const dx = ev.clientX - TLD.x0;
    if (!TLD.moved && Math.abs(dx) < 4) return;
    TLD.moved = true; ev.preventDefault();
    const dt = (dx / TLD.w) * TLD.span;
    const q = (h) => Math.round(h * 4) / 4;
    const v = pl.kind === 'b' ? Math.min(pl.max, Math.max(pl.min, q(pl.t + dt))) : Math.min(pl.dmax, Math.max(pl.dmin, q(dt)));
    TLD.v = v;
    const T0 = +wrap.dataset.t0, T1 = +wrap.dataset.t1;
    const prev = tlPreview(pl, v);
    const { inner, labels } = tlInner(prev, pl.run, T0, T1);
    tl.innerHTML = inner; $('.tlabels', wrap).innerHTML = labels; fitTlLabels();
    tl.classList.add('dragging');
    const moved = pl.kind === 'm' ? prev[pl.list.indexOf(pl.e)] : null;
    const at = pl.kind === 'b' ? v : (moved.start + moved.end) / 2;
    const bub = $('.tlbub', wrap);
    bub.textContent = pl.kind === 'b' ? hm(v) : hm(moved.start) + '–' + hm(moved.end);
    bub.style.left = (((at - T0) / (T1 - T0)) * 100) + '%'; bub.hidden = false;
  }
  function tlUp(ev) {
    if (!TLD) return;
    const d = TLD; TLD = null;
    $('.tlbub', d.wrap).hidden = true; d.tl.classList.remove('dragging', 'active');
    if (ev.type === 'pointercancel') { rerender(); return; }
    if (d.moved) tlCommit(d.pl, d.v);
    else if (d.seg && d.pl.e) entryDialog(d.pl.e);
  }
  function tlKey(ev) {
    const hd = ev.target.closest && ev.target.closest('.timeline .hd');
    if (!hd || (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight')) return;
    ev.preventDefault();
    const pl = tlPlan(hd.closest('.tlwrap').dataset.date, hd, null);
    const v = Math.min(pl.max, Math.max(pl.min, pl.t + (ev.key === 'ArrowLeft' ? -0.25 : 0.25)));
    if (v !== pl.t) { tlCommit(pl, v); const n = document.querySelector(`.timeline .hd[data-t="${round2(v)}"]`); if (n) n.focus(); }
  }
  /* Desplazar: las tareas que empiezan en o después del nuevo tramo se mueven hacia delante, manteniendo duración y huecos */
  function shiftPlan(rec, excludeId) {
    const same = S.entries.filter((x) => x.date === rec.date && x.id !== excludeId);
    const after = same.filter((x) => x.start >= rec.start - EPS).sort((a, b) => a.start - b.start);
    if (!after.length || after[0].start >= rec.end - EPS) return null;
    const delta = rec.end - after[0].start;
    const before = same.filter((x) => x.start < rec.start - EPS && x.end > rec.start + EPS); // se recortan al inicio del nuevo
    return { delta, moves: after.map((x) => ({ x, start: x.start + delta, end: x.end + delta })), trims: before };
  }
  function shiftDialog(rec, existing, commit) {
    const id = existing ? existing.id : null;
    const plan = shiftPlan(rec, id);
    const h = S.settings.horario, m2 = toH(h.m2), t1 = toH(h.t1), t2 = toH(h.t2);
    const warn = [];
    for (const m of plan.moves) {
      if (m.end > 24) warn.push(`${esc(m.x.project)} pasaría de medianoche`);
      else if (m.end > t2 + EPS && m.x.end <= t2 + EPS) warn.push(`${esc(m.x.project)} terminaría a las ${hm(m.end)}, después de tu salida (${h.t2})`);
      if (m.start < t1 - EPS && m.end > m2 + EPS && !(m.x.start < t1 - EPS && m.x.end > m2 + EPS)) warn.push(`${esc(m.x.project)} ocuparía la pausa de mediodía (${h.m2}–${h.t1})`);
    }
    const over = plan.moves.some((m) => m.end > 24);
    openDialog(`<h2>Desplazar las siguientes</h2>
      <p>Se añade ${hm(rec.start)}–${hm(rec.end)} · ${esc(rec.project)} y las tareas posteriores se mueven <strong>${fh(plan.delta)}</strong> más tarde, con la misma duración:</p>
      <ul>${plan.trims.map((x) => `<li>${hm(x.start)}–${hm(x.end)} → ${hm(x.start)}–${hm(rec.start)} · ${esc(x.project)} <span class="muted">(se recorta)</span></li>`).join('')}${plan.moves.map((m) => `<li>${hm(m.x.start)}–${hm(m.x.end)} → <strong>${hm(m.start)}–${hm(m.end)}</strong> · ${esc(m.x.project)}</li>`).join('')}</ul>
      ${warn.length ? `<div class="note"><strong class="neg">Ojo:</strong> ${warn.join('; ')}.</div>` : ''}
      <div class="row end" style="margin-top:16px"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="sh-ok" ${over ? 'disabled' : ''}>Desplazar</button></div>`,
    (dlg) => {
      $('#sh-ok', dlg).onclick = () => {
        for (const x of plan.trims) x.end = rec.start;
        for (const m of plan.moves) { m.x.start = round2(m.start); m.x.end = round2(m.end); }
        closeDialog(); commit(rec); toast('Desplazadas ' + plan.moves.length + ' tarea' + (plan.moves.length === 1 ? '' : 's') + ' ' + fh(plan.delta));
      };
    });
  }
  /* Guarda un tramo comprobando solapes. Si hay, pregunta cómo ajustarlo. */
  function saveEntry(rec, existing, done) {
    const id = existing ? existing.id : null;
    const cs = conflicts(rec, id);
    const commit = (r) => { if (existing) Object.assign(existing, r); else S.entries.push(Object.assign({ id: uid() }, r)); persist(); if (done) done(r); };
    if (!cs.length) return commit(rec);
    const fit = fitNew(rec, id);
    const list = cs.map((x) => `<li>${hm(x.start)}–${hm(x.end)} · ${esc(x.project)}${x.task ? ' · ' + esc(x.task) : ''}</li>`).join('');
    openDialog(`<h2>Se solapa con otra tarea</h2>
      <p>El tramo ${hm(rec.start)}–${hm(rec.end)} coincide en el tiempo con:</p><ul>${list}</ul>
      <p class="small muted">Para no sumar horas de más, ajusta uno de los dos.</p>
      <div class="row end" style="margin-top:16px;flex-wrap:wrap">
        <button class="btn ghost" data-close>Cancelar</button>
        <button class="btn" id="ov-other">Recortar ${cs.length === 1 ? 'la otra' : 'las otras'}</button>
        ${shiftPlan(rec, id) ? '<button class="btn" id="ov-shift">Desplazar las siguientes…</button>' : ''}
        ${fit ? `<button class="btn primary" id="ov-fit">Ajustar a ${hm(fit.start)}–${hm(fit.end)}</button>` : ''}
      </div>`,
    (dlg) => {
      const f = $('#ov-fit', dlg);
      const sh = $('#ov-shift', dlg);
      if (sh) sh.onclick = () => shiftDialog(rec, existing, commit);
      if (f) f.onclick = () => { closeDialog(); commit(fit); toast('Ajustada a ' + hm(fit.start) + '–' + hm(fit.end)); };
      $('#ov-other', dlg).onclick = () => { closeDialog(); const rm = trimOthers(rec, id); commit(rec); toast(rm.length ? 'Recortadas; ' + rm.length + ' quedaba' + (rm.length === 1 ? '' : 'n') + ' dentro y se quit' + (rm.length === 1 ? 'ó' : 'aron') : 'Recortada la otra tarea'); };
    });
  }
  function startTimer(project, task, notes, atStart) {
    if (!project) { toast('Elige un proyecto'); return; }
    const now = new Date();
    try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) { /* nada */ }
    let start = atStart != null ? atStart : roundH(now.getHours() + now.getMinutes() / 60);
    // empieza justo donde terminó la última tarea de hoy si está a 15 min o menos, y nunca antes
    const ends = day(iso(now)).entries.map((x) => x.end).filter((e) => e <= start + 0.5);
    const lastEnd = ends.length ? Math.max(...ends) : null;
    if (lastEnd != null && (lastEnd > start || start - lastEnd <= 0.25 + EPS)) start = lastEnd;
    S.running = { project, task: task || '', notes: notes || '', startTs: now.toISOString(), date: iso(now), start };
    persist(); route();
  }
  /* Cronómetro olvidado: si sigue en marcha desde otro día, pasada la hora de salida
     o más de «timerMax» horas seguidas, pregunta a qué hora terminaste en vez de guardar todo. */
  function timerStale() {
    const r = S.running; if (!r) return null;
    const now = new Date(); const nh = now.getHours() + now.getMinutes() / 60;
    const h = (Date.now() - new Date(r.startTs).getTime()) / 36e5;
    if (r.snoozeUntil && Date.now() < r.snoozeUntil && r.date === iso(now)) return null;
    if (r.date !== iso(now)) return 'otro día';
    if (h > (S.settings.timerMax || 6)) return 'más de ' + fnum(S.settings.timerMax || 6, 1) + ' h seguidas';
    const exit = toH(S.settings.horario.t2);
    if (r.start < exit && nh > exit + 0.5) return 'pasada tu hora de salida (' + S.settings.horario.t2 + ')';
    return null;
  }
  function suggestedEnd(r) {
    const h = S.settings.horario;
    let end = r.start < toH(h.m2) - 0.01 ? toH(h.m2) : toH(h.t2);
    if (end <= r.start) end = Math.min(r.start + 1, 23.75);
    const now = new Date();
    if (r.date === iso(now)) end = Math.min(end, roundH(now.getHours() + now.getMinutes() / 60));
    return Math.max(roundH(end), r.start + 0.25);
  }
  function staleDialog(reason) {
    const r = S.running; if (!r || $('#dlg').open) return;
    const sameDay = r.date === todayISO();
    notify('El cronómetro sigue en marcha', r.project + ' desde las ' + hm(r.start) + '. ¿A qué hora terminaste?');
    openDialog(`<h2>¿A qué hora terminaste?</h2>
      <p>El cronómetro de <strong>${esc(r.project)}</strong>${r.task ? ' · ' + esc(r.task) : ''} sigue en marcha desde las ${hm(r.start)}${sameDay ? '' : ' del ' + DIAS[dow(r.date)] + ' ' + shortDate(r.date)} (${esc(reason)}). Para no apuntar horas de más, indica cuándo paraste.</p>
      <div class="field" style="max-width:200px"><label for="st-e">Terminé a las</label><input class="input num" type="time" step="900" id="st-e" value="${hm2(suggestedEnd(r))}"></div>
      <p class="small neg" id="st-err" hidden></p>
      <div class="row end" style="margin-top:16px"><button class="btn ghost" id="st-x">Descartar</button>${sameDay ? '<button class="btn" id="st-go">Sigo trabajando</button>' : ''}<button class="btn primary" id="st-ok">Guardar</button></div>`,
    (dlg) => {
      $('#st-ok', dlg).onclick = () => {
        const e = roundH(toH($('#st-e', dlg).value));
        if (!(e > r.start)) { const er = $('#st-err', dlg); er.textContent = 'Debe ser posterior a las ' + hm(r.start) + '.'; er.hidden = false; return; }
        closeDialog(); stopTimer(e);
      };
      const go = $('#st-go', dlg);
      if (go) go.onclick = () => { S.running.snoozeUntil = Date.now() + 36e5; persist(); closeDialog(); toast('De acuerdo. Te volveré a preguntar dentro de una hora.'); };
      $('#st-x', dlg).onclick = () => { if (confirm('¿Descartar el cronómetro sin guardar ninguna hora?')) { S.running = null; persist(); closeDialog(); rerender(); } };
    });
  }
  function checkStale() { const why = timerStale(); if (why) staleDialog(why); }
  function notify(title, body) {
    try { if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState === 'hidden') new Notification(title, { body, icon: 'icon.svg', tag: 'jornada-timer' }); } catch (e) { /* sin notificaciones */ }
  }
  function stopTimer(forcedEnd, opts) {
    const r = S.running; if (!r) return;
    if (forcedEnd == null) { const why = timerStale(); if (why || (Date.now() - new Date(r.startTs).getTime()) / 36e5 > (S.settings.timerMax || 6)) { staleDialog(why || 'mucho tiempo seguido'); return; } }
    const now = new Date();
    let end = forcedEnd != null ? forcedEnd : iso(now) === r.date ? roundH(now.getHours() + now.getMinutes() / 60) : 23.75;
    if (end <= r.start + EPS) {
      // redondeado da 0 min: no se apunta nada para no sumar horas de más
      S.running = null; form = null; persist();
      if (!(opts && opts.quiet)) { route(); toast('Menos de 8 minutos: no se ha guardado ningún tramo'); }
      return r.start;
    }
    // no pisar una tarea posterior ya registrada ese día
    const nexts = day(r.date).entries.map((x) => x.start).filter((st) => st >= r.start + EPS && st < end);
    if (nexts.length) end = Math.min(...nexts);
    S.entries.push({ id: uid(), date: r.date, start: round2(r.start), end: round2(end), project: r.project, task: r.task, notes: r.notes });
    S.running = null;
    form = null;
    persist(); if (!(opts && opts.quiet)) { route(); toast('Guardado: ' + hm(r.start) + '–' + hm(end) + ' · ' + r.project); }
    return end;
  }

  // ───────────────────────── Vista: Semana ─────────────────────────
  function viewSemana(p) {
    const ref = p.get('d') || todayISO();
    const mon = monday(ref), sun = addDays(mon, 6);
    const days = Array.from({ length: 7 }, (_, i) => day(addDays(mon, i))).filter((x, i) => i < 5 || x.has);
    let worked = 0, expected = 0, bolsa = 0;
    const byProj = new Map();
    for (const x of days) {
      worked += x.worked; if (x.has || x.date < todayISO()) expected += x.expected; bolsa += x.bolsa;
      for (const e of x.entries) { const q = byProj.get(e.project) || { h: 0, tasks: new Map() }; q.h += entryHours(e); q.tasks.set(e.task || '—', (q.tasks.get(e.task || '—') || 0) + entryHours(e)); byProj.set(e.project, q); }
    }
    const scale = 12;
    const rows = days.map((x) => {
      const d = parse(x.date);
      const abs = x.abs.map((a) => a.type + (a.note ? ' · ' + a.note : a.type === 'Vacaciones' ? ' ' + (a.vacYear || '') : '')).join(', ');
      const segs = x.entries.map((e) => `<i title="${esc(e.project + ' · ' + fh(entryHours(e)))}" style="width:${(entryHours(e) / scale) * 100}%;background:${colorOf(e.project)}"></i>`).join('');
      const missing = !x.has && isWeekday(x.date) && x.date < todayISO();
      return `<a class="wrow" href="#/hoy?d=${x.date}" style="color:inherit;text-decoration:none">
        <span><strong>${DIAS3[d.getDay()]} ${d.getDate()}</strong>${x.date === todayISO() ? ' <span class="xs muted">hoy</span>' : ''}</span>
        <span>${x.fullAbs && !x.worked ? `<span class="small neg ell">${esc(abs)}</span>` : `<span class="stack">${segs}</span>${abs ? `<span class="xs neg ell">${esc(abs)}</span>` : ''}`}${missing && !x.adjH ? '<span class="xs neg">Sin registrar</span>' : ''}${x.adjH ? `<span class="xs ell ${signCls(x.adjH)}">Ajuste de bolsa ${sg(x.adjH)}</span>` : ''}</span>
        <span class="num" style="text-align:right">${x.worked ? fh(x.worked) : '—'} <span class="${signCls(x.bolsa)}">${x.has || x.adjH ? sg(x.bolsa) : ''}</span></span></a>`;
    }).join('');
    const projList = [...byProj.entries()].sort((a, b) => b[1].h - a[1].h);
    const top = projList.length ? projList[0][1].h : 1;
    const projHtml = projList.map(([n, q]) => `<div style="display:flex;flex-direction:column;gap:6px">
        <div class="row between"><span style="display:flex;gap:8px;align-items:center;font-weight:600"><span class="dot" style="background:${colorOf(n)}"></span>${esc(n)}</span><span class="num">${fh(q.h)}</span></div>
        <div class="hbar"><i style="width:${(q.h / top) * 100}%;background:${colorOf(n)}"></i></div>
        <span class="xs muted ell">${[...q.tasks.entries()].sort((a, b) => b[1] - a[1]).map(([t, h]) => esc(t) + ' ' + fnum(h, 2)).join(' · ')}</span></div>`).join('') || '<div class="empty">Sin horas esta semana.</div>';
    const y = +mon.slice(0, 4);
    const vu = vacUsed(y), vt = vacTotal(y);
    const dots = Array.from({ length: Math.max(vt, Math.ceil(vu.n)) }, (_, i) => `<i class="${i < vu.n ? 'u' : ''}"></i>`).join('');
    const ys = yearStats(y);
    const m0 = parse(mon), m1 = parse(sun);
    const range = m0.getMonth() === m1.getMonth() ? `${m0.getDate()} – ${m1.getDate()} de ${MESES[m1.getMonth()]}` : `${m0.getDate()} de ${MESES[m0.getMonth()]} – ${m1.getDate()} de ${MESES[m1.getMonth()]}`;
    return `
      <div class="head">
        <div><p class="eyebrow">Semana ${isoWeek(mon)} · ${y}</p><h1>${range}</h1></div>
        <div class="row">
          <button class="btn icon" data-go="#/semana?d=${addDays(mon, -7)}" aria-label="Semana anterior">${ICON.prev}</button>
          <button class="btn icon" data-go="#/semana?d=${addDays(mon, 7)}" aria-label="Semana siguiente">${ICON.next}</button>
          <button class="btn" ${mon !== monday(todayISO()) ? 'data-go="#/semana"' : 'disabled'}>Esta semana</button>
          <button class="btn" data-act="csv-week" data-from="${mon}" data-to="${sun}">Exportar a Excel</button>
        </div>
      </div>
      <div class="grid2">
        <div class="card pad">
          <div class="row between"><h2>Jornadas</h2><span class="small muted num">${fh(worked)} de ${fh(expected)} teóricas · bolsa <span class="${signCls(bolsa)}">${sg(bolsa)}</span></span></div>
          <div>${rows}</div>
          <span class="xs muted">La barra completa equivale a 12 h. Colores por proyecto. Pulsa un día para editarlo.</span>
        </div>
        <div class="card pad"><h2>Por proyecto</h2>${projHtml}</div>
      </div>
      <div class="grid2">
        <div class="card pad">
          <div class="row between"><h2>Vacaciones ${y}</h2><a class="small" href="#/ausencias?y=${y}">Ver ausencias</a></div>
          <div class="val serif" style="font-size:24px;font-weight:600">${fnum(vu.n, 1)} días usados · ${fnum(Math.max(0, vt - vu.n), 1)} disponibles</div>
          <div class="vdots" aria-label="${fnum(vu.n, 1)} de ${vt} días">${dots}</div>
          <span class="small muted">${vt} días laborables al año · <a href="#/ajustes">cambiar en Ajustes</a></span>
        </div>
        <div class="card pad">
          <div class="row between"><h2>Bolsa de horas ${y}</h2><button class="btn sm" data-act="adjust" data-d="${todayISO()}">Ajustar bolsa…</button></div>
          <div class="val num ${signCls(ys.bolsa)}" style="font-size:36px">${sg(ys.bolsa, 1)}</div>
          <span class="small muted">Suma de lo trabajado cada día menos la jornada de ${fh(curJornada())}. Los festivos y vacaciones no restan; los asuntos propios y los ajustes sí. <a href="#/ausencias?y=${y}">Ver ajustes</a></span>
          ${ys.missing.length ? `<span class="small neg">${ys.missing.length} día${ys.missing.length === 1 ? '' : 's'} laborable${ys.missing.length === 1 ? '' : 's'} sin registrar este año (no cuentan en la bolsa). <a href="#/hoy?d=${ys.missing[ys.missing.length - 1]}">Ir al último</a></span>` : ''}
        </div>
      </div>`;
  }

  // ───────────────────────── Vista: Proyectos ─────────────────────────
  function viewProyectos(p) {
    const name = p.get('n');
    if (name) return viewProyecto(name);
    const yr = p.get('y') || 'todos';
    const q = (p.get('q') || '').toLowerCase();
    const showArch = p.get('a') === '1';
    const agg = new Map();
    for (const e of S.entries) {
      if (yr !== 'todos' && e.date.slice(0, 4) !== yr) continue;
      const a = agg.get(e.project) || { name: e.project, h: 0, days: new Set(), last: '', first: '9999' };
      a.h += entryHours(e); a.days.add(e.date); if (e.date > a.last) a.last = e.date; if (e.date < a.first) a.first = e.date;
      agg.set(e.project, a);
    }
    if (yr === 'todos') for (const n of Object.keys(S.projects)) if (!agg.has(n)) agg.set(n, { name: n, h: 0, days: new Set(), last: '', first: '' });
    let list = [...agg.values()].filter((a) => (!q || a.name.toLowerCase().includes(q)) && (showArch || !(S.projects[a.name] && S.projects[a.name].archived)));
    const sortBy = p.get('s') || 'nombre';
    list.sort(sortBy === 'horas' ? (a, b) => b.h - a.h : sortBy === 'ultimo' ? (a, b) => (b.last > a.last ? 1 : b.last < a.last ? -1 : 0) : (a, b) => COLL.compare(a.name, b.name));
    const sh = (k, label, cls) => { const q2 = new URLSearchParams(p); q2.set('s', k); return `<th class="${cls || ''}"><a href="#/proyectos?${q2.toString()}" style="color:inherit;${sortBy === k ? 'font-weight:700;text-decoration:none' : 'text-decoration:none'}">${label}${sortBy === k ? ' ↓' : ''}</a></th>`; };
    const total = list.reduce((s, a) => s + a.h, 0);
    const years = index().years;
    return `
      <div class="head"><div><p class="eyebrow">${list.length} proyectos · ${fh(total, 1)}</p><h1>Proyectos</h1></div>
        <div class="row"><button class="btn primary" data-act="new-project">Nuevo proyecto</button></div></div>
      <div class="card pad">
        <div class="row">
          <input class="input" style="max-width:320px" type="search" placeholder="Buscar proyecto…" value="${esc(p.get('q') || '')}" data-act="proj-search" aria-label="Buscar proyecto">
          <select class="input" style="width:auto" data-act="proj-year" aria-label="Año"><option value="todos">Todos los años</option>${years.slice().reverse().map((y) => `<option ${String(y) === yr ? 'selected' : ''}>${y}</option>`).join('')}</select>
          <label class="switch small"><input type="checkbox" data-act="proj-arch" ${showArch ? 'checked' : ''}> Mostrar archivados</label>
        </div>
        <div class="scroll"><table class="tbl cards cards-proj">
          <thead><tr>${sh('nombre', 'Proyecto')}${sh('horas', 'Horas', 'r w80')}<th class="r hide-m w60">Días</th><th class="r hide-m w100">Desde</th>${sh('ultimo', 'Último', 'r w100')}</tr></thead>
          <tbody>${list.map((a) => `<tr class="click" data-go="#/proyectos?n=${encodeURIComponent(a.name)}" tabindex="0"><td><span style="display:inline-flex;gap:8px;align-items:center"><span class="dot" style="background:${colorOf(a.name)}"></span>${esc(a.name)}${S.projects[a.name] && S.projects[a.name].archived ? ' <span class="xs muted">archivado</span>' : ''}</span></td><td class="r num" data-l="Horas">${fnum(a.h, 1)}</td><td class="r num hide-m">${a.days.size}</td><td class="r hide-m">${a.first && a.first !== '9999' ? shortDate(a.first) + ' ' + a.first.slice(2, 4) : '—'}</td><td class="r" data-l="Último">${a.last ? shortDate(a.last) + ' ' + a.last.slice(2, 4) : '—'}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Sin proyectos.</td></tr>'}</tbody>
        </table></div>
      </div>`;
  }
  function viewProyecto(name) {
    const es = S.entries.filter((e) => e.project === name).sort((a, b) => (a.date + hm2(a.start) < b.date + hm2(b.start) ? 1 : -1));
    const total = es.reduce((s, e) => s + entryHours(e), 0);
    const tasks = new Map(), months = new Map();
    for (const e of es) { tasks.set(e.task || '—', (tasks.get(e.task || '—') || 0) + entryHours(e)); const m = e.date.slice(0, 7); months.set(m, (months.get(m) || 0) + entryHours(e)); }
    const tl = [...tasks.entries()].sort((a, b) => b[1] - a[1]);
    const tt = tl.length ? tl[0][1] : 1;
    const ml = [...months.entries()].sort();
    const mmax = Math.max(1, ...ml.map((x) => x[1]));
    const meta = S.projects[name] || {};
    const days = new Set(es.map((e) => e.date));
    return `
      <div class="head"><div><p class="eyebrow"><a href="#/proyectos">← Proyectos</a></p><h1 style="display:flex;gap:12px;align-items:center"><span class="dot" style="width:14px;height:14px;background:${colorOf(name)}"></span>${esc(name)}</h1></div>
        <div class="row"><button class="btn" data-act="rename-project" data-n="${esc(name)}">Renombrar</button><label class="btn" style="gap:10px">Color <input type="color" value="${colorOf(name)}" data-act="proj-color" data-n="${esc(name)}" style="width:28px;height:28px;border:0;background:none;padding:0"></label><button class="btn" data-act="arch-project" data-n="${esc(name)}">${meta.archived ? 'Reactivar' : 'Archivar'}</button><button class="btn" data-go="#/analisis?p=total&pr=${encodeURIComponent(name)}">Analizar</button><button class="btn" data-act="csv-project" data-n="${esc(name)}">Exportar</button></div></div>
      <div class="grid">
        <div class="card"><span class="small muted">Horas imputadas</span><span class="val num">${fh(total, 1)}</span></div>
        <div class="card"><span class="small muted">Días con horas</span><span class="val num">${days.size}</span></div>
        <div class="card"><span class="small muted">Periodo</span><span class="val" style="font-size:22px">${es.length ? shortDate(es[es.length - 1].date) + ' ' + es[es.length - 1].date.slice(0, 4) + ' – ' + shortDate(es[0].date) + ' ' + es[0].date.slice(0, 4) : '—'}</span></div>
      </div>
      <div class="grid2">
        <div class="card pad"><h2>Por tipo de tarea</h2>${tl.map(([t, h]) => `<div style="display:flex;flex-direction:column;gap:6px"><div class="row between"><span>${esc(t)}</span><span class="num">${fh(h, 1)} · ${Math.round((h / total) * 100)} %</span></div><div class="hbar"><i style="width:${(h / tt) * 100}%;background:var(--moss)"></i></div></div>`).join('') || '<div class="empty">Sin horas.</div>'}</div>
        <div class="card pad"><h2>Por mes</h2>${ml.map(([m, h]) => `<div class="row" style="gap:12px"><span class="small" style="width:84px">${cap(MESES[+m.slice(5) - 1].slice(0, 3))} ${m.slice(0, 4)}</span><div class="hbar" style="flex:1"><i style="width:${(h / mmax) * 100}%;background:${colorOf(name)}"></i></div><span class="num small" style="width:60px;text-align:right">${fh(h, 1)}</span></div>`).join('') || '<div class="empty">Sin horas.</div>'}</div>
      </div>
      <div class="card pad"><div class="row between"><h2>Registros</h2><span class="small muted">${es.length}${es.length > 200 ? ' · se muestran los 200 últimos' : ''}</span></div>
        <div class="scroll"><table class="tbl cards cards-rec"><thead><tr><th class="w120">Fecha</th><th class="w100">Horario</th><th>Tarea</th><th>Notas</th><th class="r w60">Horas</th></tr></thead>
        <tbody>${es.slice(0, 200).map((e) => `<tr class="click" data-go="#/hoy?d=${e.date}" tabindex="0"><td>${shortDate(e.date)} ${e.date.slice(0, 4)}</td><td class="num">${hm(e.start)}–${hm(e.end)}</td><td>${esc(e.task || '')}</td><td class="muted notes${e.notes ? '' : ' empty-cell'}">${esc(e.notes || '')}</td><td class="r num">${fnum(entryHours(e), 2)}</td></tr>`).join('')}</tbody></table></div></div>`;
  }

  // ───────────────────────── Vista: Ausencias ─────────────────────────
  function viewAusencias(p) {
    const y = +(p.get('y') || new Date().getFullYear());
    const list = S.absences.filter((a) => a.date.slice(0, 4) === String(y) || (a.type === 'Vacaciones' && a.vacYear === y)).sort((a, b) => (a.date < b.date ? -1 : 1));
    const vu = vacUsed(y), vt = vacTotal(y);
    const groups = new Map();
    for (const a of list) { const k = a.type; const g = groups.get(k) || []; g.push(a); groups.set(k, g); }
    const years = index().years;
    const dots = Array.from({ length: Math.max(vt, Math.ceil(vu.n)) }, (_, i) => `<i class="${i < vu.n ? 'u' : ''}"></i>`).join('');
    const groupHtml = [...groups.entries()].map(([t, g]) => `
      <div class="card pad"><div class="row between"><h2 style="display:flex;gap:10px;align-items:center">${absPill(t)}${esc(t)}</h2><span class="small muted">${g.length} día${g.length === 1 ? '' : 's'}${absType(t).subtract ? ' · resta de la bolsa' : ''}</span></div>
        <div class="list">${g.map((a) => `<div class="entry"><span class="t">${DIAS3[dow(a.date)]} ${shortDate(a.date)} ${a.date.slice(0, 4)}</span><div style="min-width:0"><div class="sub" style="color:var(--ink)">${esc(a.note || '')}${a.type === 'Vacaciones' && a.vacYear && a.vacYear !== +a.date.slice(0, 4) ? 'Vacaciones de ' + a.vacYear : ''}</div></div><span class="small muted">${a.hours == null ? 'Día completo' : fh(a.hours)}</span><div class="acts"><button class="btn ghost icon" data-act="edit-abs" data-id="${a.id}" aria-label="Editar">${ICON.edit}</button><button class="btn ghost icon" data-act="del-abs" data-id="${a.id}" aria-label="Quitar">${ICON.del}</button></div></div>`).join('')}</div></div>`).join('');
    return `
      <div class="head"><div><p class="eyebrow">Festivos, vacaciones y bajas</p><h1>Ausencias ${y}</h1></div>
        <div class="row"><select class="input" style="width:auto" data-act="abs-year" aria-label="Año">${[...new Set([...years, y + 1])].sort().reverse().map((v) => `<option ${v === y ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="btn primary" data-act="absence-y" data-y="${y}">Añadir ausencia</button></div></div>
      <div class="grid2">
        <div class="card pad"><h2>Vacaciones ${y}</h2>
          <div class="val serif" style="font-size:28px;font-weight:600">${fnum(vu.n, 1)} usados · ${fnum(Math.max(0, vt - vu.n), 1)} disponibles</div>
          <div class="vdots">${dots}</div>
          <div class="row"><span class="small muted">Días al año (${y}):</span><div class="stepper"><button class="btn icon sm" data-act="vac-y" data-y="${y}" data-d="-1" aria-label="Un día menos">−</button><output class="num" style="font-size:22px;min-width:60px">${vt}</output><button class="btn icon sm" data-act="vac-y" data-y="${y}" data-d="1" aria-label="Un día más">+</button></div>${S.settings.vacByYear[y] != null ? `<button class="btn sm ghost" data-act="vac-y-reset" data-y="${y}">Usar el general (${S.settings.vacDays})</button>` : ''}</div>
          <span class="small muted">Cuentan los días laborables marcados como «Vacaciones ${y}», aunque se disfruten en enero del año siguiente.</span>
        </div>
        <div class="card pad"><h2>Resumen</h2>
          ${S.settings.absTypes.map((t) => { const g = groups.get(t.name) || []; return `<div class="row between"><span>${esc(t.name)}</span><span class="num">${g.length}</span></div>`; }).join('')}
          <span class="small muted">Las ausencias de día completo no restan de la bolsa. Puedes cambiarlo por tipo en <a href="#/ajustes">Ajustes</a>.</span>
        </div>
      </div>
      ${(() => { const js = (S.adjustments || []).filter((j) => j.date.startsWith(String(y))).sort((a, b) => (a.date < b.date ? -1 : 1)); const tot = js.reduce((a, j) => a + j.hours, 0);
        return `<div class="card pad"><div class="row between"><h2>Ajustes de bolsa ${y}</h2><button class="btn sm" data-act="adjust" data-d="${String(y) === String(new Date().getFullYear()) ? todayISO() : y + '-12-31'}">Añadir ajuste</button></div>
          <span class="small muted">Horas que se suman o restan de la bolsa sin tocar los registros, por ejemplo horas extra pagadas en nómina. Para librar un día o unas horas a cuenta de la bolsa, márcalo como ausencia «Asuntos propios» (resta de la bolsa).</span>
          ${js.length ? `<div class="list">${js.map((j) => `<div class="entry"><span class="t">${DIAS3[dow(j.date)]} ${shortDate(j.date)} ${j.date.slice(0, 4)}</span><div style="min-width:0"><div class="sub" style="color:var(--ink)">${esc(j.reason || 'Sin motivo')}</div></div><span class="h num ${signCls(j.hours)}">${sg(j.hours)}</span><div class="acts"><button class="btn ghost icon" data-act="edit-adj" data-id="${j.id}" aria-label="Editar ajuste">${ICON.edit}</button></div></div>`).join('')}</div><div class="row between"><span class="muted">Total ${y}</span><strong class="num ${signCls(tot)}">${sg(tot)}</strong></div>` : '<div class="empty">Sin ajustes este año.</div>'}</div>`; })()}
      ${groupHtml || '<div class="card empty">No hay ausencias en ' + y + '.</div>'}`;
  }

  // ───────────────────────── Vista: Análisis ─────────────────────────
  function periodRange(per, ref, de, a) {
    const d = parse(ref);
    if (per === 'rango') {
      let f = de || ref, t = a || ref; if (t < f) [f, t] = [t, f];
      const n = Math.round((parse(t) - parse(f)) / 864e5) + 1;
      return { from: f, to: t, title: shortDate(f) + ' ' + f.slice(0, 4) + ' – ' + shortDate(t) + ' ' + t.slice(0, 4), prev: [addDays(f, -n), addDays(t, -n)], next: [addDays(f, n), addDays(t, n)] };
    }
    if (per === 'semana') { const m = monday(ref); return { from: m, to: addDays(m, 6), title: 'Semana ' + isoWeek(m) + ' · ' + shortDate(m) + ' – ' + shortDate(addDays(m, 6)) + ' ' + addDays(m, 6).slice(0, 4), prev: addDays(m, -7), next: addDays(m, 7) }; }
    if (per === 'mes') { const f = iso(new Date(d.getFullYear(), d.getMonth(), 1)); const t = iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)); return { from: f, to: t, title: cap(MESES[d.getMonth()]) + ' ' + d.getFullYear(), prev: iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)), next: iso(new Date(d.getFullYear(), d.getMonth() + 1, 1)) }; }
    if (per === 'total') { const ks = [...index().byDate.keys()].sort(); return { from: ks[0] || todayISO(), to: todayISO() > (ks[ks.length - 1] || '') ? todayISO() : ks[ks.length - 1], title: 'Todo el registro' }; }
    const y = d.getFullYear();
    return { from: y + '-01-01', to: y + '-12-31', title: String(y), prev: (y - 1) + '-01-01', next: (y + 1) + '-01-01' };
  }
  /* ── Filtros de Análisis: proyecto, tipo de tarea y texto (notas, proyecto y tipo) ── */
  const FLT_KEY = 'jornada.analisis.v1';
  const FLT_KEYS = ['p', 'r', 'de', 'a', 'pr', 'tk', 'q'];
  const normTxt = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function fltOf(p) {
    const pr = p.getAll('pr'), tk = p.getAll('tk'), q = (p.get('q') || '').trim();
    const words = normTxt(q).split(/\s+/).filter(Boolean);
    const prS = new Set(pr), tkS = new Set(tk);
    const match = (e) => (!prS.size || prS.has(e.project)) && (!tkS.size || tkS.has(e.task || ''))
      && (!words.length || ((t) => words.every((w) => t.includes(w)))(normTxt(e.project + ' ' + (e.task || '') + ' ' + (e.notes || ''))));
    return { pr, tk, q, on: !!(pr.length || tk.length || q), match };
  }
  function fltLink(p, set) {
    const n = new URLSearchParams();
    for (const k of FLT_KEYS) for (const v of p.getAll(k)) n.append(k, v);
    n.delete('todos');
    for (const [k, v] of Object.entries(set)) {
      n.delete(k);
      if (Array.isArray(v)) v.forEach((x) => n.append(k, x)); else if (v != null && v !== '') n.set(k, v);
    }
    return '#/analisis' + (n.toString() ? '?' + n.toString() : '');
  }
  function fltName(p) {
    const parts = [...p.getAll('pr').map(shortProj), ...p.getAll('tk')];
    if (p.get('q')) parts.push('«' + p.get('q') + '»');
    const per = p.get('p') || 'año', r = p.get('r') || todayISO();
    if (per === 'año') parts.push(r.slice(0, 4)); else if (per === 'mes') parts.push(cap(MESES[+r.slice(5, 7) - 1]) + ' ' + r.slice(0, 4));
    else if (per === 'rango' && p.get('de')) parts.push(p.get('de') + ' – ' + (p.get('a') || ''));
    return parts.join(' · ') || 'Búsqueda';
  }
  function viewAnalisis(p) {
    // Sin parámetros: se recupera la última búsqueda de este dispositivo
    if (!p.toString()) { const sv = localStorage.getItem(FLT_KEY); if (sv) { p = new URLSearchParams(sv); history.replaceState(null, '', '#/analisis?' + sv); } }
    else { const n = new URLSearchParams(); for (const k of FLT_KEYS) for (const v of p.getAll(k)) n.append(k, v); try { localStorage.setItem(FLT_KEY, n.toString()); } catch (e) { /* nada */ } }
    const per = ['semana', 'mes', 'año', 'total', 'rango'].includes(p.get('p')) ? p.get('p') : 'año';
    let ref = p.get('r');
    if (!ref && p.get('y')) ref = p.get('y') + '-01-01';
    if (!ref) { const ks = [...index().byDate.keys()].sort(); ref = todayISO(); if (per === 'año' && ks.length && !ks.some((k) => k.startsWith(ref.slice(0, 4)))) ref = ks[ks.length - 1]; }
    const R = periodRange(per, ref, p.get('de'), p.get('a'));
    const F = fltOf(p);
    const end = R.to < todayISO() ? R.to : todayISO();
    const link = (pp, rr) => fltLink(p, { p: pp, r: rr || null, de: null, a: null });
    const nav = (x) => (Array.isArray(x) ? fltLink(p, { de: x[0], a: x[1] }) : link(per, x));
    // Agrupación de las barras: días, meses o años según la longitud del periodo
    const ndays = Math.round((parse(R.to) - parse(R.from)) / 864e5) + 1;
    const mode = per === 'semana' || per === 'mes' || (per === 'rango' && ndays <= 62) ? 'd' : per === 'año' || (per === 'rango' && ndays <= 1100) ? 'm' : 'y';
    const keyOf = mode === 'd' ? (s) => s : mode === 'm' ? (s) => s.slice(0, 7) : (s) => s.slice(0, 4);
    const buckets = new Map();
    if (mode === 'y') for (let y = +R.from.slice(0, 4); y <= +R.to.slice(0, 4); y++) buckets.set(String(y), { label: String(y), long: String(y), worked: 0, bolsa: 0, expected: 0, has: false, show: true });
    else if (mode === 'm') {
      const nm = (+R.to.slice(0, 4) - +R.from.slice(0, 4)) * 12 + (+R.to.slice(5, 7) - +R.from.slice(5, 7)) + 1;
      for (let i = 0, y = +R.from.slice(0, 4), m = +R.from.slice(5, 7) - 1; i < nm; i++, m++) { if (m > 11) { m = 0; y++; } buckets.set(y + '-' + String(m + 1).padStart(2, '0'), { label: nm > 14 && m === 0 ? String(y).slice(2) : MES1[m], long: cap(MESES[m]) + ' ' + y, worked: 0, bolsa: 0, expected: 0, has: false, show: nm <= 14 || m === 0 }); }
    } else for (let d = R.from; d <= R.to; d = addDays(d, 1)) { const dd = parse(d).getDate(); buckets.set(d, { label: ndays <= 7 ? DIAS3[dow(d)] + ' ' + dd : String(dd), long: longDate(d), worked: 0, bolsa: 0, expected: 0, has: false, weekend: !isWeekday(d), show: ndays <= 14 || dd % 5 === 0 || dd === 1 }); }
    const es = S.entries.filter((e) => e.date >= R.from && e.date <= R.to && F.match(e));
    let bolsaT = 0, days = 0;
    const absC = new Map();
    if (!F.on) {
      for (let d = R.from; d <= end; d = addDays(d, 1)) {
        const x = day(d); const b = buckets.get(keyOf(d));
        if (!x.has && !x.adjH) continue;
        b.worked += x.worked; b.bolsa += x.bolsa; if (x.has) b.expected += x.expected; b.has = true;
        bolsaT += x.bolsa; if (x.worked > 0) days++;
        for (const a of x.abs) absC.set(a.type, (absC.get(a.type) || 0) + 1);
      }
    } else {
      for (const e of es) { const b = buckets.get(keyOf(e.date)); if (b) { b.worked += entryHours(e); b.has = true; } }
      days = new Set(es.map((e) => e.date)).size;
    }
    const total = es.reduce((a, e) => a + entryHours(e), 0);
    const proj = new Map(), task = new Map(), wd = [0, 0, 0, 0, 0, 0, 0], wdn = [0, 1, 2, 3, 4, 5, 6].map(() => new Set());
    for (const e of es) { proj.set(e.project, (proj.get(e.project) || 0) + entryHours(e)); const tk = e.task || 'Sin tipo de tarea'; task.set(tk, (task.get(tk) || 0) + entryHours(e)); wd[dow(e.date)] += entryHours(e); wdn[dow(e.date)].add(e.date); }
    const pl = [...proj.entries()].sort((a, b) => b[1] - a[1]);
    const tl = [...task.entries()].sort((a, b) => b[1] - a[1]);
    const bl = [...buckets.values()];
    const many = bl.length > 14;
    const daily = mode === 'd';
    const ref1 = daily ? jornadaFor(end) : mode === 'm' ? 160 : 1760;
    const refTxt = daily ? 'jornada ' + fh(ref1) : mode === 'm' ? '160 h ≈ 20 días × 8 h' : '1.760 h ≈ 220 días × 8 h';
    const mmax = F.on ? Math.max(1, ...bl.map((b) => b.worked)) * 1.1 : Math.max(ref1 * 1.25, ...bl.map((b) => b.worked));
    const lab = (b) => (b.show ? esc(b.label) : '&nbsp;');
    const cols = bl.map((b) => `<div class="col" title="${esc(b.long)}: ${fh(b.worked, 1)}${b.has && !F.on ? ' · bolsa ' + sg(b.bolsa, 1) : ''}"><span class="xs muted num">${b.worked && !many ? fnum(b.worked, daily ? 1 : 0) : ''}</span><div class="b" style="height:${(b.worked / mmax) * 100}%;${b.weekend ? 'opacity:.55' : ''}" role="img" aria-label="${esc(b.long)}: ${fh(b.worked, 1)}"></div><span class="lab"${many ? ' style="font-size:10px"' : ''}>${lab(b)}</span></div>`).join('');
    const bmax = Math.max(daily ? 2 : 10, ...bl.map((b) => Math.abs(b.bolsa)));
    const bcols = bl.map((b) => `<div class="col" title="${esc(b.long)}: ${b.has ? sg(b.bolsa, 1) : 'sin datos'}"><div class="half top">${b.bolsa > 0.05 ? `${many ? '' : `<span class="num">+${fnum(b.bolsa, 1)}</span>`}<div class="b pb" style="height:${(b.bolsa / bmax) * 80}%"></div>` : ''}</div><div class="half bot">${b.bolsa < -0.05 ? `<div class="b nb" style="height:${(-b.bolsa / bmax) * 80}%"></div>${many ? '' : `<span class="num">−${fnum(-b.bolsa, 1)}</span>`}` : ''}</div><span class="lab xs muted"${many ? ' style="font-size:10px"' : ''}>${lab(b)}</span></div>`).join('');
    const pt = pl.length ? pl[0][1] : 1, tt = tl.length ? tl[0][1] : 1;
    const bar = (n, h, top, color, k) => `<div class="click" data-go="${fltLink(p, { [k]: [n] })}" title="Filtrar por ${esc(n)}" style="display:flex;flex-direction:column;gap:6px;cursor:pointer"><div class="row between" style="flex-wrap:nowrap"><span style="display:flex;gap:8px;align-items:center;min-width:0"><span class="dot" style="background:${color}"></span><span class="ell">${esc(n)}</span></span><span class="num small" style="white-space:nowrap">${fh(h, 1)} · ${Math.round((h / total) * 100)} %</span></div><div class="hbar"><i style="width:${(h / top) * 100}%;background:${color}"></i></div></div>`;
    const years = index().years.filter((y) => S.entries.some((e) => e.date.startsWith(String(y))));
    const cmp = years.map((yy) => { const s = yearStats(yy); return `<tr class="click" data-go="${link('año', yy + '-01-01')}" tabindex="0"><td>${yy}</td><td class="r num">${fnum(s.worked, 1)}</td><td class="r num">${s.days}</td><td class="r num">${s.days ? fnum(s.worked / s.days, 2) : '—'}</td><td class="r num ${signCls(s.bolsa)}">${sg(s.bolsa, 1)}</td><td class="r num">${fnum(vacUsed(yy).n, 1)} / ${vacTotal(yy)}</td></tr>`; }).join('');
    const wdRows = [1, 2, 3, 4, 5, 6, 0].filter((i) => wdn[i].size).map((i) => `<div class="row" style="gap:12px"><span class="small" style="width:40px">${DIAS3[i]}</span><div class="hbar" style="flex:1"><i style="width:${(wd[i] / wdn[i].size / 12) * 100}%;background:var(--moss)"></i></div><span class="num small" style="width:64px;text-align:right">${fh(wd[i] / wdn[i].size, 2)}</span></div>`).join('');
    const perLbl = { semana: 'Semana', mes: 'Mes', 'año': 'Año', total: 'Total', rango: 'Fechas' };
    const byLbl = daily ? 'día' : mode === 'm' ? 'mes' : 'año';
    const isNow = per !== 'total' && todayISO() >= R.from && todayISO() <= R.to;
    // Filtros
    const allP = [...new Set(S.entries.map((e) => e.project))].sort(COLL.compare);
    const allT = [...new Set(S.entries.map((e) => e.task).filter(Boolean))].sort(COLL.compare);
    const chipsOf = (k, list) => list.map((v) => `<button class="chip fsel" aria-pressed="true" data-go="${fltLink(p, { [k]: list.filter((x) => x !== v) })}" title="Quitar ${esc(v)}"><span class="ell">${esc(v)}</span> <span aria-hidden="true">×</span></button>`).join('');
    const saved = (S.searches || []).slice().sort((a, b) => COLL.compare(a.name, b.name));
    const cur = fltLink(p, {}).replace('#/analisis?', '');
    const savedHtml = saved.length ? `<div class="chips fsaved" role="group" aria-label="Búsquedas guardadas"><span class="xs muted">Guardadas</span>${saved.map((s) => `<span class="schip${s.qs === cur ? ' on' : ''}"><button class="chip" aria-pressed="${s.qs === cur}" data-go="#/analisis?${esc(s.qs)}" title="${esc(s.name)}"><span class="ell">${esc(s.name)}</span></button><button class="btn ghost icon sm" data-act="flt-del" data-id="${s.id}" aria-label="Borrar la búsqueda ${esc(s.name)}" title="Borrar">×</button></span>`).join('')}</div>` : '';
    const sorted = es.slice().sort((a, b) => (a.date === b.date ? b.start - a.start : a.date < b.date ? 1 : -1));
    const LIM = 100, all = p.get('todos') === '1';
    const shown = all ? sorted : sorted.slice(0, LIM);
    const recRows = shown.map((e) => `<tr class="click" data-act="edit" data-id="${e.id}" tabindex="0"><td>${DIAS3[dow(e.date)]} ${shortDate(e.date)} ${e.date.slice(0, 4)}</td><td class="num">${hm(e.start)}–${hm(e.end)}</td><td><span class="dot" style="background:${colorOf(e.project)}"></span> ${esc(e.project)}</td><td class="tk${e.task ? '' : ' empty-cell'}">${esc(e.task || '')}</td><td class="muted notes${e.notes ? '' : ' empty-cell'}">${esc(e.notes || '')}</td><td class="r num">${fnum(entryHours(e), 2)}</td></tr>`).join('');
    const fileTag = per === 'total' ? 'todo' : per === 'año' ? R.from.slice(0, 4) : R.from + '_' + R.to;
    return `
      <div class="head"><div><p class="eyebrow">Análisis · ${perLbl[per].toLowerCase()}${F.on ? ' · filtrado' : ''}</p><h1>${esc(R.title)}</h1></div>
        <div class="row">
          <div class="chips" role="group" aria-label="Periodo">${Object.keys(perLbl).map((k) => `<button class="chip" aria-pressed="${k === per}" data-go="${k === 'rango' ? fltLink(p, { p: 'rango', de: R.from, a: R.to > todayISO() && R.from <= todayISO() ? todayISO() : R.to }) : link(k, ref)}">${perLbl[k]}</button>`).join('')}</div>
          <button class="btn icon" ${R.prev ? `data-go="${nav(R.prev)}"` : 'disabled'} aria-label="Periodo anterior">${ICON.prev}</button><button class="btn icon" ${R.next ? `data-go="${nav(R.next)}"` : 'disabled'} aria-label="Periodo siguiente">${ICON.next}</button>
          <button class="btn" ${per !== 'total' && per !== 'rango' && !isNow ? `data-go="${link(per, todayISO())}"` : 'disabled'}>Actual</button>
          <button class="btn" data-act="xlsx-analisis" data-n="Horas_${fileTag}${F.on ? '_filtrado' : ''}.xlsx">Exportar a Excel</button>
        </div></div>
      <div class="card pad flt">
        ${savedHtml}
        <div class="fltrow">
          ${per === 'rango' ? `<div class="field"><label for="fl-de">Desde</label><input class="input" type="date" id="fl-de" data-act="flt-de" value="${R.from}"></div><div class="field"><label for="fl-a">Hasta</label><input class="input" type="date" id="fl-a" data-act="flt-a" value="${R.to}"></div>` : ''}
          <div class="field"><label for="fl-p">Proyecto</label><input class="input" id="fl-p" list="dl-fp" data-act="flt-add" data-k="pr" placeholder="Añadir…" autocomplete="off"></div>
          <div class="field"><label for="fl-t">Tipo de tarea</label><input class="input" id="fl-t" list="dl-ft" data-act="flt-add" data-k="tk" placeholder="Añadir…" autocomplete="off"></div>
          <div class="field grow"><label for="fl-q">Texto</label><input class="input" type="search" id="fl-q" data-act="flt-q" value="${esc(F.q)}" placeholder="Busca en notas, proyectos y tipos"></div>
        </div>
        <datalist id="dl-fp">${allP.filter((x) => !F.pr.includes(x)).map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
        <datalist id="dl-ft">${allT.filter((x) => !F.tk.includes(x)).map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
        ${F.pr.length || F.tk.length ? `<div class="chips">${chipsOf('pr', F.pr)}${chipsOf('tk', F.tk)}</div>` : ''}
        <div class="row between"><span class="small muted">${F.on ? `<strong>${es.length}</strong> registro${es.length === 1 ? '' : 's'}` : 'Sin filtros: se analizan todas las horas del periodo.'}</span>
          <div class="row" style="gap:8px">${F.on ? `<button class="btn sm ghost" data-go="${fltLink(p, { pr: [], tk: [], q: null })}">Limpiar</button>` : ''}<button class="btn sm" data-act="flt-save" ${F.on ? '' : 'disabled title="Elige algún filtro para guardarlo"'}>Guardar búsqueda</button></div></div>
      </div>
      <div class="grid">
        <div class="card"><span class="small muted">Horas imputadas</span><span class="val num">${fh(total, 1)}</span><span class="small muted">${isNow ? 'hasta hoy' : 'en el periodo'}</span></div>
        <div class="card"><span class="small muted">Días ${F.on ? 'con horas' : 'trabajados'}</span><span class="val num">${days}</span><span class="small muted">media ${fh(days ? total / days : 0, 2)} por día</span></div>
        ${F.on ? `<div class="card"><span class="small muted">Registros</span><span class="val num">${es.length}</span><span class="small muted">${pl.length} proyecto${pl.length === 1 ? '' : 's'} · ${tl.length} tipo${tl.length === 1 ? '' : 's'}</span></div>
        <div class="card"><span class="small muted">Primer y último día</span><span class="val" style="font-size:20px">${es.length ? shortDate(sorted[sorted.length - 1].date) + ' ' + sorted[sorted.length - 1].date.slice(2, 4) + ' – ' + shortDate(sorted[0].date) + ' ' + sorted[0].date.slice(2, 4) : '—'}</span><span class="small muted">con este filtro</span></div>` : `
        <div class="card"><span class="small muted">Proyectos con horas</span><span class="val num">${pl.length}</span><span class="small muted">${pl.length ? esc(shortProj(pl[0][0])) + ' ' + Math.round((pl[0][1] / total) * 100) + ' %' : ''}</span></div>
        <div class="card"><span class="small muted">Bolsa del periodo</span><span class="val num ${signCls(bolsaT)}">${sg(bolsaT, 1)}</span><span class="small muted">${[...absC.entries()].filter(([k]) => per !== 'año' || k !== 'Vacaciones').map(([k, v]) => v + ' ' + k.toLowerCase()).join(' · ') || (per === 'año' ? 'sin otras ausencias' : 'sin ausencias')}</span></div>
        ${per === 'año' ? (() => {
          // Vacaciones por año de derecho («Vacaciones AAAA»), no por la fecha en que se disfrutan
          const Y = +R.from.slice(0, 4); const vu = vacUsed(Y), vt = vacTotal(Y);
          const vac = S.absences.filter((a) => a.type === 'Vacaciones' && isWeekday(a.date));
          const fromPrev = vac.filter((a) => a.date.startsWith(String(Y)) && (a.vacYear || +a.date.slice(0, 4)) !== Y);
          const inNext = vac.filter((a) => (a.vacYear || +a.date.slice(0, 4)) === Y && !a.date.startsWith(String(Y)));
          const notes = [];
          if (inNext.length) notes.push(inNext.length + ' disfrutado' + (inNext.length === 1 ? '' : 's') + ' en ' + (Y + 1));
          if (fromPrev.length) notes.push('+' + fromPrev.length + ' de ' + [...new Set(fromPrev.map((a) => a.vacYear))].join(', ') + ' disfrutado' + (fromPrev.length === 1 ? '' : 's') + ' en ' + Y);
          return `<div class="card"><span class="small muted">Vacaciones ${Y}</span><span class="val num">${fnum(vu.n, 1)} <small>de ${vt} días</small></span><span class="small muted">${notes.join(' · ') || fnum(Math.max(0, vt - vu.n), 1) + ' disponibles'}</span></div>`;
        })() : ''}`}
      </div>
      <div class="${F.on ? '' : 'grid2'}">
        <div class="card pad"><div class="row between"><h2>Horas por ${byLbl}</h2>${F.on ? '' : `<span class="xs muted">línea: ${refTxt}</span>`}</div>
          <div class="chart">${F.on ? '' : `<div class="ref" style="bottom:calc((100% - 58px) * ${ref1 / mmax} + 24px)"><span>${fnum(ref1, 0)} h</span></div>`}${cols}</div></div>
        ${F.on ? '' : `<div class="card pad"><h2>Bolsa por ${byLbl}</h2><div class="bchart">${bcols}</div><span class="xs muted">Musgo: horas a favor. Arcilla: horas que faltan.</span></div>`}
      </div>
      <div class="grid2">
        <div class="card pad"><h2>${F.on ? 'Por proyecto' : 'Proyectos con más horas'}</h2>${pl.slice(0, 10).map(([n, h]) => bar(n, h, pt, colorOf(n), 'pr')).join('') || '<div class="empty">Sin datos en este periodo.</div>'}${pl.length > 10 ? `<span class="small muted">y ${pl.length - 10} proyectos más</span>` : ''}</div>
        <div class="card pad"><h2>Tipo de tarea</h2>${tl.slice(0, 10).map(([n, h]) => bar(n, h, tt, '#B5835A', 'tk')).join('') || '<div class="empty">Sin datos en este periodo.</div>'}</div>
      </div>
      <div class="card pad"><div class="row between"><h2>Registros</h2><span class="small muted">${es.length}${!all && es.length > LIM ? ' · se muestran los ' + LIM + ' más recientes' : ''}</span></div>
        ${es.length ? `<div class="scroll"><table class="tbl cards cards-frec"><thead><tr><th style="width:150px">Fecha</th><th class="w100">Horario</th><th>Proyecto</th><th>Tipo</th><th>Notas</th><th class="r w80">Horas</th></tr></thead><tbody>${recRows}</tbody></table></div>
        ${!all && es.length > LIM ? `<div class="row"><button class="btn sm" data-go="${fltLink(p, {})}${fltLink(p, {}).includes('?') ? '&' : '?'}todos=1">Ver los ${es.length}</button></div>` : ''}<span class="xs muted">Toca un registro para editarlo.</span>` : '<div class="empty">Ningún registro coincide.</div>'}</div>
      ${F.on ? '' : `<div class="grid2">
        <div class="card pad"><h2>Media por día de la semana</h2>${wdRows || '<div class="empty">Sin datos.</div>'}<span class="xs muted">Horas medias en los días con registro. Barra completa = 12 h.</span></div>
        <div class="card pad"><h2>Comparativa de años</h2><div class="scroll"><table class="tbl auto"><thead><tr><th class="w60">Año</th><th class="r">Horas</th><th class="r">Días</th><th class="r">Media</th><th class="r">Bolsa</th><th class="r">Vacac.</th></tr></thead><tbody>${cmp}</tbody></table></div></div>
      </div>
      <p class="small muted">No cuentan festivos, vacaciones ni bajas. La bolsa de periodos pasados se calcula con las reglas actuales de Ajustes.</p>`}`;
  }
  // Rango de la vista Análisis actual (para exportar lo que se ve)
  function analisisRows() {
    const { p } = qs();
    const per = ['semana', 'mes', 'año', 'total', 'rango'].includes(p.get('p')) ? p.get('p') : 'año';
    const R = periodRange(per, p.get('r') || todayISO(), p.get('de'), p.get('a'));
    const F = fltOf(p);
    if (!F.on) return exportRows(R.from, R.to, true);
    const rows = [['Fecha', 'Día', 'Hora inicio', 'Hora fin', 'Horas', 'Proyecto', 'Tipo de tarea', 'Notas']];
    S.entries.filter((e) => e.date >= R.from && e.date <= R.to && F.match(e)).sort((a, b) => (a.date === b.date ? a.start - b.start : a.date < b.date ? -1 : 1))
      .forEach((e) => rows.push([e.date, DIAS[dow(e.date)], round2(e.start), round2(e.end), round2(entryHours(e)), e.project, e.task || '', e.notes || '']));
    const tot = rows.slice(1).reduce((a, r) => a + r[4], 0);
    rows.push([], ['Total', '', '', '', round2(tot), fltName(p)]);
    return rows;
  }
  /* Excel (.xlsx) mínimo: una hoja, texto y números. ZIP sin compresión. */
  function xlsxBlob(rows, sheet) {
    const enc = new TextEncoder();
    const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
    const col = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
    const sd = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((c, ci) => {
      if (c === '' || c == null) return '';
      const ref = col(ci) + (ri + 1);
      return typeof c === 'number' && isFinite(c) ? `<c r="${ref}"${ri === 0 ? ' s="1"' : ''}><v>${c}</v></c>` : `<c r="${ref}" t="inlineStr"${ri === 0 ? ' s="1"' : ''}><is><t xml:space="preserve">${x(c)}</t></is></c>`;
    }).join('')}</row>`).join('');
    const files = {
      '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
      '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${x((sheet || 'Horas').slice(0, 31).replace(/[\\/?*[\]:]/g, ' '))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
      'xl/styles.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
      'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="12" customWidth="1"/><col min="2" max="5" width="10" customWidth="1"/><col min="6" max="6" width="34" customWidth="1"/><col min="7" max="7" width="24" customWidth="1"/><col min="8" max="8" width="48" customWidth="1"/></cols><sheetData>${sd}</sheetData></worksheet>`
    };
    const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
    const crc = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
    const parts = [], central = []; let off = 0;
    for (const [name, txt] of Object.entries(files)) {
      const nb = enc.encode(name), db = enc.encode(txt), c = crc(db);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint32(14, c, true); h.setUint32(18, db.length, true); h.setUint32(22, db.length, true); h.setUint16(26, nb.length, true);
      parts.push(new Uint8Array(h.buffer), nb, db);
      const cd = new DataView(new ArrayBuffer(46));
      cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(8, 0x0800, true); cd.setUint32(16, c, true); cd.setUint32(20, db.length, true); cd.setUint32(24, db.length, true); cd.setUint16(28, nb.length, true); cd.setUint32(42, off, true);
      central.push(new Uint8Array(cd.buffer), nb);
      off += 30 + nb.length + db.length;
    }
    const csz = central.reduce((a, b) => a + b.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, Object.keys(files).length, true); e.setUint16(10, Object.keys(files).length, true); e.setUint32(12, csz, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function downloadBlob(name, blob) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function saveSearchDialog() {
    const { p } = qs();
    const qsStr = fltLink(p, {}).replace('#/analisis?', '');
    openDialog(`<h2>Guardar búsqueda</h2>
      <p class="small muted">Aparecerá como atajo encima de los filtros, también en tus otros dispositivos (se guarda en el archivo y en Drive).</p>
      <div class="field"><label for="sv-n">Nombre</label><input class="input" id="sv-n" value="${esc(fltName(p))}"></div>
      <div class="row end" style="margin-top:16px"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="sv-ok">Guardar</button></div>`,
    (dlg) => {
      const inp = $('#sv-n', dlg); inp.focus(); inp.select();
      const ok = () => {
        const name = inp.value.trim(); if (!name) return;
        if (!Array.isArray(S.searches)) S.searches = [];
        const same = S.searches.find((s) => COLL.compare(s.name, name) === 0);
        if (same) same.qs = qsStr; else S.searches.push({ id: uid(), name, qs: qsStr });
        persist(); closeDialog(); rerender(); toast('Búsqueda guardada: ' + name);
      };
      $('#sv-ok', dlg).onclick = ok;
      inp.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ok(); } };
    });
  }

  // ───────────────────────── Vista: Ajustes ─────────────────────────
  function taskUsage() {
    const c = new Map();
    for (const e of S.entries) if (e.task) c.set(e.task, (c.get(e.task) || 0) + 1);
    return c;
  }
  function tasksCard() {
    const use = taskUsage();
    const arch = new Set(S.settings.tasksArchived || []);
    const all = new Set([...S.settings.tasks, ...use.keys()]);
    const act = [...all].filter((t) => !arch.has(t)).sort((a, b) => COLL.compare(a, b));
    const ar = [...arch].filter((t) => all.has(t) || use.has(t)).sort();
    const row = (t, archived) => `<tr><td>${esc(t)}</td><td class="r num">${use.get(t) || 0}</td><td class="r" style="white-space:nowrap">${archived
      ? `<button class="btn sm" data-act="task-restore" data-t="${esc(t)}">Recuperar</button>`
      : `<button class="btn ghost icon" data-act="task-rename" data-t="${esc(t)}" aria-label="Renombrar ${esc(t)}" title="Renombrar">${ICON.edit}</button><button class="btn ghost icon" data-act="task-del" data-t="${esc(t)}" aria-label="Quitar ${esc(t)}" title="Quitar">${ICON.del}</button>`}</td></tr>`;
    return `<div class="card pad"><div class="row between"><h2>Tipos de tarea</h2><span class="small muted">${act.length} activos${ar.length ? ' · ' + ar.length + ' archivados' : ''}</span></div>
      <span class="small muted">Son los que aparecen al imputar. Al <strong>renombrar</strong> uno, el cambio se aplica a todos tus registros. Al <strong>quitar</strong> uno que ya se ha usado, eliges entre archivarlo (deja de proponerse, pero el histórico lo conserva) o pasar sus registros a otro tipo. No se pierde ninguna hora.</span>
      <div class="row"><input class="input" id="newtask" placeholder="Nuevo tipo de tarea" style="max-width:320px"><button class="btn" data-act="task-add">Añadir</button></div>
      <div class="scroll" style="max-height:440px;overflow-y:auto"><table class="tbl compact"><thead><tr><th>Tipo</th><th class="r w80">Usos</th><th class="r w100"></th></tr></thead><tbody>${act.map((t) => row(t, false)).join('')}</tbody></table></div>
      ${ar.length ? `<details><summary class="small" style="cursor:pointer;min-height:32px">Archivados (${ar.length})</summary><table class="tbl compact"><colgroup><col><col class="w80"><col class="w100"></colgroup><tbody>${ar.map((t) => row(t, true)).join('')}</tbody></table></details>` : ''}
    </div>`;
  }
  function renameTask(old, nn) {
    nn = nn.trim(); if (!nn || nn === old) return;
    const exists = taskUsage().has(nn) || S.settings.tasks.includes(nn);
    if (exists && !confirm('Ya existe «' + nn + '». ¿Unir «' + old + '» con «' + nn + '»? Sus registros pasarán a «' + nn + '».')) return;
    let n = 0;
    for (const e of S.entries) if (e.task === old) { e.task = nn; n++; }
    if (S.running && S.running.task === old) S.running.task = nn;
    S.settings.tasks = [...new Set(S.settings.tasks.map((t) => (t === old ? nn : t)))];
    if (!S.settings.tasks.includes(nn)) S.settings.tasks.push(nn);
    S.settings.tasksArchived = (S.settings.tasksArchived || []).filter((t) => t !== old && t !== nn);
    persist(); rerender(); toast('Renombrado en ' + n + ' registro' + (n === 1 ? '' : 's'));
  }
  function deleteTask(t) {
    const n = taskUsage().get(t) || 0;
    if (!n) { S.settings.tasks = S.settings.tasks.filter((x) => x !== t); persist(); rerender(); toast('Quitado «' + t + '»'); return; }
    const others = taskNames().filter((x) => x !== t);
    openDialog(`<h2>Quitar «${esc(t)}»</h2>
      <p>Este tipo está en <strong>${n}</strong> registro${n === 1 ? '' : 's'}. ¿Qué hacemos con ellos?</p>
      <label class="switch"><input type="radio" name="td" value="arch" checked> Archivarlo: deja de proponerse al imputar y los registros lo conservan</label>
      <label class="switch"><input type="radio" name="td" value="move"> Pasar sus registros a otro tipo:</label>
      <select class="input" id="td-to" style="margin-left:30px;width:calc(100% - 30px)">${others.map((o) => `<option>${esc(o)}</option>`).join('')}</select>
      <div class="row end" style="margin-top:16px"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="td-ok">Aceptar</button></div>`,
    (dlg) => {
      $('#td-to', dlg).onfocus = () => { dlg.querySelector('input[value="move"]').checked = true; };
      $('#td-ok', dlg).onclick = () => {
        const mode = dlg.querySelector('input[name="td"]:checked').value;
        closeDialog();
        if (mode === 'move') renameTask(t, $('#td-to', dlg).value);
        else { S.settings.tasksArchived = [...new Set([...(S.settings.tasksArchived || []), t])]; S.settings.tasks = S.settings.tasks.filter((x) => x !== t); persist(); rerender(); toast('Archivado «' + t + '»'); }
      };
    });
  }
  function viewAjustes() {
    const s = S.settings;
    const j = curJornada();
    const jl = s.jornada.slice().sort((a, b) => (a.from < b.from ? -1 : 1));
    return `
      <div class="head"><div><p class="eyebrow">Ajustes generales</p><h1>Ajustes</h1><p class="muted" style="max-width:640px;margin:8px 0 0">Valores para calcular la bolsa de horas y los días libres. Puedes cambiarlos cuando quieras.</p></div></div>
      <div class="grid2">
        <div class="card pad"><h2>Jornada laboral</h2><span class="small muted">Horas teóricas por día laborable. La bolsa del día es lo trabajado menos esta cifra.</span>
          <div class="row"><div class="stepper"><button class="btn icon" data-act="jor" data-d="-0.5" aria-label="Media hora menos">−</button><output class="num">${fnum(j, 2)} h</output><button class="btn icon" data-act="jor" data-d="0.5" aria-label="Media hora más">+</button></div>
          <div class="field" style="width:170px"><label for="jfrom">Aplicar desde</label><input class="input" type="date" id="jfrom" value="${jl[jl.length - 1].from > '2000-01-01' ? jl[jl.length - 1].from : ''}" placeholder="siempre"></div></div>
          <span class="xs muted">Deja «Aplicar desde» vacío para usarla en todo el historial. ${jl.length > 1 ? 'Historial: ' + jl.map((x) => fnum(x.h, 2) + ' h desde ' + (x.from === '2000-01-01' ? 'siempre' : shortDate(x.from) + ' ' + x.from.slice(0, 4))).join(' · ') + ` <button class="btn sm ghost" data-act="jor-clear">Unificar</button>` : ''}</span>
          <div class="lbl" style="margin-top:6px">Horario habitual (propone las horas al imputar)</div>
          <div class="fields">
            <div class="field"><label for="h-m1">Mañana, de</label><input class="input num" type="time" id="h-m1" data-h="m1" value="${s.horario.m1}"></div>
            <div class="field"><label for="h-m2">a</label><input class="input num" type="time" id="h-m2" data-h="m2" value="${s.horario.m2}"></div>
            <div class="field"><label for="h-t1">Tarde, de</label><input class="input num" type="time" id="h-t1" data-h="t1" value="${s.horario.t1}"></div>
            <div class="field"><label for="h-t2">a</label><input class="input num" type="time" id="h-t2" data-h="t2" value="${s.horario.t2}"></div>
          </div>
          <span class="xs muted">Las horas se registran en múltiplos de 15 minutos (9:00, 9:15, 9:30…), también con el cronómetro.</span>
          <div class="field" style="max-width:320px"><label for="tmax">Preguntar si el cronómetro lleva más de</label><select class="input" id="tmax" data-act="timer-max">${[3, 4, 5, 6, 8, 10].map((m) => `<option value="${m}" ${(s.timerMax || 6) === m ? 'selected' : ''}>${m} h seguidas</option>`).join('')}</select></div>
          <span class="xs muted">También pregunta si sigue en marcha media hora después de tu hora de salida o desde otro día.</span>
        </div>
        <div class="card pad"><h2>Vacaciones al año</h2><span class="small muted">Días laborables. Los no disfrutados pueden pasar a enero del año siguiente como «Vacaciones ${new Date().getFullYear()}».</span>
          <div class="stepper"><button class="btn icon" data-act="vac" data-d="-1" aria-label="Un día menos">−</button><output class="num">${s.vacDays} días</output><button class="btn icon" data-act="vac" data-d="1" aria-label="Un día más">+</button></div>
          <span class="xs muted">Para un año concreto, ajústalo en Ausencias.</span>
          <h2 style="margin-top:10px">Tipos de ausencia</h2>
          <span class="small muted">Cada tipo tiene una abreviatura de hasta 3 letras y un color, que se ven en la tira de días. Por defecto no restan de la bolsa. Marca «Resta» en los que se descuentan de tus horas (como Asuntos propios en tu Excel).</span>
          <div>${s.absTypes.map((t, i) => `<div class="row between" style="border-top:1px solid var(--soft);padding:4px 0;flex-wrap:nowrap"><span style="display:flex;gap:8px;align-items:center;min-width:0">${absPill(t.name)}<span class="ell">${esc(t.name)}</span></span><span class="row" style="flex-wrap:nowrap;gap:6px"><input class="input" style="width:62px;min-height:36px;padding:4px 6px;text-transform:uppercase;text-align:center" maxlength="3" value="${esc(absLook(t.name).abbr)}" data-act="abs-abbr" data-i="${i}" aria-label="Abreviatura de ${esc(t.name)}"><input type="color" value="${absLook(t.name).color}" data-act="abs-color" data-i="${i}" aria-label="Color de ${esc(t.name)}" style="width:32px;height:32px;border:0;background:none;padding:0"><label class="switch small"><input type="checkbox" data-act="abs-sub" data-i="${i}" ${t.subtract ? 'checked' : ''}> Resta</label>${DEFAULT_ABS.some((d) => d.name === t.name) ? '' : `<button class="btn ghost icon" data-act="abs-type-del" data-i="${i}" aria-label="Quitar tipo">${ICON.del}</button>`}</span></div>`).join('')}</div>
          <div class="row"><input class="input" id="newabs" placeholder="Nuevo tipo (p. ej. Formación)" style="max-width:260px"><button class="btn sm" data-act="abs-type-add">Añadir</button></div>
        </div>
      </div>
      ${driveCard()}
      <div class="grid2">
        <div class="card pad"><h2>Archivo</h2>
          <span class="small muted">Cada cambio se guarda al instante en este navegador, también el cronómetro en marcha y lo que estés escribiendo, así que nada se pierde si cierras la app. Además puedes guardarlo todo (registros, ausencias, proyectos y ajustes) en el archivo .json que elijas. Úsalo como copia de seguridad o para pasar los datos a otro equipo.</span>
          <div class="note">Archivo actual: <strong data-filebadge></strong>${hasFS ? '' : '<br>Este navegador no permite escribir directamente en un archivo: «Guardar» descarga una copia.'}</div>
          <div class="row"><button class="btn" data-act="file-new">Nuevo</button><button class="btn" data-act="file-open">Abrir…</button><button class="btn primary" data-act="file-save">Guardar</button><button class="btn" data-act="file-saveas">Guardar como…</button><button class="btn" data-act="file-merge">Combinar…</button></div>
          <span class="xs muted"><strong>Abrir</strong> sustituye los datos actuales por los del archivo. <strong>Combinar</strong> añade los de otro archivo (por ejemplo, el del móvil) a los actuales, sin borrar nada y saltando los repetidos.</span>
          ${hasFS ? `<label class="switch small"><input type="checkbox" data-act="autosave" ${s.autosave ? 'checked' : ''}> Guardar automáticamente en el archivo al hacer cambios</label>` : ''}
        </div>
        <div class="card pad"><h2>Importar y exportar</h2>
          <span class="small muted">Importa tu Excel de control de horas (una hoja por año, columnas Fecha, Hora inicio, Hora fin, Horas, Proyecto, Tipo de tarea, Notas). Los días que ya existan se sustituyen.</span>
          <div class="row"><button class="btn primary" data-act="import-xlsx">Importar Excel…</button><button class="btn" data-act="csv-all">Exportar todo a Excel (CSV)</button></div>
          <span class="xs muted">${S.entries.length.toLocaleString('es-ES')} registros · ${S.absences.length} ausencias · ${projectNames().length} proyectos</span>
        </div>
      </div>
      ${tasksCard()}
      <div class="row between">
        <button class="btn" data-act="reset">Restablecer (8 h · 22 días)</button>
        <button class="btn danger" data-act="wipe">Borrar todos los datos del navegador</button>
      </div>
      <p class="xs muted">Jornada · versión ${APP_VERSION}</p>`;
  }

  // ───────────────────────── Enrutado y eventos ─────────────────────────
  function route() {
    if (TLD) return; // no redibujar mientras se arrastra la barra del día
    const { path, p } = qs();
    const views = { hoy: viewHoy, semana: viewSemana, proyectos: viewProyectos, ausencias: viewAusencias, analisis: viewAnalisis, ajustes: viewAjustes };
    const v = views[path] || viewHoy;
    const active = views[path] ? path : 'hoy';
    const scrollY = window.scrollY;
    const focusId = document.activeElement && document.activeElement.id;
    $('#app').innerHTML = frame(active, v(p));
    document.title = (NAV.find((n) => n[0] === active) || NAV[0])[1] + ' · Jornada';
    updateFileBadge(); updateDriveBadge(); markTruncated();
    if (route.keepScroll) { window.scrollTo(0, scrollY); route.keepScroll = false; if (focusId && document.getElementById(focusId)) document.getElementById(focusId).focus(); }
  }
  // Texto recortado con «…»: el título muestra el texto completo; un toque lo despliega
  const TRUNC = '.tbl td, .tbl th, .ell, .entry .sub, .entry .p span, .grid>.card>span.small, .chip';
  // Etiquetas de ausencia en la tira de días: reducir la letra si no caben (texto ampliado del sistema)
  function fitPills() {
    document.querySelectorAll('.wd .pill').forEach((p) => {
      p.style.fontSize = ''; p.textContent = p.dataset.full || p.textContent; p.dataset.full = p.textContent;
      const box = p.parentElement.clientWidth;
      let fs = parseFloat(getComputedStyle(p).fontSize);
      while (p.scrollWidth > box && fs > 6) { fs -= 0.5; p.style.fontSize = fs + 'px'; }
      if (p.scrollWidth > box) p.textContent = p.dataset.full.slice(0, 2);
    });
  }
  function markTruncated() {
    requestAnimationFrame(fitPills);
    requestAnimationFrame(fitTlLabels);
    requestAnimationFrame(() => document.querySelectorAll(TRUNC).forEach((el) => {
      if (el.scrollWidth > el.clientWidth + 1) { if (!el.title) el.title = el.textContent.trim(); el.classList.add('trunc'); }
      else el.classList.remove('trunc');
    }));
  }
  function rerender() { route.keepScroll = true; route(); }

  function onClick(ev) {
    const tr = ev.target.closest('.entry .sub.trunc, .ell.trunc, .entry .sub.open, .ell.open');
    if (tr && !ev.target.closest('[data-go],a,button')) { tr.classList.toggle('open'); return; }
    const g = ev.target.closest('[data-go]');
    if (g) { ev.preventDefault(); go(g.getAttribute('data-go')); return; }
    const b = ev.target.closest('[data-act]');
    if (!b || b.tagName === 'INPUT' || b.tagName === 'SELECT' || b.tagName === 'TEXTAREA') return;
    const act = b.getAttribute('data-act');
    const id = b.getAttribute('data-id');
    if (DC.enabled && !tokenOk() && clientId() && driveOrigin() && !/^drive-/.test(act) && Date.now() - lastAutoAuth > 300000) {
      lastAutoAuth = Date.now(); requestToken(false).then(() => { updateDriveBadge(); syncNow(); }).catch(() => {});
    }
    const date = qs().p.get('d') || todayISO();
    const A = {
      'drive-connect': driveConnect, 'drive-sync'() { syncNow({ toast: true }); }, 'drive-off': driveDisconnect, 'drive-folder': drivePickFolder, 'drive-backups': driveBackupsDialog,
      'file-new': fileNew, 'file-open': fileOpen, 'file-merge': fileMerge, 'file-save': fileSave, 'file-saveas': fileSaveAs,
      add() {
        const s = roundH(toH(form.start)), e = roundH(toH(form.end));
        if (!form.project.trim()) { toast('Elige o escribe un proyecto'); $('#f-p').focus(); return; }
        if (!(e > s)) { toast('La hora de fin debe ser posterior a la de inicio'); $('#f-e').focus(); return; }
        const keep = { project: form.project.trim(), task: form.task.trim() };
        saveEntry({ date, start: round2(s), end: round2(e), project: keep.project, task: keep.task, notes: form.notes.trim() }, null, (r) => {
          form = null; clearDraft(); resetForm(date, keep); rerender(); toast('Añadido ' + fh(r.end - r.start));
        });
      },
      start() { startTimer(form.project.trim(), form.task.trim(), form.notes.trim()); },
      quick() {
        const c = recentCombos(6)[+b.getAttribute('data-i')];
        if (!c) return;
        if (date === todayISO() && !S.running) { startTimer(c.project, c.task, ''); toast('En marcha: ' + c.project); }
        else if (date === todayISO() && S.running && !timerStale()) {
          if (S.running.project === c.project && S.running.task === c.task) return;
          const end = stopTimer(undefined, { quiet: true });
          if (end == null) return;
          startTimer(c.project, c.task, '', end); toast('Cambio de tarea a las ' + hm(end) + ': ' + c.project);
        }
        else { form.project = c.project; form.task = c.task; rerender(); }
      },
      stop: stopTimer,
      'cancel-run'() { if (confirm('¿Descartar el cronómetro sin guardar?')) { S.running = null; persist(); rerender(); } },
      edit() { entryDialog(S.entries.find((e) => e.id === id)); },
      dup() { const e = S.entries.find((x) => x.id === id); form.project = e.project; form.task = e.task; form.notes = e.notes || ''; rerender(); $('#f-s').focus(); },
      del() {
        const e = S.entries.find((x) => x.id === id);
        S.entries = S.entries.filter((x) => x.id !== id); persist(); form = null; rerender();
        toastUndo('Entrada borrada', () => { S.entries.push(e); persist(); form = null; rerender(); });
      },
      'del-abs'() {
        const a = S.absences.find((x) => x.id === id);
        S.absences = S.absences.filter((x) => x.id !== id); persist(); rerender();
        toastUndo('Ausencia quitada', () => { S.absences.push(a); persist(); rerender(); });
      },
      absence() { absenceDialog(date); },
      'edit-adj'() { const j = S.adjustments.find((x) => x.id === id); if (j) adjustDialog(j.date, j); },
      'adjust'() { adjustDialog(b.getAttribute('data-d') || todayISO()); },
      'edit-abs'() { const a = S.absences.find((x) => x.id === id); if (a) absenceDialog(a.date, a); },
      'absence-y'() { const y = b.getAttribute('data-y'); absenceDialog(String(y) === String(new Date().getFullYear()) ? todayISO() : y + '-01-01'); },
      'copy-day'() {
        const from = b.getAttribute('data-from');
        for (const e of day(from).entries) S.entries.push(Object.assign({}, e, { id: uid(), date }));
        persist(); form = null; rerender(); toast('Tareas copiadas. Ajusta las horas si hace falta.');
      },
      'csv-week'() { exportCSV(b.getAttribute('data-from'), b.getAttribute('data-to'), 'Horas_semana_' + b.getAttribute('data-from') + '.csv'); },
      'xlsx-analisis'() { downloadBlob(b.getAttribute('data-n'), xlsxBlob(analisisRows(), 'Horas')); },
      'flt-save'() { saveSearchDialog(); },
      'flt-del'() {
        const sv = (S.searches || []).find((x) => x.id === id); if (!sv) return;
        S.searches = S.searches.filter((x) => x.id !== id); persist(); rerender();
        toastUndo('Búsqueda borrada', () => { S.searches.push(sv); persist(); rerender(); });
      },
      'csv-range'() { exportCSV(b.getAttribute('data-from'), b.getAttribute('data-to'), b.getAttribute('data-n')); },
      'csv-year'() { const y = b.getAttribute('data-y'); exportCSV(y + '-01-01', y + '-12-31', 'Horas_' + y + '.csv'); },
      'csv-all'() { const ds = [...index().byDate.keys()].sort(); if (!ds.length) return toast('No hay datos'); exportCSV(ds[0], ds[ds.length - 1], 'Horas_todo.csv'); },
      'csv-project'() {
        const n = b.getAttribute('data-n');
        const rows = [['Fecha', 'Hora inicio', 'Hora fin', 'Horas', 'Proyecto', 'Tipo de tarea', 'Notas']].concat(S.entries.filter((e) => e.project === n).sort((a, c) => (a.date + hm2(a.start) < c.date + hm2(c.start) ? -1 : 1)).map((e) => [e.date, hm(e.start), hm(e.end), String(round2(entryHours(e))).replace('.', ','), e.project, e.task || '', e.notes || '']));
        download(n.replace(/[^\w\- ]+/g, '') + '.csv', '﻿' + rows.map((r) => r.map((c) => (/[;"\n]/.test(c) ? '"' + String(c).replace(/"/g, '""') + '"' : c)).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
      },
      'new-project'() {
        const n = prompt('Nombre del proyecto (con código, p. ej. «26-050 Casa Puçol»):');
        if (n && n.trim()) { S.projects[n.trim()] = S.projects[n.trim()] || {}; persist(); go('#/proyectos?n=' + encodeURIComponent(n.trim())); }
      },
      'rename-project'() {
        const old = b.getAttribute('data-n');
        const n = prompt('Nuevo nombre para «' + old + '» (se cambia en todos los registros):', old);
        if (!n || !n.trim() || n.trim() === old) return;
        const nn = n.trim();
        for (const e of S.entries) if (e.project === old) e.project = nn;
        if (S.running && S.running.project === old) S.running.project = nn;
        S.projects[nn] = Object.assign({}, S.projects[old] || {}, S.projects[nn] || {}); delete S.projects[old];
        persist(); go('#/proyectos?n=' + encodeURIComponent(nn));
      },
      'arch-project'() { const n = b.getAttribute('data-n'); S.projects[n] = Object.assign({}, S.projects[n] || {}); S.projects[n].archived = !S.projects[n].archived; persist(); rerender(); toast(S.projects[n].archived ? 'Archivado: ya no aparece al imputar' : 'Reactivado'); },
      jor() {
        const d = +b.getAttribute('data-d');
        const from = $('#jfrom').value || '2000-01-01';
        const nv = Math.min(12, Math.max(1, curJornada() + d));
        let list = S.settings.jornada.filter((x) => x.from !== from);
        if (from === '2000-01-01') list = [];
        list.push({ from, h: nv });
        S.settings.jornada = list; persist(); rerender();
      },
      'jor-clear'() { S.settings.jornada = [{ from: '2000-01-01', h: curJornada() }]; persist(); rerender(); },
      vac() { S.settings.vacDays = Math.min(60, Math.max(0, S.settings.vacDays + +b.getAttribute('data-d'))); persist(); rerender(); },
      'vac-y'() { const y = b.getAttribute('data-y'); S.settings.vacByYear[y] = Math.min(60, Math.max(0, vacTotal(+y) + +b.getAttribute('data-d'))); persist(); rerender(); },
      'vac-y-reset'() { delete S.settings.vacByYear[b.getAttribute('data-y')]; persist(); rerender(); },
      'abs-type-add'() { const v = $('#newabs').value.trim(); if (!v || S.settings.absTypes.some((t) => t.name.toLowerCase() === v.toLowerCase())) return; S.settings.absTypes.push({ name: v, subtract: false }); persist(); rerender(); },
      'abs-type-del'() { S.settings.absTypes.splice(+b.getAttribute('data-i'), 1); persist(); rerender(); },
      'import-xlsx': importExcelFlow,
      'task-add'() { const v = $('#newtask').value.trim(); if (!v) return; S.settings.tasksArchived = (S.settings.tasksArchived || []).filter((t) => t !== v); if (!S.settings.tasks.includes(v)) S.settings.tasks.push(v); persist(); rerender(); toast('Añadido «' + v + '»'); },
      'task-rename'() { const t = b.getAttribute('data-t'); const n = prompt('Nuevo nombre para «' + t + '» (se cambia en todos los registros):', t); if (n != null) renameTask(t, n); },
      'task-del'() { deleteTask(b.getAttribute('data-t')); },
      'task-restore'() { const t = b.getAttribute('data-t'); S.settings.tasksArchived = S.settings.tasksArchived.filter((x) => x !== t); if (!S.settings.tasks.includes(t)) S.settings.tasks.push(t); persist(); rerender(); },
      reset() { if (!confirm('¿Volver a jornada de 8 h, 22 días de vacaciones y horario 9–14 / 15:30–18:30?')) return; const d = defaults().settings; Object.assign(S.settings, { jornada: d.jornada, vacDays: 22, vacByYear: {}, horario: d.horario }); persist(); rerender(); toast('Ajustes restablecidos'); },
      wipe() {
        if (!confirm('Se borrarán TODOS los registros, ausencias y ajustes guardados en este navegador. Tu archivo .json, si lo tienes, no se toca. ¿Continuar?')) return;
        if (DC.enabled) { DC.enabled = false; saveDC(); }
        S = defaults(); fileHandle = null; fileName = null; kvSet('file', null); persist({ clean: true }); dirty = false; go('#/hoy');
      }
    };
    if (A[act]) { ev.preventDefault(); A[act](); }
  }
  function toastUndo(msg, undo) {
    toast(msg);
    const t = $('.toast');
    const u = document.createElement('button');
    u.textContent = 'Deshacer'; u.className = 'btn sm'; u.style.marginLeft = '12px'; u.style.minHeight = '32px';
    u.onclick = () => { undo(); t.hidden = true; };
    t.appendChild(u);
  }
  function onInput(ev) {
    const el = ev.target;
    const f = el.getAttribute('data-f');
    if (f && form) {
      form[f] = el.value; saveDraft();
      if (f === 'start' || f === 'end') { const s = toH(form.start), e = toH(form.end); const d = $('#fdur'); if (d) d.textContent = e > s ? fh(e - s) : ''; }
      return;
    }
    const dck = el.getAttribute('data-dc');
    if (dck) { DC[dck] = el.value.trim(); saveDC(); if (dck === 'clientId') tokenClient = null; return; }
    const act = el.getAttribute('data-act');
    if (act === 'flt-add') { const dl = document.getElementById(el.getAttribute('list')); if (dl && [...dl.options].some((o) => o.value === el.value)) el.dispatchEvent(new Event('change', { bubbles: true })); return; }
    if (act === 'flt-q') { clearTimeout(onInput.t); onInput.t = setTimeout(() => { const { p } = qs(); history.replaceState(null, '', fltLink(p, { q: el.value.trim() ? el.value : null })); rerender(); const s = $('#fl-q'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 300); return; }
    if (act === 'proj-search') { clearTimeout(onInput.t); onInput.t = setTimeout(() => { const { p } = qs(); p.set('q', el.value); history.replaceState(null, '', '#/proyectos?' + p.toString()); rerender(); const s = $('[data-act="proj-search"]'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 250); }
  }
  function onChange(ev) {
    const el = ev.target;
    const act = el.getAttribute('data-act');
    if (el.type === 'time' && el.value) { const v = hm2(roundH(toH(el.value))); if (v !== el.value) { el.value = v; if (el.getAttribute('data-f') && form) { form[el.getAttribute('data-f')] = v; const fs2 = toH(form.start), fe2 = toH(form.end); const dd = $('#fdur'); if (dd) dd.textContent = fe2 > fs2 ? fh(fe2 - fs2) : ''; } } }
    const h = el.getAttribute('data-h');
    if (h) { S.settings.horario[h] = el.value; persist(); form = null; return; }
    if (el.getAttribute('data-f') === 'project' && form) {
      // al elegir proyecto, propone la última tarea usada en él
      const last = S.entries.filter((e) => e.project === el.value).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
      if (last && last.task) { form.task = last.task; const t = $('#f-t'); if (t) t.value = last.task; }
    }
    if (!act) return;
    const { p } = qs();
    if (act === 'pick-date' && el.value) go('#/hoy?d=' + el.value);
    else if (act === 'flt-add' && el.value.trim()) { const k = el.getAttribute('data-k'); const v = el.value.trim(); const known = k === 'pr' ? S.entries.some((e) => e.project === v) : S.entries.some((e) => e.task === v); if (!known) { toast('No hay registros con «' + v + '»'); return; } go(fltLink(p, { [k]: [...new Set([...p.getAll(k), v])] })); }
    else if ((act === 'flt-de' || act === 'flt-a') && el.value) go(fltLink(p, { [act === 'flt-de' ? 'de' : 'a']: el.value }));
    else if (act === 'proj-year') { p.set('y', el.value); go('#/proyectos?' + p.toString()); }
    else if (act === 'proj-arch') { if (el.checked) p.set('a', '1'); else p.delete('a'); go('#/proyectos?' + p.toString()); }
    else if (act === 'proj-color') { const n = el.getAttribute('data-n'); S.projects[n] = Object.assign({}, S.projects[n] || {}, { color: el.value }); persist(); rerender(); }
    else if (act === 'abs-year') go('#/ausencias?y=' + el.value);
    else if (act === 'abs-abbr') { const v = el.value.trim().toUpperCase().slice(0, 3); if (v) { S.settings.absTypes[+el.getAttribute('data-i')].abbr = v; persist(); rerender(); } }
    else if (act === 'abs-color') { S.settings.absTypes[+el.getAttribute('data-i')].color = el.value; persist(); rerender(); }
    else if (act === 'abs-sub') { S.settings.absTypes[+el.getAttribute('data-i')].subtract = el.checked; persist(); rerender(); }
    else if (act === 'timer-max') { S.settings.timerMax = +el.value; persist(); }
    else if (act === 'autosave') { S.settings.autosave = el.checked; persist(); }
  }
  function onKey(ev) {
    if (ev.key === 'Enter' && ev.target.closest('tr[data-go]')) { go(ev.target.closest('tr[data-go]').getAttribute('data-go')); return; }
    if (ev.key === 'Enter' && ev.target.getAttribute && ev.target.getAttribute('data-f')) { ev.preventDefault(); const b = $('#addbtn'); if (b) b.click(); }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') { ev.preventDefault(); fileSave(); }
  }

  // ───────────────────────── Sincronización: marcas de cambio ─────────────────────────
  /* Cada registro lleva «mt» (última modificación). Los borrados quedan como marcas en S.deleted.
     Las marcas se ponen solas en persist() comparando con el estado anterior. */
  let SIG = null;
  const sigOf = (o) => { const c = Object.assign({}, o); delete c.mt; return JSON.stringify(c); };
  function stamp(baselineOnly) {
    const now = Date.now();
    if (!S.deleted || typeof S.deleted !== 'object') S.deleted = {};
    if (!S.meta || typeof S.meta !== 'object') S.meta = {};
    const cur = new Map();
    const touch = (k, sg, setMt) => { cur.set(k, sg); if (!baselineOnly && SIG && SIG.get(k) !== sg) setMt(now); };
    for (const e of S.entries) touch('e:' + e.id, sigOf(e), (t) => { e.mt = t; });
    for (const a of S.absences) touch('a:' + a.id, sigOf(a), (t) => { a.mt = t; });
    for (const j of S.adjustments || []) touch('j:' + j.id, sigOf(j), (t) => { j.mt = t; });
    for (const q of S.searches || []) touch('q:' + q.id, sigOf(q), (t) => { q.mt = t; });
    for (const [n, m] of Object.entries(S.projects)) touch('p:' + n, sigOf(m || {}), (t) => { S.projects[n] = Object.assign({}, m, { mt: t }); });
    touch('s', JSON.stringify(S.settings), (t) => { S.meta.settingsMt = t; });
    touch('r', JSON.stringify(S.running), (t) => { S.meta.runningMt = t; });
    if (!baselineOnly && SIG) for (const k of SIG.keys()) if (!cur.has(k) && /^[eapjq]:/.test(k)) S.deleted[k] = now;
    // los registros recuperados («deshacer») anulan su marca de borrado
    for (const k of cur.keys()) if (S.deleted[k] && SIG && !SIG.has(k)) delete S.deleted[k];
    SIG = cur;
  }
  const resetBaseline = () => { SIG = null; stamp(true); };

  function mergeStates(L, R) {
    const out = Object.assign({}, L);
    const del = Object.assign({}, L.deleted || {});
    for (const [k, t] of Object.entries(R.deleted || {})) if (!del[k] || t > del[k]) del[k] = t;
    const pick = (a, b, pref) => {
      const m = new Map();
      for (const x of a) m.set(x.id, x);
      for (const x of b) { const y = m.get(x.id); if (!y || (x.mt || 0) > (y.mt || 0)) m.set(x.id, x); }
      return [...m.values()].filter((x) => !(del[pref + x.id] && del[pref + x.id] >= (x.mt || 0)));
    };
    out.entries = pick(L.entries || [], R.entries || [], 'e:');
    out.absences = pick(L.absences || [], R.absences || [], 'a:');
    out.adjustments = pick(L.adjustments || [], R.adjustments || [], 'j:');
    out.searches = pick(L.searches || [], R.searches || [], 'q:');
    const pr = Object.assign({}, L.projects || {});
    for (const [n, m] of Object.entries(R.projects || {})) if (!pr[n] || ((m && m.mt) || 0) > ((pr[n] && pr[n].mt) || 0)) pr[n] = m;
    for (const n of Object.keys(pr)) if (del['p:' + n] && del['p:' + n] >= ((pr[n] && pr[n].mt) || 0)) delete pr[n];
    out.projects = pr;
    const lm = L.meta || {}, rm = R.meta || {};
    out.meta = Object.assign({}, lm);
    if ((rm.settingsMt || 0) > (lm.settingsMt || 0)) { out.settings = R.settings; out.meta.settingsMt = rm.settingsMt; }
    if ((rm.runningMt || 0) > (lm.runningMt || 0)) { out.running = R.running || null; out.meta.runningMt = rm.runningMt; }
    const old = Date.now() - 180 * 864e5;
    for (const k of Object.keys(del)) if (del[k] < old) delete del[k];
    out.deleted = del;
    return out;
  }
  const stateSig = (st) => JSON.stringify([
    (st.entries || []).map((e) => e.id + (e.mt || 0)).sort(), (st.absences || []).map((a) => a.id + (a.mt || 0)).sort(), (st.adjustments || []).map((j) => j.id + (j.mt || 0)).sort(), (st.searches || []).map((q) => q.id + (q.mt || 0)).sort(),
    Object.keys(st.deleted || {}).length, (st.meta || {}).settingsMt || 0, (st.meta || {}).runningMt || 0,
    Object.entries(st.projects || {}).map(([n, m]) => n + ((m && m.mt) || 0)).sort()
  ]);

  // ───────────────────────── Google Drive ─────────────────────────
  const DEFAULT_CLIENT_ID = '627731209763-ls7cm2pcm66v2e5glla1ljj8lja0vfvo.apps.googleusercontent.com'; // se rellena con el ID de cliente de Google (no es secreto)
  const DRIVE_KEY = 'jornada.drive.v1', TOKEN_KEY = 'jornada.drive.token';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3';
  const FOLDER_MIME = 'application/vnd.google-apps.folder';
  const DATA_NAME = 'jornada-datos.json';
  let DC = (() => { try { return JSON.parse(localStorage.getItem(DRIVE_KEY) || '{}'); } catch (e) { return {}; } })();
  const saveDC = () => { try { localStorage.setItem(DRIVE_KEY, JSON.stringify(DC)); } catch (e) { /* nada */ } };
  const clientId = () => (DC.clientId || DEFAULT_CLIENT_ID || '').trim();
  let TOK = (() => { try { return JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null'); } catch (e) { return null; } })();
  const tokenOk = () => !!(TOK && TOK.t && TOK.exp > Date.now());
  const driveOrigin = () => location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  let DS = { state: 'idle', msg: '' }, syncing = false, syncAgain = false, syncTimer = null, lastAutoAuth = 0;

  function loadScript(src) {
    return new Promise((res, rej) => {
      if (document.querySelector('script[src="' + src + '"]')) { const w = () => res(); return setTimeout(w, 50); }
      const s = document.createElement('script'); s.src = src; s.async = true; s.onload = () => res(); s.onerror = () => rej(new Error('No se pudo cargar ' + src));
      document.head.appendChild(s);
    });
  }
  let tokenClient = null, tokenWaiters = [];
  async function ensureTokenClient() {
    if (tokenClient) return tokenClient;
    await loadScript('https://accounts.google.com/gsi/client');
    for (let i = 0; i < 40 && !(window.google && google.accounts && google.accounts.oauth2); i++) await new Promise((r) => setTimeout(r, 100));
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: clientId(), scope: SCOPE,
      callback: (resp) => {
        const ws = tokenWaiters; tokenWaiters = [];
        if (resp && resp.access_token) {
          TOK = { t: resp.access_token, exp: Date.now() + ((+resp.expires_in || 3600) - 120) * 1000 };
          try { localStorage.setItem(TOKEN_KEY, JSON.stringify(TOK)); } catch (e) { /* nada */ }
          ws.forEach((w) => w.res());
        } else ws.forEach((w) => w.rej(new Error((resp && resp.error) || 'Sin permiso')));
      },
      error_callback: (err) => { const ws = tokenWaiters; tokenWaiters = []; ws.forEach((w) => w.rej(new Error(err && err.type === 'popup_failed_to_open' ? 'El navegador bloqueó la ventana de Google' : (err && err.message) || 'Conexión cancelada'))); }
    });
    return tokenClient;
  }
  async function requestToken(interactive) {
    const tc = await ensureTokenClient();
    return new Promise((res, rej) => {
      tokenWaiters.push({ res, rej });
      tc.requestAccessToken({ prompt: interactive && !DC.connectedOnce ? 'consent' : '', hint: DC.email || undefined });
    });
  }
  async function gfetch(url, opts) {
    if (!tokenOk()) throw new Error('auth');
    const o = Object.assign({}, opts || {});
    o.headers = Object.assign({ Authorization: 'Bearer ' + TOK.t }, o.headers || {});
    const r = await fetch(url, o);
    if (r.status === 401) { TOK = null; localStorage.removeItem(TOKEN_KEY); throw new Error('auth'); }
    if (!r.ok) { let m = r.status + ''; try { const j = await r.json(); m = (j.error && j.error.message) || m; } catch (e) { /* nada */ } if (/has not been used|is disabled|accessNotConfigured/i.test(m)) m = 'falta activar «Google Drive API» en tu proyecto de Google Cloud (APIs y servicios › Biblioteca)'; throw new Error('Drive: ' + m); }
    return r;
  }
  const q = (s) => encodeURIComponent(s);
  async function gList(query, fields) {
    const r = await gfetch(API + '/files?spaces=drive&pageSize=200&q=' + q(query + ' and trashed=false') + '&fields=' + q('files(' + (fields || 'id,name,parents,modifiedTime,version,appProperties,size') + ')') + '&orderBy=modifiedTime desc');
    return (await r.json()).files || [];
  }
  async function gMeta(id) { return (await gfetch(API + '/files/' + id + '?fields=id,name,parents,version,modifiedTime,trashed')).json(); }
  async function gCreate(name, parent, content, props, mime) {
    const meta = { name, parents: parent ? [parent] : undefined, appProperties: props || undefined, mimeType: mime || 'application/json' };
    if (mime === FOLDER_MIME) return (await gfetch(API + '/files?fields=id,name', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta) })).json();
    const b = 'jornada' + Math.random().toString(36).slice(2);
    const body = '--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + b + '\r\nContent-Type: application/json\r\n\r\n' + content + '\r\n--' + b + '--';
    return (await gfetch(UP + '/files?uploadType=multipart&fields=id,name,version,parents', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body })).json();
  }
  async function gUpdate(id, content) { return (await gfetch(UP + '/files/' + id + '?uploadType=media&fields=id,version', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: content })).json(); }
  async function gDownload(id) { return (await gfetch(API + '/files/' + id + '?alt=media')).json(); }
  async function gMove(id, from, to) { return (await gfetch(API + '/files/' + id + '?addParents=' + to + (from ? '&removeParents=' + from : '') + '&fields=id,parents', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json(); }
  async function gDelete(id) { await gfetch(API + '/files/' + id, { method: 'DELETE' }); }

  async function ensureFolder() {
    if (DC.folderId) { try { const m = await gMeta(DC.folderId); if (!m.trashed) return DC.folderId; } catch (e) { if (e.message === 'auth') throw e; } DC.folderId = null; }
    const data = await gList("appProperties has { key='jornada' and value='data' }");
    if (data.length && data[0].parents) { DC.folderId = data[0].parents[0]; DC.fileId = data[0].id; }
    else {
      const f = await gList("appProperties has { key='jornada' and value='root' } and mimeType='" + FOLDER_MIME + "'");
      DC.folderId = f.length ? f[0].id : (await gCreate('Jornada', null, null, { jornada: 'root' }, FOLDER_MIME)).id;
    }
    if (!DC.folderName) { try { DC.folderName = (await gMeta(DC.folderId)).name; } catch (e) { DC.folderName = 'Jornada'; } }
    saveDC();
    return DC.folderId;
  }
  async function findDataFile() {
    if (DC.fileId) { try { const m = await gMeta(DC.fileId); if (!m.trashed) return m; } catch (e) { if (e.message === 'auth') throw e; } }
    const f = await gList("appProperties has { key='jornada' and value='data' }");
    return f.length ? f[0] : null;
  }
  async function backupFolder() {
    const f = await gList("appProperties has { key='jornada' and value='backups' } and '" + DC.folderId + "' in parents");
    if (f.length) return f[0].id;
    const any = await gList("appProperties has { key='jornada' and value='backups' }");
    if (any.length) { await gMove(any[0].id, any[0].parents && any[0].parents[0], DC.folderId); return any[0].id; }
    return (await gCreate('Copias', DC.folderId, null, { jornada: 'backups' }, FOLDER_MIME)).id;
  }
  async function listBackups() {
    const f = await gList("appProperties has { key='jornada' and value='backup' }", 'id,name,appProperties,size,modifiedTime');
    return f.map((x) => ({ id: x.id, day: (x.appProperties && x.appProperties.day) || x.name.replace(/\D/g, '').replace(/^(\d{4})(\d{2})(\d{2}).*/, '$1-$2-$3'), size: +x.size || 0 })).sort((a, b) => (a.day < b.day ? 1 : -1));
  }
  async function maybeBackup(content) {
    const today = todayISO();
    if (DC.lastBackup === today) return;
    const bf = await backupFolder();
    await gCreate('jornada-' + today + '.json', bf, content, { jornada: 'backup', day: today });
    DC.lastBackup = today; saveDC();
    // conservar las de los últimos 30 días y la primera de cada mes
    const all = await listBackups();
    const firstOfMonth = new Map();
    for (const b of all) { const m = b.day.slice(0, 7); if (!firstOfMonth.has(m) || b.day < firstOfMonth.get(m).day) firstOfMonth.set(m, b); }
    const limit = addDays(today, -30);
    const seen = new Set();
    for (const b of all) {
      const keep = b.day >= limit || firstOfMonth.get(b.day.slice(0, 7)) === b;
      if (!keep || seen.has(b.day)) { try { await gDelete(b.id); } catch (e) { /* se reintentará otro día */ } }
      seen.add(b.day);
    }
  }
  function applyMerged(merged) {
    const before = stateSig(S);
    S = normalize(merged);
    S.deleted = merged.deleted || {}; S.meta = merged.meta || {};
    resetBaseline();
    IDX = null;
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* nada */ }
    if (stateSig(S) !== before) { form = null; rerender(); }
  }
  async function syncNow(opts) {
    if (!DC.enabled || !clientId()) return;
    if (!tokenOk()) { setDS('off', 'Pulsa «Conectar» para sincronizar'); return; }
    if (syncing) { syncAgain = true; return; }
    syncing = true; setDS('busy', 'Sincronizando…');
    try {
      await ensureFolder();
      let file = await findDataFile();
      let content = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (!file) { content = snapshot(); file = await gCreate(DATA_NAME, DC.folderId, content, { jornada: 'data' }); break; }
        const v1 = (await gMeta(file.id)).version;
        const remote = await gDownload(file.id);
        const merged = mergeStates(S, Object.assign({ deleted: {}, meta: {} }, remote));
        applyMerged(merged);
        content = snapshot();
        if (stateSig(remote) === stateSig(S)) break; // Drive ya está al día
        const v2 = (await gMeta(file.id)).version;
        if (v2 !== v1) continue; // otro dispositivo guardó a la vez: fusionar de nuevo
        await gUpdate(file.id, content);
        break;
      }
      DC.fileId = file.id; DC.lastSync = Date.now(); DC.pending = false; saveDC();
      setDS('ok', 'Sincronizado ' + hm(new Date().getHours() + new Date().getMinutes() / 60));
      try { await maybeBackup(content || snapshot()); } catch (e) { console.warn('copia', e); }
      if (opts && opts.toast) toast('Sincronizado con Google Drive');
    } catch (e) {
      DC.pending = true; saveDC();
      if (e.message === 'auth') setDS('off', 'Sesión de Google caducada: pulsa «Conectar»');
      else if (!navigator.onLine) setDS('offline', 'Sin conexión: se sincronizará al volver');
      else setDS('error', e.message);
      if (opts && opts.toast) toast(DS.msg);
    } finally {
      syncing = false;
      if (syncAgain) { syncAgain = false; setTimeout(() => syncNow(), 800); }
    }
  }
  function scheduleSync() { if (!DC.enabled) return; DC.pending = true; clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(), 2500); }
  function setDS(state, msg) { DS = { state, msg }; updateDriveBadge(); }
  function driveLine() {
    if (!DC.enabled) return '';
    const cls = DS.state === 'error' || DS.state === 'off' ? 'neg' : DS.state === 'ok' ? 'pos' : 'muted';
    return `<span class="${cls}">Drive: ${esc(DS.msg || (tokenOk() ? 'conectado' : 'sin conectar'))}</span>`;
  }
  function updateDriveBadge() {
    document.querySelectorAll('[data-drivebadge]').forEach((el) => { el.innerHTML = driveLine(); });
    document.querySelectorAll('[data-driveconnect]').forEach((el) => { el.hidden = !(DC.enabled && !tokenOk()); });
  }
  async function driveConnect() {
    if (!driveOrigin()) { toast('Abre la app desde https://joluselo.github.io/Jornada/ para usar Google Drive'); return; }
    if (!clientId()) { toast('Primero pega el ID de cliente de Google en Ajustes'); go('#/ajustes'); return; }
    try {
      setDS('busy', 'Conectando con Google…');
      await requestToken(true);
      DC.enabled = true; DC.connectedOnce = true; saveDC();
      try { const r = await gfetch(API + '/about?fields=user(emailAddress)'); DC.email = (await r.json()).user.emailAddress; saveDC(); } catch (e) { /* opcional */ }
      await syncNow({ toast: true });
      rerender();
    } catch (e) { setDS('off', e.message); toast('No se pudo conectar: ' + e.message); }
  }
  function driveDisconnect() {
    try { if (TOK && window.google && google.accounts) google.accounts.oauth2.revoke(TOK.t, () => {}); } catch (e) { /* nada */ }
    TOK = null; localStorage.removeItem(TOKEN_KEY);
    DC.enabled = false; saveDC(); setDS('idle', ''); rerender(); toast('Google Drive desconectado en este dispositivo');
  }
  async function drivePickFolder() {
    if (!DC.apiKey || !DC.appId) { toast('Para elegir carpeta, añade la clave de API y el número de proyecto'); return; }
    if (!tokenOk()) { await driveConnect(); if (!tokenOk()) return; }
    try {
      await loadScript('https://apis.google.com/js/api.js');
      await new Promise((r) => gapi.load('picker', r));
      const view = new google.picker.DocsView(google.picker.ViewId.FOLDERS).setSelectFolderEnabled(true).setIncludeFolders(true).setMimeTypes(FOLDER_MIME);
      const picker = new google.picker.PickerBuilder().setLocale('es').setTitle('Elige la carpeta para Jornada').addView(view)
        .setOAuthToken(TOK.t).setDeveloperKey(DC.apiKey).setAppId(DC.appId)
        .setCallback(async (d) => {
          if (d.action !== google.picker.Action.PICKED) return;
          const f = d.docs[0];
          try {
            setDS('busy', 'Moviendo a ' + f.name + '…');
            const old = DC.folderId;
            const file = await findDataFile();
            if (file) await gMove(file.id, file.parents && file.parents[0], f.id);
            const bf = await gList("appProperties has { key='jornada' and value='backups' }");
            for (const b of bf) await gMove(b.id, b.parents && b.parents[0], f.id);
            DC.folderId = f.id; DC.folderName = f.name; saveDC();
            setDS('ok', 'Carpeta: ' + f.name); rerender(); toast('Los datos y las copias están ahora en «' + f.name + '»' + (old ? '' : ''));
          } catch (e) { setDS('error', e.message); toast(e.message); }
        }).build();
      picker.setVisible(true);
    } catch (e) { toast('No se pudo abrir el selector: ' + e.message); }
  }
  async function driveBackupsDialog() {
    if (!tokenOk()) { await driveConnect(); if (!tokenOk()) return; }
    let list = [];
    try { list = await listBackups(); } catch (e) { toast(e.message); return; }
    openDialog(`<h2>Copias en Google Drive</h2>
      <p class="small muted">Se guarda una copia al día. Se conservan las de los últimos 30 días y la primera de cada mes.</p>
      ${list.length ? `<div class="scroll" style="max-height:360px;overflow-y:auto"><table class="tbl compact"><colgroup><col><col class="w80"><col style="width:120px"></colgroup><tbody>${list.map((b) => `<tr><td>${DIAS3[dow(b.day)]} ${shortDate(b.day)} ${b.day.slice(0, 4)}</td><td class="r small muted">${Math.round(b.size / 1024)} KB</td><td class="r"><button class="btn sm" data-restore="${b.id}" data-day="${b.day}">Restaurar</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Aún no hay copias.</div>'}
      <div class="row end" style="margin-top:16px"><button class="btn ghost" data-close>Cerrar</button></div>`,
    (dlg) => {
      dlg.querySelectorAll('[data-restore]').forEach((btn) => {
        btn.onclick = async () => {
          const day = btn.getAttribute('data-day');
          if (!confirm('Se sustituirán todos los datos por la copia del ' + shortDate(day) + ' ' + day.slice(0, 4) + ', también en tus otros dispositivos. Antes se guarda una copia de lo actual. ¿Continuar?')) return;
          try {
            const bf = await backupFolder();
            await gCreate('jornada-antes-de-restaurar-' + new Date().toISOString().slice(0, 16).replace(':', '') + '.json', bf, snapshot(), { jornada: 'prerestore' });
            const data = await gDownload(btn.getAttribute('data-restore'));
            restoreFrom(data);
            closeDialog(); await syncNow({ toast: false }); toast('Restaurada la copia del ' + shortDate(day));
          } catch (e) { toast('No se pudo restaurar: ' + e.message); }
        };
      });
    });
  }
  /* Restaurar: la copia pasa a ser lo más reciente y lo que no estaba en ella se marca como borrado */
  function restoreFrom(data) {
    const now = Date.now();
    const back = normalize(data);
    const keep = new Set([...back.entries.map((e) => 'e:' + e.id), ...back.absences.map((a) => 'a:' + a.id), ...back.adjustments.map((j) => 'j:' + j.id), ...Object.keys(back.projects).map((n) => 'p:' + n)]);
    const del = Object.assign({}, S.deleted || {});
    for (const e of S.entries) if (!keep.has('e:' + e.id)) del['e:' + e.id] = now;
    for (const a of S.absences) if (!keep.has('a:' + a.id)) del['a:' + a.id] = now;
    for (const j of S.adjustments || []) if (!keep.has('j:' + j.id)) del['j:' + j.id] = now;
    back.adjustments.forEach((j) => { j.mt = now; });
    for (const n of Object.keys(S.projects)) if (!keep.has('p:' + n)) del['p:' + n] = now;
    for (const k of keep) delete del[k];
    back.entries.forEach((e) => { e.mt = now; }); back.absences.forEach((a) => { a.mt = now; });
    for (const n of Object.keys(back.projects)) back.projects[n] = Object.assign({}, back.projects[n], { mt: now });
    back.deleted = del; back.meta = { settingsMt: now, runningMt: now };
    applyMerged(back);
  }
  function driveCard() {
    const s = DC;
    const origin = driveOrigin();
    return `<div class="card pad"><div class="row between"><h2>Google Drive</h2><span class="small" data-drivebadge>${driveLine()}</span></div>
      <span class="small muted">Sincroniza tus datos entre el ordenador y el móvil a través de tu Google Drive. La app solo puede ver los archivos que crea ella. Funciona sin conexión y se pone al día al volver.</span>
      ${origin ? '' : '<div class="note">Para usar Google Drive, abre la app desde <a href="https://joluselo.github.io/Jornada/">joluselo.github.io/Jornada</a> (no funciona abriendo el archivo del ordenador).</div>'}
      ${DC.enabled ? `
        <div class="note">Cuenta: <strong>${esc(s.email || '—')}</strong><br>Carpeta: <strong>${esc(s.folderName || 'Jornada')}</strong> · archivo ${DATA_NAME} y subcarpeta Copias${s.lastSync ? '<br>Última sincronización: ' + shortDate(iso(new Date(s.lastSync))) + ' ' + hm(new Date(s.lastSync).getHours() + new Date(s.lastSync).getMinutes() / 60) : ''}</div>
        <div class="row">${tokenOk() ? '<button class="btn primary" data-act="drive-sync">Sincronizar ahora</button>' : '<button class="btn primary" data-act="drive-connect">Conectar</button>'}<button class="btn" data-act="drive-folder" ${s.apiKey && s.appId ? '' : 'disabled title="Necesita clave de API y número de proyecto"'}>Cambiar carpeta…</button><button class="btn" data-act="drive-backups">Copias y restaurar…</button><button class="btn ghost" data-act="drive-off">Desconectar</button></div>`
      : `<div class="row"><button class="btn primary" data-act="drive-connect" ${origin ? '' : 'disabled'}>Conectar con Google Drive</button></div>`}
      <details ${clientId() ? '' : 'open'}><summary class="small" style="cursor:pointer;min-height:32px">Configuración de Google (una vez)</summary>
        <div class="fields" style="margin-top:8px">
          <div class="field wide"><label for="g-cid">ID de cliente OAuth</label><input class="input" id="g-cid" data-dc="clientId" value="${esc(s.clientId || DEFAULT_CLIENT_ID)}" placeholder="…apps.googleusercontent.com" autocomplete="off"></div>
          <div class="field"><label for="g-key">Clave de API (para elegir carpeta)</label><input class="input" id="g-key" data-dc="apiKey" value="${esc(s.apiKey || '')}" autocomplete="off"></div>
          <div class="field"><label for="g-app">Número de proyecto</label><input class="input" id="g-app" data-dc="appId" value="${esc(s.appId || '')}" inputmode="numeric" autocomplete="off"></div>
        </div>
        <span class="xs muted">Estos datos se guardan solo en este dispositivo y no son secretos.</span>
      </details>
    </div>`;
  }

  // ───────────────────────── Arranque ─────────────────────────
  async function init() {
    document.addEventListener('click', onClick);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    document.addEventListener('keydown', onKey);
    document.addEventListener('keydown', tlKey);
    document.addEventListener('pointerdown', tlDown);
    document.addEventListener('pointermove', tlMove);
    document.addEventListener('pointerup', tlUp);
    document.addEventListener('pointercancel', tlUp);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => markTruncated());
    window.addEventListener('resize', () => { clearTimeout(markTruncated.t); markTruncated.t = setTimeout(markTruncated, 200); });
    window.addEventListener('hashchange', () => { route(); window.scrollTo(0, 0); });
    window.addEventListener('storage', (e) => { if (e.key === KEY) { S = load(); IDX = null; resetBaseline(); rerender(); } });
    if (hasFS) {
      const h = await kvGet('file');
      if (h && h.name) { fileHandle = h; fileName = h.name; }
    }
    resetBaseline();
    route();
    if (DC.enabled) { if (tokenOk()) syncNow(); else setDS('off', 'Pulsa «Conectar» para sincronizar'); }
    window.addEventListener('online', () => syncNow());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); else if (DC.pending) syncNow(); });
    setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 120000);
    setInterval(() => {
      const c = $('#clock');
      if (c && S.running) c.textContent = dur((Date.now() - new Date(S.running.startTs).getTime()) / 36e5);
      checkStale();
    }, 15000);
    checkStale();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkStale(); });
    // Al cerrar o cambiar de app: guarda el borrador y vuelca al archivo lo pendiente
    const flush = () => { saveDraft(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* nada */ } flushFile(); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
    window.addEventListener('pagehide', flush);
    // Pide al navegador que no borre los datos guardados por falta de espacio
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      // Al publicarse una versión nueva se instala sola y la página se recarga
      const hadController = !!navigator.serviceWorker.controller;
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; saveDraft(); location.reload(); } });
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
      }).catch(() => {});
    }
  }
  // expuesto para pruebas
  window.Jornada = { parseExcel, mergeData, mergeStates, restoreFrom, syncNow, _dc: () => DC, _setTok: (t) => { TOK = t; }, get state() { return S; }, day, yearStats, vacUsed };
  init();
})();
