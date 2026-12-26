/* UI for the expense tracker. Data model lives in core.js (window.Core). */
{
'use strict';
const C = window.Core, BANK = window.ICON_BANK || {}, UI = window.UI_ICONS || {};
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
// home-screen app: scroll inside <main> so iOS shows no page scroll indicator
const APP = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true || /[?&]app=1/.test(location.search);
if (APP) document.documentElement.classList.add('app');
const SC = () => APP ? document.querySelector('main') : document.scrollingElement;
const toTop = () => { window.scrollTo(0, 0); const e = SC(); if (e) e.scrollTop = 0; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svg = (k, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${(BANK[k] && BANK[k].s) || UI[k] || UI['circle-alert'] || ''}</svg>`;
const icoBox = (icon, color, cls = '') => `<span class="ic ${cls}" style="--c:${esc(color)}">${svg(icon)}</span>`;
function paintUiIcons(root = document) {
  for (const el of root.querySelectorAll('svg[data-ui]')) { el.setAttribute('viewBox', '0 0 24 24'); el.setAttribute('aria-hidden', 'true'); el.innerHTML = UI[el.dataset.ui] || ''; el.removeAttribute('data-ui'); }
}
paintUiIcons();

const fmtN = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const money = (v, sign) => {
  const a = Math.abs(v), s = (Math.round(a * 100) % 100) ? fmtN.format(a) : fmt0.format(a);
  return (v < 0 ? '−' : sign && v > 0 ? '+' : '') + '₪' + s;
};
const moneyShort = v => Math.abs(v) >= 10000 ? '₪' + (v / 1000).toFixed(Math.abs(v) >= 100000 ? 0 : 1).replace(/\.0$/, '') + 'K' : money(v);
const pctFmt = v => (v < 1 && v > 0 ? '<1' : Math.round(v)) + '%';
let HE = 'he-IL', dfMonth, dfDay, dfDayY, dfShort, dfDM, dfMon, dfWd, dfNav, dfNavY;
function setFormatters(loc) {
  HE = loc;
  dfMonth = new Intl.DateTimeFormat(loc, { month: 'long', year: 'numeric' });
  dfDay = new Intl.DateTimeFormat(loc, { weekday: 'long', day: 'numeric', month: 'long' });
  // compact forms for the period title, so every label fits on one line
  dfNav = new Intl.DateTimeFormat(loc, { weekday: 'short', day: 'numeric', month: 'short' });
  dfNavY = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', year: 'numeric' });
  dfDayY = new Intl.DateTimeFormat(loc, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  dfShort = new Intl.DateTimeFormat(loc === 'he-IL' ? loc : 'en-GB', { day: 'numeric', month: 'numeric', year: '2-digit' });
  dfDM = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'long' });
  dfMon = new Intl.DateTimeFormat(loc, { month: 'short' });
  dfWd = new Intl.DateTimeFormat(loc, { weekday: loc === 'he-IL' ? 'narrow' : 'short' });
}
setFormatters('he-IL');
const isLtr = () => document.documentElement.dir === 'ltr';

/* ---------------- language: Hebrew source, English swapped in as text appears ---------------- */
const EN = window.I18N_EN, ORIG = new WeakMap(), ATTRS = ['aria-label', 'placeholder', 'title'];
function trText(n) { const v = n.nodeValue; if (!/[\u0590-\u05FF]/.test(v)) return; const o = EN.tr(v); if (o !== v) { ORIG.set(n, v); n.nodeValue = o; } }
function trEl(el) { for (const a of ATTRS) { const v = el.getAttribute && el.getAttribute(a); if (v && /[\u0590-\u05FF]/.test(v)) { const o = EN.tr(v); if (o !== v) { el.setAttribute('data-he-' + a, v); el.setAttribute(a, o); } } } }
function trTree(root) {
  if (root.nodeType === 3) return trText(root);
  if (root.nodeType !== 1 || root.closest?.('[data-keep]')) return;
  trEl(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeType === 1 && n.matches('datalist,[data-keep]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  let n; while ((n = w.nextNode())) n.nodeType === 3 ? trText(n) : trEl(n);
}
const langObs = new MutationObserver(ms => { for (const m of ms) { if (m.type === 'childList') m.addedNodes.forEach(trTree); else if (m.type === 'characterData') trText(m.target); else if (m.type === 'attributes' && !m.attributeName.startsWith('data-he-')) trEl(m.target); } });
function applyLang(lang) {
  const en = lang === 'en', root = document.documentElement;
  root.lang = en ? 'en' : 'he'; root.dir = en ? 'ltr' : 'rtl';
  setFormatters(en ? 'en-US' : 'he-IL');
  langObs.disconnect();
  if (en) { trTree(document.body); langObs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS }); }
  else {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) { if (ORIG.has(n)) { n.nodeValue = ORIG.get(n); ORIG.delete(n); } } else for (const a of ATTRS) { const v = n.getAttribute('data-he-' + a); if (v != null) { n.setAttribute(a, v); n.removeAttribute('data-he-' + a); } } }
  }
}
const D = s => C.fromIso(s);

/* ---------------- state ---------------- */
let S = null;                    // data: {v,cats,accts,tx,budgets,settings}
const today = () => C.todayIso();
const ui = { tab: 'home', mode: 'month', anchor: today(), custom: null, acct: null, dtype: 'e', sel: null,
  f: { q: '', type: '', cat: '', acct: '', from: '', to: '' }, shown: 120, insMonth: today().slice(0, 7), catType: 'e', reorder: false };

const catById = id => S.cats.find(c => c.id === id);
const acctById = id => S.accts.find(a => a.id === id);
const activeCats = t => S.cats.filter(c => c.type === t && !c.arch);

/* ---------------- storage: Claude db, with this browser as a cache ---------------- */
const LS = 'monefy-he.v1';
const Store = {
  db: null, uid: null, mode: 'local', ready: false, known: new Set(), dirty: new Set(), metaDirty: false, timer: null, busy: false,
  readLocal() { try { const j = localStorage.getItem(LS); return j ? JSON.parse(j) : null; } catch { return null; } },
  writeLocal() {
    try {
      // never replace saved data with an empty set by accident (only "delete all" may do that)
      if (!S.tx.length && !this.allowShrink) { const j = localStorage.getItem(LS); if (j && j.length > 2000 && (JSON.parse(j).tx || []).length) return; }
      localStorage.setItem(LS, JSON.stringify(S));
    } catch {}
  },
  base() { return 'data/users/' + this.uid + '/meta'; },
  async init() {
    let db = null, user = null;
    try { db = await (window.claude?.use?.('db') ?? null); user = await (window.claude?.use?.('user') ?? null); } catch {}
    const id = user ? await user.id().catch(() => null) : null;
    if (!db || !id) { this.mode = 'local'; this.ready = true; status(); render(); setTimeout(checkSafe, 400); return; }
    this.db = db; this.uid = id;
    let timedOut = false;
    const t = setTimeout(() => { timedOut = true; banner('אין עדיין חיבור לשמירה בענן. מה שתוסיף נשמר במכשיר הזה ויעלה כשהחיבור יחזור.'); }, 10000);
    try {
      const meta = await db.doc(this.base()).get();
      const months = await db.doc(this.base()).collection('months').get();
      clearTimeout(t); banner(null);
      if (meta.exists) {
        const m = structuredClone(meta.data());
        const tx = [];
        for (const d of months.docs) { this.known.add(d.id); for (const x of (d.data().tx || [])) tx.push({ ...x }); }
        tx.sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0);
        const local = S;
        S = normalize({ ...m, tx });
        if (normalize.renamed) { normalize.renamed = false; Store.touch([], true); }
        // Anything saved on this device while offline and not yet in the cloud goes up now.
        if (local && local._pending) { mergePending(local); }
        this.mode = 'db'; this.writeLocal();
      } else if (!meta.metadata.fromCache) {
        this.mode = 'db';
        if (S && (S.tx.length || S._pending)) { this.markAll(); }
        else { S = normalize(C.emptyState()); this.metaDirty = true; this.flushSoon(); }
      } else { this.mode = 'local'; }
    } catch (e) { clearTimeout(t); if (!timedOut) banner('לא הצלחתי לקרוא את הנתונים מהענן. השינויים נשמרים במכשיר הזה.'); this.mode = 'local'; }
    this.ready = true; status(); render(); setTimeout(checkSafe, 400);
  },
  markAll() { for (const t of S.tx) this.dirty.add(t.d.slice(0, 7)); for (const k of this.known) this.dirty.add(k); this.metaDirty = true; this.flushSoon(); },
  touch(months, meta = false) {
    for (const m of months) if (m) this.dirty.add(m.slice(0, 7));
    if (meta) this.metaDirty = true;
    S._pending = true; this.writeLocal(); this.flushSoon();
  },
  flushSoon() { clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 500); },
  async flush() {
    if (!this.db || this.mode !== 'db') return;
    if (this.busy) { this.flushSoon(); return; }
    this.busy = true;
    try {
      const base = this.db.doc(this.base());
      if (this.metaDirty) {
        this.metaDirty = false;
        await base.set({ v: 1, cats: S.cats, accts: S.accts, budgets: S.budgets, settings: S.settings, series: S.series, ...(S.rec ? { rec: S.rec } : {}) });
      }
      const ms = [...this.dirty]; this.dirty.clear(); this.inflight = ms;
      while (ms.length) {
        const m = ms[0];
        const tx = S.tx.filter(t => t.d.slice(0, 7) === m).map(({ id, d, t, a, c, ac, to, n }) => clean({ id, d, t, a, c, ac, to, n }));
        const ref = base.collection('months').doc(m);
        if (tx.length) { await ref.set({ tx }); this.known.add(m); } else if (this.known.has(m)) { await ref.delete(); this.known.delete(m); }
        ms.shift();
      }
      if (!this.dirty.size && !this.metaDirty) { delete S._pending; this.writeLocal(); }
      banner(null);
    } catch (e) {
      for (const m of this.inflight || []) this.dirty.add(m); // keep unsaved months for the next try
      const code = e && e.code;
      if (code === 'quota_exceeded') banner('נגמר המקום לשמירה בענן. כדאי להוריד גיבוי. השינויים נשמרים במכשיר.');
      else if (code === 'revoked' || code === 'not_granted') { this.mode = 'local'; banner('השמירה בענן לא זמינה כרגע. השינויים נשמרים במכשיר הזה.'); }
      else { this.metaDirty = true; setTimeout(() => this.flush(), 4000); }
    } finally { this.busy = false; status(); }
  }
};
const clean = o => { for (const k of Object.keys(o)) if (o[k] == null || o[k] === '') delete o[k]; return o; };
/* automatic safety copies on this device: one per day, last 3 days */
const SAFE = 'monefy-he.safe';
const Safe = {
  list() { try { return JSON.parse(localStorage.getItem(SAFE)) || []; } catch { return []; } },
  save() {
    if (!S || !S.tx.length) return;
    const l = this.list(), top = l.find(x => x.n > 0);
    if (top && S.tx.length < top.n * 0.5 && !Store.allowShrink) return; // looks like data went missing: keep the older copy
    const day = today(), rest = l.filter(x => x.day !== day), item = { day, at: Date.now(), n: S.tx.length, s: JSON.stringify({ ...S, _pending: undefined }) };
    const out = [item, ...rest].slice(0, 3);
    for (let k = out.length; k > 0; k--) { try { localStorage.setItem(SAFE, JSON.stringify(out.slice(0, k))); return; } catch {} }
  },
  best() { return this.list().find(x => x.n > 0) || null; }
};
let safeAsked = false;
async function checkSafe() {
  if (safeAsked || S.tx.length) { Safe.save(); return; }
  const b = Safe.best(); if (!b) return;
  safeAsked = true;
  const ok = await ask({ title: 'לא נמצאו נתונים', body: `נמצא גיבוי אוטומטי מ-${dfDM.format(new Date(b.at))} עם ${b.n.toLocaleString('he-IL')} תנועות. לשחזר אותו?`, ok: 'שחזור', cancel: 'לא עכשיו' });
  if (!ok) return;
  try { S = normalize(JSON.parse(b.s)); Store.markAll(); Store.writeLocal(); render(); toast('הנתונים שוחזרו מהגיבוי האוטומטי'); } catch { toast('לא הצלחתי לשחזר את הגיבוי'); }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && Store.ready) Safe.save(); });
function normalize(s) {
  const e = C.emptyState();
  s.cats = Array.isArray(s.cats) && s.cats.length ? s.cats : e.cats;
  s.accts = Array.isArray(s.accts) && s.accts.length ? s.accts : e.accts;
  s.tx = Array.isArray(s.tx) ? s.tx : [];
  s.budgets = s.budgets || {};
  s.rec = Array.isArray(s.rec) ? s.rec : null;
  s.series = Array.isArray(s.series) ? s.series : [];
  s.settings = { ...e.settings, ...(s.settings || {}) };
  // one-time: account names in English (keeps any emoji in front)
  if (!s.settings.acctEn) {
    s.settings.acctEn = 1; normalize.renamed = true;
    const EN = { 'קרן בטחון': 'Emergency Fund', 'קרן ביטחון': 'Emergency Fund', 'קופת בית': 'Home Fund', 'עו״ש': 'Checking', 'עו"ש': 'Checking', 'עובר ושב': 'Checking' };
    for (const a of s.accts) { const m = String(a.name || '').match(/^([^\p{L}]*)(.*?)\s*$/u); if (m && EN[m[2]]) a.name = m[1] + EN[m[2]]; }
  }
  return s;
}
function mergePending(local) {
  const ids = new Set(S.tx.map(t => t.id)); const months = [];
  for (const t of local.tx) if (!ids.has(t.id)) { S.tx.push(t); months.push(t.d); }
  if (months.length) { S.tx.sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0); Store.touch(months); }
}
function banner(msg) { $('#syncBanner').hidden = !msg; if (msg) $('#syncText').textContent = msg; }
function status() {
  const el = $('#saveMode'); if (!el) return;
  if (Store.mode === 'db') { el.textContent = 'נשמר בחשבון Claude שלך'; $('#saveSub').textContent = 'פרטי, זמין מכל מכשיר. רק אתה רואה את הנתונים'; }
  else { el.textContent = 'נשמר במכשיר הזה בלבד'; $('#saveSub').textContent = 'מומלץ להוריד גיבוי מדי פעם'; }
}

/* ---------------- toast & dialogs ---------------- */
let toastT;
function toast(msg, act, fn) {
  $('#toastMsg').textContent = msg; const b = $('#toastAct');
  b.hidden = !act; if (act) { b.textContent = act; b.onclick = () => { hideToast(); fn(); }; }
  $('#toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(hideToast, act ? 5000 : 2600);
}
function hideToast() { $('#toast').classList.remove('on'); }
// swipe the toast down to dismiss it now
(() => {
  const t = $('#toast'); let y0 = null, dy = 0, t0 = 0;
  t.addEventListener('pointerdown', e => { if (e.target.closest('button') || !t.classList.contains('on')) return; y0 = e.clientY; dy = 0; t0 = performance.now(); t.setPointerCapture(e.pointerId); t.style.transition = 'none'; clearTimeout(toastT); });
  t.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(-8, e.clientY - y0); t.style.transform = `translateY(${dy > 0 ? dy : dy / 3}px)`; t.style.opacity = String(Math.max(.2, 1 - Math.max(0, dy) / 140)); });
  const end = () => {
    if (y0 == null) return; y0 = null;
    const fast = dy > 12 && dy / (performance.now() - t0) > .5;
    t.style.transition = '';
    if (dy > 44 || fast) {
      t.style.transform = `translateY(${dy + 90}px)`; t.style.opacity = '0';
      setTimeout(() => { t.style.transition = 'none'; hideToast(); t.style.transform = ''; t.style.opacity = ''; void t.offsetWidth; t.style.transition = ''; }, 280);
    } else { t.style.transform = ''; t.style.opacity = ''; toastT = setTimeout(hideToast, 2600); }
  };
  t.addEventListener('pointerup', end); t.addEventListener('pointercancel', end);
})();
function ask({ title, body = '', ok = 'אישור', cancel = 'ביטול', danger = false }) {
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'dlg'; d.setAttribute('role', 'alertdialog');
    d.innerHTML = `<div class="box"><h4>${esc(title)}</h4>${body ? `<p>${esc(body)}</p>` : ''}<div class="acts"><button data-r="0">${esc(cancel)}</button><button data-r="1" class="${danger ? 'danger' : ''}">${esc(ok)}</button></div></div>`;
    const done = v => { d.remove(); res(v); };
    d.addEventListener('click', e => { const b = e.target.closest('button'); if (b) done(b.dataset.r === '1'); else if (e.target === d) done(false); });
    d.addEventListener('keydown', e => { if (e.key === 'Escape') done(false); });
    document.body.append(d); d.querySelector('[data-r="1"]').focus();
  });
}

/* ---------------- sheets ---------------- */
const sheets = [];
function openSheet(build, { onClose } = {}) {
  const scrim = document.createElement('div'); scrim.className = 'scrim';
  const sh = document.createElement('div'); sh.className = 'sheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
  document.body.append(scrim, sh);
  const ctx = { el: sh, close: () => closeSheet(ctx), onClose, prevFocus: document.activeElement };
  sheets.push(ctx);
  build(ctx);
  paintUiIcons(sh);
  requestAnimationFrame(() => { scrim.classList.add('on'); sh.classList.add('on'); });
  scrim.onclick = () => ctx.close();
  // drag down to dismiss on phones
  // drag the sheet down by its handle, title bar or amount; a tap on the handle closes it too
  let y0 = null, dy = 0, t0 = 0, onGrab = false;
  const grabZone = e => e.target.closest('.grab,.sh,.qa .amt') && !e.target.closest('button:not(.grab),input');
  sh.addEventListener('pointerdown', e => { if (!grabZone(e)) return; y0 = e.clientY; dy = 0; t0 = performance.now(); onGrab = !!e.target.closest('.grab'); sh.style.transition = 'none'; scrim.style.transition = 'none'; sh.setPointerCapture(e.pointerId); });
  sh.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); sh.style.transform = `translateY(${dy}px)`; scrim.style.opacity = String(Math.max(0, 1 - dy / 400)); });
  const release = e => {
    if (y0 == null) return; y0 = null; const v = dy / Math.max(1, performance.now() - t0);
    sh.style.transition = ''; scrim.style.transition = ''; scrim.style.opacity = '';
    if (dy > 110 || (dy > 30 && v > .6) || (onGrab && dy < 6 && e.type === 'pointerup')) { sh.style.transform = ''; ctx.close(); }
    else sh.style.transform = '';
  };
  sh.addEventListener('pointerup', release); sh.addEventListener('pointercancel', release);
  ctx.scrim = scrim;
  setTimeout(() => { const f = sh.querySelector('[autofocus]') || sh.querySelector('.sh button'); f && f.focus({ preventScroll: true }); }, 60);
  return ctx;
}
function closeSheet(ctx) {
  const i = sheets.indexOf(ctx); if (i < 0) return; sheets.splice(i, 1);
  ctx.el.classList.remove('on'); ctx.scrim.classList.remove('on');
  setTimeout(() => { ctx.el.remove(); ctx.scrim.remove(); }, 340);
  ctx.onClose && ctx.onClose();
  ctx.prevFocus && ctx.prevFocus.focus && ctx.prevFocus.focus({ preventScroll: true });
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheets.length && !document.querySelector('.dlg')) sheets[sheets.length - 1].close(); });
const head = (title, left = 'ביטול', right = '') => `<div class="grab"></div><div class="sh"><button class="xbtn" data-act="close" aria-label="${esc(left)}" title="${esc(left)}"><span><svg class="i" viewBox="0 0 24 24" aria-hidden="true">${UI.x}</svg></span></button><h3>${esc(title)}</h3>${right ? `<button class="link end" data-act="ok">${esc(right)}</button>` : '<span class="link"></span>'}</div>`;

/* ---------------- period ---------------- */
function curPeriod() { return C.period(ui.mode, ui.anchor, +S.settings.weekStart, ui.custom); }
function periodLabel(p) {
  const t = today(), y = t.slice(0, 4);
  if (p.mode === 'day') return p.from === t ? 'היום' : p.from === C.addDays(t, -1) ? 'אתמול' : (p.from.slice(0, 4) === y ? dfNav : dfNavY).format(D(p.from));
  if (p.mode === 'week' && isLtr()) { const a = D(p.from), b = D(p.to), f = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }); return f.format(a) + ' – ' + f.format(b) + (p.to.slice(0, 4) !== y ? ', ' + p.to.slice(0, 4) : ''); }
  if (p.mode === 'week') { const a = D(p.from), b = D(p.to); return (a.getMonth() === b.getMonth() ? a.getDate() + '–' + dfDM.format(b) : dfDM.format(a) + ' – ' + dfDM.format(b)) + (p.to.slice(0, 4) !== y ? ' ' + p.to.slice(0, 4) : ''); }
  if (p.mode === 'month') return dfMonth.format(D(p.from));
  if (p.mode === 'year') return p.from.slice(0, 4);
  if (p.mode === 'range') return dfShort.format(D(p.from)) + ' – ' + dfShort.format(D(p.to));
  return 'כל התקופה';
}

/* ---------------- render: home ---------------- */
function acctSet() { return ui.acct ? new Set([ui.acct]) : null; }
// big money: currency and cents set smaller than the whole number
const negB = v => `<b class="num${v < -0.004 ? ' neg' : ''}">${money(v)}</b>`;
function moneyHero(v) {
  const neg = v < 0, a = Math.abs(v), whole = Math.trunc(Math.round(a * 100) / 100), cents = Math.round((a - whole) * 100);
  return `${neg ? '−' : ''}<span class="cur">₪</span>${fmt0.format(whole)}${cents ? `<span class="dec">.${String(cents).padStart(2, '0')}</span>` : ''}`;
}
// spending pace: this month so far against the same stretch of the six months before
function paceData(p, set) {
  const t0 = today(); if (p.mode !== 'month') return null;
  const m = p.from.slice(0, 7), live = t0 >= p.from && t0 <= p.to, day = live ? +t0.slice(8) : +p.to.slice(8);
  const sumExp = (from, to) => { let s = 0; for (const t of S.tx) if (t.t === 'e' && t.d >= from && t.d <= to && (!set || set.has(t.ac))) s += t.a; return s; };
  const spent = sumExp(p.from, live ? t0 : p.to);
  const prev = C.monthsBefore(m, 6).map(mm => { const dim = new Date(+mm.slice(0, 4), +mm.slice(5), 0).getDate(); const st = mm + '-01'; return { to: sumExp(st, mm + '-' + String(Math.min(day, dim)).padStart(2, '0')), full: sumExp(st, mm + '-' + dim) }; }).filter(x => x.full > 0);
  if (prev.length < 3) return null;
  const avgTo = prev.reduce((a, x) => a + x.to, 0) / prev.length, avgFull = prev.reduce((a, x) => a + x.full, 0) / prev.length;
  return { spent, avgTo, avgFull, day, live };
}
function renderPace(p, set) {
  const el = $('#pace'), d = ui.dtype === 'e' && paceData(p, set);
  if (!d) { el.hidden = true; return; }
  el.hidden = false;
  const diff = d.spent - d.avgTo, rel = d.avgTo ? diff / d.avgTo : 0;
  const state = Math.abs(rel) < .05 ? 'on' : diff > 0 ? 'over' : 'under';
  const title = state === 'on' ? 'בקצב הרגיל' : state === 'over' ? `מעל הקצב ב-${money(Math.round(diff))}` : `מתחת לקצב ב-${money(Math.round(-diff))}`;
  const scale = Math.max(d.avgFull, d.spent) * 1.06 || 1;
  const col = state === 'over' ? 'var(--red)' : state === 'under' ? 'var(--green)' : 'var(--ink)';
  el.innerHTML = `<div class="ph"><span class="pt ${state}">${title}</span><span class="pm">${d.live ? `עד ה-${d.day} בחודש` : 'כל החודש'}</span></div>
    <div class="ptrack" role="img" aria-label="${esc(title)}"><i class="pf" style="width:${(d.spent / scale * 100).toFixed(1)}%;--c:${col}"></i><i class="pk" style="inset-inline-start:${(d.avgTo / scale * 100).toFixed(1)}%"></i></div>
    <div class="pl"><span>הוצאת <b class="num">${money(Math.round(d.spent))}</b></span><span>בדרך כלל <b class="num">${money(Math.round(d.avgTo))}</b></span></div>`;
}
function ringSvg(pct, color) {
  const r = 15, c = 2 * Math.PI * r, f = Math.min(1, pct) * c;
  return `<svg class="r" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="${r}" fill="none" stroke="var(--fill)" stroke-width="3"/><circle cx="17" cy="17" r="${r}" fill="none" stroke="${pct > 1 ? 'var(--red)' : color}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${f.toFixed(2)} ${c.toFixed(2)}"/></svg>`;
}
// empty home: shrink the fill so the page is exactly one screen (iOS viewport units can overshoot)
function fitHome() {
  const r = document.documentElement; r.style.setProperty('--hadj', '0px');
  requestAnimationFrame(() => {
    if (!r.classList.contains('homefit')) return;
    const sc = SC(), o = sc.scrollHeight - (APP ? sc.clientHeight : innerHeight);
    if (o > 0) r.style.setProperty('--hadj', o + 'px');
    toTop();
  });
}
addEventListener('resize', () => { if (document.documentElement.classList.contains('homefit')) fitHome(); });
document.addEventListener('touchmove', e => { if (document.documentElement.classList.contains('homefit') && e.cancelable && !e.target.closest('.sheet,.pop,.scrim,.dlg,dialog,.toast')) e.preventDefault(); }, { passive: false });
function renderHome() {
  const p = curPeriod(), set = acctSet();
  $('#pText').textContent = periodLabel(p);
  $('#goToday').hidden = p.mode === 'day' && p.from === today();
  const nav = p.mode !== 'all' && p.mode !== 'range';
  $('#prevP').disabled = !nav; $('#nextP').disabled = !nav;
  const a = ui.acct && acctById(ui.acct), ab = $('#acctBtn');
  $('#acctName').textContent = a ? a.name : 'כל החשבונות';
  ab.classList.toggle('on', !!a); ab.style.setProperty('--c', a ? a.color : 'var(--ink2)');
  ab.setAttribute('aria-label', 'חשבון: ' + (a ? a.name : 'כל החשבונות'));
  if (!ab.querySelector('.dot')) ab.insertAdjacentHTML('afterbegin', '<i class="dot" aria-hidden="true"></i>');
  ab.querySelector('.dot').hidden = !a;

  const T = C.totals(S, p, set); ui.lastT = T;
  const t0 = today(), bd = ui.balDate, bill = C.billingDate(+S.settings.billingDay, C.addDays(t0, 1));
  const until = bd || (p.mode === 'all' ? '9999-12-31' : p.to);
  ui.balUntil = until; const bal = C.balance(S, until, set);
  rollTo($('#balV'), bal, moneyHero); $('#balV').classList.toggle('neg', bal < -0.004);
  $('#balK').textContent = bd ? (bd === t0 ? 'יתרה נכון להיום' : 'יתרה ב-' + dfDM.format(D(bd))) : p.mode === 'all' ? 'יתרה כוללת' : p.mode === 'day' ? 'יתרה' : p.to === t0 ? 'יתרה נכון להיום' : 'יתרה ב-' + dfDM.format(D(p.to));
  // second line: the other date that matters (today, or the next card charge)
  const note = $('#balNote'), shown = bd || (p.mode === 'all' ? null : p.to);
  if (shown && shown > t0) {
    const n = S.tx.filter(t => t.d > t0 && t.d <= shown && t.t !== 'x' && (!set || set.has(t.ac))).length;
    note.hidden = false;
    note.innerHTML = `<span>היום ${negB(C.balance(S, t0, set))}</span><span>${n ? `${n.toLocaleString('he-IL')} תנועות מתוכננות עד אז` : 'אין תנועות מתוכננות עד אז'}</span>`;
  } else if (bill !== shown) {
    note.hidden = false;
    note.innerHTML = `<span>אחרי החיוב ב-${esc(dfDM.format(D(bill)))} ${negB(C.balance(S, bill, set))}</span>`;
  } else note.hidden = true;
  rollTo($('#incV'), T.inc, money); rollTo($('#expV'), T.exp, money);
  $('#welcome').hidden = S.tx.length > 0 || !Store.ready;
  renderPace(p, set);

  const type = ui.dtype, cats = activeCats(type), total = type === 'e' ? T.exp : T.inc;
  $('#ring').innerHTML = `<div class="donut${ui.intro ? '' : ' intro'}">${donut(cats, T.byCat, total)}<div class="dc">${donutCenter(T, cats)}</div></div>`; rollAll($('#ring'));
  ui.intro = true;

  // breakdown
  const rows = cats.map(c => ({ c, v: T.byCat.get(c.id) || 0 })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
  $('#brkH').textContent = type === 'e' ? 'הוצאות לפי קטגוריה' : 'הכנסות לפי קטגוריה';
  const showBud = type === 'e' && p.mode === 'month';
  // transfers between accounts in this period (with the shown account on either side)
  const xs = S.tx.filter(t => t.t === 'x' && t.d >= p.from && t.d <= p.to && (!set || set.has(t.ac) || set.has(t.to))).sort((a, b) => b.d < a.d ? -1 : b.d > a.d ? 1 : 0);
  if (document.documentElement.classList.toggle('homefit', Store.ready && !rows.length && !xs.length)) fitHome();
  const brkFirst = ui.noFlip ? new Map() : flipFirst($('#brk'), '[data-brk]', 'data-brk');
  $('#brk').innerHTML = !Store.ready && !S.tx.length ? '<div class="loading"><i></i>טוען את הנתונים…</div>' : rows.length ? rows.map(({ c, v }) => {
    const b = showBud && S.budgets[c.id];
    const w = v / rows[0].v * 100;
    const open = ui.open && ui.open.has(c.id);
    const lead = b ? `<span class="bring" style="--c:${esc(c.color)}">${ringSvg(v / b, esc(c.color))}${svg(c.icon)}</span>` : icoBox(c.icon, c.color);
    const sub = b ? `<span class="t2">${v > b ? `<span class="over">חריגה של <span class="num">${money(Math.round((v - b) * 100) / 100)}</span></span>` : `נשארו <span class="num">${money(Math.round((b - v) * 100) / 100)}</span> מתוך <span class="num">${money(b)}</span>`}</span>` : `<div class="bar" style="--c:${esc(c.color)}"><i style="width:${w.toFixed(1)}%"></i></div>`;
    return `<button class="row brow${open ? ' open' : ''}" data-brk="${c.id}" aria-expanded="${!!open}" aria-controls="acc-${c.id}">${lead}<div class="grow"><span class="t1">${esc(c.name)}</span>${sub}</div><div><div class="amt num">${money(v)}</div><div class="pct num">${pctFmt(v / total * 100)}</div></div><svg class="i bchev" viewBox="0 0 24 24" aria-hidden="true">${UI['chevron-down']}</svg></button>${open ? accBody(c, p, set) : ''}`;
  }).join('') + xferRow(xs, set) : xferRow(xs, set);
  flipPlay($('#brk'), '[data-brk]', 'data-brk', brkFirst); ui.noFlip = false;
}
function xferRow(xs, set) {
  if (!xs.length) return '';
  const open = ui.open && ui.open.has('xfer'), t0 = today(), arr = isLtr() ? '→' : '←';
  const sum = Math.round(xs.reduce((a, t) => a + t.a, 0) * 100) / 100;
  const sign = t => !set ? '' : set.has(t.to) && !set.has(t.ac) ? '+' : set.has(t.ac) && !set.has(t.to) ? '−' : '';
  const max = 40;
  const list = xs.slice(0, max).map(t => { const a = acctById(t.ac), b = acctById(t.to);
    return `<button class="arow${t.d > t0 ? ' future' : ''}" data-tx="${esc(t.id)}"><span class="ad num">${esc(dfShort.format(D(t.d)).replace(/\.\d{2}$/, ''))}</span><span class="an">${esc(a ? a.name : '—')} ${arr} ${esc(b ? b.name : '—')}${t.d > t0 ? '<span class="badge">מתוכנן</span>' : ''}</span><span class="aa num">${sign(t)}${money(t.a)}</span></button>`; }).join('');
  return `<button class="row brow${open ? ' open' : ''}" data-brk="xfer" aria-expanded="${!!open}" aria-controls="acc-xfer">${icoBox('arrow-left-right', 'var(--tint)')}<div class="grow"><span class="t1">העברות בין חשבונות</span><span class="t2">${xs.length === 1 ? 'העברה אחת' : xs.length.toLocaleString('he-IL') + ' העברות'}</span></div><div><div class="amt num">${money(sum)}</div></div><svg class="i bchev" viewBox="0 0 24 24" aria-hidden="true">${UI['chevron-down']}</svg></button>${open ? `<div class="acc" id="acc-xfer" role="region">${list}</div>` : ''}`;
}
// number roll between values; reduced motion jumps straight to the result
function rollTo(el, v, fmt) {
  const from = el._v, to = v; el._v = v;
  cancelAnimationFrame(el._raf);
  if (from == null || from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.innerHTML = fmt(to); return; }
  const t0 = performance.now(), dur = 650, ease = x => 1 - Math.pow(1 - x, 4);
  const step = now => { const k = Math.min(1, (now - t0) / dur), cur = from + (to - from) * ease(k); el.innerHTML = fmt(k < 1 ? Math.round(cur * 100) / 100 : to); if (k < 1) el._raf = requestAnimationFrame(step); };
  el._raf = requestAnimationFrame(step);
}
// 01 · press: everything tappable gives a little and springs back
(() => {
  const sel = 'button:not(:disabled), .chip, label.row', rowish = '.row, .arow, .brow, .ctile, .gtile, label.row';
  let cur = null;
  const release = () => { if (!cur) return; const el = cur; cur = null; el.animate([{ scale: el._ps }, { scale: 1 }], { duration: 360, easing: 'cubic-bezier(.34,1.6,.64,1)' }); };
  document.addEventListener('pointerdown', e => {
    if (e.button > 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = e.target.closest(sel); if (!el || el.closest('.tabbar, .reorder, .keys')) return;
    cur = el; el._ps = el.matches(rowish) ? .985 : .94;
    el.animate([{ scale: 1 }, { scale: el._ps }], { duration: 110, easing: 'ease-out', fill: 'forwards' });
  }, { passive: true });
  for (const ev of ['pointerup', 'pointercancel', 'dragstart']) document.addEventListener(ev, release, { passive: true });
  document.addEventListener('pointermove', e => { if (cur && !cur.contains(document.elementFromPoint(e.clientX, e.clientY))) release(); }, { passive: true });
})();
// 05 + 06 · mouse only: magnetic buttons and a soft spotlight that follows the cursor over cards
if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  const MAG = '.fb, .tr, .gotoday, .btn.primary, .pnav>button, .qmark', SPOT = '.group, .brkcard, .hero, .ihead, .btile, .ctiles';
  let mag = null, lit = null;
  const unmag = () => { if (!mag) return; const el = mag; mag = null; el.animate([{ translate: el.style.translate || '0 0' }, { translate: '0 0' }], { duration: 420, easing: 'cubic-bezier(.34,1.6,.64,1)' }); el.style.translate = ''; };
  document.addEventListener('mousemove', e => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // magnetic: pull toward the cursor when it is near, up to 8px
    const near = still ? null : [...document.querySelectorAll(MAG)].find(el => { if (!el.offsetParent) return false; const r = el.getBoundingClientRect(), pad = 24; return e.clientX > r.left - pad && e.clientX < r.right + pad && e.clientY > r.top - pad && e.clientY < r.bottom + pad; });
    if (near !== mag) unmag();
    if (near) { mag = near; const r = near.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, k = Math.min(8, r.width * .12); const dx = (e.clientX - cx) / (r.width / 2 + 24), dy = (e.clientY - cy) / (r.height / 2 + 24); near.style.translate = `${(dx * k).toFixed(1)}px ${(dy * k).toFixed(1)}px`; }
    // spotlight
    const card = e.target.closest?.(SPOT);
    if (card !== lit) { lit?.classList.remove('lit'); lit = card; card?.classList.add('lit'); }
    if (card) { const r = card.getBoundingClientRect(); card.style.setProperty('--mx', (e.clientX - r.left) + 'px'); card.style.setProperty('--my', (e.clientY - r.top) + 'px'); }
  }, { passive: true });
  document.addEventListener('mouseleave', () => { unmag(); lit?.classList.remove('lit'); lit = null; });
}
// motion helpers (all skip when the phone asks for reduced motion)
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.2,.9,.25,1)', SPRING = 'cubic-bezier(.34,1.45,.64,1)';
// FLIP: remember where keyed children sit, then glide them from there after a re-draw
function flipFirst(root, sel, key) { const m = new Map(); if (root) root.querySelectorAll(sel).forEach(el => m.set(el.getAttribute(key), el.getBoundingClientRect())); return m; }
function flipPlay(root, sel, key, first) {
  if (!root || RM() || !first.size) return;
  root.querySelectorAll(sel).forEach(el => {
    const r0 = first.get(el.getAttribute(key)), r1 = el.getBoundingClientRect();
    if (!r0) { el.animate([{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: EASE }); return; }
    const dy = r0.top - r1.top; if (Math.abs(dy) < 1) return;
    el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 380, easing: EASE });
  });
}
// a row that leaves (collapses) and one that comes back (grows in with a soft highlight)
function animateOut(sel) {
  const els = [...document.querySelectorAll(sel)].filter(e => e.offsetParent);
  if (!els.length || RM()) return Promise.resolve();
  return Promise.all(els.map(el => { el.style.overflow = 'hidden'; return el.animate([{ height: el.offsetHeight + 'px', opacity: 1 }, { height: '0px', opacity: 0, paddingTop: '0px', paddingBottom: '0px' }], { duration: 260, easing: EASE, fill: 'forwards' }).finished.catch(() => {}); }));
}
function flashIn(sel) {
  if (RM()) return;
  requestAnimationFrame(() => document.querySelectorAll(sel).forEach(el => {
    if (!el.offsetParent) return; const h = el.offsetHeight; el.style.overflow = 'hidden';
    el.animate([{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }], { duration: 340, easing: EASE }).finished.then(() => el.style.overflow = '', () => {});
    el.animate([{ boxShadow: 'inset 0 0 0 999px color-mix(in srgb, var(--tint) 22%, transparent)' }, { boxShadow: 'inset 0 0 0 999px transparent' }], { duration: 1400, easing: 'ease-out' });
  }));
}
// numbers that count from their last shown value whenever a view is re-drawn
const ROLL = {};
function confirmBtn(btn) {
  if (!btn || !btn.offsetParent || RM()) return Promise.resolve();
  btn.classList.add('done'); btn.innerHTML = `<svg class="i ok" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
  return new Promise(r => setTimeout(r, 420));
}
function rollAll(root) {
  if (!root) return;
  root.querySelectorAll('[data-roll]').forEach(el => {
    const k = el.dataset.roll, v = +el.dataset.v, fmt = el.hasAttribute('data-int') ? x => money(Math.round(x)) : money;
    if (ROLL[k] != null && ROLL[k] !== v) { el._v = ROLL[k]; el.innerHTML = fmt(ROLL[k]); rollTo(el, v, fmt); }
    ROLL[k] = v;
  });
}
function accBody(c, p, set) {
  // six-month trend for this category, ending at the shown month
  const endM = (p.mode === 'all' ? today() : p.to).slice(0, 7), ms = [...C.monthsBefore(endM, 5), endM].sort();
  const vals = ms.map(mm => S.tx.reduce((a, t) => a + (t.c === c.id && t.t !== 'x' && t.d.slice(0, 7) === mm && (!set || set.has(t.ac)) ? t.a : 0), 0));
  const mx = Math.max(1, ...vals), avg = vals.slice(0, 5).reduce((a, b) => a + b, 0) / 5;
  const spark = `<div class="spark" style="--c:${esc(c.color)}" aria-hidden="true">${ms.map((mm, i) => `<div class="sb${i === 5 ? ' cur' : ''}"><i style="height:${Math.max(3, vals[i] / mx * 40).toFixed(1)}px;animation-delay:${i * 40}ms"></i><span>${esc(dfMon.format(new Date(+mm.slice(0, 4), +mm.slice(5) - 1, 1)))}</span></div>`).join('')}</div><div class="sparkn">ממוצע 5 החודשים שלפני: <b class="num">${money(Math.round(avg))}</b></div>`;
  const list = S.tx.filter(t => t.c === c.id && t.t !== 'x' && t.d >= p.from && t.d <= p.to && (!set || set.has(t.ac)));
  const max = 40, t0 = today();
  const rows = list.slice(0, max).map(t => `<button class="arow${t.d > t0 ? ' future' : ''}" data-tx="${esc(t.id)}"><span class="ad num">${esc(dfShort.format(D(t.d)).replace(/\.\d{2}$/, ''))}</span><span class="an">${esc(t.n || c.name)}${t.d > t0 ? '<span class="badge">מתוכנן</span>' : ''}</span><span class="aa num">${money(t.a)}</span></button>`).join('');
  return `<div class="acc" id="acc-${c.id}" role="region">${spark}${rows}${list.length > max ? `<button class="amore" data-allin="${c.id}">הצגת כל ${list.length.toLocaleString('he-IL')} התנועות</button>` : ''}</div>`;
}
function donut(cats, by, total, focus = ui.sel) {
  const R = 80, W = 20, Cc = 2 * Math.PI * R;
  let s = `<svg viewBox="0 0 200 200" role="img" aria-label="חלוקה לפי קטגוריה"><circle cx="100" cy="100" r="${R}" fill="none" stroke="var(--fill)" stroke-width="${W}"/>`;
  if (total > 0) {
    let off = 0; const parts = cats.map(c => ({ c, v: by.get(c.id) || 0 })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
    const gap = parts.length > 1 ? 2.2 : 0;
    for (const { c, v } of parts) {
      const len = v / total * Cc; const seg = Math.max(0.6, len - gap);
      const dim = focus && focus !== c.id ? .25 : 1, sw = focus === c.id ? W + 8 : W;
      s += `<circle class="seg-arc" data-seg="${c.id}" cx="100" cy="100" r="${R}" fill="none" stroke="${esc(c.color)}" stroke-width="${sw}" stroke-dasharray="${seg.toFixed(2)} ${(Cc - seg).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="${isLtr() ? 'rotate(-90 100 100)' : 'translate(200 0) scale(-1 1) rotate(-90 100 100)'}" opacity="${dim}"/>`;
      off += len;
    }
  }
  return s + '</svg>';
}
function donutCenter(T, cats, focus = ui.sel) {
  const type = ui.dtype;
  if (focus && focus !== ui.sel) {
    const c = catById(focus), v = T.byCat.get(focus) || 0, tot = type === 'e' ? T.exp : T.inc;
    return `<div class="dct" aria-hidden="true"><span class="k">${esc(c ? c.name : '')}</span><span class="v ${type} num">${money(v)}</span><span class="s num">${tot ? pctFmt(v / tot * 100) + ' מה' + (type === 'e' ? 'הוצאות' : 'הכנסות') : ''}</span></div>`;
  }
  if (ui.sel) {
    const c = catById(ui.sel), v = T.byCat.get(ui.sel) || 0, tot = type === 'e' ? T.exp : T.inc;
    return `<button class="dct" id="dcBtn" aria-label="ביטול הבחירה"><span class="k">${esc(c ? c.name : '')}</span><span class="v ${type} num">${money(v)}</span><span class="s num">${tot ? pctFmt(v / tot * 100) + ' מה' + (type === 'e' ? 'הוצאות' : 'הכנסות') : ''}</span></button><button class="dcadd" data-addsel="${esc(ui.sel)}" style="--c:${esc(c ? c.color : 'var(--tint)')}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true">${UI.plus}</svg>${type === 'e' ? 'הוצאה' : 'הכנסה'}</button>`;
  }
  return `<button class="dct" id="dcBtn" aria-label="מעבר בין הוצאות להכנסות">` + (type === 'e'
    ? `<span class="k">הוצאות<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${UI['arrow-left-right'] || UI.repeat}</svg></span><span class="v e num" data-roll="dc-e" data-v="${T.exp}">${money(T.exp)}</span><span class="s">הכנסות <span class="num">${money(T.inc)}</span></span>`
    : `<span class="k">הכנסות<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${UI['arrow-left-right'] || UI.repeat}</svg></span><span class="v i num" data-roll="dc-i" data-v="${T.inc}">${money(T.inc)}</span><span class="s">הוצאות <span class="num">${money(T.exp)}</span></span>`) + '</button>';
}

/* ---------------- render: transactions ---------------- */
function filtered() {
  const f = ui.f, q = f.q.trim().toLowerCase();
  return S.tx.filter(t => {
    if (f.type && t.t !== f.type) return false;
    if (f.cat && t.c !== f.cat) return false;
    if (f.acct && t.ac !== f.acct && t.to !== f.acct) return false;
    if (f.from && t.d < f.from) return false;
    if (f.to && t.d > f.to) return false;
    if (q) {
      const c = t.c && catById(t.c), a = acctById(t.ac), b = t.to && acctById(t.to);
      const hay = [t.n, c && c.name, a && a.name, b && b.name, String(t.a), fmtN.format(t.a)].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
function txTitle(t) { if (t.t === 'x') return t.n || 'העברה בין חשבונות'; const c = catById(t.c); return t.n || (c ? c.name : ''); }
function txRow(t) {
  const fut = t.d > today();
  let ic, sub;
  if (t.t === 'x') { ic = icoBox('arrow-left-right', 'var(--tint)'); const a = acctById(t.ac), b = acctById(t.to); sub = `${esc(a ? a.name : 'מחוץ לאפליקציה')} ${isLtr() ? '→' : '←'} ${esc(b ? b.name : 'מחוץ לאפליקציה')}`; }
  else { const c = catById(t.c) || { icon: 'tag', color: '#999', name: '' }, a = acctById(t.ac); ic = icoBox(c.icon, c.color); sub = `${t.n ? esc(c.name) + '<span style="color:var(--ink3)">  |  </span>' : ''}${esc(a ? a.name : '')}`; }
  const sign = t.t === 'e' ? -1 : t.t === 'i' ? 1 : 0;
  return `<button class="row txrow${fut ? ' future' : ''}" data-tx="${esc(t.id)}">${ic}<div class="grow"><span class="t1">${esc(txTitle(t))}${t.sr && seriesById(t.sr) ? `<svg class="i rpt" viewBox="0 0 24 24" aria-label="חוזר">${UI.repeat}</svg>` : ''}${fut ? '<span class="badge">מתוכנן</span>' : ''}</span><span class="t2">${sub}</span></div><span class="amt num ${t.t}">${sign ? money(sign * t.a, true) : money(t.a)}</span></button>`;
}
function renderTx() {
  const f = ui.f;
  const chips = [];
  const typeName = { '': 'כל הסוגים', e: 'הוצאות', i: 'הכנסות', x: 'העברות' }[f.type];
  chips.push(`<button class="chip${f.type ? ' on' : ''}" data-fc="type">${typeName}<svg class="i" data-ui="chevron-down"></svg></button>`);
  const c = f.cat && catById(f.cat); chips.push(`<button class="chip${c ? ' on' : ''}" data-fc="cat">${c ? esc(c.name) : 'קטגוריה'}<svg class="i" data-ui="chevron-down"></svg></button>`);
  const a = f.acct && acctById(f.acct); chips.push(`<button class="chip${a ? ' on' : ''}" data-fc="acct">${a ? esc(a.name) : 'חשבון'}<svg class="i" data-ui="chevron-down"></svg></button>`);
  const rl = f.from || f.to ? (f.from ? dfShort.format(D(f.from)) : '…') + ' – ' + (f.to ? dfShort.format(D(f.to)) : '…') : 'כל התאריכים';
  chips.push(`<button class="chip${f.from || f.to ? ' on' : ''}" data-fc="range">${esc(rl)}<svg class="i" data-ui="chevron-down"></svg></button>`);
  if (f.type || f.cat || f.acct || f.from || f.to || f.q) chips.push(`<button class="chip" data-fc="clear"><svg class="i" data-ui="x"></svg>ניקוי</button>`);
  $('#fchips').innerHTML = chips.join(''); paintUiIcons($('#fchips'));
  if ($('#q').value !== f.q) $('#q').value = f.q;

  const all = filtered(), t0 = today();
  const fut = f.from || f.to ? [] : all.filter(t => t.d > t0);
  const list = fut.length && !ui.showFuture ? all.filter(t => t.d <= t0) : all;
  let inc = 0, exp = 0; for (const t of list) { if (t.t === 'e') exp += t.a; else if (t.t === 'i') inc += t.a; }
  $('#txsum').innerHTML = `<span><b>${list.length.toLocaleString('he-IL')}</b> תנועות</span><span>הוצאות <b class="num">${money(exp)}</b></span><span>הכנסות <b class="num">${money(inc)}</b></span><button class="foldall" id="foldAll">${ui.dayMode === 'closed' && !ui.dayEx.size ? svg('chevron-down') + 'הצגת הכל' : svg('chevron-up') + 'מזעור הכל'}</button>`;
  const shown = list.slice(0, ui.shown);
  let html = '', day = null, buf = [], net = 0;
  ui.dayEx = ui.dayEx || new Set(); const isOpen = d => (ui.dayMode !== 'closed') !== ui.dayEx.has(d);
  const flush = () => { if (!buf.length) return; const t = today(), y = t.slice(0, 4); const lbl = day === t ? 'היום' : day === C.addDays(t, -1) ? 'אתמול' : (day.slice(0, 4) === y ? dfDay : dfDayY).format(D(day)); const open = isOpen(day);
    html += `<button class="day-h${open ? '' : ' shut'}" data-day="${day}" aria-expanded="${open}"><svg class="i dchev" viewBox="0 0 24 24" aria-hidden="true">${UI['chevron-down']}</svg><span class="dl">${esc(lbl)}</span>${open ? '' : `<span class="dn">${buf.length === 1 ? 'תנועה אחת' : buf.length + ' תנועות'}</span>`}<span class="num">${net ? money(net, true) : ''}</span></button>${open ? `<div class="group">${buf.join('')}</div>` : ''}`; buf = []; net = 0; };
  for (const t of shown) { if (t.d !== day) { flush(); day = t.d; } buf.push(txRow(t)); net += t.t === 'e' ? -t.a : t.t === 'i' ? t.a : 0; }
  flush();
  if (fut.length) html = `<button class="row plain tap futbtn" id="futBtn" style="margin-top:16px;background:var(--card);border-radius:var(--r)"><span class="ic" style="--c:var(--ink2)">${svg('calendar-days')}</span><div class="grow"><span class="t1">${ui.showFuture ? 'הסתרת' : 'הצגת'} ${fut.length.toLocaleString('he-IL')} תנועות מתוכננות</span><span class="t2">חיובים קבועים שעוד לא הגיע מועדם</span></div></button>` + html;
  $('#txlist').innerHTML = html || `<div class="empty">${S.tx.length ? 'לא נמצאו תנועות שמתאימות לסינון' : 'עוד אין תנועות. אפשר להוסיף מהמסך הראשי.'}</div>`;
  $('#moreBtn').hidden = list.length <= ui.shown;
}

/* ---------------- render: insights ---------------- */
function monthAdd(m, n) { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
function monthName(m) { return dfMonth.format(new Date(+m.slice(0, 4), +m.slice(5) - 1, 1)); }
function monthTotals(m) { const p = C.period('month', m + '-01', 0); return C.totals(S, p); }
function renderInsights() {
  const m = ui.insMonth, cur = today().slice(0, 7), live = m === cur;
  $('#insMonth').textContent = monthName(m) + (live ? ' (עד היום)' : '');
  $('#insNext').disabled = m >= cur;
  // compare like with like: in a running month, the same days of earlier months
  const dimOf = mm => new Date(+mm.slice(0, 4), +mm.slice(5), 0).getDate();
  const cut = live ? +today().slice(8) : dimOf(m);
  const span = mm => [mm + '-01', mm + '-' + String(Math.min(cut, dimOf(mm))).padStart(2, '0')];
  const sums = mm => { const [f, t] = span(mm); let e = 0, i = 0; const by = new Map(); for (const x of S.tx) { if (x.d < f || x.d > t || x.t === 'x') continue; if (x.t === 'e') { e += x.a; by.set(x.c, (by.get(x.c) || 0) + x.a); } else i += x.a; } return { e, i, by }; };
  const now = sums(m), prevM = C.monthsBefore(m, 6), prev = prevM.map(sums).filter(x => x.e || x.i), n = prev.length || 1;
  const avgE = prev.reduce((s, x) => s + x.e, 0) / n, avgI = prev.reduce((s, x) => s + x.i, 0) / n;

  // movers on the same footing
  const mv = activeCats('e').map(c => { const avg = prev.reduce((s, x) => s + (x.by.get(c.id) || 0), 0) / n, v = now.by.get(c.id) || 0; return { c, v, avg, d: v - avg }; })
    .filter(x => x.v > 0 || x.avg > 0).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 5);

  const rel = avgE ? (now.e - avgE) / avgE : 0, mn = esc(dfMonth.format(new Date(+m.slice(0, 4), +m.slice(5) - 1, 1)).split(' ')[0]);
  const top = mv.find(x => Math.sign(x.d) === Math.sign(now.e - avgE)) || mv[0];
  const pre = `ב${mn}${live ? ' עד היום' : ''}`;
  const say = !prev.length ? `${pre} הוצאת <span class="num">${money(Math.round(now.e))}</span>` : Math.abs(rel) < .05 ? `${pre} הוצאת בערך כרגיל` : `${pre} הוצאת <span class="${rel < 0 ? 'down' : 'up'} num">${Math.abs(Math.round(rel * 100))}%</span> ${rel < 0 ? 'פחות' : 'יותר'} מהרגיל`;
  const why = prev.length && top && Math.abs(rel) >= .05 ? `בעיקר ${top.d < 0 ? 'בזכות' : 'בגלל'} ${esc(top.c.name)}: <b class="num">${money(Math.round(top.d), true)}</b> לעומת הממוצע` : prev.length ? `לעומת ממוצע של ${prev.length} החודשים שלפני${live ? `, עד ה-${cut} בחודש` : ''}` : 'עוד אין מספיק חודשים להשוואה';
  const delta = (v, avg, goodUp) => { if (!avg) return '<span class="d meh">—</span>'; const d = (v - avg) / Math.abs(avg) * 100, good = goodUp ? d >= 0 : d <= 0; return `<span class="d num ${Math.abs(d) < 3 ? 'meh' : good ? 'good' : 'bad'}">${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(Math.round(d))}%</span>`; };
  const left = Math.round((now.i - now.e) * 100) / 100;
  $('#ihead').innerHTML = `<p class="say">${say}</p><p class="why">${why}</p><div class="stats">
    <div class="stat"><span class="k">הוצאות</span><span class="v num" data-roll="in-e" data-int data-v="${Math.round(now.e)}">${money(Math.round(now.e))}</span>${delta(now.e, avgE, false)}</div>
    <div class="stat"><span class="k">הכנסות</span><span class="v num" data-roll="in-i" data-int data-v="${Math.round(now.i)}">${money(Math.round(now.i))}</span>${delta(now.i, avgI, true)}</div>
    <div class="stat"><span class="k">נשאר בצד</span><span class="v num ${left >= 0 ? '' : 'bad'}" data-roll="in-l" data-int data-v="${Math.round(left)}">${money(Math.round(left))}</span>${prev.length ? `<span class="d num ${left - (avgI - avgE) >= 0 ? 'good' : 'bad'}">${money(Math.round(left - (avgI - avgE)), true)}</span>` : '<span class="d meh">—</span>'}</div></div>`; rollAll($('#ihead'));

  $('#movers').innerHTML = mv.length ? mv.map(x => `<div class="row">${icoBox(x.c.icon, x.c.color)}<div class="grow"><span class="t1">${esc(x.c.name)}</span><span class="t2">ממוצע <span class="num">${money(Math.round(x.avg))}</span></span></div><div style="text-align:end"><div class="num" style="font-weight:600">${money(x.v)}</div><div class="num ${x.d > 0 ? 'bad' : 'good'}" style="font-size:13px;font-weight:600">${money(Math.round(x.d), true)}</div></div></div>`).join('') : '<div class="empty">אין מספיק נתונים להשוואה</div>';

  renderTrend(m);
  renderBudgets(m);

  renderRec();
}
/* ---------------- recurring series: real transactions, one a month ---------------- */
const dimYm = ym => new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate();
const seriesById = id => (S.series || []).find(s => s.id === id);
const occDate = (sr, ym) => ym + '-' + String(Math.min(sr.day, dimYm(ym))).padStart(2, '0');
const sortTx = () => S.tx.sort((x, y) => x.d < y.d ? 1 : x.d > y.d ? -1 : 0);
// how far ahead to fill in: two years, or further if the person is looking further
function horizon() {
  let h = monthAdd(today().slice(0, 7), 24) + '-28';
  const p = S && curPeriod(); if (p && p.mode !== 'all' && p.to > h) h = p.to;
  if (ui.balDate && ui.balDate > h) h = ui.balDate;
  return h;
}
function ensureSeries(until) {
  if (!S.series || !S.series.length) return;
  const have = new Set(); for (const t of S.tx) if (t.sr) have.add(t.sr + '|' + t.sk);
  const months = []; let meta = false; const endYm = until.slice(0, 7);
  for (const sr of S.series) {
    const stop = sr.end && sr.end.slice(0, 7) < endYm ? sr.end.slice(0, 7) : endYm;
    if (sr.gen && sr.gen >= stop) continue;
    for (let ym = sr.gen ? monthAdd(sr.gen, 1) : sr.start.slice(0, 7); ym <= stop; ym = monthAdd(ym, 1)) {
      const d = occDate(sr, ym);
      if (d < sr.start || (sr.end && d > sr.end) || (sr.skip || []).includes(ym) || have.has(sr.id + '|' + ym)) continue;
      S.tx.push(clean({ id: C.uid('t'), d, t: sr.t, a: sr.a, c: sr.t === 'x' ? null : sr.c, ac: sr.ac, to: sr.t === 'x' ? sr.to : null, n: sr.n, sr: sr.id, sk: ym }));
      months.push(d);
    }
    sr.gen = stop; meta = true;
  }
  if (months.length) sortTx();
  if (months.length || meta) Store.touch(months, true);
}
function newSeries(v, end) {
  const sr = clean({ id: C.uid('s'), t: v.t, a: v.a, c: v.c, ac: v.ac, to: v.to, n: v.n, day: +v.d.slice(8), start: v.d, end: end || null });
  S.series.push(sr); ensureSeries(horizon()); return sr;
}
// drop generated occurrences past the series' end
function trimSeries(sr) {
  const gone = S.tx.filter(t => t.sr === sr.id && sr.end && t.d > sr.end && !t.ex);
  S.tx = S.tx.filter(t => !gone.includes(t)); sr.gen = null; Store.touch(gone.map(t => t.d), true); ensureSeries(horizon());
}
function applyOne(tx, v) {
  const i = S.tx.findIndex(x => x.id === tx.id); if (i < 0) return;
  S.tx[i] = clean({ ...S.tx[i], ...v, ex: true }); sortTx(); Store.touch([tx.d, v.d]);
}
// keep = the occurrence itself stays (stop repeating after it); otherwise it goes too
function endSeriesAt(sr, tx, keep) {
  const from = tx.sk, gone = S.tx.filter(t => t.sr === sr.id && t.sk && (keep ? t.sk > from : t.sk >= from));
  S.tx = S.tx.filter(t => !gone.includes(t));
  if (!keep && from <= sr.start.slice(0, 7)) S.series = S.series.filter(x => x.id !== sr.id);
  else { sr.end = keep ? tx.d : C.addDays(occDate(sr, from), -1); sr.gen = null; }
  Store.touch(gone.map(t => t.d), true);
}
// this occurrence and every later one take the new values: the old series ends just before
function changeFuture(sr, tx, v, end) {
  const oldEnd = sr.end || null;
  const first = tx.sk <= sr.start.slice(0, 7);
  const gone = S.tx.filter(t => t.sr === sr.id && t.sk >= tx.sk);
  S.tx = S.tx.filter(t => !gone.includes(t));
  Store.touch(gone.map(t => t.d), true);
  if (first) S.series = S.series.filter(x => x.id !== sr.id);
  else { sr.end = C.addDays(occDate(sr, tx.sk), -1); sr.gen = null; }
  newSeries(v, end === undefined ? oldEnd : end);
}
// remove a whole series: only what is still ahead, or every charge it ever made
async function deleteSeries(sr) {
  const t0 = today(), past = S.tx.some(t => t.sr === sr.id && t.d < t0);
  const opts = past ? [{ v: 'future', l: 'רק החיובים מהיום והלאה' }, { v: 'all', l: 'כל החיובים, גם אלה שעברו' }] : [{ v: 'all', l: 'מחיקת החיוב החוזר' }];
  const v = await askChoice({ title: 'למחוק את החיוב החוזר?', body: sr.n || '', danger: true, options: opts });
  if (!v) return false;
  const gone = S.tx.filter(t => t.sr === sr.id && (v === 'all' || t.d >= t0));
  S.tx = S.tx.filter(t => !gone.includes(t));
  if (v === 'all') S.series = S.series.filter(x => x.id !== sr.id);
  else { sr.end = C.addDays(t0, -1); sr.gen = null; }
  Store.touch(gone.map(t => t.d), true); render(); toast('החיוב החוזר נמחק');
  return true;
}
function askChoice({ title, body = '', options, danger = false }) {
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'dlg'; d.setAttribute('role', 'alertdialog');
    d.innerHTML = `<div class="box"><h4>${esc(title)}</h4>${body ? `<p>${esc(body)}</p>` : ''}<div class="acts col">${options.map(o => `<button data-v="${esc(o.v)}" class="${danger ? 'danger' : ''}">${esc(o.l)}</button>`).join('')}<button data-v="" class="cancel">ביטול</button></div></div>`;
    const done = v => { d.remove(); res(v || null); };
    d.addEventListener('click', e => { const b = e.target.closest('button'); if (b) done(b.dataset.v); else if (e.target === d) done(null); });
    d.addEventListener('keydown', e => { if (e.key === 'Escape') done(null); });
    document.body.append(d); d.querySelector('button').focus();
  });
}

/* ---------------- fixed charges: editable rules ---------------- */
// until the person edits anything, the list comes from charges detected in their history
function recRules() {
  if (S.rec) return S.rec;
  const cur = today().slice(0, 7);
  return C.recurring(S, cur).map((r, i) => {
    const last = S.tx.find(t => t.t === 'e' && t.c === r.c && (t.n || '').trim() === (r.n || '').trim());
    return { id: 'r' + i, n: r.n, a: r.amt, c: r.c, ac: last ? last.ac : null, day: r.day, to: null, auto: true };
  });
}
function ensureRec() { if (!S.rec) S.rec = recRules().map(r => ({ ...r })); return S.rec; }
function nextDue(r) {
  const t0 = today(), d0 = +t0.slice(8), cur = t0.slice(0, 7);
  const dim = mm => new Date(+mm.slice(0, 4), +mm.slice(5), 0).getDate();
  let mm = r.day >= d0 ? cur : monthAdd(cur, 1);
  if (r.from && mm < r.from) mm = r.from;
  if (r.to && mm > r.to) return null;
  const date = mm + '-' + String(Math.min(r.day, dim(mm))).padStart(2, '0');
  return { date, inDays: Math.round((D(date) - D(t0)) / 864e5) };
}
function renderRec() {
  const t0 = today(), when = k => k === 0 ? 'היום' : k === 1 ? 'מחר' : `בעוד ${k} ימים`;
  // live series: their next occurrence from today
  const live = (S.series || []).map(sr => ({ sr, nx: S.tx.filter(t => t.sr === sr.id && t.d >= t0).sort((a, b) => a.d < b.d ? -1 : 1)[0] })).filter(x => x.nx).sort((a, b) => a.nx.d < b.nx.d ? -1 : 1);
  const days = d => Math.round((D(d) - D(t0)) / 864e5);
  // what recurs over the coming month, so a series split in two counts once
  const lim = C.addDays(t0, 30), next30 = S.tx.filter(t => t.sr && t.d >= t0 && t.d < lim);
  const sumE = next30.filter(t => t.t === 'e').reduce((s, t) => s + t.a, 0), sumI = next30.filter(t => t.t === 'i').reduce((s, t) => s + t.a, 0);
  const row = ({ sr, nx }) => { const c = catById(sr.c); return `<div class="swr" data-sr="${esc(sr.id)}"><button class="swdel" data-delsr="${esc(sr.id)}" tabindex="-1"><svg class="i" viewBox="0 0 24 24" aria-hidden="true">${UI['trash-2']}</svg><span>מחיקה</span></button><button class="row${days(nx.d) <= 3 ? ' soon' : ''}" data-tx="${esc(nx.id)}"><span class="day"><b>${D(nx.d).getDate()}</b><span>${esc(dfMon.format(D(nx.d)))}</span></span><div class="grow"><span class="t1">${esc(nx.n || (c ? c.name : ''))}</span><span class="t2">${when(days(nx.d))}${sr.end ? ' • עד ' + esc(dfShort.format(D(sr.end))) : ''}${c && nx.n ? ' • ' + esc(c.name) : ''}</span></div><span class="num amt ${sr.t}" style="font-weight:600">${sr.t === 'i' ? '+' : ''}${money(nx.a)}</span><svg class="i chev" viewBox="0 0 24 24" aria-hidden="true">${UI['chevron-left']}</svg></button></div>`; };
  // charges seen in history that are not a series yet
  const norm = x => (x || '').trim().toLowerCase();
  const taken = new Set((S.series || []).map(sr => norm(sr.n) + '|' + sr.c));
  const sug = recRules().filter(r => !taken.has(norm(r.n) + '|' + r.c));
  $('#rec').innerHTML = (live.length ? live.map(row).join('') + `<div class="tot"><span>ב-30 הימים הקרובים</span><span><span class="num" style="color:var(--red)">${money(Math.round(sumE * 100) / 100)}</span>${sumI ? `  <span class="num" style="color:var(--green)">+${money(Math.round(sumI * 100) / 100)}</span>` : ''}</span></div>` : '')
    + (sug.length ? `${live.length ? '<div class="recend">עוד חיובים קבועים</div>' : ''}${sug.map(r => ({ r, due: nextDue(r) })).filter(x => x.due).sort((a, b) => a.due.inDays - b.due.inDays).map(({ r, due }) => { const c = catById(r.c); return `<div class="swr"><button class="swdel" data-delsug="${esc(r.id)}" tabindex="-1"><svg class="i" viewBox="0 0 24 24" aria-hidden="true">${UI['trash-2']}</svg><span>הסרה</span></button><button class="row sug${due.inDays <= 3 ? ' soon' : ''}" data-sug="${esc(r.id)}"><span class="day"><b>${D(due.date).getDate()}</b><span>${esc(dfMon.format(D(due.date)))}</span></span><div class="grow"><span class="t1">${esc(r.n)}</span><span class="t2">${when(due.inDays)}${c ? ' • ' + esc(c.name) : ''}</span></div><span class="num" style="font-weight:600">${money(r.a)}</span></button></div>`; }).join('')}${live.length ? '' : `<div class="tot"><span>סה״כ בחודש</span><span class="num">${money(Math.round(sug.reduce((s, r) => s + r.a, 0) * 100) / 100)}</span></div>`}` : ''); $('#rec').hidden = !$('#rec').innerHTML.trim();
}
// a detected charge the person doesn't want listed
function removeSug(id) {
  const list = ensureRec(), i = list.findIndex(r => r.id === id); if (i < 0) return;
  const [r] = list.splice(i, 1); Store.touch([], true); renderRec();
  toast(`${r.n} הוסר מהרשימה`, 'ביטול', () => { list.splice(i, 0, r); Store.touch([], true); renderRec(); flashIn(`[data-sug="${r.id}"]`); });
}
function seriesFromSuggestion(id) {
  const r = recRules().find(x => x.id === id); if (!r) return;
  const t0 = today(), cur = t0.slice(0, 7), ym = Math.min(r.day, dimYm(cur)) >= +t0.slice(8) ? cur : monthAdd(cur, 1);
  openEntry({ type: 'e', preset: { c: r.c, ac: r.ac || lastAcct('e'), n: r.n, a: r.a, d: occDate({ day: r.day }, ym), rep: true } });
}
function renderTrend(m) {
  const ms = []; for (let i = 11; i >= 0; i--) ms.push(monthAdd(m, -i));
  const tt = ms.map(monthTotals), max = Math.max(1, ...tt.map(t => Math.max(t.exp, t.inc))) * 1.08;
  const W = 360, H = 170, X = i => (i + .5) / 12 * W, Y = v => H - v / max * (H - 8);
  const path = k => tt.map((t, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(t[k]).toFixed(1)}`).join(' ');
  const area = `${path('exp')} L${X(11).toFixed(1)} ${H} L${X(0).toFixed(1)} ${H} Z`;
  const ci = ms.indexOf(m);
  const grid = [.25, .5, .75].map(f => `<line x1="0" x2="${W}" y1="${(H - f * (H - 8)).toFixed(1)}" y2="${(H - f * (H - 8)).toFixed(1)}" stroke="var(--line)" stroke-width="1"/>`).join('');
  const el = $('#bars');
  el.innerHTML = `<div class="readout" id="trRead"></div>
    <svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="הכנסות והוצאות ב-12 החודשים האחרונים">
      <defs><linearGradient id="trA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--red)" stop-opacity=".16"/><stop offset="1" stop-color="var(--red)" stop-opacity="0"/></linearGradient></defs>
      ${grid}<path class="ar" d="${area}" fill="url(#trA)"/>
      <path class="ln" pathLength="1" d="${path('inc')}" fill="none" stroke="var(--green)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      <path class="ln" pathLength="1" d="${path('exp')}" fill="none" stroke="var(--red)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      <line id="trG" y1="0" y2="${H}" stroke="var(--ink3)" stroke-width="1" vector-effect="non-scaling-stroke"/>
      <circle id="trI" r="4" fill="var(--card)" stroke="var(--green)" stroke-width="2.2" vector-effect="non-scaling-stroke"/><circle id="trE" r="4" fill="var(--card)" stroke="var(--red)" stroke-width="2.2" vector-effect="non-scaling-stroke"/>
    </svg>
    <div class="lbl">${ms.map((mm, i) => `<span class="${i === ci ? 'cur' : ''}">${esc(dfMon.format(new Date(+mm.slice(0, 4), +mm.slice(5) - 1, 1)))}</span>`).join('')}</div>
    <div class="legend"><span style="--c:var(--green)">הכנסות</span><span style="--c:var(--red)">הוצאות</span></div>`;
  const svgEl = el.querySelector('svg');
  const show = i => {
    const t = tt[i];
    el.querySelector('#trG').setAttribute('x1', X(i)); el.querySelector('#trG').setAttribute('x2', X(i));
    el.querySelector('#trI').setAttribute('cx', X(i)); el.querySelector('#trI').setAttribute('cy', Y(t.inc));
    el.querySelector('#trE').setAttribute('cx', X(i)); el.querySelector('#trE').setAttribute('cy', Y(t.exp));
    el.querySelector('#trRead').innerHTML = `<span class="m">${esc(monthName(ms[i]))}</span><span class="vals"><span class="i">הכנסות <b class="num">${money(Math.round(t.inc))}</b></span><span class="e">הוצאות <b class="num">${money(Math.round(t.exp))}</b></span></span>`;
  };
  show(ci);
  const idx = e => { const r = svgEl.getBoundingClientRect(); return Math.max(0, Math.min(11, Math.floor((e.clientX - r.left) / r.width * 12))); };
  svgEl.addEventListener('pointermove', e => show(idx(e)));
  svgEl.addEventListener('pointerleave', () => show(ci));
  svgEl.addEventListener('click', e => { const i = idx(e); if (ms[i] !== m) { ui.insMonth = ms[i]; renderInsights(); } });
}
function renderBudgets(m) {
  const sug = C.suggestBudgets(S, m), cm = monthTotals(m).byCat;
  const ids = new Set([...sug.map(s => s.c), ...Object.keys(S.budgets)]);
  const rows = [...ids].map(id => ({ c: catById(id), s: sug.find(x => x.c === id), b: S.budgets[id] })).filter(x => x.c);
  rows.sort((a, b) => (!!b.b - !!a.b) || (b.b || b.s?.sug || 0) - (a.b || a.s?.sug || 0));
  $('#bud').innerHTML = rows.length ? rows.map(({ c, s, b }) => {
    const v = cm.get(c.id) || 0, lim = b || s?.sug || 0, pct = lim ? v / lim : 0;
    const txt = b ? (v > b ? `<span class="over">חריגה <span class="num">${money(Math.round(v - b))}</span></span>` : `<b class="num">${money(Math.round(v))}</b> מתוך <span class="num">${money(b)}</span>`) : `הצעה <span class="num">${money(s ? s.sug : 0)}</span>`;
    return `<button class="btile${b ? '' : ' sug'}" data-budc="${c.id}" style="--c:${esc(c.color)}" aria-label="תקציב ל${esc(c.name)}"><span class="bring" style="--c:${esc(c.color)}">${ringSvg(b ? pct : 0, esc(c.color)).replace('viewBox="0 0 34 34"', 'viewBox="0 0 34 34" style="width:100%;height:100%"')}${svg(c.icon)}</span><span class="nm">${esc(c.name)}</span><span class="bv">${txt}</span></button>`;
  }).join('') : '<div class="empty" style="grid-column:1/-1">עוד אין מספיק היסטוריה כדי להציע תקציב</div>';
  $('#clearBud').hidden = !Object.keys(S.budgets).length;
}
function openBudget(id) {
  const c = catById(id); if (!c) return;
  const s = C.suggestBudgets(S, ui.insMonth).find(x => x.c === id), b = S.budgets[id];
  openSheet(ctx => {
    ctx.el.innerHTML = head('תקציב ל' + c.name, 'ביטול', 'שמירה') + `<div class="body" style="padding-bottom:8px">
      <label class="t2" for="budIn" style="display:block;margin:6px 4px 8px;color:var(--ink2)">סכום חודשי${s ? ` (הצעה: ${money(s.sug)})` : ''}</label>
      <input class="field num" id="budIn" inputmode="decimal" style="font-size:22px;text-align:center;min-height:56px" value="${b ? Math.round(b) : s ? s.sug : ''}" autocomplete="off">
      ${b ? '<button class="btn block danger" data-act="rm" style="margin-top:12px">הסרת התקציב</button>' : ''}</div>`;
    const inp = ctx.el.querySelector('#budIn');
    const save = () => { const v = Math.round(parseFloat(String(inp.value).replace(/[^\d.]/g, '')) || 0); if (v > 0) S.budgets[id] = v; else delete S.budgets[id]; Store.touch([], true); ctx.close(); render(); toast(v > 0 ? 'התקציב נשמר' : 'התקציב הוסר'); };
    ctx.el.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (!t) return; if (t.dataset.act === 'close') ctx.close(); else if (t.dataset.act === 'ok') save(); else if (t.dataset.act === 'rm') { delete S.budgets[id]; Store.touch([], true); ctx.close(); render(); toast('התקציב הוסר'); } });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
    setTimeout(() => { inp.focus(); inp.select(); }, 250);
  });
}

/* ---------------- render: settings ---------------- */
function renderSettings() {
  status();
  const t = today();
  $('#acctList').innerHTML = S.accts.map(a => `<button class="row" data-acct="${a.id}">${icoBox(a.icon, a.color)}<div class="grow"><span class="t1">${esc(a.name)}</span>${a.arch ? '<span class="t2">לא פעיל</span>' : ''}</div><span class="end num${C.acctBalance(S, a.id, t) < -0.004 ? ' neg' : ''}">${money(C.acctBalance(S, a.id, t))}<svg class="i chev" data-ui="chevron-left"></svg></span></button>`).join('');
  $$('#catTypeSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === ui.catType));
  $('#reorderBtn').textContent = ui.reorder ? 'סיום' : 'סידור';
  const list = S.cats.filter(c => c.type === ui.catType);
  $('#catList').classList.toggle('reorder', ui.reorder);
  $('#catList').innerHTML = list.map((c, i) => ui.reorder
    ? `<div class="ctile" style="--c:${esc(c.color)}">${icoBox(c.icon, c.color)}<span class="nm">${esc(c.name)}</span><span class="mv"><button data-mv="${c.id}" data-d="-1" ${i ? '' : 'disabled'} aria-label="הזזה אחורה"><svg class="i" viewBox="0 0 24 24">${UI['chevron-right']}</svg></button><button data-mv="${c.id}" data-d="1" ${i < list.length - 1 ? '' : 'disabled'} aria-label="הזזה קדימה"><svg class="i" viewBox="0 0 24 24">${UI['chevron-left']}</svg></button></span></div>`
    : `<button class="ctile" data-ecat="${c.id}" style="--c:${esc(c.color)}" aria-label="עריכת ${esc(c.name)}">${icoBox(c.icon, c.color)}<span class="nm">${esc(c.name)}</span></button>`).join('')
    + (ui.reorder ? '' : `<button class="ctile add" id="addCat">${icoBox('plus', 'var(--ink2)')}<span class="nm">חדשה</span></button>`);
  $$('#themeSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S.settings.theme));
  $$('#palSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === (S.settings.pal || 'emerald')));
  $$('#wsSeg button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === +S.settings.weekStart));
  $$('#langSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === (S.settings.lang || 'he')));
  if (document.activeElement !== $('#bdVal')) $('#bdVal').value = S.settings.billingDay;
  paintUiIcons($('#v-settings'));
}

/* ---------------- routing ---------------- */
const effTheme = () => { const t = S && S.settings.theme; if (t === 'light' || t === 'dark') return t; const v = document.documentElement.dataset.theme; if (v === 'light' || v === 'dark') return v; return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; };
function applyTheme() {
  const t = S && S.settings.theme;
  document.documentElement.style.colorScheme = t === 'light' || t === 'dark' ? t : '';
  const dark = effTheme() === 'dark', b = $('#themeBtn');
  document.documentElement.dataset.mode = dark ? 'dark' : 'light';
  document.documentElement.dataset.pal = (S && S.settings.pal) || 'emerald';
  requestAnimationFrame(() => { const bg = getComputedStyle(document.body).backgroundColor; document.querySelectorAll('meta[name=theme-color]').forEach(m => m.content = bg); });
  if (b) { b.innerHTML = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${UI[dark ? 'sun' : 'moon']}</svg>`; b.setAttribute('aria-label', dark ? 'מעבר למצב בהיר' : 'מעבר למצב כהה'); b.title = b.getAttribute('aria-label'); }
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyTheme());
// remembered view: period type (and custom range) + which balance date to show
function syncView() {
  const v = S.settings.view;
  if (!ui.viewApplied && (v || Store.ready)) {
    ui.viewApplied = true;
    if (v) { if (v.mode) ui.mode = v.mode; if (v.custom) ui.custom = v.custom; if (v.mode === 'range' && !v.custom) ui.mode = 'month'; ui.balKind = v.bal === 'today' && !S.settings.balFollow ? 'end' : (v.bal || 'end'); S.settings.balFollow = 1; ui.balPick = v.balPick || null; if (v.acct && acctById(v.acct)) ui.acct = v.acct; }
  }
  const t0 = today(), k = ui.balKind || 'end';
  ui.balDate = k === 'today' ? t0 : k === 'bill' ? C.billingDate(+S.settings.billingDay, C.addDays(t0, 1)) : k === 'date' ? ui.balPick : null;
  if (!ui.viewApplied) return;
  const nv = { mode: ui.mode, custom: ui.mode === 'range' ? ui.custom : null, bal: k, balPick: k === 'date' ? ui.balPick : null, acct: ui.acct || null };
  if (JSON.stringify(nv) !== JSON.stringify(v || {})) { S.settings.view = nv; Store.touch([], true); }
}
function render() {
  if (!S) return;
  syncView();
  if (!document.body.classList.contains('arranging')) { applyLayout('home'); applyLayout('insights'); }
  ensureSeries(horizon());
  const lg = S.settings.lang === 'en' ? 'en' : 'he';
  if ((document.documentElement.lang === 'en') !== (lg === 'en') || !render.done) { applyLang(lg); render.done = true; }
  applyTheme();
  $$('.tab').forEach(b => b.setAttribute('aria-current', b.dataset.tab === ui.tab ? 'page' : 'false'));
  requestAnimationFrame(() => window.placeTabPill?.());
  for (const id of ['home', 'tx', 'insights', 'settings']) $('#v-' + id).hidden = ui.tab !== id;
  $('#fab').hidden = ui.tab !== 'home';
  document.documentElement.classList.remove('homefit');
  if (ui.tab === 'home') renderHome(); else if (ui.tab === 'tx') renderTx(); else if (ui.tab === 'insights') renderInsights(); else renderSettings();
}
const TAB_ORDER = ['home', 'tx', 'insights', 'settings'];
function go(tab) {
  const was = ui.tab; ui.tab = tab; if (location.hash !== '#' + tab) history.replaceState(null, '', tab === 'home' ? location.pathname + location.search : '#' + tab);
  render();
  // reset scroll now and again after layout settles (iOS keeps the old offset otherwise)
  const top = toTop;
  top(); requestAnimationFrame(() => requestAnimationFrame(top));
  if (tab !== was && !RM()) document.querySelector(`.tab[data-tab="${tab}"] svg`)?.animate([{ transform: 'scale(.7) translateY(3px)' }, { transform: 'none' }], { duration: 420, easing: SPRING });
  const d = TAB_ORDER.indexOf(tab) - TAB_ORDER.indexOf(was), v = $('#v-' + tab);
  if (d && v && !RM()) { const x = (isLtr() ? 1 : -1) * Math.sign(d) * 36; v.animate([{ transform: `translateX(${x}px)`, opacity: .35 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: EASE }); }
}
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (['tx', 'insights', 'settings', 'home'].includes(h) && h !== ui.tab) { ui.tab = h; render(); } });

/* ---------------- quick add / edit ---------------- */
function lastAcct(t) { const id = (S.settings.lastAcct || {})[t] || S.settings.defAcct; const a = acctById(id); return a && !a.arch ? id : (S.accts.find(x => !x.arch) || S.accts[0]).id; }
function openEntry({ type = 'e', cat = null, tx = null, preset = null } = {}) {
  const t0 = today();
  const dr = tx ? { ...tx, amt: String(tx.a) } : {
    t: type, c: cat, ac: lastAcct(type), to: null, n: '', amt: '0',
    d: type === 'e' && S.settings.lastDateMode === 'bill' ? C.billingDate(+S.settings.billingDay, t0) : t0
  };
  if (preset) Object.assign(dr, preset, preset.a ? { amt: String(preset.a) } : {});
  const sr0 = tx && tx.sr ? seriesById(tx.sr) : null;
  dr.rep = dr.rep || !!sr0; dr.repEnd = sr0 ? sr0.end || null : dr.repEnd || null;
  if (dr.t === 'x' && !dr.to) dr.to = S.accts.find(a => !a.arch && a.id !== dr.ac)?.id || null;
  let step = cat || tx ? 'keys' : 'keys';
  openSheet(ctx => {
    const el = ctx.el;
    const draw = () => {
      const bill = C.billingDate(+S.settings.billingDay, t0);
      const dateChips = [['היום', t0], [`ביום החיוב (${D(bill).getDate()}.${D(bill).getMonth() + 1})`, bill]];
      const custom = !dateChips.some(x => x[1] === dr.d);
      const c = dr.c && catById(dr.c), a = acctById(dr.ac), b = dr.to && acctById(dr.to);
      const [ip, fp] = dr.amt.split('.'); const amtTxt = fmt0.format(+ip) + (fp !== undefined ? '.' + fp : '');
      const notes = noteSuggestions(dr);
      const ttl = { e: ['הוצאה חדשה', 'עריכת הוצאה'], i: ['הכנסה חדשה', 'עריכת הכנסה'], x: ['העברה בין חשבונות', 'עריכת העברה'] }[dr.t][tx ? 1 : 0];
      const ttl2 = !tx && preset && preset.rep ? (dr.t === 'i' ? 'הכנסה חוזרת' : 'חיוב חוזר') : sr0 ? (dr.t === 'i' ? 'עריכת הכנסה חוזרת' : 'עריכת חיוב חוזר') : ttl;
      el.innerHTML = head(ttl2, 'ביטול', tx ? 'שמירה' : '') + `<div class="body qa">
        <div class="amt ${dr.t}" id="amtView" aria-live="polite"><span class="num"><span class="cur">₪</span>${esc(amtTxt)}</span></div>
        <div class="pick">${dr.t === 'x'
          ? (() => {
            // chips keep their places; tapping the arrow flips the direction (dr.xrev = arrow points back)
            const ca = `<button class="chip" data-pa="ac">${a ? icoBox(a.icon, a.color) + esc(a.name) : 'מחשבון…'}</button>`, cb = `<button class="chip" data-pa="to">${b ? icoBox(b.icon, b.color) + esc(b.name) : 'לחשבון…'}</button>`;
            const arrow = `<button class="xarrowb" data-swapx aria-label="החלפת כיוון ההעברה"><svg class="xarrow${dr.xrev ? ' rev' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>`;
            return dr.xrev ? cb + arrow + ca : ca + arrow + cb;
          })()
          : `${step === 'keys' && c ? `<button class="chip" data-step="cats">${icoBox(c.icon, c.color) + esc(c.name)}</button>` : ''}<button class="chip" data-pa="ac">${a ? icoBox(a.icon, a.color) + esc(a.name) : 'חשבון'}</button>`}</div>
        <div class="dates" role="group" aria-label="תאריך">${dateChips.map(([l, v]) => `<button class="chip${dr.d === v ? ' on' : ''}" data-dt="${v}">${esc(l)}</button>`).join('')}<button class="chip${custom ? ' on' : ''}" data-cal="1"><svg class="i" viewBox="0 0 24 24" aria-hidden="true">${UI['calendar-days']}</svg>${custom ? esc(dfShort.format(D(dr.d))) : 'תאריך אחר'}</button></div>
        <div class="rep">${!tx || !tx.ex ? `<button class="chip${dr.rep ? ' on' : ''}" data-rep="1" aria-pressed="${!!dr.rep}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true">${UI.repeat}</svg>חוזר כל חודש</button>${dr.rep ? `<button class="chip" data-repend="1">${dr.repEnd ? 'עד ' + esc(dfShort.format(D(dr.repEnd))) : 'ללא תאריך סיום'}<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${UI['chevron-down']}</svg></button>` : ''}` : '<span class="repx">שונה מהסדרה החוזרת</span>'}</div>
        <label class="note"><input class="field" id="noteIn" placeholder="הערה (לא חובה)" value="${esc(dr.n || '')}" list="noteList" autocomplete="off" enterkeyhint="done"><datalist id="noteList">${notes.map(n => `<option value="${esc(n)}">`).join('')}</datalist></label>
        ${step === 'cats' && dr.t !== 'x' ? catGrid(dr) : keypad(dr, !!tx)}
        ${tx ? `<button class="btn block danger" data-act="del" style="margin-top:12px"><svg class="i" data-ui="trash-2"></svg>${sr0 ? 'מחיקת החיוב הזה' : 'מחיקת התנועה'}</button>` : ''}
        ${sr0 ? `<button class="btn block danger" data-act="delsr" style="margin-top:8px"><svg class="i" data-ui="repeat"></svg>מחיקת החיוב החוזר כולו</button>` : ''}
      </div>`;
      paintUiIcons(el);
    };
    const shake = () => { const v = el.querySelector('#amtView'); v.classList.remove('shake'); void v.offsetWidth; v.classList.add('shake'); };
    const amount = () => Math.round(parseFloat(dr.amt) * 100) / 100 || 0;
    const save = async () => {
      if (dr._saving) return;
      const a = amount();
      if (!(a > 0)) { shake(); return; }
      if (dr.t !== 'x' && !dr.c) { step = 'cats'; draw(); return; }
      if (dr.t === 'x' && (!dr.ac || !dr.to || dr.ac === dr.to)) { toast('צריך לבחור שני חשבונות שונים'); return; }
      dr.n = (el.querySelector('#noteIn')?.value || '').trim();
      const vals = { d: dr.d, t: dr.t, a, c: dr.t === 'x' ? null : dr.c, ac: dr.ac, to: dr.t === 'x' ? dr.to : null, n: dr.n };
      // recurring: new series, an occurrence of one, or a plain transaction turned into one
      if (!tx && dr.rep) { const sr = newSeries(vals, dr.repEnd); ctx.close(); render(); toast(`נוסף ${dr.t === 'i' ? 'תקבול' : 'חיוב'} חוזר: ${money(a)} בכל ${sr.day} לחודש`); return; }
      if (tx && !tx.sr && dr.rep) { S.tx = S.tx.filter(x => x.id !== tx.id); Store.touch([tx.d]); newSeries(vals, dr.repEnd); ctx.close(); render(); toast('התנועה הפכה לחוזרת'); return; }
      if (tx && sr0) {
        const same = k => (vals[k] || null) === (tx[k] || null);
        const changed = !['d', 't', 'a', 'c', 'ac', 'to', 'n'].every(same);
        const endChanged = (dr.repEnd || null) !== (sr0.end || null);
        if (!dr.rep) { if (!await ask({ title: 'להפסיק את החזרה?', body: 'החיוב הזה יישאר, וכל החיובים שאחריו יימחקו.', ok: 'הפסקה', danger: true })) return; endSeriesAt(sr0, tx, true); if (changed) applyOne(tx, vals); ctx.close(); render(); toast('החזרה הופסקה'); return; }
        if (!changed && !endChanged) { ctx.close(); return; }
        if (!changed && endChanged) { sr0.end = dr.repEnd; trimSeries(sr0); ctx.close(); render(); toast('תאריך הסיום עודכן'); return; }
        const scope = await askChoice({ title: 'לשנות חיוב חוזר', body: 'על מה להחיל את השינוי?', options: [{ v: 'one', l: 'רק החיוב הזה' }, { v: 'future', l: 'החיוב הזה וכל העתידיים' }] });
        if (!scope) return;
        if (scope === 'one') applyOne(tx, vals); else changeFuture(sr0, tx, vals, dr.repEnd);
        ctx.close(); render(); toast(scope === 'one' ? 'החיוב הזה עודכן' : 'הסדרה עודכנה מהחיוב הזה והלאה'); return;
      }
      const rec = clean({ id: tx ? tx.id : C.uid('t'), d: dr.d, t: dr.t, a, c: dr.t === 'x' ? null : dr.c, ac: dr.ac, to: dr.t === 'x' ? dr.to : null, n: dr.n });
      const months = [rec.d];
      if (tx) { const i = S.tx.findIndex(x => x.id === tx.id); months.push(S.tx[i].d); S.tx[i] = rec; }
      else S.tx.push(rec);
      S.tx.sort((x, y) => x.d < y.d ? 1 : x.d > y.d ? -1 : 0);
      S.settings.lastAcct = { ...(S.settings.lastAcct || {}), [dr.t]: dr.ac };
      if (dr.t === 'e' && !tx) S.settings.lastDateMode = dr.d === C.billingDate(+S.settings.billingDay, t0) && dr.d !== t0 ? 'bill' : 'today';
      dr._saving = true;
      Store.touch(months, true);
      await confirmBtn(el.querySelector('.go'));
      ctx.close(); render(); if (!tx) flashIn(`[data-tx="${rec.id}"]`);
      const c = rec.c && catById(rec.c);
      if (tx) toast('התנועה עודכנה');
      else toast(`${rec.t === 'x' ? 'ההעברה נשמרה' : (rec.t === 'e' ? 'נוספה הוצאה' : 'נוספה הכנסה') + ': ' + money(a) + (c ? ' ב' + c.name : '')}`, 'ביטול', async () => { await animateOut(`[data-tx="${rec.id}"]`); S.tx = S.tx.filter(x => x.id !== rec.id); Store.touch([rec.d]); render(); toast('ההוספה בוטלה'); });
    };
    const press = k => {
      let s = dr.amt;
      if (k === 'del') s = s.length > 1 ? s.slice(0, -1) : '0';
      else if (k === '.') { if (!s.includes('.')) s += '.'; }
      else { if (s.includes('.') && s.split('.')[1].length >= 2) { shake(); return; } if (s.replace('.', '').length >= 9) { shake(); return; } s = s === '0' ? k : s + k; }
      dr.amt = s;
      const v = el.querySelector('#amtView .num'); const [i, f] = s.split('.');
      v.innerHTML = `<span class="cur">₪</span>${esc(fmt0.format(+i) + (f !== undefined ? '.' + f : ''))}`;
      const go = el.querySelector('[data-act="go"]'); if (go) go.disabled = false;
    };
    draw();
    el.addEventListener('click', async e => {
      const b = e.target.closest('button,label'); if (!b) return;
      const ds = b.dataset;
      if (ds.act === 'close') return ctx.close();
      if (ds.act === 'ok' || ds.act === 'go') return save();
      if (ds.act === 'delsr' && sr0) { if (await deleteSeries(sr0)) ctx.close(); return; }
      if (ds.act === 'del' && sr0) { const scope = await askChoice({ title: 'למחוק חיוב חוזר', body: 'מה למחוק?', danger: true, options: [{ v: 'one', l: 'רק את החיוב הזה' }, { v: 'future', l: 'את החיוב הזה וכל העתידיים' }] }); if (!scope) return; if (scope === 'one') { (sr0.skip = sr0.skip || []).push(tx.sk); S.tx = S.tx.filter(x => x.id !== tx.id); Store.touch([tx.d], true); } else endSeriesAt(sr0, tx, false); ctx.close(); render(); toast(scope === 'one' ? 'החיוב נמחק' : 'הסדרה נמחקה מהחיוב הזה והלאה'); return; }
      if (ds.rep) { dr.n = el.querySelector('#noteIn').value; dr.rep = !dr.rep; return draw(); }
      if (ds.repend) { dr.n = el.querySelector('#noteIn').value; openMenu(b, [{ v: 'none', l: 'ללא תאריך סיום', icon: 'repeat', on: !dr.repEnd }, { v: 'pick', l: dr.repEnd ? 'עד ' + dfShort.format(D(dr.repEnd)) : 'תאריך סיום…', icon: 'calendar-days', on: !!dr.repEnd }], v => { if (v === 'none') { dr.repEnd = null; draw(); } else openCalendar({ title: 'החיוב האחרון', value: dr.repEnd || C.addDays(dr.d, 335), onPick: d => { dr.repEnd = d < dr.d ? dr.d : d; draw(); } }); }); return; }
      if (ds.act === 'del') {
        const old = tx; ctx.close(); await animateOut(`[data-tx="${old.id}"]`);
        S.tx = S.tx.filter(x => x.id !== old.id); Store.touch([old.d]); render();
        toast('התנועה נמחקה', 'ביטול', () => { S.tx.push(old); S.tx.sort((x, y) => x.d < y.d ? 1 : x.d > y.d ? -1 : 0); Store.touch([old.d]); render(); flashIn(`[data-tx="${old.id}"]`); });
        return;
      }
      if (ds.k) return press(ds.k);
      if (ds.ty) { dr.n = el.querySelector('#noteIn').value; if (dr.t !== ds.ty) { dr.t = ds.ty; dr.c = null; if (dr.t === 'x' && !dr.to) dr.to = S.accts.find(a => !a.arch && a.id !== dr.ac)?.id || null; if (dr.t !== 'e' && dr.d !== t0 && dr.d !== C.addDays(t0, -1)) dr.d = t0; } step = 'keys'; return draw(); }
      if (ds.step) { dr.n = el.querySelector('#noteIn').value; step = ds.step; return draw(); }
      if (ds.newc) { dr.n = el.querySelector('#noteIn').value; openCatEditor(null, dr.t, nid => { dr.c = nid; step = 'keys'; draw(); }); return; }
      if (ds.pc && !tx && !(amount() > 0)) { shake(); return; }
      if (ds.pc) { dr.c = ds.pc; dr.n = el.querySelector('#noteIn').value; if (amount() > 0 && !tx) return save(); step = 'keys'; return draw(); }
      if (ds.cal) { dr.n = el.querySelector('#noteIn').value; openCalendar({ title: 'תאריך התנועה', value: dr.d, onPick: d => { dr.d = d; draw(); } }); return; }
      if (ds.dt) { dr.d = ds.dt; dr.n = el.querySelector('#noteIn').value; return draw(); }
      if (ds.swapx != null) {
        if (b._spin) return; b._spin = true; dr.n = el.querySelector('#noteIn').value;
        const done = () => { [dr.ac, dr.to] = [dr.to, dr.ac]; dr.xrev = !dr.xrev; draw(); };
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
        b.classList.add('flip'); b.addEventListener('animationend', done, { once: true }); setTimeout(() => { if (b.isConnected) done(); }, 700);
        return;
      }
      if (ds.pa) { dr.n = el.querySelector('#noteIn').value; pickAcct(dr[ds.pa], id => { dr[ds.pa] = id; draw(); }, ds.pa === 'to' ? 'לחשבון' : dr.t === 'x' ? 'מחשבון' : 'חשבון'); }
    });
    el.addEventListener('keydown', e => {
      if (e.target.id === 'noteIn') { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } return; }
      if (/^[0-9]$/.test(e.key)) { press(e.key); e.preventDefault(); }
      else if (e.key === '.' || e.key === ',') press('.');
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Enter' && !e.target.closest('button')) save();
    });
  });
}
// the categories this person reaches for most lately, for one-tap saving
function recentCats(type, cur) {
  const since = C.addDays(today(), -75), cnt = new Map();
  for (const t of S.tx) { if (t.d < since) break; if (t.t === type && t.c) cnt.set(t.c, (cnt.get(t.c) || 0) + 1); }
  let ids = [...cnt.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]).filter(id => { const c = catById(id); return c && !c.arch; }).slice(0, 6);
  if (ids.length < 4) ids = [...new Set([...ids, ...activeCats(type).map(c => c.id)])].slice(0, 6);
  if (cur && !ids.includes(cur)) ids = [cur, ...ids.slice(0, 5)];
  return ids.map(catById).filter(Boolean);
}
function keypad(dr, editing) {
  const k = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'];
  const label = dr.t === 'x' ? 'שמירת ההעברה' : dr.c || editing ? 'שמירה' : 'כל הקטגוריות';
  const quick = dr.t === 'x' ? '' : `<div class="rcats" role="group" aria-label="קטגוריות אחרונות">${recentCats(dr.t, dr.c).map(c => `<button data-pc="${c.id}" class="${dr.c === c.id ? 'sel' : ''}" style="--c:${esc(c.color)}" aria-pressed="${dr.c === c.id}">${icoBox(c.icon, c.color)}<span>${esc(c.name)}</span></button>`).join('')}</div>`;
  return quick + `<div class="keys">${k.map(x => x === 'del' ? `<button class="fn" data-k="del" aria-label="מחיקת ספרה"><svg class="i" data-ui="delete"></svg></button>` : `<button data-k="${x}"${x === '.' ? ' class="fn" aria-label="נקודה עשרונית"' : ''}>${x}</button>`).join('')}</div>
    ${editing ? '' : `<button class="btn ${dr.t === 'x' || dr.c ? 'primary ' : ''}block go" data-act="go">${label}</button>`}`;
}
function catGrid(dr) {
  return `<button class="back" data-step="keys"><svg class="i" data-ui="chevron-right"></svg>חזרה לסכום</button><div class="cgrid">${activeCats(dr.t).map(c => `<button data-pc="${c.id}" class="${dr.c === c.id ? 'sel' : ''}" style="--c:${esc(c.color)}">${icoBox(c.icon, c.color)}<span>${esc(c.name)}</span></button>`).join('')}</div>`;
}
function noteSuggestions(dr) {
  const cnt = new Map(); let n = 0;
  for (const t of S.tx) { if (n > 600) break; if (t.t !== dr.t || !t.n) continue; if (dr.c && t.c !== dr.c) continue; n++; cnt.set(t.n, (cnt.get(t.n) || 0) + 1); }
  return [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]);
}
function pickAcct(cur, cb, title = 'חשבון', withAll = false, at = null) {
  openSheet(ctx => {
    const t = at || today();
    ctx.el.innerHTML = head(title, 'סגירה') + `<div class="body"><div class="group">${withAll ? `<button class="row${!cur ? ' cur' : ''}" data-pick="" aria-current="${!cur}"><span class="ic" style="--c:var(--tint)">${svg('wallet')}</span><div class="grow"><span class="t1">כל החשבונות</span></div><span class="end num${C.balance(S, t) < -0.004 ? ' neg' : ''}">${money(C.balance(S, t))}${!cur ? svg('check') : ''}</span></button>` : ''}${S.accts.filter(a => !a.arch || a.id === cur).map(a => `<button class="row${cur === a.id ? ' cur' : ''}" data-pick="${a.id}" aria-current="${cur === a.id}">${icoBox(a.icon, a.color)}<div class="grow"><span class="t1">${esc(a.name)}</span>${a.arch ? '<span class="t2">לא פעיל</span>' : ''}</div><span class="end num${C.acctBalance(S, a.id, t) < -0.004 ? ' neg' : ''}">${money(C.acctBalance(S, a.id, t))}${cur === a.id ? svg('check') : ''}</span></button>`).join('')}</div>
      <button class="btn block" data-act="manage" style="margin-top:12px"><svg class="i" viewBox="0 0 24 24">${UI['sliders-horizontal']}</svg>ניהול חשבונות</button></div>`;
    ctx.el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.act === 'close') return ctx.close(); if (b.dataset.act === 'manage') { ctx.close(); openAcctManager(); return; } if ('pick' in b.dataset) { ctx.close(); cb(b.dataset.pick || null); } });
  });
}
function pickFrom(title, options, cur, cb) {
  openSheet(ctx => {
    ctx.el.innerHTML = head(title, 'סגירה') + `<div class="body"><div class="group">${options.map(o => `<button class="row${o.ic ? '' : ' plain'}${o.v === cur ? ' cur' : ''}" data-v="${esc(o.v)}" aria-current="${o.v === cur}">${o.ic || ''}<div class="grow"><span class="t1">${esc(o.l)}</span></div>${o.v === cur ? `<span style="color:var(--tint)">${svg('check')}</span>` : ''}</button>`).join('')}</div></div>`;
    ctx.el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.act === 'close') return ctx.close(); if ('v' in b.dataset) { ctx.close(); cb(b.dataset.v); } });
  });
}
function pickDate(title, cur, cb) { openCalendar({ title, value: cur, onPick: cb }); }
function pickRange(from, to, cb, title = 'טווח תאריכים') {
  let f = from || '', t = to || '';
  openSheet(ctx => {
    const draw = () => {
      ctx.el.innerHTML = head(title, 'ביטול', 'אישור') + `<div class="body" style="padding-bottom:12px"><div class="group">
        <button class="row plain" data-end="f"><div class="grow"><span class="t1">מתאריך</span></div><span class="end">${f ? esc(dfDayY.format(D(f))) : 'בחירה'}<svg class="i chev" viewBox="0 0 24 24">${UI['chevron-left']}</svg></span></button>
        <button class="row plain" data-end="t"><div class="grow"><span class="t1">עד תאריך</span></div><span class="end">${t ? esc(dfDayY.format(D(t))) : 'בחירה'}<svg class="i chev" viewBox="0 0 24 24">${UI['chevron-left']}</svg></span></button></div></div>`;
    };
    draw();
    ctx.el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.act === 'close') return ctx.close();
      if (b.dataset.end) { const k = b.dataset.end; openCalendar({ title: k === 'f' ? 'מתאריך' : 'עד תאריך', value: (k === 'f' ? f : t) || today(), onPick: d => { if (k === 'f') f = d; else t = d; draw(); } }); return; }
      if (b.dataset.act === 'ok') { if (f && t && f > t) [f, t] = [t, f]; ctx.close(); cb(f, t); }
    });
  });
}

/* ---------------- popover menu (iOS-style, anchored to the control) ---------------- */
function openMenu(anchor, items, onPick) {
  // second tap on the same control closes the menu instead of reopening it
  if (anchor._menu) { anchor._menu.dispatchEvent(new Event('dismiss')); return; }
  if (anchor._closedAt && Date.now() - anchor._closedAt < 450) return;
  document.querySelector('.pop')?.dispatchEvent(new Event('dismiss'));
  const m = document.createElement('div'); m.className = 'pop'; m.setAttribute('role', 'menu');
  m.innerHTML = items.map((it, i) => `${it.sep ? '<div class="pop-sep"></div>' : ''}<button role="menuitemradio" aria-checked="${!!it.on}" data-i="${i}"><span class="pop-chk">${it.on ? `<svg class="i" viewBox="0 0 24 24">${UI.check}</svg>` : ''}</span><span class="pop-t"><span>${esc(it.l)}</span>${it.sub ? `<span class="pop-s">${esc(it.sub)}</span>` : ''}</span>${it.icon ? `<svg class="i pop-ic" viewBox="0 0 24 24">${UI[it.icon] || (BANK[it.icon] && BANK[it.icon].s) || ''}</svg>` : ''}</button>`).join('');
  document.body.append(m);
  const r = anchor.getBoundingClientRect(), W = innerWidth, H = innerHeight, mw = Math.min(280, W - 24);
  m.style.width = mw + 'px';
  const right = isLtr() ? Math.max(12, W - Math.min(W - 12, r.left + mw)) : Math.max(12, Math.min(W - r.right, W - mw - 12));
  m.style.right = right + 'px';
  const mh = m.offsetHeight, below = r.bottom + 8 + mh < H - 12;
  m.style.top = (below ? r.bottom + 8 : Math.max(12, r.top - 8 - mh)) + 'px';
  m.style.transformOrigin = `${mw - Math.max(0, (W - right) - r.right) - 20}px ${below ? '0' : '100%'}`;
  requestAnimationFrame(() => m.classList.add('on'));
  anchor.setAttribute('aria-expanded', 'true'); anchor._menu = m;
  const close = () => { if (anchor._menu !== m) return; anchor._menu = null; m.classList.remove('on'); anchor.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', outside, true); removeEventListener('scroll', close, true); removeEventListener('resize', close); document.removeEventListener('keydown', key, true); setTimeout(() => m.remove(), 180); };
  const outside = e => { if (!m.contains(e.target)) { close(); if (anchor.contains(e.target)) anchor._closedAt = Date.now(); } };
  const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); anchor.focus(); } const bs = [...m.querySelectorAll('button')], i = bs.indexOf(document.activeElement); if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); } if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); } };
  m.addEventListener('dismiss', close);
  m.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; close(); onPick(items[+b.dataset.i].v); });
  setTimeout(() => { document.addEventListener('pointerdown', outside, true); addEventListener('scroll', close, true); addEventListener('resize', close); }, 0);
  document.addEventListener('keydown', key, true);
  (m.querySelector('[aria-checked="true"]') || m.querySelector('button')).focus({ preventScroll: true });
}

/* ---------------- calendar ---------------- */
function openCalendar({ title = 'בחירת תאריך', value, onPick }) {
  const t0 = today(); let sel = value || t0, view = sel.slice(0, 7);
  openSheet(ctx => {
    const el = ctx.el;
    const draw = () => {
      const [y, m] = view.split('-').map(Number), ws = +S.settings.weekStart;
      const off = (new Date(y, m - 1, 1).getDay() - ws + 7) % 7, n = new Date(y, m, 0).getDate();
      const has = new Set(); for (const x of S.tx) if (x.d.slice(0, 7) === view) has.add(x.d);
      const bill = C.billingDate(+S.settings.billingDay, C.addDays(t0, 1));
      let cells = '';
      for (let i = 0; i < off; i++) cells += '<span class="cd pad" aria-hidden="true"></span>';
      for (let d = 1; d <= n; d++) {
        const iso = view + '-' + String(d).padStart(2, '0');
        cells += `<button class="cd${iso === sel ? ' sel' : ''}${iso === t0 ? ' today' : ''}${has.has(iso) ? ' has' : ''}" data-day="${iso}" aria-label="${esc(dfDayY.format(D(iso)))}"${iso === sel ? ' aria-pressed="true"' : ''}>${d}</button>`;
      }
      // always six weeks of rows, so every month takes the same height
      for (let i = off + n; i < 42; i++) cells += '<span class="cd pad" aria-hidden="true"></span>';
      const wds = []; for (let i = 0; i < 7; i++) wds.push(dfWd.format(new Date(2024, 0, 7 + ((i + ws) % 7))));
      el.innerHTML = head(title, 'ביטול') + `<div class="body cal">
        <div class="cal-h"><button data-mv="-1" aria-label="חודש קודם"><svg class="i" viewBox="0 0 24 24">${UI['chevron-right']}</svg></button><h4>${esc(monthName(view))}</h4><button data-mv="1" aria-label="חודש הבא"><svg class="i" viewBox="0 0 24 24">${UI['chevron-left']}</svg></button></div>
        <div class="cal-g">${wds.map(w => `<span class="wd">${esc(w)}</span>`).join('')}${cells}</div>
        <div class="cal-q"><button class="chip" data-day="${t0}">היום</button><button class="chip" data-day="${bill}">יום החיוב הבא (${D(bill).getDate()}.${D(bill).getMonth() + 1})</button></div>
        <p class="cal-n">נקודה מתחת ליום מסמנת שיש בו תנועות.</p></div>`;
    };
    draw();
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.act === 'close') return ctx.close();
      if (b.dataset.mv) { view = monthAdd(view, +b.dataset.mv); draw(); return; }
      if (b.dataset.day) { sel = b.dataset.day; ctx.close(); onPick(sel); }
    });
    let x0 = null; el.addEventListener('touchstart', e => { if (e.target.closest('.cal-g')) x0 = e.touches[0].clientX; }, { passive: true });
    el.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) { view = monthAdd(view, (dx > 0) !== isLtr() ? 1 : -1); draw(); } });
  });
}

/* ---------------- category editor with icon bank ---------------- */
function openCatEditor(id, type, onSaved) {
  const c0 = id ? catById(id) : null;
  const d = c0 ? { ...c0 } : { type: type || ui.catType, name: '', icon: 'tag', color: C.PALETTE[S.cats.length % C.PALETTE.length] };
  let q = '';
  openSheet(ctx => {
    const el = ctx.el;
    const bankHtml = () => Object.entries(BANK).filter(([k, v]) => !q || v.q.includes(q) || k.includes(q.toLowerCase())).map(([k, v]) => `<button data-icon="${k}" aria-pressed="${d.icon === k}" aria-label="${esc(isLtr() ? k.replace(/-/g, ' ') : v.q.split(' ')[0])}" style="--c:${esc(d.color)}">${svg(k)}</button>`).join('') || '<div class="sub" style="grid-column:1/-1;padding:12px">לא נמצא איור. נסה מילה אחרת.</div>';
    el.innerHTML = head(c0 ? 'עריכת קטגוריה' : 'קטגוריה חדשה', 'ביטול', 'שמירה') + `<div class="body ed">
      <div class="preview" id="pv">${icoBox(d.icon, d.color, 'lg')}</div>
      ${c0 ? '' : `<div class="seg" id="tySeg"><button data-ct="e" aria-pressed="${d.type === 'e'}">הוצאה</button><button data-ct="i" aria-pressed="${d.type === 'i'}">הכנסה</button></div>`}
      <label class="lb" for="cn">שם</label><input class="field" id="cn" value="${esc(d.name)}" maxlength="28" placeholder="למשל: חיות מחמד" autocomplete="off" ${c0 ? '' : 'autofocus'}>
      <label class="lb">צבע</label><div class="sw" id="sw">${C.PALETTE.map(col => `<button data-col="${col}" style="--c:${col}" aria-pressed="${d.color === col}" aria-label="צבע ${col}"></button>`).join('')}</div>
      <label class="lb" for="iq">איור</label><div class="search"><svg class="i" viewBox="0 0 24 24">${UI.search}</svg><input class="field" id="iq" type="search" placeholder="חיפוש: קפה, רכב, חיות…" autocomplete="off"></div>
      <div class="bank" id="bank">${bankHtml()}</div>
      ${c0 ? `<button class="btn block danger" data-act="delcat" style="margin-top:18px"><svg class="i" data-ui="trash-2"></svg>מחיקת הקטגוריה</button>` : ''}
      <div style="height:8px"></div></div>`;
    paintUiIcons(el);
    const refresh = () => { el.querySelector('#pv').innerHTML = icoBox(d.icon, d.color, 'lg'); el.querySelector('#bank').innerHTML = bankHtml(); el.querySelectorAll('#sw button').forEach(b => b.setAttribute('aria-pressed', b.dataset.col === d.color)); };
    el.querySelector('#iq').addEventListener('input', e => { q = e.target.value.trim(); el.querySelector('#bank').innerHTML = bankHtml(); });
    el.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return; const ds = b.dataset;
      if (ds.act === 'close') return ctx.close();
      if (ds.icon) { d.icon = ds.icon; return refresh(); }
      if (ds.col) { d.color = ds.col; return refresh(); }
      if (ds.ct) { d.type = ds.ct; el.querySelectorAll('#tySeg button').forEach(x => x.setAttribute('aria-pressed', x.dataset.ct === d.type)); return; }
      if (ds.act === 'ok') {
        const name = el.querySelector('#cn').value.trim();
        if (!name) { el.querySelector('#cn').focus(); toast('צריך לתת לקטגוריה שם'); return; }
        if (S.cats.some(x => x.type === d.type && x.name === name && x.id !== id)) { toast('כבר יש קטגוריה בשם הזה'); return; }
        let nid = id;
        if (c0) Object.assign(c0, { name, icon: d.icon, color: d.color });
        else { nid = C.uid('c'); S.cats.push({ id: nid, type: d.type, name, icon: d.icon, color: d.color }); }
        Store.touch([], true); ctx.close(); render(); toast(c0 ? 'הקטגוריה עודכנה' : 'הקטגוריה נוספה');
        onSaved && onSaved(nid);
      }
      if (ds.act === 'delcat') deleteCat(c0, ctx);
    });
  });
}
async function deleteCat(c, ctx) {
  const n = S.tx.filter(t => t.c === c.id).length;
  if (!n) {
    if (!await ask({ title: `למחוק את "${c.name}"?`, ok: 'מחיקה', danger: true })) return;
    S.cats = S.cats.filter(x => x.id !== c.id); delete S.budgets[c.id]; Store.touch([], true); ctx.close(); render(); toast('הקטגוריה נמחקה'); return;
  }
  const others = S.cats.filter(x => x.type === c.type && x.id !== c.id);
  if (!others.length) { toast('אי אפשר למחוק את הקטגוריה האחרונה מסוג זה'); return; }
  pickFrom(`לאן להעביר ${n.toLocaleString('he-IL')} תנועות?`, others.map(o => ({ v: o.id, l: o.name, ic: icoBox(o.icon, o.color) })), null, async target => {
    const tc = catById(target);
    if (!await ask({ title: `למחוק את "${c.name}"?`, body: `${n.toLocaleString('he-IL')} התנועות שלה יעברו ל"${tc.name}".`, ok: 'מחיקה והעברה', danger: true })) return;
    const months = []; for (const t of S.tx) if (t.c === c.id) { t.c = target; months.push(t.d); }
    S.cats = S.cats.filter(x => x.id !== c.id); delete S.budgets[c.id];
    Store.touch(months, true); ctx.close(); render(); toast('הקטגוריה נמחקה והתנועות הועברו');
  });
}

/* ---------------- account editor ---------------- */
function openAcctEditor(id, onDone) {
  const a0 = id ? acctById(id) : null;
  const d = a0 ? { ...a0 } : { name: '', icon: 'wallet', color: C.PALETTE[S.accts.length % C.PALETTE.length], initial: 0, arch: false };
  const top = ['wallet', 'credit-card', 'landmark', 'piggy-bank', 'coins', 'banknote', 'hand-coins', 'trending-up', 'briefcase', 'house', 'store', 'smartphone'];
  let q = '';
  openSheet(ctx => {
    const el = ctx.el;
    const bankHtml = () => { const keys = [...top, ...Object.keys(BANK).filter(k => !top.includes(k))].filter(k => BANK[k] && (!q || BANK[k].q.includes(q) || k.includes(q.toLowerCase()))); return keys.map(k => `<button data-icon="${k}" aria-pressed="${d.icon === k}" aria-label="${esc(isLtr() ? k.replace(/-/g, ' ') : BANK[k].q.split(' ')[0])}" style="--c:${esc(d.color)}">${svg(k)}</button>`).join('') || '<div class="sub" style="grid-column:1/-1;padding:12px">לא נמצא סמל. נסה מילה אחרת.</div>'; };
    const draw = () => {
      el.innerHTML = head(a0 ? 'עריכת חשבון' : 'חשבון חדש', 'ביטול', 'שמירה') + `<div class="body ed">
        <div class="preview">${icoBox(d.icon, d.color, 'lg')}</div>
        <label class="lb" for="an">שם</label><input class="field" id="an" value="${esc(d.name)}" maxlength="28" autocomplete="off" placeholder="למשל: כרטיס אשראי">
        <label class="lb" for="ai">יתרת פתיחה</label><input class="field num" id="ai" inputmode="decimal" value="${d.initial || ''}" placeholder="0" style="text-align:right">
        <label class="lb">צבע</label><div class="sw">${C.PALETTE.map(col => `<button data-col="${col}" style="--c:${col}" aria-pressed="${d.color === col}" aria-label="צבע"></button>`).join('')}</div>
        <label class="lb" for="aq">סמל</label><div class="search"><svg class="i" viewBox="0 0 24 24">${UI.search}</svg><input class="field" id="aq" type="search" placeholder="חיפוש: בנק, כרטיס, חיסכון…" autocomplete="off" value="${esc(q)}"></div>
        <div class="bank" id="abank">${bankHtml()}</div>
        <div class="group" style="margin-top:16px"><div class="row plain"><div class="grow"><span class="t1">חשבון פעיל</span><span class="t2">חשבון לא פעיל לא מופיע בהוספה מהירה, אבל נשאר בהיסטוריה וביתרות</span></div><button class="switch" role="switch" aria-checked="${!d.arch}" data-sw="1" aria-label="חשבון פעיל"></button></div></div>
        ${a0 ? `<button class="btn block danger" data-act="delacct" style="margin-top:16px"><svg class="i" data-ui="trash-2"></svg>מחיקת החשבון</button>` : ''}</div>`;
      paintUiIcons(el);
    };
    const keep = () => { d.name = el.querySelector('#an').value; d.initial = parseFloat(el.querySelector('#ai').value) || 0; };
    draw();
    el.addEventListener('input', e => { if (e.target.id === 'aq') { q = e.target.value.trim(); el.querySelector('#abank').innerHTML = bankHtml(); } });
    el.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return; const ds = b.dataset;
      if (ds.act === 'close') return ctx.close();
      if (ds.icon) { keep(); d.icon = ds.icon; return draw(); }
      if (ds.col) { keep(); d.color = ds.col; return draw(); }
      if (ds.sw) { d.arch = !d.arch; b.setAttribute('aria-checked', !d.arch); return; }
      if (ds.act === 'ok') {
        keep(); const name = d.name.trim(); if (!name) { toast('צריך לתת לחשבון שם'); return; }
        const rec = { name, icon: d.icon, color: d.color, initial: Math.round(d.initial * 100) / 100, arch: !!d.arch };
        if (S.accts.some(x => x.name === name && x.id !== id)) { toast('כבר יש חשבון בשם הזה'); return; }
        if (a0) Object.assign(a0, rec); else S.accts.push({ id: C.uid('a'), ...rec });
        Store.touch([], true); ctx.close(); render(); toast(a0 ? 'החשבון עודכן' : 'החשבון נוסף');
        onDone && onDone();
      }
      if (ds.act === 'delacct') {
        const n = S.tx.filter(t => t.ac === id || t.to === id).length;
        const drop = () => { S.accts = S.accts.filter(x => x.id !== id); if (ui.acct === id) ui.acct = null; if (S.settings.defAcct === id) S.settings.defAcct = (S.accts.find(x => !x.arch) || S.accts[0] || {}).id; };
        if (!n) { if (await ask({ title: `למחוק את "${a0.name}"?`, ok: 'מחיקה', danger: true })) { drop(); Store.touch([], true); ctx.close(); render(); toast('החשבון נמחק'); onDone && onDone(); } return; }
        const others = S.accts.filter(x => x.id !== id);
        if (!others.length) { toast('אי אפשר למחוק את החשבון האחרון'); return; }
        pickFrom(`לאן להעביר ${n.toLocaleString('he-IL')} תנועות?`, others.map(o => ({ v: o.id, l: o.name, ic: icoBox(o.icon, o.color) })), null, async target => {
          const ta = acctById(target);
          if (!await ask({ title: `למחוק את "${a0.name}"?`, body: `${n.toLocaleString('he-IL')} התנועות שלו יעברו ל"${ta.name}". העברות בין שני החשבונות האלה יימחקו. במקום זה אפשר להפוך את החשבון ללא פעיל.`, ok: 'מחיקה והעברה', danger: true })) return;
          const months = [];
          for (const t of S.tx) { if (t.ac === id) { t.ac = target; months.push(t.d); } if (t.to === id) { t.to = target; months.push(t.d); } }
          S.tx = S.tx.filter(t => !(t.t === 'x' && t.ac && t.ac === t.to));
          ta.initial = Math.round(((ta.initial || 0) + (a0.initial || 0)) * 100) / 100;
          drop(); Store.touch(months, true); ctx.close(); render(); toast('החשבון נמחק והתנועות הועברו'); onDone && onDone();
        });
      }
    });
  });
}

function openAcctManager() {
  openSheet(ctx => {
    const el = ctx.el;
    const draw = () => {
      const t = today();
      el.innerHTML = head('חשבונות', 'סגירה') + `<div class="body"><div class="group">${S.accts.map(a => `<div class="row"><button class="acc-open" data-ea="${a.id}">${icoBox(a.icon, a.color)}<span class="grow"><span class="t1">${esc(a.name)}</span><span class="t2 num" style="direction:rtl">${a.arch ? 'לא פעיל' : money(C.acctBalance(S, a.id, t))}</span></span></button><button class="switch" role="switch" aria-checked="${!a.arch}" data-tog="${a.id}" aria-label="${esc(a.name)} פעיל"></button></div>`).join('')}</div>
        <button class="btn block" data-act="add" style="margin-top:12px"><svg class="i" viewBox="0 0 24 24">${UI.plus}</svg>חשבון חדש</button>
        <p class="note" style="margin:10px 4px 4px">לחיצה על חשבון פותחת עריכה: שם, סמל, צבע, יתרת פתיחה ומחיקה.</p></div>`;
    };
    draw();
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.act === 'close') return ctx.close();
      if (b.dataset.act === 'add') return openAcctEditor(null, draw);
      if (b.dataset.ea) return openAcctEditor(b.dataset.ea, draw);
      if (b.dataset.tog) {
        const a = acctById(b.dataset.tog), active = S.accts.filter(x => !x.arch).length;
        if (!a.arch && active <= 1) { toast('צריך להשאיר לפחות חשבון פעיל אחד'); return; }
        a.arch = !a.arch; b.setAttribute('aria-checked', !a.arch); Store.touch([], true); render(); draw();
      }
    });
  });
}

/* ---------------- import / export ---------------- */
async function download(name, text, type) {
  let dl = null; try { dl = await (window.claude?.use?.('downloads') ?? null); } catch {}
  if (dl) { try { await dl.save({ filename: name, data: new Blob([text], { type }) }); toast('הקובץ מוכן להורדה'); return; } catch (e) { if (e && /cancel|declin|abort/i.test(String(e.code || e.message))) return; } }
  // outside Claude (the home-screen app): the share sheet saves to Files; else a plain download
  try { const f = new File([text], name, { type }); if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: name }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  try { const u = URL.createObjectURL(new Blob([text], { type })), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); toast('הקובץ ירד'); return; } catch {}
  try { await navigator.clipboard.writeText(text); toast('אין כאן אפשרות להוריד קבצים, אז התוכן הועתק ללוח'); } catch { toast('לא הצלחתי להוריד או להעתיק את הקובץ'); }
}
// the home-screen version keeps working offline
if ('serviceWorker' in navigator && /github\.io$/.test(location.hostname)) {
  // a new version takes over: reload once so the screen shows it
  const had = !!navigator.serviceWorker.controller; let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloaded && !sheets.length) { reloaded = true; location.reload(); } });
  addEventListener('load', () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    // check for an update whenever the app comes back to the screen
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {}));
}
const stamp = () => today().replace(/-/g, '');
function doImport(text) {
  const before = new Set(S.tx.map(t => t.id));
  try {
    const r = C.importMonefy(text, S);
    const months = S.tx.filter(t => !before.has(t.id)).map(t => t.d);
    Store.touch(months, true); render();
    const extra = [r.newCats.length ? `${r.newCats.length} קטגוריות חדשות` : '', r.newAccts.length ? `${r.newAccts.length} חשבונות חדשים` : ''].filter(Boolean).join(', ');
    ask({ title: r.added ? `נוספו ${r.added.toLocaleString('he-IL')} תנועות` : 'לא נמצאו תנועות חדשות', body: `${r.skipped ? r.skipped.toLocaleString('he-IL') + ' כבר היו קיימות ודולגו.' : ''}${extra ? ' נוצרו ' + extra + '.' : ''}`, ok: 'אישור', cancel: 'סגירה' });
  } catch (e) { ask({ title: 'הייבוא לא הצליח', body: e.message || 'הקובץ לא נקרא', ok: 'אישור', cancel: 'סגירה' }); }
}
function readFile(input, cb) { const f = input.files && input.files[0]; input.value = ''; if (!f) return; const r = new FileReader(); r.onload = () => cb(String(r.result)); r.readAsText(f, 'utf-8'); }

/* ---------------- events ---------------- */
// tab bar: tap a tab, or slide a finger along the bar and let go on the one you want
{ const bar = $('.tabbar'), pill = document.createElement('span'); pill.className = 'tabpill'; bar.prepend(pill);
  const tabs = () => [...bar.querySelectorAll('.tab')];
  const place = (el, cx) => { if (!el) return; const r = el.getBoundingClientRect(), br = bar.getBoundingClientRect(), w = Math.min(r.width, 96); const x = (cx ?? r.left + r.width / 2) - br.left - w / 2; pill.style.width = w + 'px'; pill.style.transform = `translateX(${Math.max(4, Math.min(br.width - w - 4, x))}px)`; };
  const settle = () => place(tabs().find(t => t.getAttribute('aria-current') === 'page'));
  window.placeTabPill = settle;
  let drag = null, skipClick = false;
  const under = x => tabs().reduce((best, t) => { const r = t.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - x); return !best || d < best.d ? { t, d } : best; }, null).t;
  bar.addEventListener('pointerdown', e => { if (e.button > 0) return; drag = { id: e.pointerId, x0: e.clientX, hot: under(e.clientX), moved: false }; bar.setPointerCapture(e.pointerId); });
  bar.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.abs(e.clientX - drag.x0) < 6) return;
    if (!drag.moved) { drag.moved = true; bar.classList.add('dragging'); }
    const t = under(e.clientX); place(t, e.clientX);
    if (t !== drag.hot) { drag.hot = t; navigator.vibrate?.(5); }
    tabs().forEach(x => x.classList.toggle('hot', x === t));
  });
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return; const { hot, moved } = drag; drag = null;
    bar.classList.remove('dragging'); tabs().forEach(x => x.classList.remove('hot'));
    if (e.type === 'pointerup' && hot) { skipClick = true; setTimeout(() => skipClick = false, 400); if (hot.dataset.tab !== ui.tab || !moved) go(hot.dataset.tab); }
    settle();
  };
  bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
  bar.addEventListener('click', e => { if (skipClick) return; const b = e.target.closest('.tab'); if (b) go(b.dataset.tab); });
  addEventListener('resize', settle);
}
// moving between periods: the figures slide in from the side the new period lies on
const step = dir => {
  const p = curPeriod(); if (p.mode === 'all' || p.mode === 'range') return;
  ui.anchor = C.shift(p, dir, +S.settings.weekStart).a; ui.sel = null; ui.noFlip = true; render();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const from = (dir > 0) === isLtr() ? 'swap-r' : 'swap-l';
  for (const el of [$('#pText'), $('#balCard'), $('#pace'), $('#ring'), $('#brk')]) { if (!el) continue; el.classList.remove('swap-l', 'swap-r'); void el.offsetWidth; el.classList.add(from); }
};
$('#prevP').onclick = () => step(-1); $('#nextP').onclick = () => step(1);
$('#goToday').onclick = () => {
  const dir = curPeriod().from > today() ? -1 : 1; ui.anchor = today(); ui.mode = 'day'; ui.sel = null; ui.noFlip = true; render();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const from = (dir > 0) === isLtr() ? 'swap-r' : 'swap-l';
  for (const el of [$('#pText'), $('#balCard'), $('#ring'), $('#brk')]) { if (!el) continue; el.classList.remove('swap-l', 'swap-r'); void el.offsetWidth; el.classList.add(from); }
};
$('#pLabel').addEventListener('click', e => {
  const m = ui.mode, set = v => { ui.mode = v; ui.sel = null; ui.anchor = ui.anchor || today(); render(); };
  openMenu(e.currentTarget, [
    { v: 'day', l: 'יום', on: m === 'day' }, { v: 'week', l: 'שבוע', on: m === 'week' }, { v: 'month', l: 'חודש', on: m === 'month' }, { v: 'year', l: 'שנה', on: m === 'year' },
    { v: 'all', l: 'כל התקופה', on: m === 'all' }, { v: 'range', l: 'טווח תאריכים…', icon: 'calendar-days', on: m === 'range' },
    { v: 'today', l: 'חזרה להיום', icon: 'sun', sep: true }, { v: 'jump', l: 'מעבר לתאריך…', icon: 'calendar-days' }
  ], v => {
    if (v === 'range') { const p = curPeriod(); pickRange(p.mode === 'all' ? '' : p.from, p.mode === 'all' ? '' : p.to, (f, t) => { if (!f || !t) return; ui.mode = 'range'; ui.custom = { from: f, to: t }; ui.sel = null; render(); }); }
    else if (v === 'today') { ui.anchor = today(); ui.mode = 'day'; ui.sel = null; render(); }
    else if (v === 'jump') pickDate('מעבר לתאריך', ui.anchor, d => { ui.anchor = d; if (ui.mode === 'all' || ui.mode === 'range') ui.mode = 'day'; ui.sel = null; render(); });
    else set(v);
  });
});
// pointing at a category row lights its slice in the donut
$('#brk').addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const r = e.target.closest('[data-brk]'); if (r && r.dataset.brk !== 'xfer') preview(r.dataset.brk); });
$('#brk').addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') preview(null); });
$('#balDateBtn').onclick = e => {
  const t0 = today(), bill = C.billingDate(+S.settings.billingDay, C.addDays(t0, 1)), k = ui.balKind || 'end';
  const custom = k === 'date' && ui.balPick;
  openMenu(e.currentTarget, [
    { v: 'end', l: ui.mode === 'day' ? 'היום המוצג' : 'סוף התקופה המוצגת', icon: 'calendar-days', on: k === 'end' },
    { v: 'today', l: 'היום', sub: dfDM.format(D(t0)), icon: 'sun', on: k === 'today' },
    { v: 'bill', l: 'יום החיוב הבא', sub: dfDM.format(D(bill)), icon: 'credit-card', on: k === 'bill' },
    { v: 'pick', l: custom ? 'תאריך אחר: ' + dfDM.format(D(ui.balPick)) : 'תאריך אחר…', icon: 'calendar-days', on: !!custom, sep: true }
  ], v => { if (v === 'pick') pickDate('יתרה נכון לתאריך', ui.balPick || bill, d => { ui.balKind = 'date'; ui.balPick = d; render(); }); else { ui.balKind = v; render(); } });
};
// swipe between periods (RTL: finger moving right shows the next period)
// swipe anywhere on the home page to move between periods
{ let x0 = null, y0 = null; const r = $('#v-home');
  r.addEventListener('touchstart', e => { if (e.touches.length > 1 || sheets.length || document.body.classList.contains('arranging') || e.target.closest('.fab,input,.swr')) { x0 = null; return; } const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; }, { passive: true });
  r.addEventListener('touchend', e => { if (x0 == null) return; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) step((dx > 0) !== isLtr() ? 1 : -1); }); }
// hover preview (mouse only): show a category's figures while the pointer rests on it
function preview(id) {
  if (ui.hov === id) return; ui.hov = id;
  const T = ui.lastT, d = $('#ring .donut'); if (!T || !d) return;
  const cats = activeCats(ui.dtype), total = ui.dtype === 'e' ? T.exp : T.inc, f = id || ui.sel;
  d.querySelector('svg').outerHTML = donut(cats, T.byCat, total, f);
  d.querySelector('.dc').innerHTML = donutCenter(T, cats, f);
}
$('#ring').addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const c = e.target.closest('[data-cat],[data-seg]'); if (c) preview(c.dataset.cat || c.dataset.seg); });
$('#ring').addEventListener('pointerout', e => { if (e.pointerType !== 'mouse') return; const c = e.target.closest('[data-cat],[data-seg]'); if (c && !c.contains(e.relatedTarget)) { const n = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('[data-cat],[data-seg]'); preview(n ? (n.dataset.cat || n.dataset.seg) : null); } });
{ let lp = null, lpFired = false;
  $('#ring').addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; const c = e.target.closest('[data-cat]'); if (!c) return; lpFired = false; lp = setTimeout(() => { lpFired = true; preview(c.dataset.cat); navigator.vibrate?.(8); }, 380); });
  const end = () => { clearTimeout(lp); if (lpFired) setTimeout(() => preview(null), 900); };
  $('#ring').addEventListener('pointerup', end); $('#ring').addEventListener('pointercancel', end);
  $('#ring').addEventListener('click', e => { if (lpFired) { lpFired = false; e.stopImmediatePropagation(); } }, true);
  $('#ring').addEventListener('contextmenu', e => { if (e.target.closest('[data-cat]')) e.preventDefault(); }); }
$('#ring').addEventListener('focusin', e => { const c = e.target.closest('[data-cat]'); if (c && c.matches(':focus-visible')) preview(c.dataset.cat); });
$('#ring').addEventListener('focusout', e => { if (!e.relatedTarget || !e.relatedTarget.closest('[data-cat]')) preview(null); });
$('#ring').addEventListener('click', e => {
  const seg = e.target.closest('[data-seg]'); if (seg) { ui.sel = ui.sel === seg.dataset.seg ? null : seg.dataset.seg; ui.hov = null; renderHome(); return; }
  if (e.target.closest('#dcBtn')) { const flip = !ui.sel; if (ui.sel) ui.sel = null; else ui.dtype = ui.dtype === 'e' ? 'i' : 'e'; renderHome(); if (flip && !RM()) { $('#dcBtn .k svg')?.animate([{ transform: 'rotate(-180deg) scale(.6)' }, { transform: 'none' }], { duration: 420, easing: SPRING }); $('#dcBtn .v')?.animate([{ transform: 'translateY(6px)', opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: EASE }); } return; }
  const ad = e.target.closest('[data-addsel]'); if (ad) { openEntry({ type: ui.dtype, cat: ad.dataset.addsel }); return; }
  const c = e.target.closest('[data-cat]'); if (c) { ui.sel = ui.sel === c.dataset.cat ? null : c.dataset.cat; ui.hov = null; renderHome(); document.querySelector(`[data-cat="${c.dataset.cat}"]`)?.focus({ preventScroll: true }); return; }
  const n = e.target.closest('[data-newcat]'); if (n) { openCatEditor(null, n.dataset.newcat); return; }
  if (e.target.closest('[data-allcats]')) pickFrom('קטגוריה', activeCats(ui.dtype).map(c => ({ v: c.id, l: c.name, ic: icoBox(c.icon, c.color) })), null, id => openEntry({ type: ui.dtype, cat: id }));
});
$('#addExp').onclick = () => openEntry({ type: 'e' });
$('#addInc').onclick = () => openEntry({ type: 'i' });
$('#addTr').onclick = () => openEntry({ type: 'x' });
$('#acctBtn').onclick = () => pickAcct(ui.acct, id => { ui.acct = id; render(); }, 'חשבון', true, ui.balUntil);
const accAnim = {};
$('#brk').addEventListener('click', e => {
  const tx = e.target.closest('[data-tx]'); if (tx) { const t = S.tx.find(x => x.id === tx.dataset.tx); if (t) openEntry({ tx: t }); return; }
  const all = e.target.closest('[data-allin]'); if (all) { const p = curPeriod(); ui.f = { q: '', type: ui.dtype, cat: all.dataset.allin, acct: ui.acct || '', from: p.mode === 'all' ? '' : p.from, to: p.mode === 'all' ? '' : p.to }; ui.shown = 120; go('tx'); return; }
  const b = e.target.closest('[data-brk]'); if (!b) return;
  const id = b.dataset.brk; ui.open = ui.open || new Set();
  const acc = document.getElementById('acc-' + id), run = accAnim[id];
  if (run && run.closing) { // tapped again while closing: turn around from where it is
    run.closing = false; run.reverse(); b.classList.add('open'); b.setAttribute('aria-expanded', 'true'); return;
  }
  if (ui.open.has(id)) {
    b.classList.remove('open'); b.setAttribute('aria-expanded', 'false');
    if (!acc || RM()) { ui.open.delete(id); renderHome(); return; }
    const h = acc.getBoundingClientRect().height; if (run) run.cancel();
    const a = acc.animate([{ height: h + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 260, easing: EASE, fill: 'forwards' });
    a.closing = true; accAnim[id] = a;
    a.onfinish = () => { if (accAnim[id] !== a) return; delete accAnim[id]; if (a.closing) { ui.open.delete(id); renderHome(); } else a.cancel(); };
  } else {
    ui.open.add(id); renderHome(); const nb = document.querySelector(`[data-brk="${id}"]`); nb?.focus({ preventScroll: true });
    const na = document.getElementById('acc-' + id);
    if (na && !RM()) { const h = na.scrollHeight; const a = na.animate([{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }], { duration: 320, easing: EASE }); accAnim[id] = a; a.onfinish = () => { if (accAnim[id] === a) delete accAnim[id]; }; }
  }
});
$('#welcomeImport').onclick = () => $('#fileCsv').click();

let qT; $('#q').addEventListener('input', e => { clearTimeout(qT); qT = setTimeout(() => { ui.f.q = e.target.value; ui.shown = 120; renderTx(); }, 160); });
$('#fchips').addEventListener('click', e => {
  const b = e.target.closest('[data-fc]'); if (!b) return; const k = b.dataset.fc, f = ui.f;
  const set = v => { ui.shown = 120; renderTx(); };
  if (k === 'clear') { ui.f = { q: '', type: '', cat: '', acct: '', from: '', to: '' }; return set(); }
  if (k === 'type') pickFrom('סוג', [{ v: '', l: 'הכול' }, { v: 'e', l: 'הוצאות' }, { v: 'i', l: 'הכנסות' }, { v: 'x', l: 'העברות' }], f.type, v => { f.type = v; if (v === 'x') f.cat = ''; set(); });
  if (k === 'cat') pickFrom('קטגוריה', [{ v: '', l: 'כל הקטגוריות' }, ...S.cats.filter(c => !f.type || c.type === f.type).map(c => ({ v: c.id, l: c.name + (f.type ? '' : c.type === 'i' ? ' (הכנסה)' : ''), ic: icoBox(c.icon, c.color) }))], f.cat, v => { f.cat = v; set(); });
  if (k === 'acct') pickFrom('חשבון', [{ v: '', l: 'כל החשבונות' }, ...S.accts.map(a => ({ v: a.id, l: a.name, ic: icoBox(a.icon, a.color) }))], f.acct, v => { f.acct = v; set(); });
  if (k === 'range') pickRange(f.from, f.to, (a, b2) => { f.from = a; f.to = b2; set(); });
});
$('#txsum').addEventListener('click', e => { if (!e.target.closest('#foldAll')) return; const allShut = ui.dayMode === 'closed' && !ui.dayEx.size; ui.dayMode = allShut ? 'open' : 'closed'; ui.dayEx = new Set(); renderTx(); });
$('#txlist').addEventListener('click', e => { if (e.target.closest('#futBtn')) { ui.showFuture = !ui.showFuture; renderTx(); return; } const dh = e.target.closest('[data-day]'); if (dh) { const d = dh.dataset.day; ui.dayEx.has(d) ? ui.dayEx.delete(d) : ui.dayEx.add(d); renderTx(); return; } const b = e.target.closest('[data-tx]'); if (!b) return; const t = S.tx.find(x => x.id === b.dataset.tx); if (t) openEntry({ tx: t }); });
$('#moreBtn').onclick = () => { ui.shown += 200; renderTx(); };

$('#insPrev').onclick = () => { ui.insMonth = monthAdd(ui.insMonth, -1); renderInsights(); };
$('#insNext').onclick = () => { ui.insMonth = monthAdd(ui.insMonth, 1); renderInsights(); };
$('#bud').addEventListener('click', e => { const b = e.target.closest('[data-budc]'); if (b) openBudget(b.dataset.budc); });
// swipe a recurring row to reveal delete (toward the reading end: right in Hebrew, left in English)
{ let sw = null, openRow = null;
  const shut = () => { if (openRow) { openRow.style.transform = ''; openRow.parentElement.classList.remove('open'); openRow.parentElement.style.setProperty('--rv', 0); openRow = null; } };
  const rec = $('#rec');
  rec.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; const r = e.target.closest('.swr > .row'); if (!r) return; if (openRow && openRow !== r) shut(); sw = { r, x0: e.clientX, y0: e.clientY, base: openRow === r ? 96 : 0, on: false }; });
  rec.addEventListener('pointermove', e => {
    if (!sw) return; const dir = isLtr() ? -1 : 1, dx = (e.clientX - sw.x0) * dir, dy = e.clientY - sw.y0;
    if (!sw.on) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; } if (Math.abs(dx) < 8) return; sw.on = true; sw.r.style.transition = 'none'; sw.r.parentElement.classList.add('moving'); }
    const x = Math.max(0, Math.min(140, sw.base + dx)); sw.r.style.transform = `translateX(${x * dir}px)`; sw.x = x;
    sw.r.parentElement.style.setProperty('--rv', Math.min(1.45, x / 96).toFixed(3));
  });
  const end = () => { if (!sw) return; const { r, on, x } = sw; sw = null; if (!on) return; const w = r.parentElement; w.classList.remove('moving'); r.style.transition = ''; r.dataset.swiped = '1'; setTimeout(() => delete r.dataset.swiped, 50);
    if (x > 60) { const dir = isLtr() ? -1 : 1; r.style.transform = `translateX(${96 * dir}px)`; w.classList.add('open'); w.style.setProperty('--rv', 1); openRow = r; navigator.vibrate?.(6); } else { r.style.transform = ''; w.classList.remove('open'); w.style.setProperty('--rv', 0); if (openRow === r) openRow = null; } };
  rec.addEventListener('pointerup', end); rec.addEventListener('pointercancel', end);
  rec.addEventListener('click', e => { const r = e.target.closest('.swr > .row'); if (r && (r.dataset.swiped || openRow === r)) { e.stopImmediatePropagation(); if (openRow === r && !r.dataset.swiped) shut(); } }, true);
  document.addEventListener('pointerdown', e => { if (openRow && !e.target.closest('.swr.open')) shut(); });
  rec.addEventListener('click', async e => { const g = e.target.closest('[data-delsug]'); if (g) { e.stopImmediatePropagation(); shut(); removeSug(g.dataset.delsug); return; } const d = e.target.closest('[data-delsr]'); if (!d) return; e.stopImmediatePropagation(); const sr = seriesById(d.dataset.delsr); shut(); if (sr) await deleteSeries(sr); }, true);
}
$('#rec').addEventListener('click', e => { const t = e.target.closest('[data-tx]'); if (t) { const x = S.tx.find(y => y.id === t.dataset.tx); if (x) openEntry({ tx: x }); return; } const g = e.target.closest('[data-sug]'); if (g) seriesFromSuggestion(g.dataset.sug); });
$('#addRule').onclick = () => openEntry({ type: 'e', preset: { rep: true } });

$('#applyBud').onclick = () => { const s = C.suggestBudgets(S, today().slice(0, 7)); for (const x of s) S.budgets[x.c] = x.sug; Store.touch([], true); renderInsights(); toast(`נקבעו ${s.length} תקציבים. אפשר לשנות כל אחד מהם`); };
$('#clearBud').onclick = async () => { if (await ask({ title: 'לנקות את כל התקציבים?', ok: 'ניקוי', danger: true })) { S.budgets = {}; Store.touch([], true); renderInsights(); } };

$('#impBtn').onclick = () => $('#fileCsv').click();
$('#fileCsv').onchange = e => readFile(e.target, doImport);
$('#expJson').onclick = () => { const { _pending, ...data } = S; download(`MyMoney-backup-${stamp()}.json`, JSON.stringify(data), 'application/json'); };
$('#expCsv').onclick = () => download(`monefy-export-${stamp()}.csv`, '\uFEFF' + C.exportMonefy(S), 'text/csv');
$('#restBtn').onclick = () => $('#fileJson').click();
$('#welcomeRestore').onclick = () => $('#fileJson').click();
$('#fileJson').onchange = e => readFile(e.target, async text => {
  let data; try { data = JSON.parse(text); if (!Array.isArray(data.tx) || !Array.isArray(data.cats)) throw 0; } catch { ask({ title: 'זה לא קובץ גיבוי של האפליקציה', ok: 'אישור', cancel: 'סגירה' }); return; }
  if (!await ask({ title: 'לשחזר מהגיבוי?', body: `כל הנתונים הנוכחיים יוחלפו ב-${data.tx.length.toLocaleString('he-IL')} התנועות שבקובץ.`, ok: 'שחזור', danger: true })) return;
  S = normalize(data); Store.markAll(); Store.writeLocal(); render(); toast('הנתונים שוחזרו');
});
// final guard for wiping: a fresh random code the person must type back
function askCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = new Uint32Array(6); crypto.getRandomValues(r);
  const code = [...r].map(n => abc[n % abc.length]).join('');
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'dlg'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-labelledby', 'wipeT');
    d.innerHTML = `<div class="box wide"><div class="warn"><svg class="i" viewBox="0 0 24 24" aria-hidden="true">${UI['triangle-alert'] || UI['circle-alert']}</svg></div><h4 id="wipeT">אישור אחרון</h4><p>כדי למחוק את כל הנתונים, הקלד את הקוד:</p><div class="code" data-keep aria-label="${code.split('').join(' ')}">${code}</div><input class="cin" type="text" maxlength="6" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" aria-label="הקלדת הקוד"><div class="acts"><button data-r="0">ביטול</button><button data-r="1" class="danger" disabled>מחיקת הכול</button></div></div>`;
    const inp = d.querySelector('.cin'), ok = d.querySelector('[data-r="1"]');
    const done = v => { d.remove(); res(v); };
    inp.addEventListener('input', () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); ok.disabled = inp.value !== code; });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !ok.disabled) done(true); });
    d.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) done(b.dataset.r === '1'); else if (e.target === d) done(false); });
    d.addEventListener('keydown', e => { if (e.key === 'Escape') done(false); });
    document.body.append(d); inp.focus();
  });
}
$('#wipeBtn').onclick = async () => {
  const n = S.tx.length.toLocaleString('he-IL');
  if (!await ask({ title: 'למחוק את כל הנתונים?', body: `${n} תנועות, כל הקטגוריות וכל החשבונות יימחקו לצמיתות. כדאי להוריד גיבוי לפני כן.`, ok: 'המשך', danger: true })) return;
  if (!await ask({ title: 'בטוח?', body: 'אי אפשר לשחזר אחרי זה בלי קובץ גיבוי.', ok: 'כן, להמשיך', danger: true })) return;
  if (!await askCode()) return;
  const months = S.tx.map(t => t.d); S = normalize(C.emptyState()); Store.allowShrink = true; Store.touch(months, true); Store.markAll(); render(); toast('כל הנתונים נמחקו');
};
$('#acctList').addEventListener('click', e => { const b = e.target.closest('[data-acct]'); if (b) openAcctEditor(b.dataset.acct); });
$('#addAcct').onclick = () => openAcctEditor(null);
$('#catTypeSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { ui.catType = b.dataset.t; renderSettings(); } });
$('#reorderBtn').onclick = () => { ui.reorder = !ui.reorder; renderSettings(); };
// 11 · drag tiles to reorder categories (in "סידור" mode); arrows still work
(() => {
  const box = $('#catList'); let d = null;
  box.addEventListener('pointerdown', e => {
    if (!ui.reorder || e.button > 0 || e.target.closest('button')) return;
    const tile = e.target.closest('.ctile'); if (!tile) return;
    const r = tile.getBoundingClientRect();
    d = { tile, id: tile.querySelector('[data-mv]')?.dataset.mv, x0: e.clientX, y0: e.clientY, ox: r.left, oy: r.top, moved: false };
    box.setPointerCapture(e.pointerId);
  });
  box.addEventListener('pointermove', e => {
    if (!d) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.moved) { if (Math.hypot(dx, dy) < 6) return; d.moved = true; d.tile.classList.add('lift'); navigator.vibrate?.(8); }
    // follow the finger from wherever the tile now sits in the grid
    const r = d.tile.getBoundingClientRect(), cur = new DOMMatrix(getComputedStyle(d.tile).transform);
    const baseX = r.left - cur.m41, baseY = r.top - cur.m42;
    d.tile.style.transform = `translate(${d.ox + dx - baseX}px,${d.oy + dy - baseY}px) scale(1.08)`;
    // hit-test against where tiles really sit in the grid (ignore their glide animations)
    const slot = t => { const r = t.getBoundingClientRect(), m = new DOMMatrix(getComputedStyle(t).transform); return { left: r.left - m.m41, top: r.top - m.m42, right: r.right - m.m41, bottom: r.bottom - m.m42 }; };
    const tiles = [...box.querySelectorAll('.ctile')];
    const over = tiles.find(t => { if (t === d.tile) return false; const q = slot(t); return e.clientX >= q.left && e.clientX <= q.right && e.clientY >= q.top && e.clientY <= q.bottom; });
    if (!over) return;
    const first = new Map(tiles.map(t => [t, slot(t)]));
    box.insertBefore(d.tile, tiles.indexOf(over) > tiles.indexOf(d.tile) ? over.nextSibling : over);
    if (!RM()) tiles.forEach(t => { if (t === d.tile) return; const a = first.get(t); t.getAnimations().forEach(x => x.cancel()); const b = t.getBoundingClientRect(); if (a.left !== b.left || a.top !== b.top) t.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: 'none' }], { duration: 240, easing: EASE }); });
    const r2 = d.tile.getBoundingClientRect(), c2 = new DOMMatrix(getComputedStyle(d.tile).transform);
    d.tile.style.transform = `translate(${d.ox + dx - (r2.left - c2.m41)}px,${d.oy + dy - (r2.top - c2.m42)}px) scale(1.08)`;
  });
  const end = () => {
    if (!d) return; const { tile, moved } = d; d = null; if (!moved) return;
    const order = [...box.querySelectorAll('[data-mv][data-d="-1"]')].map(b => b.dataset.mv);
    const others = S.cats.filter(c => c.type !== ui.catType), mine = order.map(id => S.cats.find(c => c.id === id)).filter(Boolean);
    const out = []; let k = 0; for (const c of S.cats) out.push(c.type === ui.catType ? mine[k++] : c);
    S.cats = out.length === S.cats.length && mine.length + others.length === S.cats.length ? out : S.cats;
    const r = tile.getBoundingClientRect();
    tile.classList.remove('lift'); tile.style.transform = '';
    const r2 = tile.getBoundingClientRect();
    if (!RM()) tile.animate([{ transform: `translate(${r.left - r2.left}px,${r.top - r2.top}px) scale(1.08)` }, { transform: 'none' }], { duration: 300, easing: SPRING });
    Store.touch([], true); setTimeout(renderSettings, RM() ? 0 : 300);
  };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
})();
$('#catList').addEventListener('click', e => {
  const m = e.target.closest('[data-mv]');
  if (m) { const list = S.cats.filter(c => c.type === ui.catType), i = list.findIndex(c => c.id === m.dataset.mv), j = i + +m.dataset.d; const a = S.cats.indexOf(list[i]), b = S.cats.indexOf(list[j]); [S.cats[a], S.cats[b]] = [S.cats[b], S.cats[a]]; Store.touch([], true); renderSettings(); $(`[data-mv="${m.dataset.mv}"][data-d="${m.dataset.d}"]`)?.focus(); return; }
  if (e.target.closest('#addCat')) { openCatEditor(null, ui.catType); return; }
  const b = e.target.closest('[data-ecat]'); if (b) openCatEditor(b.dataset.ecat);
});
$('#palSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.settings.pal = b.dataset.v; Store.touch([], true); render(); });
$('#themeSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.settings.theme = b.dataset.v; Store.touch([], true); render(); });
$('#langSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.dataset.v === (S.settings.lang || 'he')) return; S.settings.lang = b.dataset.v; Store.touch([], true); render(); });
$('#wsSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.settings.weekStart = +b.dataset.v; Store.touch([], true); render(); });
const setBd = v => { S.settings.billingDay = Math.max(1, Math.min(31, v)); Store.touch([], true); renderSettings(); };
const bd = n => setBd((+S.settings.billingDay || 1) + n);
$('#bdMinus').onclick = () => bd(-1); $('#bdPlus').onclick = () => bd(1);
{ const inp = $('#bdVal');
  inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 2); });
  const commit = () => { const v = parseInt(inp.value, 10); if (v >= 1) setBd(v); inp.value = S.settings.billingDay; };
  inp.addEventListener('change', commit);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
  inp.addEventListener('focus', () => inp.select()); }

/* ---------------- arranging blocks ---------------- */
const blocksOf = page => [...document.querySelectorAll(`#v-${page} [data-blk]`)];
function layoutOf(page) {
  const def = blocksOf(page).map(b => b.dataset.blk), saved = (S.settings.layout || {})[page] || [];
  return [...saved.filter(k => def.includes(k)), ...def.filter(k => !saved.includes(k))];
}
function applyLayout(page, order = layoutOf(page)) {
  for (const b of blocksOf(page)) b.style.order = order.indexOf(b.dataset.blk) + 1;
}
function arrange(page) {
  if (document.body.classList.contains('arranging')) return;
  const before = layoutOf(page); let order = [...before];
  document.body.classList.add('arranging');
  const bar = document.createElement('div'); bar.className = 'arrbar'; bar.setAttribute('role', 'toolbar');
  bar.innerHTML = `<span class="t"><b>סידור המסך</b>גוררים או משתמשים בחצים</span><button class="btn" data-a="cancel">ביטול</button><button class="btn primary" data-a="done">סיום</button>`;
  document.body.append(bar);
  const blocks = blocksOf(page);
  const paint = () => {
    applyLayout(page, order);
    for (const b of blocks) { const i = order.indexOf(b.dataset.blk); b.querySelector('.arrt [data-d="-1"]').disabled = i === 0; b.querySelector('.arrt [data-d="1"]').disabled = i === order.length - 1; }
  };
  for (const b of blocks) {
    const t = document.createElement('div'); t.className = 'arrt';
    t.innerHTML = `${icoBox(b.dataset.icon || 'circle-ellipsis', 'var(--tint)')}<span class="nm">${esc(b.dataset.title)}</span><button class="mv" data-d="-1" aria-label="הזזה למעלה"><svg class="i" viewBox="0 0 24 24">${UI['chevron-up']}</svg></button><button class="mv" data-d="1" aria-label="הזזה למטה"><svg class="i" viewBox="0 0 24 24">${UI['chevron-down']}</svg></button><svg class="i grip" viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></g></svg>`;
    b.append(t);
  }
  paint(); toTop();
  // FLIP: blocks glide to their new places
  const flip = (fn, except) => {
    const r0 = new Map(blocks.map(b => [b, b.getBoundingClientRect().top]));
    fn();
    for (const b of blocks) { if (b === except) continue; const d = r0.get(b) - b.getBoundingClientRect().top; if (!d) continue; b.style.transition = 'none'; b.style.transform = `translateY(${d}px)`; requestAnimationFrame(() => { b.style.transition = ''; b.style.transform = ''; }); }
  };
  const move = (k, d) => { const i = order.indexOf(k), j = i + d; if (j < 0 || j >= order.length) return; flip(() => { [order[i], order[j]] = [order[j], order[i]]; paint(); }); navigator.vibrate?.(6); };
  const onClick = e => { const m = e.target.closest('.arrt .mv'); if (m) { e.stopPropagation(); move(m.closest('[data-blk]').dataset.blk, +m.dataset.d); } };
  // drag by the tile: the lifted block follows the finger, the others make room
  let drag = null;
  const down = e => {
    const t = e.target.closest('.arrt'); if (!t || e.target.closest('.mv') || drag) return;
    const b = t.parentElement; e.preventDefault(); t.setPointerCapture(e.pointerId);
    drag = { b, t, id: e.pointerId, y0: e.clientY, top: b.getBoundingClientRect().top };
    b.classList.add('lifted'); navigator.vibrate?.(8);
  };
  const moveP = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const { b } = drag, k = b.dataset.blk;
    const others = blocks.filter(x => x !== b).map(x => ({ k: x.dataset.blk, mid: (r => r.top + r.height / 2)(x.getBoundingClientRect()) })).sort((a, c) => a.mid - c.mid);
    const y = e.clientY;
    const idx = others.filter(o => o.mid < y).length;
    const want = others.map(o => o.k); want.splice(idx, 0, k);
    if (want.join() !== order.join()) flip(() => { order = want; paint(); }, b);
    const natural = b.getBoundingClientRect().top - (parseFloat((b.style.transform.match(/-?[\d.]+/) || [0])[0]) || 0);
    b.style.transform = `translateY(${drag.top + (y - drag.y0) - natural}px)`;
  };
  const up = e => { if (!drag || e.pointerId !== drag.id) return; const { b } = drag; drag = null; b.classList.remove('lifted'); b.style.transition = ''; b.style.transform = ''; };
  const sec = $('#v-' + page);
  sec.addEventListener('click', onClick, true); sec.addEventListener('pointerdown', down); sec.addEventListener('pointermove', moveP); sec.addEventListener('pointerup', up); sec.addEventListener('pointercancel', up);
  const end = save => {
    sec.removeEventListener('click', onClick, true); sec.removeEventListener('pointerdown', down); sec.removeEventListener('pointermove', moveP); sec.removeEventListener('pointerup', up); sec.removeEventListener('pointercancel', up);
    for (const b of blocks) { b.querySelector('.arrt')?.remove(); b.style.transform = ''; }
    bar.remove(); document.body.classList.remove('arranging');
    if (save) { S.settings.layout = { ...(S.settings.layout || {}), [page]: order }; Store.touch([], true); toast('הסדר נשמר'); }
    applyLayout(page, save ? order : before); render();
  };
  bar.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) end(b.dataset.a === 'done'); });
  bar.querySelector('[data-a="done"]').focus({ preventScroll: true });
}
document.addEventListener('click', e => { const b = e.target.closest('[data-arrange]'); if (b) arrange(b.dataset.arrange); });

