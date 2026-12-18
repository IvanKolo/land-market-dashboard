/* Три сторінки дашборду: огляд, регіони і громади, структура і ціноутворення. */
(function () {
  'use strict';
  const LM = window.LM, C = LM.charts;
  const view = document.getElementById('view');
  const $ = (id) => document.getElementById(id);

  /* ── кольори (з концепту) ─────────────────────────────────────────────── */
  const NAVY = '#1F3A5F', ORANGE = '#E08A3C', OLIVE = '#8DA33B', GRAY = '#8A939E';
  const SEQ = ['#DCE7F2', '#A9C4DE', '#6F98C2', '#3F6A99', '#1F3A5F'];
  const DIV = ['#B65A12', '#F0B27A', '#EEF1F5', '#8FB3D9', '#1F3A5F'];
  const TEAL = ['#E3F1EF', '#B4DAD4', '#6FB3A9', '#2F7F75', '#14514A'];
  const NGO_PAL = ['#F0B27A', '#DCE7F2', '#A9C4DE', '#6F98C2', '#1F3A5F'];
  const LEASE_PAL = ['#EEF3DE', '#C9D99A', '#9DB255', '#5F7A1E', '#3E4D10'];
  const SERIES = [NAVY, ORANGE, '#3BAF9A', '#C2478C', '#6C7BD9'];   // перевірено на розрізнюваність, зокрема при дальтонізмі
  const PURPOSE_COLORS = {
    sale: [NAVY, ORANGE, '#6F98C2', OLIVE, '#C9D0D9'],
    lease: [NAVY, ORANGE, '#6F98C2', OLIVE, '#C9D0D9'],
  };
  const SIZE_GROUPS = {
    sale: { bounds: [0.5, 1, 2, 5, 10], labels: ['до 0,5 га', '0,5–1 га', '1–2 га', '2–5 га', '5–10 га', '10+ га'], pal: ['#DCE7F2', '#A9C4DE', '#6F98C2', '#4F7CAC', '#2F527F', '#1B2F4D'] },
    lease: { bounds: [1, 3, 10, 20], labels: ['до 1 га', '1–3 га', '3–10 га', '10–20 га', '20+ га'], pal: LEASE_PAL },
  };
  const TERMS = [[1, 6, 'до 6 р'], [7, 7, '7 р'], [8, 9, '8–9 р'], [10, 10, '10 р'], [11, 13, '11–13 р'], [14, 14, '14 р'], [15, 20, '15–20 р'], [21, 25, '21–25 р'], [26, 255, '25+ р']];

  /* ── числа й підписи ──────────────────────────────────────────────────── */
  const nf = (d) => {
    const f = new Intl.NumberFormat('uk-UA', { minimumFractionDigits: d, maximumFractionDigits: d });
    return (v) => f.format(v);
  };
  const f0 = nf(0), f1 = nf(1), f2 = nf(2);
  const ok = (v) => v != null && isFinite(v);
  const dash = (v, f) => (ok(v) ? f(v) : '—');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const signed = (v, f) => (v > 0 ? '+' : v < 0 ? '−' : '') + f(Math.abs(v));
  const money = (cur) => (cur === 'USD' ? 'дол.' : 'грн');
  const fArea = (v) => (v < 100 ? f1(v) : f0(v));
  function big(v) {
    const a = Math.abs(v);
    if (a >= 1e9) return [f2(v / 1e9), 'млрд'];
    if (a >= 1e6) return [f1(v / 1e6), 'млн'];
    if (a >= 1e4) return [f1(v / 1e3), 'тис.'];
    return [f0(v), ''];
  }
  const bigText = (v, unit) => { const b = big(v); return b[0] + ' ' + (b[1] ? b[1] + ' ' : '') + unit; };
  const trim = (v) => new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 }).format(v);
  function short(v) {
    const a = Math.abs(v);
    if (a >= 1e6) return f1(v / 1e6) + ' млн';
    if (a >= 1e4) return f0(v / 1e3) + ' тис.';
    if (a >= 100) return f0(v);
    return trim(v);
  }

  const oblName = (i) => LM.meta.oblasts[i].name.replace(' область', '');
  const hromShort = (i) => { const h = LM.meta.hromadas[i]; return h.name + ' громада' + (h.obl >= 0 ? ' (' + LM.meta.oblasts[h.obl].name.replace(' область', '') + ')' : ''); };
  const hromLong = (i) => { const h = LM.meta.hromadas[i]; return h.name + ' громада · ' + h.raion + ' р-н, ' + (h.obl >= 0 ? oblName(h.obl) + ' обл.' : ''); };

  /* ── спільні елементи керування ───────────────────────────────────────── */
  function seg(id, options, current, onPick, small) {
    const host = $(id);
    host.className = 'seg' + (small ? ' sm' : '');
    host.setAttribute('role', 'group');
    host.innerHTML = options.map((o) =>
      '<button type="button" class="segb' + (o.id === current ? ' on' : '') + '" aria-pressed="' + (o.id === current) + '" data-id="' + o.id + '">' + o.label + '</button>').join('');
    host.onclick = (e) => { const b = e.target.closest('button'); if (b && b.dataset.id !== current) onPick(b.dataset.id); };
  }
  function select(id, options, current, onChange) {
    const el = $(id);
    el.innerHTML = options.map((o) => '<option value="' + o.id + '"' + (o.off ? ' disabled' : '') + '>' + esc(o.label) + '</option>').join('');
    el.value = String(current);
    el.onchange = () => onChange(el.value);
  }
  const TYPE2 = [{ id: 'sale', label: 'Купівля-продаж' }, { id: 'lease', label: 'Оренда' }];
  const CURRENCY = [{ id: 'UAH', label: 'UAH' }, { id: 'USD', label: 'USD' }];
  const LEVELS = [{ id: 'obl', label: 'Області' }, { id: 'hrom', label: 'Громади' }];

  const purIdx = (type, code) => {
    if (code === 'all') return -1;
    const i = LM.meta[type].purposes.findIndex((p) => p.code === code);
    return i < 0 ? -2 : i;      // −2: такого призначення в цих даних немає
  };
  /* продажі після обрізки — лише 01.01 і 01.03; оренда — усі групи */
  function purposeOptions(type) {
    const list = type === 'sale' ? LM.meta.sale.purposes.slice(0, 2) : LM.meta.lease.purposes;
    return [{ id: 'all', label: 'Усі' }].concat(list.map((p) => ({ id: p.code, label: p.label })));
  }
  const oblastOptions = (first) => [{ id: -1, label: first || 'Усі' }].concat(LM.meta.oblasts.map((o, i) => ({ id: i, label: oblName(i) })));
  const bitOf = (type) => (type === 'sale' ? 1 : 2);
  const statsOf = (type, rows, usd) => (type === 'sale' ? LM.saleStats(rows, usd) : LM.leaseStats(rows, usd));
  const EMPTY = new Uint32Array(0);
  function pickClean(type, f) {
    const pur = purIdx(type, f.purCode || 'all');
    if (pur === -2) return EMPTY;
    return LM.pick(LM[type], f.bit == null ? bitOf(type) : f.bit, { qmask: f.qmask, obl: f.obl, pur, hrom: f.hrom });
  }
  function qRange(q0, q1) {
    const m = new Uint8Array(LM.cal.nQ);
    for (let q = q0; q <= q1; q++) m[q] = 1;
    return m;
  }
  function quarterOptions(type) {
    const T = LM[type], out = [];
    for (let q = T.firstQ; q <= T.last.q; q++) {
      out.push({ id: q, label: LM.cal.qLabel(q) + (q === T.last.q && !T.last.closed ? ' (неповний)' : '') });
    }
    return out;
  }
  const lastClosedQ = (type) => (LM[type].last.closed ? LM[type].last.q : LM[type].last.q - 1);
  function clampPeriod(S) {
    const T = LM[S.type];
    S.q0 = Math.max(T.firstQ, Math.min(S.q0, T.last.q));
    S.q1 = Math.max(S.q0, Math.min(S.q1, T.last.q));
  }
  const partialIndex = (type, q0, q1) => (!LM[type].last.closed && LM[type].last.q >= q0 && LM[type].last.q <= q1 ? LM[type].last.q - q0 : -1);
  const quarterLabels = (q0, q1) => { const a = []; for (let q = q0; q <= q1; q++) a.push(LM.cal.qLabel(q)); return a; };

  function legendScale(title, palette, ticks, between, note) {
    return '<div class="f"><span class="lbl">' + title + '</span>' +
      '<div class="scale" aria-hidden="true">' + palette.map((c) => '<i style="background:' + c + '"></i>').join('') + '</div>' +
      '<div class="ticks' + (between ? ' between' : '') + '">' + ticks.map((t) => '<span>' + t + '</span>').join('') + '</div>' +
      (note ? '<span class="note">' + note + '</span>' : '') + '</div>';
  }
  const MAP_KEY = '<div class="keyline"><span><i class="sw" style="background:#E4E8EE"></i>немає угод або менше порогу</span>' +
    '<span><i class="sw hatch"></i>даних немає</span></div>';

  /* ═════════════════════════ 1. ОГЛЯД РИНКУ ═══════════════════════════════ */
  const S1 = { mode: 'all', year: 'all', q: 'all', obl: -1, pur: 'all', cur: 'UAH' };

  function overviewPeriod(type) {
    const cal = LM.cal, T = LM[type], nQ = cal.nQ;
    const y = S1.year === 'all' ? null : +S1.year, qn = S1.q === 'all' ? null : +S1.q;
    const maskOf = (yy, qq) => {
      const m = new Uint8Array(nQ);
      for (let i = 0; i < nQ; i++) m[i] = (yy == null || cal.qYear(i) === yy) && (qq == null || cal.qNum(i) === qq) ? 1 : 0;
      return m;
    };
    const p = { mask: maskOf(y, qn), prev: null, yoy: null, partial: '' };
    const lastY = cal.qYear(T.last.q), firstY = cal.qYear(T.firstQ);
    if (y == null && qn == null) {
      p.label = 'весь період, ' + cal.qLabel(T.firstQ) + ' – ' + cal.qLabel(T.last.q) + ' (дані по ' + T.last.date + ')';
    } else if (qn == null) {
      p.label = y + ' рік';
      p.prev = { mask: maskOf(y - 1, null), label: 'до ' + (y - 1) };
      if (y === lastY && !(T.last.closed && cal.qNum(T.last.q) === 4)) p.partial = 'у ' + y + ' році дані по ' + T.last.date;
      if (y === firstY && cal.qNum(T.firstQ) !== 1) p.partial = 'у ' + y + ' році дані з ' + cal.qLabel(T.firstQ);
    } else if (y != null) {
      p.label = y + ' Q' + qn;
      const pq = qn === 1 ? [y - 1, 4] : [y, qn - 1];
      p.prev = { mask: maskOf(pq[0], pq[1]), label: 'до ' + pq[0] + ' Q' + pq[1] };
      p.yoy = { mask: maskOf(y - 1, qn), label: 'до ' + (y - 1) + ' Q' + qn };
      if (cal.qIndex(y, qn) === T.last.q && !T.last.closed) p.partial = 'квартал неповний: дані по ' + T.last.date;
    } else {
      p.label = 'Q' + qn + ' усіх років';
    }
    return p;
  }

  function overviewStats(type, mask) {
    const usd = S1.cur === 'USD', f = { qmask: mask, obl: S1.obl, purCode: S1.pur };
    if (type === 'sale') return LM.saleStats(pickClean('sale', f), usd);
    const s = LM.leaseStats(pickClean('lease', f), usd);
    const all = LM.leaseBase(pickClean('lease', Object.assign({ bit: 0 }, f)), usd);
    s.succ = all.share;
    s.volAll = all.vol;
    return s;
  }

  /* kind: 'pct' — зміна у %, 'pp' — у відсоткових пунктах */
  function overviewTiles(type) {
    const u = money(S1.cur), sale = type === 'sale';
    const unit = (v, un) => { const b = big(v); return b[0] + ' <small>' + (b[1] ? b[1] + ' ' : '') + un + '</small>'; };
    const na = { na: true };
    return [
      { label: sale ? 'Кількість угод' : 'Успішних аукціонів', get: (s) => s.n, fmt: f0 },
      { label: 'Площа', get: (s) => s.area, fmt: (v) => unit(v, 'га') },
      { label: sale ? 'Обсяг ринку' : 'Обсяг ринку (річна плата)', get: (s) => (sale ? s.vol : s.volAll), fmt: (v) => unit(v, u) },
      { label: 'Середня ціна, ' + u + '/га' + (sale ? '' : ' на рік'), get: (s) => s.avg, fmt: f0 },
      { label: 'Медіанна ціна, ' + u + '/га' + (sale ? '' : ' на рік'), get: (s) => s.med, fmt: f0 },
      { label: 'Середньозважена ціна, ' + u + '/га' + (sale ? '' : ' на рік'), get: (s) => s.wavg, fmt: f0 },
      sale ? { label: 'Ціна / НГО', get: (s) => s.base, fmt: f2 }
        : { label: 'Річна плата / НГО (медіана)', get: (s) => s.rentNgo, fmt: (v) => f1(v) + '%', kind: 'pp' },
      { label: 'Середня ділянка, га', get: (s) => s.plotAvg, fmt: f2 },
      { label: 'Медіанна ділянка, га', get: (s) => s.plotMed, fmt: f2 },
      { label: 'Частка ТСВ (01.01), % ' + (sale ? 'угод' : 'аукціонів'), get: (s) => s.tsv, fmt: (v) => f1(v) + '%', kind: 'pp' },
      sale ? Object.assign({ label: 'Частка успішних аукціонів' }, na) : { label: 'Частка успішних аукціонів', get: (s) => s.succ, fmt: (v) => f2(v) + '%', kind: 'pp' },
      sale ? Object.assign({ label: 'Ставок на аукціон' }, na) : { label: 'Ставок на аукціон', get: (s) => s.bids, fmt: f2 },
      sale ? Object.assign({ label: 'Фінальна / стартова ціна' }, na) : { label: 'Фінальна / стартова ціна', get: (s) => s.base, fmt: (v) => f1(v) + '%', kind: 'pp' },
    ];
  }

  function delta(tile, now, then, label) {
    const a = tile.get(now), b = then.n ? tile.get(then) : NaN;
    if (!ok(a) || !ok(b) || (tile.kind !== 'pp' && b === 0)) return label + ': —';
    return label + ': ' + (tile.kind === 'pp' ? signed(a - b, f1) + ' п.п.' : signed((a / b - 1) * 100, f1) + '%');
  }

  function overviewSection(type) {
    const p = overviewPeriod(type);
    const now = overviewStats(type, p.mask);
    const prev = p.prev ? overviewStats(type, p.prev.mask) : null;
    const yoy = p.yoy ? overviewStats(type, p.yoy.mask) : null;
    const cls = type === 'lease' ? ' l' : '';
    const tiles = overviewTiles(type).map((t) => {
      if (t.na) return '<div class="kpi na"><p>' + t.label + '</p><span class="na-t">не застосовно до продажу</span></div>';
      const v = now.n ? t.get(now) : NaN;
      return '<div class="kpi' + cls + '"><p>' + t.label + '</p><b>' + dash(v, t.fmt) + '</b>' +
        (prev ? '<span class="d">' + delta(t, now, prev, p.prev.label) + '</span>' : '') +
        (yoy ? '<span class="d">' + delta(t, now, yoy, p.yoy.label) + '</span>' : '') + '</div>';
    }).join('');
    const title = type === 'sale' ? '1.1 · Купівля-продаж' : '1.2 · Оренда (Прозорро.Продажі)';
    return '<div class="sect">' + title + '<span>' + p.label + '</span></div>' +
      (p.partial ? '<p class="warn">Зверніть увагу: ' + p.partial + ', тож суми (кількість, площа, обсяг) не можна прямо порівнювати з повним періодом.</p>' : '') +
      '<div class="kpis">' + tiles + '</div>';
  }

  function overviewUpdate() {
    const cal = LM.cal, years = [];
    for (let y = cal.qYear(cal.nQ - 1); y >= cal.qYear(0); y--) years.push({ id: y, label: String(y) });
    seg('o-mode', [{ id: 'all', label: 'Всі: купівля-продаж та оренда' }, { id: 'sale', label: 'Купівля-продаж' }, { id: 'lease', label: 'Оренда' }], S1.mode, (v) => { S1.mode = v; overviewUpdate(); });
    select('o-year', [{ id: 'all', label: 'Усі' }].concat(years), S1.year, (v) => { S1.year = v; overviewUpdate(); });
    select('o-q', [{ id: 'all', label: 'Усі' }, { id: 1, label: 'Q1' }, { id: 2, label: 'Q2' }, { id: 3, label: 'Q3' }, { id: 4, label: 'Q4' }], S1.q, (v) => { S1.q = v; overviewUpdate(); });
    select('o-obl', oblastOptions(), S1.obl, (v) => { S1.obl = +v; overviewUpdate(); });
    const purposes = [{ id: 'all', label: 'Усі' }, { id: '01.01', label: '01.01 Товарне с/г виробництво' }, { id: '01.03', label: '01.03 ОСГ' },
      { id: '01.02', label: '01.02 Фермерське (лише оренда)' }, { id: '01.13', label: '01.13 Інше с/г (лише оренда)' }, { id: 'other', label: 'Інші (лише оренда)' }];
    select('o-pur', purposes, S1.pur, (v) => { S1.pur = v; overviewUpdate(); });
    select('o-cur', CURRENCY, S1.cur, (v) => { S1.cur = v; overviewUpdate(); });
    $('o-body').innerHTML = (S1.mode !== 'lease' ? overviewSection('sale') : '') + (S1.mode !== 'sale' ? overviewSection('lease') : '');
    syncUrl('overview');
  }

  function overview() {
    view.innerHTML =
      '<div class="bar">' +
      '<div class="f"><span class="lbl">Тип даних</span><div id="o-mode"></div></div>' +
      '<div class="f"><label for="o-year">Рік</label><select id="o-year"></select></div>' +
      '<div class="f"><label for="o-q">Квартал</label><select id="o-q"></select></div>' +
      '<div class="f"><label for="o-obl">Область</label><select id="o-obl"></select></div>' +
      '<div class="f"><label for="o-pur">Цільове призначення</label><select id="o-pur"></select></div>' +
      '<div class="f"><label for="o-cur">Валюта</label><select id="o-cur"></select></div>' +
      '<button class="ghost" type="button" id="o-method">ℹ Методологія</button></div>' +
      '<p class="note">Усі плитки рахуються за обраний період. «Усі» / «Усі» — весь період. Якщо обрано рік або квартал, під значенням показана зміна до попереднього періоду, а для кварталу — ще й до того самого кварталу минулого року.</p>' +
      '<div id="o-body" style="display:flex;flex-direction:column;gap:16px"></div>';
    $('o-method').onclick = () => $('method').showModal();
    overviewUpdate();
  }

  /* ═════════════════════ 2. РЕГІОНИ І ГРОМАДИ ═════════════════════════════ */
  const S2 = { type: 'sale', q0: 0, q1: 0, obls: [], hroms: [], hromObl: -1, pur: 'all', min: 'auto', cur: 'UAH', level: 'obl', metric: 'count', view: 'value', cmp: 'obl_ua', gran: 'q', pair: true, r23: 'tsv', lvl23: 'obl' };
  let map21 = null, map23 = null;
  const MAX_PICK = 5;

  const CMP = {
    obl_ua: { label: 'Область ↔ Україна', note: 'Область порівнюється із середнім по Україні: для цін — по всіх угодах країни, для кількості й площі — у середньому на одну область.' },
    obl_obl: { label: 'Область ↔ область', note: 'До п\'яти областей на одному графіку.' },
    hrom_hrom: { label: 'Громада ↔ громада', note: 'До п\'яти громад на одному графіку; громади можуть бути з різних областей.' },
    hrom_obl: { label: 'Громада ↔ область (в середньому)', note: 'Громада порівнюється із середнім по області: для цін — по всіх угодах області, для кількості й площі — у середньому на одну громаду області.' },
  };

  function metricList(type, cur) {
    const sale = type === 'sale', u = money(cur) + '/га';
    return [
      { id: 'count', label: sale ? 'Кількість угод' : 'Кількість аукціонів', short: sale ? 'кількість угод' : 'кількість аукціонів', get: (s) => s.n, fmt: (v) => (Number.isInteger(v) || v >= 100 ? f0(v) : f1(v)), unit: '', add: true },
      { id: 'area', label: 'Площа, га', short: 'площа', get: (s) => s.area, fmt: fArea, unit: ' га', add: true },
      { id: 'avg', label: 'Середня ціна', short: 'середня ціна', get: (s) => s.avg, fmt: f0, unit: ' ' + u, price: true },
      { id: 'med', label: 'Медіанна ціна', short: 'медіанна ціна', get: (s) => s.med, fmt: f0, unit: ' ' + u, price: true },
      { id: 'wavg', label: 'Середньозважена ціна', short: 'середньозважена ціна', get: (s) => s.wavg, fmt: f0, unit: ' ' + u, price: true },
      sale ? { id: 'base', label: 'Ціна / НГО', short: 'ціна / НГО', get: (s) => s.base, fmt: f2, unit: '' }
        : { id: 'base', label: 'Фінальна / стартова ціна', short: 'фінальна / стартова', get: (s) => s.base, fmt: (v) => f0(v) + '%', unit: '' },
    ];
  }
  const minDeals = (level) => (S2.min === 'auto' ? (level === 'obl' ? 1 : 10) : +S2.min);
  const unitKey = (T, level) => (level === 'obl' ? (i) => T.obl[i] : (i) => T.hrom[i]);
  const unitCount = (level) => (level === 'obl' ? LM.meta.oblasts.length : LM.meta.hromadas.length);
  const unitName = (level, i) => (level === 'obl' ? LM.meta.oblasts[i].name : hromLong(i));

  const DIV_STEPS = [[0.8, 0.9, 1, 1.1, 1.2], [0.6, 0.8, 1, 1.25, 1.5], [0.5, 0.7, 1, 1.5, 2], [0.33, 0.5, 1, 2, 3], [0.2, 0.5, 1, 2, 5], [0.1, 0.33, 1, 3, 10]];
  function divergingScale(values) {
    const v = values.filter(ok);
    let centers = DIV_STEPS[DIV_STEPS.length - 1];
    for (const c of DIV_STEPS) {
      if (!v.length || v.filter((x) => x >= c[0] && x <= c[4]).length >= v.length * 0.7) { centers = c; break; }
    }
    const scale = C.thresholdScale([0, 1, 2, 3].map((k) => Math.sqrt(centers[k] * centers[k + 1])), DIV);
    scale.centers = centers;
    return scale;
  }

  function hromPicker(id) {
    const host = $(id);
    host.innerHTML = '<div class="chips">' + S2.hroms.map((h, k) =>
      '<span class="chip"><i style="background:' + SERIES[k] + '"></i>' + esc(hromShort(h)) + '<button type="button" data-h="' + h + '" aria-label="Прибрати ' + esc(hromShort(h)) + '">×</button></span>').join('') + '</div>' +
      (S2.hroms.length < MAX_PICK ? '<input type="text" list="hrom-list" placeholder="назва громади або клік по карті" aria-label="Додати громаду" style="min-width:260px">' : '');
    host.onclick = (e) => {
      const b = e.target.closest('button[data-h]');
      if (!b) return;
      S2.hroms = S2.hroms.filter((h) => h !== +b.dataset.h);
      regionsUpdate();
    };
    const input = host.querySelector('input');
    if (input) {
      input.onchange = () => {
        const i = LM.hromByLabel.get(input.value);
        if (i == null) return;
        addHromada(i);
        regionsUpdate();
      };
    }
  }
  function addHromada(i) {
    if (S2.hroms.includes(i)) { S2.hroms = S2.hroms.filter((h) => h !== i); return; }
    if (S2.hroms.length >= MAX_PICK) S2.hroms.pop();
    S2.hroms.push(i);
  }

  function regionsMapClick(level, i) {
    if (level === 'obl') {
      if (S2.cmp === 'obl_obl') {
        if (S2.obls.includes(i)) S2.obls = S2.obls.filter((o) => o !== i);
        else { if (S2.obls.length >= MAX_PICK) S2.obls.pop(); S2.obls.push(i); }
      } else {
        S2.obls = S2.obls[0] === i ? [] : [i];
        if (S2.cmp !== 'obl_ua') S2.cmp = 'obl_ua';
      }
    } else {
      addHromada(i);
      if (S2.cmp === 'obl_ua' || S2.cmp === 'obl_obl') S2.cmp = 'hrom_obl';
    }
    regionsUpdate();
  }

  /* 2.1 — значення показника по областях або громадах */
  function regionsMap(rows, M) {
    const type = S2.type, T = LM[type], usd = S2.cur === 'USD', level = S2.level;
    const n = unitCount(level), key = unitKey(T, level), min = minDeals(level);
    const whole = LM.group(rows, key, n);
    const info = new Array(n), values = [];
    let scale, legend;
    if (S2.view === 'value') {
      for (let k = 0; k < n; k++) {
        const r = whole(k);
        if (!r.length) continue;
        const s = statsOf(type, r, usd);
        info[k] = { n: s.n, v: s.n >= min ? M.get(s) : NaN };
        if (ok(info[k].v)) values.push(info[k].v);
      }
      scale = C.quantileScale(values, SEQ);
      legend = legendScale(M.label + (M.unit && M.id !== 'area' ? ',' + M.unit : '') + ' — за період', scale.palette, scale.breaks.map((b) => (M.id === 'base' ? M.fmt(b) : short(b))), true, 'менше → більше; межі класів — за квінтилями');
    } else {
      const minEnd = level === 'obl' ? 1 : 3;
      const first = LM.group(pickClean(type, { qmask: qRange(S2.q0, S2.q0), purCode: S2.pur }), key, n);
      const last = LM.group(pickClean(type, { qmask: qRange(S2.q1, S2.q1), purCode: S2.pur }), key, n);
      for (let k = 0; k < n; k++) {
        const r = whole(k);
        if (!r.length) continue;
        const a = first(k), b = last(k);
        const it = info[k] = { n: r.length, n0: a.length, n1: b.length, v: NaN };
        if (a.length) it.v0 = M.get(statsOf(type, a, usd));
        if (b.length) it.v1 = M.get(statsOf(type, b, usd));
        if (r.length >= min && a.length >= minEnd && b.length >= minEnd && ok(it.v0) && ok(it.v1) && it.v0 > 0) it.v = it.v1 / it.v0;
        if (ok(it.v)) values.push(it.v);
      }
      scale = divergingScale(values);
      const c = scale.centers;
      legend = legendScale('Індекс: кінець періоду / початок періоду', DIV, ['≤' + trim(c[0]), trim(c[1]), '1,0', trim(c[3]), '≥' + trim(c[4])], false) +
        '<p class="info">Індекс = ' + M.short + ' у ' + LM.cal.qLabel(S2.q1) + ' ÷ ' + M.short + ' у ' + LM.cal.qLabel(S2.q0) + '. Наприклад, 1,15 — зростання на 15% від початку періоду. ' +
        (level === 'hrom' ? 'Для громади потрібно щонайменше ' + minEnd + ' угоди в кожному з двох кварталів.' : '') + '</p>';
    }
    const deals = type === 'sale' ? 'угод' : 'аукціонів';
    map21.update({
      level,
      fill: (k) => (info[k] ? scale(info[k].v) : null),
      selObl: S2.cmp === 'obl_obl' ? S2.obls : S2.obls.slice(0, 1),
      selHrom: S2.hroms,
      zoomObl: S2.obls[0],
      tip: (lv, k) => {
        const it = info[k];
        let html = '<span class="t">' + esc(unitName(lv, k)) + '</span>';
        if (!it) return html + '<span class="m">немає ' + deals + ' за період</span>';
        if (S2.view === 'value') {
          html += ok(it.v) ? M.label + ': <b>' + M.fmt(it.v) + M.unit + '</b><br>' : '<span class="m">менше порогу (' + min + ')</span><br>';
          return html + deals + ' за період: <b>' + f0(it.n) + '</b>';
        }
        html += LM.cal.qLabel(S2.q0) + ': <b>' + dash(it.v0, M.fmt) + '</b> <span class="m">(' + f0(it.n0) + ' ' + deals + ')</span><br>';
        html += LM.cal.qLabel(S2.q1) + ': <b>' + dash(it.v1, M.fmt) + '</b> <span class="m">(' + f0(it.n1) + ' ' + deals + ')</span><br>';
        return html + 'індекс: <b>' + dash(it.v, f2) + '</b>';
      },
    });
    $('r-side').innerHTML = legend + MAP_KEY +
      '<p class="note">Клік по області (або громаді на рівні «Громади») задає розріз для графіка 2.2. Поріг «Мін. кількість угод»: ' + min + '. ' +
      (level === 'hrom' && S2.obls.length ? 'Карта наближена до області з фільтра; щоб побачити всю країну, оберіть «Усі» у фільтрі «Область».' : '') + '</p>';
  }

  function bucketSpec() {
    const T = LM[S2.type], cal = LM.cal;
    if (S2.gran === 'q') {
      return { n: S2.q1 - S2.q0 + 1, key: (i) => T.q[i] - S2.q0, labels: quarterLabels(S2.q0, S2.q1), partial: partialIndex(S2.type, S2.q0, S2.q1) };
    }
    const m0 = S2.q0 * 3, m1 = Math.min(S2.q1 * 3 + 2, T.last.m), labels = [];
    for (let m = m0; m <= m1; m++) labels.push(cal.mLabel(m));
    return { n: m1 - m0 + 1, key: (i) => T.m[i] - m0, labels, partial: !T.last.mClosed && T.last.m >= m0 && T.last.m <= m1 ? T.last.m - m0 : -1 };
  }

  /* 2.2 — динаміка показника для обраних об'єктів */
  function regionsDynamics(rowsAll, M) {
    const type = S2.type, T = LM[type], usd = S2.cur === 'USD', cmp = S2.cmp;
    const base = { qmask: qRange(S2.q0, S2.q1), purCode: S2.pur };
    const objects = [];
    const distinct = (rows, key) => { const seen = new Set(); for (let j = 0; j < rows.length; j++) seen.add(key(rows[j])); seen.delete(255); seen.delete(LM.NO_HROMADA); return Math.max(1, seen.size); };
    if (cmp === 'obl_ua' || cmp === 'obl_obl') {
      const list = cmp === 'obl_ua' ? S2.obls.slice(0, 1) : S2.obls;
      list.forEach((o) => objects.push({ name: LM.meta.oblasts[o].name, rows: pickClean(type, Object.assign({ obl: o }, base)) }));
      if (cmp === 'obl_ua') objects.push({ name: 'Україна (в середньому)', rows: rowsAll, avg: true, div: distinct(rowsAll, (i) => T.obl[i]) });
    } else {
      const list = cmp === 'hrom_obl' ? S2.hroms.slice(0, 1) : S2.hroms;
      list.forEach((h) => objects.push({ name: hromShort(h), rows: pickClean(type, Object.assign({ hrom: h }, base)) }));
      if (cmp === 'hrom_obl' && list.length) {
        const o = S2.hromObl >= 0 ? S2.hromObl : LM.meta.hromadas[list[0]].obl;
        const rows = pickClean(type, Object.assign({ obl: o }, base));
        objects.push({ name: LM.meta.oblasts[o].name + ' (в середньому)', rows, avg: true, div: distinct(rows, (i) => T.hrom[i]) });
      }
    }

    // елементи вибору під конкретне порівняння
    const pick = $('r-pick');
    if (cmp === 'obl_ua') {
      pick.innerHTML = '<div class="f" style="min-width:220px"><label for="r-a">Область</label><select id="r-a"></select></div>' +
        '<div class="f" style="min-width:220px"><label for="r-b">Порівняти з</label><select id="r-b" disabled><option>Україна (в середньому)</option></select></div>';
      select('r-a', oblastOptions('— оберіть область —'), S2.obls.length ? S2.obls[0] : -1, (v) => { S2.obls = +v >= 0 ? [+v] : []; regionsUpdate(); });
    } else if (cmp === 'obl_obl') {
      const slots = Math.min(MAX_PICK, Math.max(2, S2.obls.length + 1));
      let html = '';
      for (let k = 0; k < slots; k++) html += '<div class="f" style="min-width:190px"><label for="r-o' + k + '">' + (k === 0 ? 'Область A' : k === 1 ? 'Порівняти з областю' : 'Ще область') + '</label><select id="r-o' + k + '"></select></div>';
      pick.innerHTML = html;
      for (let k = 0; k < slots; k++) {
        select('r-o' + k, oblastOptions('—'), S2.obls[k] != null ? S2.obls[k] : -1, (v) => {
          const list = S2.obls.slice();
          if (+v >= 0) list[k] = +v; else list.splice(k, 1);
          S2.obls = Array.from(new Set(list.filter((x) => x != null)));
          regionsUpdate();
        });
      }
    } else {
      pick.innerHTML = '<div class="f" style="min-width:280px"><span class="lbl">' + (cmp === 'hrom_obl' ? 'Громада' : 'Громади (до ' + MAX_PICK + ')') + '</span><div id="r-hp2" class="ctrls"></div></div>' +
        (cmp === 'hrom_obl' ? '<div class="f" style="min-width:220px"><label for="r-b">Порівняти з</label><select id="r-b"></select></div>' : '');
      hromPicker('r-hp2');
      if (cmp === 'hrom_obl') select('r-b', oblastOptions('Її область (в середньому)'), S2.hromObl, (v) => { S2.hromObl = +v; regionsUpdate(); });
    }

    const spec = bucketSpec();
    let colorAt = 0;
    const series = objects.map((o) => {
      const groups = LM.group(o.rows, spec.key, spec.n), values = [], counts = [], ratio = [];
      for (let b = 0; b < spec.n; b++) {
        const r = groups(b);
        if (!r.length) { values.push(o.avg && M.add ? 0 : null); counts.push(0); ratio.push(null); continue; }
        const s = statsOf(type, r, usd);
        values.push(M.add && o.div ? M.get(s) / o.div : M.get(s));
        counts.push(s.n);
        ratio.push(s.avg / s.wavg);
      }
      return { name: o.name, values, counts, ratio, color: o.avg ? GRAY : SERIES[colorAt++], dash: !!o.avg };
    });

    const hasObject = objects.some((o) => !o.avg);
    const what = cmp === 'obl_ua' || cmp === 'obl_obl' ? 'область' : 'громаду';
    $('r-note22').textContent = CMP[cmp].note + ' Показник — той самий, що на карті.' + (hasObject ? '' : ' Оберіть ' + what + ' у списку або клацніть на карті.');
    const deals = type === 'sale' ? 'угод' : 'аукціонів';
    C.line($('r-chart22'), {
      labels: spec.labels, series, fmt: M.fmt, zero: M.add, partial: spec.partial, height: 260, aria: 'Динаміка: ' + M.label,
      tip: (i) => {
        let html = '<span class="m">' + deals + ': ' + series.map((s) => f0(s.counts[i])).join(' / ') + '</span>';
        if (series.length === 2 && ok(series[0].values[i]) && ok(series[1].values[i]) && series[1].values[i] !== 0) {
          html += '<div>різниця: <b>' + signed((series[0].values[i] / series[1].values[i] - 1) * 100, f1) + '%</b></div>';
        }
        return html;
      },
    });
    $('r-leg22').innerHTML = series.map((s) => '<span><i class="ln" style="border-color:' + s.color + (s.dash ? ';border-top-style:dashed' : '') + '"></i>' + esc(s.name) + '</span>').join('') +
      '<span class="note">' + (S2.gran === 'q' ? 'поквартально' : 'помісячно') + ', ' + spec.labels[0] + ' → ' + spec.labels[spec.n - 1] + (M.unit ? ' ·' + M.unit : '') + '</span>';

    // підсумок за останній квартал періоду
    const lastQ = qRange(S2.q1, S2.q1), sum = [];
    objects.forEach((o) => {
      const r = [];
      for (let j = 0; j < o.rows.length; j++) if (lastQ[T.q[o.rows[j]]]) r.push(o.rows[j]);
      const s = statsOf(type, Uint32Array.from(r), usd);
      sum.push(s.n ? (M.add && o.div ? M.get(s) / o.div : M.get(s)) : NaN);
    });
    let line = '<span class="lbl">' + LM.cal.qLabel(S2.q1) + ' (останній квартал періоду):</span>';
    objects.forEach((o, k) => { line += '<span>' + esc(o.name) + ' <b>' + dash(sum[k], M.fmt) + M.unit + '</b></span>'; });
    if (sum.length === 2 && ok(sum[0]) && ok(sum[1]) && sum[1] !== 0) line += '<span>різниця <b>' + signed((sum[0] / sum[1] - 1) * 100, f1) + '%</b></span>';
    $('r-sum22').innerHTML = line;

    // 2.2а — середня ÷ середньозважена
    const showPair = M.price && S2.pair;
    $('r-pairchk').style.display = M.price ? '' : 'none';
    $('r-pairbox').style.display = showPair ? '' : 'none';
    if (showPair) {
      C.line($('r-chart22a'), {
        labels: spec.labels, series: series.map((s) => ({ name: s.name, color: s.color, dash: s.dash, values: s.ratio })), fmt: f2, partial: spec.partial, height: 150,
        ref: { value: 1, label: 'паритет = 1' }, aria: 'Середня до середньозваженої ціни',
      });
    }
  }

  /* 2.3 — карта співвідношень */
  function regionsRatio() {
    const type = S2.type, T = LM[type], sale = type === 'sale', tsv = S2.r23 === 'tsv', level = S2.lvl23;
    const n = unitCount(level), key = unitKey(T, level), min = minDeals(level), qmask = qRange(S2.q0, S2.q1);
    let rows, isNum, isDen;
    if (tsv) {
      rows = LM.pick(T, bitOf(type), { qmask });
      isNum = (i) => T.pur[i] === 0;
      isDen = (i) => T.pur[i] === 0 || T.pur[i] === 1;
    } else if (sale) {
      const pur = purIdx(type, S2.pur);
      rows = pur === -2 ? EMPTY : LM.pick(T, 0, { qmask, pur });
      isNum = (i) => (T.flag[i] & 2) !== 0;
      isDen = () => true;
    } else {
      rows = pickClean(type, { qmask, purCode: S2.pur });
      isNum = (i) => T.bids[i] === 1;
      isDen = () => true;
    }
    const num = new Uint32Array(n), den = new Uint32Array(n);
    for (let j = 0; j < rows.length; j++) {
      const i = rows[j], k = key(i);
      if (k >= n || !isDen(i)) continue;
      den[k]++;
      if (isNum(i)) num[k]++;
    }
    const share = (k) => (den[k] >= min && den[k] > 0 ? num[k] / den[k] * 100 : NaN);
    const breaks = tsv ? [40, 50, 60, 70] : [5, 10, 15, 25];
    const scale = C.thresholdScale(breaks, TEAL);
    const label = tsv ? (sale ? 'частка ТСВ серед угод ТСВ + ОСГ' : 'частка ТСВ серед аукціонів ТСВ + ОСГ') : (sale ? 'частка угод за ціною ≤ НГО' : 'частка аукціонів з однією ставкою');
    $('r-t23').textContent = 'Карта співвідношень: ' + label;
    const numName = tsv ? 'ТСВ (01.01)' : (sale ? 'угод ≤ НГО' : 'з однією ставкою');
    const denName = tsv ? 'ТСВ + ОСГ' : (sale ? 'усіх угод' : 'успішних аукціонів');
    map23.update({
      level,
      fill: (k) => (den[k] ? scale(share(k)) : null),
      selObl: S2.obls.slice(0, 1), selHrom: [], zoomObl: S2.obls[0],
      tip: (lv, k) => {
        let html = '<span class="t">' + esc(unitName(lv, k)) + '</span>';
        if (!den[k]) return html + '<span class="m">немає угод за період</span>';
        html += ok(share(k)) ? 'частка: <b>' + f1(share(k)) + '%</b><br>' : '<span class="m">менше порогу (' + min + ')</span><br>';
        return html + numName + ': <b>' + f0(num[k]) + '</b><br>' + denName + ': <b>' + f0(den[k]) + '</b>';
      },
    });
    const ticks = tsv ? ['<40%', '40–50', '50–60', '60–70', '≥70%'] : ['<5%', '5–10', '10–15', '15–25', '≥25%'];
    const title = tsv ? 'Частка ТСВ, % (решта — ОСГ)' : (sale ? 'Частка угод ≤ НГО, % від усіх угод' : 'Частка аукціонів з 1 ставкою, % від успішних');
    const about = tsv ? 'ТСВ — землі для товарного с/г виробництва (01.01), ОСГ — для особистого селянського господарства (01.03). Фільтр «Цільове призначення» на цю карту не діє.'
      : (sale ? 'Чисельник — угоди, де ціна за гектар не перевищує нормативну грошову оцінку; знаменник — усі угоди купівлі-продажу до відсіювання викидів (усі цільові призначення, якщо не обрано одне).'
        : 'Одна ставка означає, що конкуренції на торгах не було. Знаменник — успішні аукціони за обраний період.');
    $('r-side23').innerHTML = legendScale(title, TEAL, ticks, false) + MAP_KEY + '<p class="note">' + about + ' Поріг «Мін. кількість угод»: ' + min + ' у знаменнику.</p>';
  }

  function regionsUpdate() {
    clampPeriod(S2);
    const type = S2.type, metrics = metricList(type, S2.cur), M = metrics.find((m) => m.id === S2.metric);
    if (!purposeOptions(type).some((o) => o.id === S2.pur)) S2.pur = 'all';
    const again = regionsUpdate;
    seg('r-type', TYPE2, type, (v) => { S2.type = v; S2.q1 = lastClosedQ(v); S2.pur = 'all'; again(); });
    const qs = quarterOptions(type);
    select('r-q0', qs, S2.q0, (v) => { S2.q0 = +v; if (S2.q1 < S2.q0) S2.q1 = S2.q0; again(); });
    select('r-q1', qs, S2.q1, (v) => { S2.q1 = +v; if (S2.q0 > S2.q1) S2.q0 = S2.q1; again(); });
    select('r-obl', oblastOptions('Усі · або клік по карті'), S2.obls.length ? S2.obls[0] : -1, (v) => { S2.obls = +v >= 0 ? [+v].concat(S2.obls.slice(1).filter((o) => o !== +v)) : []; again(); });
    hromPicker('r-hp');
    select('r-pur', purposeOptions(type), S2.pur, (v) => { S2.pur = v; again(); });
    select('r-min', [{ id: 'auto', label: '1 (області) / 10 (громади)' }, { id: 1, label: '1' }, { id: 5, label: '5' }, { id: 10, label: '10' }, { id: 20, label: '20' }, { id: 50, label: '50' }], S2.min, (v) => { S2.min = v; again(); });
    select('r-cur', CURRENCY, S2.cur, (v) => { S2.cur = v; again(); });
    seg('r-level', LEVELS, S2.level, (v) => { S2.level = v; again(); }, true);
    seg('r-metric', metrics, S2.metric, (v) => { S2.metric = v; again(); }, true);
    seg('r-view', [{ id: 'value', label: 'Значення за період' }, { id: 'change', label: 'Зміна від початку періоду' }], S2.view, (v) => { S2.view = v; again(); }, true);
    seg('r-cmp', Object.keys(CMP).map((k) => ({ id: k, label: CMP[k].label })), S2.cmp, (v) => { S2.cmp = v; again(); }, true);
    seg('r-gran', [{ id: 'q', label: 'Квартал' }, { id: 'm', label: 'Місяць' }], S2.gran, (v) => { S2.gran = v; again(); }, true);
    seg('r-lvl23', LEVELS, S2.lvl23, (v) => { S2.lvl23 = v; again(); }, true);
    seg('r-r23', [{ id: 'tsv', label: type === 'sale' ? 'ТСВ / ОСГ' : 'ТСВ / ОСГ (аукціони)' }, { id: 'ngo', label: type === 'sale' ? 'Угоди ≤ НГО' : 'Аукціони з 1 ставкою' }], S2.r23, (v) => { S2.r23 = v; again(); }, true);
    $('r-pair').checked = S2.pair;
    $('r-pair').onchange = () => { S2.pair = $('r-pair').checked; again(); };

    const period = LM.cal.qLabel(S2.q0) + ' – ' + LM.cal.qLabel(S2.q1);
    $('r-t21').textContent = 'Карта: ' + M.label + ' · ' + (S2.view === 'value' ? 'значення за ' + period : 'індекс зміни, ' + LM.cal.qLabel(S2.q1) + ' до ' + LM.cal.qLabel(S2.q0));
    $('r-t22').textContent = 'Динаміка: ' + M.label + ' · ' + CMP[S2.cmp].label;
    $('r-t22a').textContent = 'Середня / середньозважена ціна, ' + (S2.gran === 'q' ? 'поквартально' : 'помісячно');

    const rows = pickClean(type, { qmask: qRange(S2.q0, S2.q1), purCode: S2.pur });
    regionsMap(rows, M);
    regionsDynamics(rows, M);
    regionsRatio();
    syncUrl('regions');
  }

  function regions() {
    view.innerHTML =
      '<div class="bar">' +
      '<div class="f"><span class="lbl">Тип даних</span><div id="r-type"></div></div>' +
      '<div class="f"><label for="r-q0">Період з</label><select id="r-q0"></select></div>' +
      '<div class="f"><label for="r-q1">по</label><select id="r-q1"></select></div>' +
      '<div class="f"><label for="r-obl">Область</label><select id="r-obl"></select></div>' +
      '<div class="f"><label for="r-pur">Цільове призначення</label><select id="r-pur"></select></div>' +
      '<div class="f"><label for="r-min">Мін. кількість угод</label><select id="r-min"></select></div>' +
      '<div class="f"><label for="r-cur">Валюта</label><select id="r-cur"></select></div>' +
      '<div class="f" style="flex-basis:100%"><span class="lbl">Громади (до ' + MAX_PICK + ', можна кліком по карті на рівні «Громади»)</span><div id="r-hp" class="ctrls"></div></div>' +
      '</div>' +
      '<p class="note">Один тип угод на сторінці. «Період з … по …» діє на всі блоки: карта показує значення за період або зміну від його першого кварталу до останнього, графік 2.2 — динаміку всередині періоду.</p>' +
      '<div class="grid">' +
      '<section class="card c12"><div class="hd"><span class="num">2.1</span><h3 id="r-t21"></h3></div>' +
      '<div class="ctrls"><div class="f"><span class="lbl">Рівень</span><div id="r-level"></div></div>' +
      '<div class="f"><span class="lbl">Показник</span><div id="r-metric"></div></div>' +
      '<div class="f"><span class="lbl">Що показує колір</span><div id="r-view"></div></div></div>' +
      '<div class="mapwrap"><div class="mapbox" id="r-map21"></div><div class="side" id="r-side"></div></div></section>' +

      '<section class="card c12"><div class="hd"><span class="num">2.2</span><h3 id="r-t22"></h3></div>' +
      '<div class="ctrls"><div class="f"><span class="lbl">Порівняння</span><div id="r-cmp"></div></div>' +
      '<div class="f"><span class="lbl">Деталізація</span><div id="r-gran"></div></div>' +
      '<label class="chk" id="r-pairchk"><input type="checkbox" id="r-pair"> Співвідношення середня / середньозважена</label></div>' +
      '<div class="ctrls" id="r-pick"></div>' +
      '<p class="note" id="r-note22"></p>' +
      '<div class="plot" id="r-chart22"></div><div class="legend" id="r-leg22"></div><div class="sum" id="r-sum22"></div>' +
      '<div id="r-pairbox"><div class="hd"><span class="num">2.2а</span><h3 id="r-t22a"></h3></div>' +
      '<div class="plot" id="r-chart22a"></div>' +
      '<p class="note">Для тих самих об\'єктів. Вище 1 — дорогі дрібні ділянки тягнуть середню ціну вгору відносно середньозваженої.</p></div></section>' +

      '<section class="card c12"><div class="hd"><span class="num">2.3</span><h3 id="r-t23"></h3></div>' +
      '<div class="ctrls"><div class="f"><span class="lbl">Рівень</span><div id="r-lvl23"></div></div>' +
      '<div class="f"><span class="lbl">Співвідношення</span><div id="r-r23"></div></div></div>' +
      '<div class="mapwrap"><div class="mapbox" id="r-map23"></div><div class="side" id="r-side23"></div></div></section>' +
      '</div>';
    map21 = new C.Map($('r-map21'), { aria: 'Карта показника по областях і громадах', onClick: regionsMapClick });
    map23 = new C.Map($('r-map23'), { aria: 'Карта співвідношень по областях і громадах', onClick: (level, i) => { if (level === 'obl') { S2.obls = S2.obls[0] === i ? [] : [i]; regionsUpdate(); } } });
    regionsUpdate();
  }

  /* ═════════════════ 3. СТРУКТУРА І ЦІНОУТВОРЕННЯ ═════════════════════════ */
  const S3 = { type: 'sale', q0: 0, q1: 0, obl: -1, pur: 'all', cur: 'UAH', level: 'obl', c32: 'size', m32: 'count' };
  let map34 = null;

  /* 3.1 — розподіл за цільовим призначенням */
  function structurePurposes(qmask) {
    const type = S3.type, T = LM[type], sale = type === 'sale';
    const purposes = LM.meta[type].purposes, colors = PURPOSE_COLORS[type];
    const rows = LM.pick(T, sale ? 0 : 2, { qmask, obl: S3.obl });
    const cnt = new Float64Array(purposes.length), area = new Float64Array(purposes.length);
    for (let j = 0; j < rows.length; j++) { cnt[T.pur[rows[j]]]++; area[T.pur[rows[j]]] += T.area[rows[j]]; }
    const tc = cnt.reduce((a, b) => a + b, 0), ta = area.reduce((a, b) => a + b, 0);
    if (!tc) { $('s-31').innerHTML = '<p class="empty">Немає даних для цього вибору</p>'; return; }
    const column = (vals, total, title) => '<div class="col"><div class="b100">' + purposes.map((p, k) => {
      const share = vals[k] / total * 100;
      return '<i style="height:' + share.toFixed(2) + '%;background:' + colors[k] + ';color:' + (k === 0 ? '#FFFFFF' : '#1B1F24') + '" title="' + esc(p.label) + ': ' + f1(share) + '%">' + (share >= 7 ? f1(share) + '%' : '') + '</i>';
    }).join('') + '</div><small>' + title + '</small></div>';
    const deals = sale ? 'угод' : 'аукціонів';
    $('s-31').innerHTML = '<div class="stk">' + column(cnt, tc, 'Кількість ' + deals) + column(area, ta, 'Площа') +
      '<table class="tbl"><thead><tr><th>Цільове призначення</th><th>' + deals + '</th><th>% ' + deals + '</th><th>площа, га</th><th>% площі</th></tr></thead><tbody>' +
      purposes.map((p, k) => '<tr><td><i class="sw" style="background:' + colors[k] + '"></i>' + esc(p.label) + '</td><td>' + f0(cnt[k]) + '</td><td>' + f1(cnt[k] / tc * 100) + '%</td><td>' + f0(area[k]) + '</td><td>' + f1(area[k] / ta * 100) + '%</td></tr>').join('') +
      '</tbody></table></div>';
    $('s-n31').textContent = sale
      ? 'За обраний період, усі угоди купівлі-продажу до відсіювання викидів. Після чистки в аналізі цін лишаються тільки 01.01 і 01.03, тому фільтр «Цільове призначення» на цей блок не діє.'
      : 'За обраний період, успішні аукціони оренди. Фільтр «Цільове призначення» на цей блок не діє.';
  }

  /* 3.5 — угоди не вище НГО / аукціони з однією ставкою */
  function structureKey(qmask) {
    const type = S3.type, T = LM[type], sale = type === 'sale', cal = LM.cal;
    const nB = S3.q1 - S3.q0 + 1;
    const rowsOf = (mask) => {
      if (!sale) return pickClean(type, { qmask: mask, obl: S3.obl, purCode: S3.pur });
      const pur = purIdx(type, S3.pur);
      return pur === -2 ? EMPTY : LM.pick(T, 0, { qmask: mask, obl: S3.obl, pur });
    };
    const hit = sale ? (i) => (T.flag[i] & 2) !== 0 : (i) => T.bids[i] === 1;
    const tally = (rows, q0, n) => {
      const all = new Float64Array(n), num = new Float64Array(n), area = new Float64Array(n), ratio = new Float64Array(n);
      for (let j = 0; j < rows.length; j++) {
        const i = rows[j], b = T.q[i] - q0;
        all[b]++;
        if (!hit(i)) continue;
        num[b]++;
        area[b] += T.area[i];
        if (sale) ratio[b] += T.price[i] / T.area[i] / T.ngo[i];
      }
      return { all, num, area, ratio };
    };
    const t = tally(rowsOf(qmask), S3.q0, nB);
    const share = Array.from(t.all, (a, b) => (a ? t.num[b] / a * 100 : null));
    const sumAll = t.all.reduce((a, b) => a + b, 0), sumNum = t.num.reduce((a, b) => a + b, 0);
    let prevShare = NaN;
    if (S3.q1 - 1 >= T.firstQ) {
      const p = tally(rowsOf(qRange(S3.q1 - 1, S3.q1 - 1)), S3.q1 - 1, 1);
      if (p.all[0]) prevShare = p.num[0] / p.all[0] * 100;
    }
    const last = nB - 1, lastLabel = cal.qLabel(S3.q1);
    const h1 = sale ? 'Частка угод ≤ НГО' : 'Частка аукціонів з 1 ставкою';
    const h2 = sale ? 'Кількість угод ≤ НГО' : 'Кількість таких аукціонів';
    $('s-heads').innerHTML =
      '<div class="head"><p>' + h1 + ' · ' + lastLabel + '</p><b>' + dash(share[last], (v) => f1(v) + '%') + '</b></div>' +
      '<div class="head"><p>' + h2 + ' · ' + lastLabel + '</p><b>' + f0(t.num[last]) + '</b></div>' +
      '<div class="head"><p>Зміна частки до попереднього кварталу</p><b>' + (ok(share[last]) && ok(prevShare) ? signed(share[last] - prevShare, f1) + ' п.п.' : '—') + '</b></div>' +
      '<div class="head"><p>Частка за весь обраний період</p><b>' + (sumAll ? f1(sumNum / sumAll * 100) + '%' : '—') + '</b></div>';
    $('s-t35').textContent = sale ? 'Угоди за ціною, нижчою або рівною НГО, поквартально' : 'Аукціони з однією ставкою (без конкуренції), поквартально';
    const labels = quarterLabels(S3.q0, S3.q1), partial = partialIndex(type, S3.q0, S3.q1);
    const barColor = sale ? NAVY : OLIVE, lineColor = sale ? ORANGE : NAVY;
    const deals = sale ? 'усіх угод' : 'успішних аукціонів';
    const detail = (i) => C.tipRow(lineColor, 'частка', dash(share[i], (v) => f1(v) + '%')) + C.tipRow(barColor, 'кількість', f0(t.num[i])) +
      '<div class="m">' + deals + ': ' + f0(t.all[i]) + ' · площа: ' + f0(t.area[i]) + ' га' + (sale && t.num[i] ? ' · середня ціна / НГО: ' + f2(t.ratio[i] / t.num[i]) : '') + '</div>';
    $('s-c35a-t').textContent = (sale ? 'Частка від усіх угод, %' : 'Частка від успішних аукціонів, %');
    $('s-c35b-t').textContent = (sale ? 'Угоди за ціною ≤ НГО, кількість' : 'Аукціони з однією ставкою, кількість');
    C.line($('s-c35a'), { labels, series: [{ name: 'частка', color: lineColor, values: share }], fmt: (v) => f1(v) + '%', zero: true, partial, height: 170, pointLabels: true, aria: h1, tip: (i) => '<div class="m">' + f0(t.num[i]) + ' із ' + f0(t.all[i]) + '</div>' });
    C.bars($('s-c35b'), { labels, values: Array.from(t.num), color: barColor, fmt: f0, partial, height: 170, aria: h2, tip: detail });
    $('s-n35').textContent = sale
      ? 'Рахується по всіх угодах купівлі-продажу до відсіювання викидів (саме ці угоди потім відкидає чистка). Знаменник — усі угоди, включно з тими, де НГО не заповнена.'
      : 'Рахується по успішних аукціонах оренди після відсіювання викидів. Одна ставка — єдиний учасник запропонував ціну; це не обов\'язково рівно стартова ціна.';
  }

  /* 3.2 — структура за розміром ділянки / ціна за строком оренди */
  function structureSizes(qmask) {
    const type = S3.type, T = LM[type], sale = type === 'sale', usd = S3.cur === 'USD';
    const rows = pickClean(type, { qmask, obl: S3.obl, purCode: S3.pur });
    const byTerm = !sale && S3.c32 === 'term';
    $('s-cut-f').style.display = sale ? 'none' : '';
    $('s-meas-f').style.display = byTerm ? 'none' : '';
    const u = money(S3.cur);
    if (byTerm) {
      $('s-t32').textContent = 'Ціна оренди за строком договору';
      const groups = LM.group(rows, (i) => TERMS.findIndex((t) => T.years[i] >= t[0] && T.years[i] <= t[1]), TERMS.length);
      const st = TERMS.map((t, k) => LM.leaseStats(groups(k), usd));
      C.bars($('s-c32'), {
        labels: TERMS.map((t) => t[2]), values: st.map((s) => (s.n ? s.avg : null)), color: OLIVE, fmt: f0, height: 440, valueLabels: true, aria: 'Середня ціна оренди за строком договору',
        tip: (i) => C.tipRow(OLIVE, 'середня ціна', f0(st[i].avg) + ' ' + u + '/га') + '<div class="m">медіана: ' + f0(st[i].med) + ' · аукціонів: ' + f0(st[i].n) + ' · площа: ' + f0(st[i].area) + ' га</div>',
      });
      $('s-leg32').innerHTML = '';
      $('s-n32').textContent = 'Середня ціна оренди, ' + u + '/га на рік, за строком договору; за обраний період. Підказка: медіана, кількість аукціонів, площа.';
      return;
    }
    const G = SIZE_GROUPS[type], nG = G.labels.length, nB = S3.q1 - S3.q0 + 1;
    const sizeOf = (a) => { let k = 0; while (k < G.bounds.length && a >= G.bounds[k]) k++; return k; };
    const cells = LM.group(rows, (i) => (T.q[i] - S3.q0) * nG + sizeOf(T.area[i]), nB * nG);
    const values = [];
    for (let b = 0; b < nB; b++) {
      const row = [];
      for (let k = 0; k < nG; k++) {
        const r = cells(b * nG + k);
        let v = r.length;
        if (S3.m32 === 'area') { v = 0; for (let j = 0; j < r.length; j++) v += T.area[r[j]]; }
        row.push(v);
      }
      values.push(row);
    }
    $('s-t32').textContent = sale ? 'Структура угод за розміром ділянки, по кварталах' : 'Структура аукціонів за розміром ділянки, по кварталах';
    const groups = G.labels.map((l, k) => ({ label: l, color: G.pal[k] }));
    C.stack($('s-c32'), {
      labels: quarterLabels(S3.q0, S3.q1), groups, values, height: 440, partial: partialIndex(type, S3.q0, S3.q1), aria: 'Структура за розміром ділянки',
      tip: (b) => {
        const total = values[b].reduce((x, y) => x + y, 0);
        let html = '';
        for (let k = nG - 1; k >= 0; k--) {
          const s = statsOf(type, cells(b * nG + k), usd);
          html += '<div><i class="sw" style="background:' + G.pal[k] + '"></i>' + G.labels[k] + ': <b>' + f1(values[b][k] / total * 100) + '%</b> <span class="m">· ' + f0(s.n) + ' · ' + f0(s.area || 0) + ' га · медіана ' + dash(s.med, f0) + '</span></div>';
        }
        return html;
      },
    });
    $('s-leg32').innerHTML = groups.map((g) => '<span><i class="sw" style="background:' + g.color + '"></i>' + g.label + '</span>').join('');
    $('s-n32').textContent = '100% у кожному кварталі обраного періоду. Підказка: частка, кількість, площа, медіанна ціна (' + u + '/га).';
  }

  /* 3.3 — ціна відносно бази, поквартально */
  function structureBase(qmask) {
    const type = S3.type, T = LM[type], sale = type === 'sale';
    const nB = S3.q1 - S3.q0 + 1;
    const groups = LM.group(pickClean(type, { qmask, obl: S3.obl, purCode: S3.pur }), (i) => T.q[i] - S3.q0, nB);
    const values = [], counts = [];
    for (let b = 0; b < nB; b++) { const s = statsOf(type, groups(b), false); values.push(s.n ? s.base : null); counts.push(s.n); }
    $('s-t33').textContent = sale ? 'Ціна / НГО поквартально' : 'Фінальна / стартова ціна поквартально, %';
    C.line($('s-c33'), {
      labels: quarterLabels(S3.q0, S3.q1), series: [{ name: sale ? 'ціна / НГО' : 'фінальна / стартова', color: sale ? NAVY : '#6E8726', values }],
      fmt: sale ? f2 : (v) => f0(v) + '%', height: 400, pointLabels: true, partial: partialIndex(type, S3.q0, S3.q1),
      ref: sale ? { value: 1, label: 'НГО = 1' } : { value: 100, label: 'стартова ціна = 100%' }, aria: sale ? 'Ціна до НГО поквартально' : 'Фінальна до стартової ціни поквартально',
      tip: (i) => '<div class="m">' + (sale ? 'угод' : 'аукціонів') + ': ' + f0(counts[i]) + '</div>',
    });
    $('s-n33').textContent = sale
      ? 'Гармонічне середнє відношення ціни гектара до НГО гектара по угодах із заповненою оцінкою (після відсіювання викидів).'
      : 'Сума фінальних ставок, поділена на суму стартових, по успішних аукціонах; 100% — торги завершились на стартовій ціні.';
  }

  /* 3.4 — ціна відносно бази на карті */
  function structureMap(qmask) {
    const type = S3.type, T = LM[type], sale = type === 'sale', level = S3.level;
    const n = unitCount(level), key = unitKey(T, level), min = level === 'obl' ? 1 : 10;
    const groups = LM.group(pickClean(type, { qmask, purCode: S3.pur }), key, n);
    const info = new Array(n);
    for (let k = 0; k < n; k++) {
      const r = groups(k);
      if (!r.length) continue;
      if (sale) { const m = LM.saleRatioMedian(r); info[k] = { n: m.n, all: r.length, v: m.n >= min ? m.value : NaN }; }
      else { const s = LM.leaseStats(r, false); info[k] = { n: s.n, all: s.n, v: s.n >= min ? s.base : NaN }; }
    }
    const scale = sale ? C.thresholdScale([1, 1.25, 1.5, 2], NGO_PAL) : C.thresholdScale([150, 250, 400, 600], LEASE_PAL);
    const fmt = sale ? f2 : (v) => f0(v) + '%';
    $('s-t34').textContent = sale ? 'Ціна / НГО на карті: області або громади' : 'Фінальна / стартова ціна на карті: області або громади';
    map34.update({
      level, fill: (k) => (info[k] ? scale(info[k].v) : null),
      selObl: S3.obl >= 0 ? [S3.obl] : [], selHrom: [], zoomObl: S3.obl,
      tip: (lv, k) => {
        const it = info[k];
        let html = '<span class="t">' + esc(unitName(lv, k)) + '</span>';
        if (!it) return html + '<span class="m">немає угод за період</span>';
        html += ok(it.v) ? (sale ? 'ціна / НГО (медіана)' : 'фінальна / стартова') + ': <b>' + fmt(it.v) + '</b><br>' : '<span class="m">менше порогу (' + min + ')</span><br>';
        return html + (sale ? 'угод з НГО: <b>' + f0(it.n) + '</b> із ' + f0(it.all) : 'аукціонів: <b>' + f0(it.n) + '</b>');
      },
    });
    $('s-side34').innerHTML = (sale
      ? legendScale('Ціна / НГО (медіана), за обраний період', NGO_PAL, ['<1,0', '1–1,25', '1,25–1,5', '1,5–2', '≥2,0'], false)
      : legendScale('Фінальна / стартова ціна, %, за обраний період', LEASE_PAL, ['<150%', '150–250', '250–400', '400–600', '≥600%'], false)) + MAP_KEY +
      '<p class="note">' + (sale
        ? 'Помаранчевий — продаж у середньому нижче НГО. Після чистки угод не вище НГО в даних немає (вони в блоці 3.5), тож цей клас лишається порожнім.'
        : 'Чим темніше, тим сильніша конкуренція на торгах.') + ' Громади — з порогом мін. 10 угод, решта сірим.</p>';
  }

  function structureUpdate() {
    clampPeriod(S3);
    const type = S3.type, again = structureUpdate;
    if (!purposeOptions(type).some((o) => o.id === S3.pur)) S3.pur = 'all';
    seg('s-type', TYPE2, type, (v) => { S3.type = v; S3.q1 = lastClosedQ(v); S3.pur = 'all'; again(); });
    const qs = quarterOptions(type);
    select('s-q0', qs, S3.q0, (v) => { S3.q0 = +v; if (S3.q1 < S3.q0) S3.q1 = S3.q0; again(); });
    select('s-q1', qs, S3.q1, (v) => { S3.q1 = +v; if (S3.q0 > S3.q1) S3.q0 = S3.q1; again(); });
    select('s-obl', oblastOptions(), S3.obl, (v) => { S3.obl = +v; again(); });
    select('s-pur', purposeOptions(type), S3.pur, (v) => { S3.pur = v; again(); });
    select('s-cur', CURRENCY, S3.cur, (v) => { S3.cur = v; again(); });
    seg('s-level', LEVELS, S3.level, (v) => { S3.level = v; again(); }, true);
    seg('s-cut', [{ id: 'size', label: 'Розмір ділянки' }, { id: 'term', label: 'Строк договору' }], S3.c32, (v) => { S3.c32 = v; again(); }, true);
    seg('s-meas', [{ id: 'count', label: type === 'sale' ? 'Кількістю угод' : 'Кількістю аукціонів' }, { id: 'area', label: 'Площею' }], S3.m32, (v) => { S3.m32 = v; again(); }, true);
    $('s-base').textContent = type === 'sale' ? 'Ціна відносно бази: нормативна грошова оцінка (НГО)' : 'Ціна відносно бази: стартова ціна аукціону';
    const qmask = qRange(S3.q0, S3.q1);
    structurePurposes(qmask);
    structureKey(qmask);
    structureSizes(qmask);
    structureBase(qmask);
    structureMap(qmask);
    syncUrl('structure');
  }

  function structure() {
    view.innerHTML =
      '<div class="bar">' +
      '<div class="f"><span class="lbl">Тип даних</span><div id="s-type"></div></div>' +
      '<div class="f"><label for="s-q0">Період з</label><select id="s-q0"></select></div>' +
      '<div class="f"><label for="s-q1">по</label><select id="s-q1"></select></div>' +
      '<div class="f"><label for="s-obl">Область</label><select id="s-obl"></select></div>' +
      '<div class="f"><label for="s-pur">Цільове призначення</label><select id="s-pur"></select></div>' +
      '<div class="f"><label for="s-cur">Валюта</label><select id="s-cur"></select></div></div>' +
      '<p class="note">Один тип угод на сторінці: ціну продажу порівнюємо з НГО, ціну оренди — зі стартовою ціною аукціону.</p>' +
      '<div class="grid">' +
      '<div class="sect">Структура угод</div>' +
      '<section class="card c12"><div class="hd"><span class="num">3.1</span><h3>Розподіл угод за цільовим призначенням (КВЦПЗ), %</h3></div><div id="s-31"></div><p class="note" id="s-n31"></p></section>' +

      '<section class="card key c6"><div class="hd"><span class="num">3.5</span><span class="keyb">Ключовий блок</span><h3 id="s-t35"></h3></div>' +
      '<div class="heads" id="s-heads"></div>' +
      '<h4 id="s-c35a-t"></h4><div class="plot" id="s-c35a"></div>' +
      '<h4 id="s-c35b-t"></h4><div class="plot" id="s-c35b"></div>' +
      '<p class="note" id="s-n35"></p></section>' +

      '<section class="card c6"><div class="hd"><span class="num">3.2</span><h3 id="s-t32"></h3></div>' +
      '<div class="ctrls"><div class="f" id="s-cut-f"><span class="lbl">Розріз</span><div id="s-cut"></div></div>' +
      '<div class="f" id="s-meas-f"><span class="lbl">Частка за</span><div id="s-meas"></div></div></div>' +
      '<div class="plot" id="s-c32"></div><div class="legend" id="s-leg32"></div><p class="note" id="s-n32"></p></section>' +

      '<div class="sect" id="s-base"></div>' +
      '<section class="card c4"><div class="hd"><span class="num">3.3</span><h3 id="s-t33"></h3></div><div class="plot" id="s-c33"></div><p class="note" id="s-n33"></p></section>' +
      '<section class="card c8"><div class="hd"><span class="num">3.4</span><h3 id="s-t34"></h3></div>' +
      '<div class="ctrls"><div class="f"><span class="lbl">Рівень</span><div id="s-level"></div></div></div>' +
      '<div class="mapwrap stack"><div class="mapbox" id="s-map34"></div><div class="side" id="s-side34"></div></div></section>' +
      '</div>';
    map34 = new C.Map($('s-map34'), { aria: 'Карта ціни відносно бази', onClick: (level, i) => { if (level === 'obl') { S3.obl = S3.obl === i ? -1 : i; structureUpdate(); } } });
    structureUpdate();
  }

  /* ═════════════════════════ каркас ═══════════════════════════════════════ */
  const VIEWS = {
    overview: { title: 'Огляд ринку', render: overview, update: overviewUpdate, state: S1 },
    regions: { title: 'Регіони і громади', render: regions, update: regionsUpdate, state: S2 },
    structure: { title: 'Структура і ціноутворення', render: structure, update: structureUpdate, state: S3 },
  };
  let current = null;

  /* Стан фільтрів живе в адресі (#regions?type=lease&level=hrom), тож посиланням
   * можна поділитись саме на той вигляд, який бачиш. */
  const ALLOWED = {
    mode: ['all', 'sale', 'lease'], cur: ['UAH', 'USD'], type: ['sale', 'lease'], level: ['obl', 'hrom'], lvl23: ['obl', 'hrom'],
    metric: ['count', 'area', 'avg', 'med', 'wavg', 'base'], view: ['value', 'change'], cmp: Object.keys(CMP), gran: ['q', 'm'],
    r23: ['tsv', 'ngo'], c32: ['size', 'term'], m32: ['count', 'area'], q: ['all', '1', '2', '3', '4'], min: ['auto', '1', '5', '10', '20', '50'],
    pur: ['all', '01.01', '01.02', '01.03', '01.13', 'other'],
  };
  const DEFAULTS = {};
  const asText = (v) => (Array.isArray(v) ? v.join(',') : String(v));

  function readUrl(S, query) {
    const nObl = LM.meta.oblasts.length, hromadas = LM.meta.hromadas;
    new URLSearchParams(query).forEach((v, k) => {
      if (!(k in S)) return;
      const was = S[k];
      if (ALLOWED[k]) { if (ALLOWED[k].includes(v)) S[k] = v; return; }
      if (k === 'year') { if (v === 'all' || (+v >= LM.cal.qYear(0) && +v <= LM.cal.qYear(LM.cal.nQ - 1))) S[k] = v; return; }
      if (k === 'obls') { S[k] = Array.from(new Set(v.split(',').map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x < nObl))).slice(0, MAX_PICK); return; }
      if (k === 'hroms') { S[k] = Array.from(new Set(v.split(',').map(Number).filter((x) => Number.isInteger(x) && hromadas[x] && hromadas[x].obl >= 0))).slice(0, MAX_PICK); return; }
      if (typeof was === 'boolean') { S[k] = v === 'true'; return; }
      if (typeof was === 'number' && Number.isInteger(+v)) {
        if ((k === 'obl' || k === 'hromObl') && (+v < -1 || +v >= nObl)) return;
        S[k] = +v;
      }
    });
  }

  function syncUrl(name) {
    const S = VIEWS[name].state, def = DEFAULTS[name], p = [];
    Object.keys(S).forEach((k) => { if (asText(S[k]) !== asText(def[k])) p.push(k + '=' + encodeURIComponent(asText(S[k])).replace(/%2C/g, ',')); });
    // ключ доступу лишається в адресі: скопійоване посилання відкриється й в іншої людини
    p.push('k=' + accessKey);
    history.replaceState(null, '', '#' + name + '?' + p.join('&'));
  }

  /* ── доступ за посиланням ─────────────────────────────────────────────── */
  const KEY_STORE = 'land-market-dashboard-key';
  let accessKey = '';

  const keyFrom = (text) => { const m = /(?:^|[#?&\s])k=([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/.exec(text) || /^\s*([A-Za-z0-9_-]{43})\s*$/.exec(text); return m ? m[1] : ''; };
  const stored = (fn) => { try { return fn(window.localStorage); } catch (err) { return ''; } };   // сховище може бути вимкнене

  function findKey() {
    return keyFrom(location.hash) || stored((s) => s.getItem(KEY_STORE)) || '';
  }

  function locked(wrong) {
    document.body.classList.add('locked');
    $('title').textContent = 'Ринок с/г земель України';
    document.title = 'Ринок с/г земель України — дашборд';
    view.innerHTML = '<section class="card lock"><h2>Доступ за посиланням</h2>' +
      '<p>' + (wrong ? 'Ключ із цього посилання не підходить: можливо, посилання оновили або воно скопійоване не повністю.'
        : 'Щоб відкрити дашборд, потрібне повне посилання з ключем доступу.') +
      ' Попросіть актуальне посилання в того, хто ним з вами поділився.</p>' +
      '<form id="lock-f"><label for="lock-i">Посилання або ключ</label>' +
      '<div class="lockrow"><input id="lock-i" type="text" autocomplete="off" spellcheck="false" placeholder="…#k=…">' +
      '<button type="submit">Відкрити</button></div><p class="note" id="lock-n" hidden>Тут немає ключа: він має 43 символи й стоїть після «k=».</p></form></section>';
    $('lock-f').onsubmit = (e) => {
      e.preventDefault();
      const k = keyFrom($('lock-i').value.trim());
      if (!k) { $('lock-n').hidden = false; return; }
      history.replaceState(null, '', '#k=' + k);
      location.reload();
    };
  }

  function route() {
    const parts = location.hash.slice(1).split('?');
    const name = VIEWS[parts[0]] ? parts[0] : 'overview';
    current = VIEWS[name];
    if (parts[1]) readUrl(current.state, parts[1]);
    document.querySelectorAll('.tab').forEach((a) => {
      const on = a.dataset.view === name;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    $('title').textContent = current.title;
    document.title = current.title + ' — ринок с/г земель України';
    C.tipHide();
    current.render();
  }

  function methodology() {
    const m = LM.meta;
    $('method').innerHTML = '<div class="in">' +
      '<button class="ghost x" type="button" id="m-close">Закрити</button>' +
      '<h2 id="method-h">Методологія</h2>' +
      '<h3>Джерела</h3><ul>' +
      '<li><b>Купівля-продаж</b> — знеособлені дані Держгеокадастру про зареєстровані угоди (land.gov.ua), з 1 липня 2021 року по ' + LM.sale.last.date + '. У розрахунках — ' + f0(m.sale.clean) + ' угод із ' + f0(m.sale.rows) + ' після відсіювання викидів.</li>' +
      '<li><b>Оренда</b> — земельні торги з оренди с/г земель у системі Прозорро.Продажі, по ' + LM.lease.last.date + '. У розрахунках цін — ' + f0(m.lease.trimmed) + ' успішних аукціонів із ' + f0(m.lease.rows) + ' оголошених.</li>' +
      '<li>Курс долара — офіційний курс НБУ на день угоди або аукціону. Межі громад — OCHA, станом на 2024 рік.</li></ul>' +
      '<h3>Чистка</h3><ul>' +
      '<li>Купівля-продаж: лишаються землі для товарного с/г виробництва (01.01) і особистого селянського господарства (01.03); відкидаються угоди з ціною не вище НГО і крайні відхилення ціни від медіани свого року та області.</li>' +
      '<li>Оренда: лише успішні аукціони; відкидаються по 2% найнижчих і найвищих відхилень ціни від медіани свого року та області.</li>' +
      '<li>Область визначається за кодом із кадастрового номера чи КОАТУУ; громада — за переходом КОАТУУ → КАТОТТГ. Для частини угод (сільради, поділені між кількома громадами) громада визначена наближено.</li></ul>' +
      '<h3>Показники</h3><ul>' +
      '<li><b>Середня ціна</b> — середнє по угодах від «ціна ÷ площа». <b>Медіанна</b> — значення посередині. <b>Середньозважена</b> — сума цін ÷ сума площ.</li>' +
      '<li><b>Ціна / НГО</b> (продаж) — гармонічне середнє відношення ціни гектара до нормативної грошової оцінки гектара; на карті 3.4 — медіана цього відношення.</li>' +
      '<li><b>Обсяг ринку оренди</b> — сума річної плати за всіма успішними аукціонами (до відсіювання викидів); решта показників оренди — після відсіювання, тому обсяг ÷ площа не дорівнює середньозваженій ціні.</li>' +
      '<li><b>Фінальна / стартова ціна</b> — сума фінальних ставок ÷ сума стартових. <b>Річна плата / НГО</b> — медіана по аукціонах.</li>' +
      '<li><b>Частка успішних аукціонів</b> — успішні ÷ усі оголошені торги з оренди, включно зі скасованими та ще не завершеними.</li>' +
      '<li><b>Угоди ≤ НГО</b> рахуються по всіх угодах до відсіювання викидів, бо чистка саме їх і відкидає.</li></ul>' +
      '<p class="note">Останній квартал може бути неповним — тоді його позначено, а за замовчуванням період закінчується останнім закритим кварталом.</p></div>';
    $('m-close').onclick = () => $('method').close();
  }

  async function init() {
    accessKey = findKey();
    if (!accessKey) return locked(false);
    try {
      await LM.load(accessKey);
    } catch (err) {
      if (err.kind === 'locked') { stored((s) => s.removeItem(KEY_STORE)); return locked(true); }
      view.innerHTML = '<p class="error">Не вдалося завантажити дані дашборду: ' + esc(err.message) + '. Спробуйте оновити сторінку.</p>';
      return;
    }
    stored((s) => s.setItem(KEY_STORE, accessKey));
    const cal = LM.cal;
    // перший квартал із даними для кожного типу угод
    ['sale', 'lease'].forEach((type) => {
      const T = LM[type], bit = bitOf(type);
      let first = cal.nQ;
      for (let i = 0; i < T.n; i++) if ((T.flag[i] & bit) && T.q[i] < first) first = T.q[i];
      T.firstQ = first;
    });
    S2.q0 = S3.q0 = LM.sale.firstQ;
    S2.q1 = S3.q1 = lastClosedQ('sale');
    Object.keys(VIEWS).forEach((name) => { DEFAULTS[name] = JSON.parse(JSON.stringify(VIEWS[name].state)); });

    LM.hromByLabel = new Map();
    const list = document.createElement('datalist');
    list.id = 'hrom-list';
    let options = '';
    LM.meta.hromadas.forEach((h, i) => {
      if (h.obl < 0) return;
      const label = hromLong(i);
      LM.hromByLabel.set(label, i);
      options += '<option value="' + esc(label) + '">';
    });
    list.innerHTML = options;
    document.body.appendChild(list);

    $('foot').innerHTML = 'Джерела: Держгеокадастр (купівля-продаж), Прозорро.Продажі (оренда), НБУ (курс), OCHA (межі громад). Дані: купівля-продаж по ' + LM.sale.last.date + ', оренда по ' + LM.lease.last.date +
      '. Оновлено ' + LM.meta.built.split('-').reverse().join('.') +
      '. <a href="#" id="f-method">Методологія</a>';
    methodology();
    $('f-method').onclick = (e) => { e.preventDefault(); $('method').showModal(); };

    window.addEventListener('hashchange', route);
    let timer = null, width = window.innerWidth;
    window.addEventListener('resize', () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      clearTimeout(timer);
      timer = setTimeout(() => current && current.update(), 150);
    });
    route();
  }

  window.addEventListener('error', (e) => {
    if (!view.querySelector('.error')) view.insertAdjacentHTML('afterbegin', '<p class="error">Помилка на сторінці: ' + esc(e.message) + '</p>');
  });
  window.addEventListener('unhandledrejection', (e) => {
    if (!view.querySelector('.error')) view.insertAdjacentHTML('afterbegin', '<p class="error">Помилка на сторінці: ' + esc(e.reason && e.reason.message || e.reason) + '</p>');
  });
  init();
})();
