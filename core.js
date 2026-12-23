/* Core data model for the expense tracker: categories, accounts, transactions,
   Monefy CSV import/export, period math and stats. No DOM here, so the same
   file builds the starting data in Node and runs in the page. */
(function (root) {
  'use strict';

  const PALETTE = ['#4A90E2', '#FF9F0A', '#AF52DE', '#34C759', '#FF5C8A', '#32ADE6', '#E6B800', '#8E6CEF', '#FF6B4A', '#14B8A6', '#C27BA0', '#A3B84A', '#7D5BA6', '#C49A6C', '#6E8CA8', '#E05D9C'];

  // The person's own categories, as their Monefy app lists them.
  const DEFAULT_CATS = [
    ['e', 'אוכל בחוץ', 'utensils', '#5FB08E'],
    ['e', 'בגדים', 'shirt', '#AF52DE'],
    ['e', 'בזבוזים', 'shopping-bag', '#C49A6C'],
    ['e', 'בילויים', 'martini', '#FF9F0A'],
    ['e', 'דלק', 'fuel', '#7D5BA6'],
    ['e', 'השקעות', 'hand-coins', '#14B8A6'],
    ['e', 'חיובים חודשיים', 'credit-card', '#8DB33A'],
    ['e', 'חניונים', 'circle-parking', '#F2994A'],
    ['e', 'חסכון', 'piggy-bank', '#E05D9C'],
    ['e', 'טיפוח והגיינה', 'scissors', '#7B7BF5'],
    ['e', 'כושר', 'biceps-flexed', '#32ADE6'],
    ['e', 'משק בית', 'house', '#4A90E2'],
    ['e', 'קניות', 'shopping-basket', '#FF5C8A'],
    ['e', 'שונות', 'tag', '#D9A800'],
    ['e', 'תחביבים', 'smile', '#B07AA1'],
    ['i', 'משכורת', 'briefcase', '#34C759'],
    ['i', 'העברות משק בית', 'users', '#32ADE6'],
    ['i', 'מתנה', 'gift', '#FF5C8A'],
    ['i', 'שונות', 'tag', '#D9A800']
  ];

  const DEFAULT_ACCTS = [
    ['⚠️Emergency Fund', 'piggy-bank', '#E05D9C'],
    ['🏠Home Fund', 'hand-coins', '#FF9F0A'],
    ['👤Checking', 'wallet', '#4A90E2'],
    ['💰חסכון', 'coins', '#14B8A6'],
    ['Isracard⭐️', 'credit-card', '#5B6BD6'],
    ['MAX⭐️', 'credit-card', '#32ADE6'],
    ['ONE ZERO👥', 'credit-card', '#34C759'],
    ['Wolt', 'store', '#32ADE6', true],
    ['מזומן', 'banknote', '#8DB33A', true]
  ];

  // Old categories folded into current ones on import.
  const LEGACY = { 'e|תספורות': 'טיפוח והגיינה', 'e|חו״ל': 'בילויים', 'i|חסכון וולט': 'שונות' };
  const TRANSFER = { ExpenseTransfer: -1, IncomeTransfer: 1 };

  let seq = 0;
  function uid(prefix) {
    seq = (seq + 1) % 1296;
    return (prefix || '') + Date.now().toString(36) + seq.toString(36).padStart(2, '0') + Math.random().toString(36).slice(2, 6);
  }

  function emptyState() {
    return {
      v: 1,
      cats: DEFAULT_CATS.map((c, i) => ({ id: 'c' + i, type: c[0], name: c[1], icon: c[2], color: c[3] })),
      accts: DEFAULT_ACCTS.map((a, i) => ({ id: 'a' + i, name: a[0], icon: a[1], color: a[2], initial: 0, arch: !!a[3] })),
      tx: [],
      budgets: {},
      settings: { theme: 'system', billingDay: 10, weekStart: 0, defAcct: 'a2' }
    };
  }

  // RFC 4180 CSV
  function parseCSV(text) {
    const rows = []; let row = [], f = '', q = false;
    text = text.replace(/^\uFEFF/, '');
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
        else f += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(f); f = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(f); f = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else f += ch;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows;
  }

  function toIso(s) {
    s = String(s).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const p = s.split(/[\/.]/);
    if (p.length !== 3) return null;
    let [m, d, y] = p.map(Number);
    if (y < 100) y += 2000;
    if (!m || !d || !y) return null;
    return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }

  const r2 = n => Math.round(n * 100) / 100;
  const txKey = (t, st) => {
    const ac = st.accts.find(a => a.id === t.ac), to = st.accts.find(a => a.id === t.to), c = st.cats.find(x => x.id === t.c);
    return [t.d, t.t, r2(t.a), ac ? ac.name : '', to ? to.name : '', c ? c.name : '', (t.n || '').trim()].join('|');
  };

  /* Merge a Monefy export into state. Rows that are already there (same date,
     account, category, amount and note, counted as often as they occur) are
     skipped, so the same file can be imported twice safely. */
  function importMonefy(text, st) {
    const rows = parseCSV(text);
    if (!rows.length) throw new Error('הקובץ ריק');
    const head = rows[0].map(h => h.trim().toLowerCase());
    if (head[0] !== 'date' || head[2] !== 'category' || head[3] !== 'amount') throw new Error('זה לא נראה כמו ייצוא של Monefy');
    const res = { added: 0, skipped: 0, newCats: [], newAccts: [] };
    const have = new Map();
    for (const t of st.tx) { const k = txKey(t, st); have.set(k, (have.get(k) || 0) + 1); }

    const acct = name => {
      name = name.trim();
      let a = st.accts.find(x => x.name === name);
      if (!a) {
        a = { id: uid('a'), name, icon: 'wallet', color: PALETTE[st.accts.length % PALETTE.length], initial: 0, arch: false };
        st.accts.push(a); res.newAccts.push(name);
      }
      return a;
    };
    const cat = (type, name) => {
      name = name.trim();
      name = LEGACY[type + '|' + name] || name;
      let c = st.cats.find(x => x.type === type && x.name === name);
      if (!c) {
        c = { id: uid('c'), type, name, icon: 'circle-ellipsis', color: PALETTE[st.cats.length % PALETTE.length] };
        st.cats.push(c); res.newCats.push(name);
      }
      return c;
    };
    const add = t => {
      const k = txKey(t, st), n = have.get(k) || 0;
      if (n > 0) { have.set(k, n - 1); res.skipped++; return; }
      st.tx.push(t); res.added++;
    };

    const body = rows.slice(1).map(r => ({
      d: toIso(r[0]), acct: r[1] || '', cat: (r[2] || '').trim(), amt: parseFloat(r[3]), note: (r[7] || '').trim()
    })).filter(r => r.d && isFinite(r.amt));

    for (let i = 0; i < body.length; i++) {
      const r = body[i];
      if (r.cat === 'InitialBalance') {
        const a = acct(r.acct);
        if (!a.initial) a.initial = r2(r.amt); else res.skipped++;
        continue;
      }
      if (r.cat in TRANSFER) {
        // Monefy writes a transfer as two rows next to each other.
        const nx = body[i + 1];
        if (nx && nx.cat in TRANSFER && nx.cat !== r.cat && nx.d === r.d && Math.abs(nx.amt + r.amt) < 0.005) {
          const out = r.amt < 0 ? r : nx, inn = r.amt < 0 ? nx : r;
          add({ id: uid('t'), d: r.d, t: 'x', a: r2(Math.abs(r.amt)), ac: acct(out.acct).id, to: acct(inn.acct).id, n: r.note || nx.note });
          i++;
        } else {
          const a = acct(r.acct).id;
          add({ id: uid('t'), d: r.d, t: 'x', a: r2(Math.abs(r.amt)), ac: r.amt < 0 ? a : null, to: r.amt < 0 ? null : a, n: r.note });
        }
        continue;
      }
      const type = r.amt < 0 ? 'e' : 'i';
      add({ id: uid('t'), d: r.d, t: type, a: r2(Math.abs(r.amt)), c: cat(type, r.cat).id, ac: acct(r.acct).id, n: r.note });
    }
    st.tx.sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0);
    return res;
  }

  function csvCell(v) { v = String(v ?? ''); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function isoToMdy(d) { const [y, m, dd] = d.split('-'); return (+m) + '/' + (+dd) + '/' + y; }

  // Same columns as Monefy's own export, so the file can go back into Monefy.
  function exportMonefy(st) {
    const A = id => (st.accts.find(a => a.id === id) || {}).name || '';
    const C = id => (st.cats.find(c => c.id === id) || {}).name || '';
    const lines = ['date,account,category,amount,currency,converted amount,currency,description'];
    const row = (d, ac, cat, amt, n) => lines.push([isoToMdy(d), ac, cat, amt, 'ILS', amt, 'ILS', n].map(csvCell).join(','));
    for (const t of st.tx) {
      if (t.t === 'x') {
        if (t.ac) row(t.d, A(t.ac), 'ExpenseTransfer', -t.a, t.n);
        if (t.to) row(t.d, A(t.to), 'IncomeTransfer', t.a, t.n);
      } else row(t.d, A(t.ac), C(t.c), t.t === 'e' ? -t.a : t.a, t.n);
    }
    for (const a of st.accts) if (a.initial) row('2000-01-01', a.name, 'InitialBalance', a.initial, '');
    return lines.join('\n');
  }

  // ---- dates ----
  const pad = n => String(n).padStart(2, '0');
  const iso = dt => dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate());
  const fromIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const todayIso = () => iso(new Date());
  const addDays = (s, n) => { const d = fromIso(s); d.setDate(d.getDate() + n); return iso(d); };
  const monthKey = s => s.slice(0, 7);

  // Card charges land on the billing day: on or before it, this month; after it, next month.
  function billingDate(day, from) {
    // a day past the month's end (e.g. 31 in February) falls on that month's last day
    const d = fromIso(from || todayIso());
    const dim = (y, m) => new Date(y, m + 1, 0).getDate();
    let bd = Math.min(day, dim(d.getFullYear(), d.getMonth()));
    if (d.getDate() > bd) { d.setMonth(d.getMonth() + 1, 1); bd = Math.min(day, dim(d.getFullYear(), d.getMonth())); }
    d.setDate(bd);
    return iso(d);
  }

  /* A period is {mode, a: anchor iso, from, to}. mode: day|week|month|year|all|range */
  function period(mode, anchor, weekStart, custom) {
    const d = fromIso(anchor);
    if (mode === 'day') return { mode, a: anchor, from: anchor, to: anchor };
    if (mode === 'week') {
      const off = (d.getDay() - weekStart + 7) % 7;
      const from = addDays(anchor, -off);
      return { mode, a: anchor, from, to: addDays(from, 6) };
    }
    if (mode === 'month') return { mode, a: anchor, from: iso(new Date(d.getFullYear(), d.getMonth(), 1)), to: iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
    if (mode === 'year') return { mode, a: anchor, from: d.getFullYear() + '-01-01', to: d.getFullYear() + '-12-31' };
    if (mode === 'range' && custom) return { mode, a: anchor, from: custom.from, to: custom.to };
    return { mode: 'all', a: anchor, from: '0000-01-01', to: '9999-12-31' };
  }
  function shift(p, dir, weekStart) {
    const d = fromIso(p.a);
    if (p.mode === 'day') d.setDate(d.getDate() + dir);
    else if (p.mode === 'week') d.setDate(d.getDate() + 7 * dir);
    else if (p.mode === 'month') d.setMonth(d.getMonth() + dir, 1);
    else if (p.mode === 'year') d.setFullYear(d.getFullYear() + dir, 0, 1);
    else return p;
    return period(p.mode, iso(d), weekStart);
  }

  // ---- stats ----
  function inAccts(t, set) { return !set || set.has(t.ac) || (t.to && set.has(t.to)); }

  function totals(st, p, acctSet) {
    let inc = 0, exp = 0; const byCat = new Map();
    for (const t of st.tx) {
      if (t.d < p.from || t.d > p.to || t.t === 'x') continue;
      if (acctSet && !acctSet.has(t.ac)) continue;
      if (t.t === 'e') exp += t.a; else inc += t.a;
      byCat.set(t.c, (byCat.get(t.c) || 0) + t.a);
    }
    return { inc: r2(inc), exp: r2(exp), byCat };
  }

  // Balance of the chosen accounts at the end of `until` (carry-over, like Monefy).
  function balance(st, until, acctSet) {
    let b = 0;
    for (const a of st.accts) if (!acctSet || acctSet.has(a.id)) b += a.initial || 0;
    for (const t of st.tx) {
      if (t.d > until) continue;
      if (t.t === 'e') { if (!acctSet || acctSet.has(t.ac)) b -= t.a; }
      else if (t.t === 'i') { if (!acctSet || acctSet.has(t.ac)) b += t.a; }
      else {
        if (t.ac && (!acctSet || acctSet.has(t.ac))) b -= t.a;
        if (t.to && (!acctSet || acctSet.has(t.to))) b += t.a;
      }
    }
    return r2(b);
  }

  function acctBalance(st, id, until) { return balance(st, until, new Set([id])); }

  // Per-month totals per category for the n full months before `month` (yyyy-mm).
  function monthsBefore(month, n) {
    const [y, m] = month.split('-').map(Number); const out = [];
    for (let i = n; i >= 1; i--) { const d = new Date(y, m - 1 - i, 1); out.push(d.getFullYear() + '-' + pad(d.getMonth() + 1)); }
    return out;
  }
  function monthlyByCat(st, months) {
    const idx = new Map(months.map((m, i) => [m, i])); const res = new Map();
    for (const t of st.tx) {
      if (t.t === 'x') continue;
      const i = idx.get(t.d.slice(0, 7)); if (i == null) continue;
      if (!res.has(t.c)) res.set(t.c, new Array(months.length).fill(0));
      res.get(t.c)[i] += t.a;
    }
    return res;
  }
  function median(a) { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; }

  /* Suggested monthly budget: median of the last six full months, rounded up to
     the nearest 50, so one unusual month (a car, a laptop) doesn't set the bar. */
  function suggestBudgets(st, month) {
    const months = monthsBefore(month, 6), by = monthlyByCat(st, months), out = [];
    for (const c of st.cats) {
      if (c.type !== 'e' || c.arch) continue;
      const arr = by.get(c.id) || new Array(6).fill(0);
      const med = median(arr), active = arr.filter(v => v > 0).length;
      if (active < 2 || med < 20) continue;
      out.push({ c: c.id, sug: Math.ceil(med / 50) * 50, avg: r2(arr.reduce((a, b) => a + b, 0) / 6), arr });
    }
    return out.sort((a, b) => b.sug - a.sug);
  }

  const norm = s => (s || '').replace(/[\d.\/]+/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

  // Charges that repeat in at least 3 of the last 4 full months with the same note.
  function recurring(st, month) {
    const months = monthsBefore(month, 4), set = new Set(months), g = new Map();
    for (const t of st.tx) {
      if (t.t !== 'e' || !set.has(t.d.slice(0, 7))) continue;
      const n = norm(t.n); if (!n) continue;
      const k = t.c + '|' + n;
      if (!g.has(k)) g.set(k, { c: t.c, n: t.n, months: new Set(), amts: [], days: [] });
      const e = g.get(k); e.months.add(t.d.slice(0, 7)); e.amts.push(t.a); e.days.push(+t.d.slice(8));
    }
    return [...g.values()].filter(e => e.months.size >= 3 && e.amts.length <= e.months.size * 2 && Math.max(...e.amts) <= Math.min(...e.amts) * 1.3)
      .map(e => ({ c: e.c, n: e.n, amt: r2(median(e.amts)), day: Math.round(median(e.days)) }))
      .sort((a, b) => b.amt - a.amt);
  }

  const api = { PALETTE, DEFAULT_CATS, LEGACY, uid, emptyState, parseCSV, importMonefy, exportMonefy, toIso, iso, fromIso, todayIso, addDays, monthKey, billingDate, period, shift, totals, balance, acctBalance, monthsBefore, monthlyByCat, median, suggestBudgets, recurring, r2, inAccts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Core = api;
})(typeof self !== 'undefined' ? self : this);