$('#saveInfo').addEventListener('click', e => { const b = e.currentTarget, t = $('#saveTip'), open = t.hidden; t.hidden = !open; b.setAttribute('aria-expanded', open); });
/* ---------------- boot ---------------- */
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ tab: ui.tab, mode: ui.mode, anchor: ui.anchor, acct: ui.acct, dtype: ui.dtype, balKind: ui.balKind, balPick: ui.balPick, viewApplied: ui.viewApplied, custom: ui.custom }));
function start(d) {
  try { screen.orientation?.lock?.('portrait').catch(() => {}); } catch {}
  Object.assign(ui, d && d.tab ? d : {});
  const h = location.hash.slice(1); if (['tx', 'insights', 'settings'].includes(h)) ui.tab = h;
  const cached = Store.readLocal();
  if (cached) { S = normalize(cached); render(); if (normalize.renamed) { normalize.renamed = false; Store.touch([], true); } }
  else { S = normalize(C.emptyState()); render(); }
  Store.init();
}
addEventListener('claude:export', e => { try { e.detail.setRows('#txlist', filtered().map(t => ({ 'תאריך': t.d, 'סוג': { e: 'הוצאה', i: 'הכנסה', x: 'העברה' }[t.t], 'סכום': t.a, 'קטגוריה': (catById(t.c) || {}).name || '', 'חשבון': (acctById(t.ac) || {}).name || '', 'הערה': t.n || '' }))); } catch {} });
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}

/* no pinch / double-tap zoom (iOS ignores user-scalable=no in some contexts) */
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1 || (e.scale && e.scale !== 1)) e.preventDefault(); }, { passive: false });
