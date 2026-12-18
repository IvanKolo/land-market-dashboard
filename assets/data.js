/* Завантаження даних і розрахунки.
 *
 * У браузер приходять не готові цифри, а самі угоди (по одному значенню на
 * угоду в кожній колонці), тому будь-який показник для будь-якого фільтра
 * рахується тут тими самими формулами, що й у пайплайні:
 *   середня ціна          — середнє «ціна / площа» по угодах
 *   середньозважена ціна  — сума цін / сума площ
 *   ціна / НГО (продаж)   — гармонічне середнє, 1 / середнє(НГО_га / ціна_га)
 *   фінальна / стартова   — сума фінальних ставок / сума стартових
 */
(function () {
  'use strict';
  const LM = window.LM = {};

  /* Мова: 'uk' (за замовчуванням) або 'en'. Береться з адреси (…&lang=en), інакше з вибору,
   * який запам'ятав браузер. Перемикач перезавантажує сторінку, тож мова не міняється на ходу
   * і всі підписи збираються один раз. tr(українською, англійською) повертає потрібний варіант. */
  const LANG_STORE = 'land-market-dashboard-lang';
  const safe = (fn) => { try { return fn(window.localStorage); } catch (err) { return null; } };
  const inUrl = /[#?&]lang=(en|uk)(?![A-Za-z])/.exec(location.hash);
  LM.lang = inUrl ? inUrl[1] : (safe((s) => s.getItem(LANG_STORE)) === 'en' ? 'en' : 'uk');
  /* Кожен переклад запам'ятовується парою «як показано → як було б іншою мовою». З цих пар
   * LM.other(текст) збирає той самий текст іншою мовою: він невидимо кладеться під видимий,
   * щоб блок мав однакову висоту в обох версіях і при перемиканні мови нічого не зсувалось. */
  const PAIRS = new Map();
  let fragments = null;
  LM.tr = (uk, en) => {
    const en_ = LM.lang === 'en';
    if (typeof uk === 'string' && typeof en === 'string' && uk !== en) {
      const shown = en_ ? en : uk;
      if (!PAIRS.has(shown)) { PAIRS.set(shown, en_ ? uk : en); fragments = null; }
    }
    return en_ ? en : uk;
  };
  LM.other = (text) => {
    if (PAIRS.has(text)) return PAIRS.get(text);
    if (!fragments) fragments = Array.from(PAIRS.keys()).filter((k) => k.trim().length >= 3).sort((a, b) => b.length - a.length);
    // вставлені шматки позначаємо, щоб коротші фрагменти не спрацювали всередині вже заміненого
    const done = [];
    let out = text;
    for (const f of fragments) {
      if (out.indexOf(f) < 0) continue;
      out = out.split(f).join('\u0001' + done.length + '\u0002');
      done.push(PAIRS.get(f));
    }
    return out.replace(/\u0001(\d+)\u0002/g, (m, k) => done[+k]);
  };
  LM.locale = LM.lang === 'en' ? 'en-US' : 'uk-UA';
  LM.setLang = function (lang) {
    safe((s) => s.setItem(LANG_STORE, lang));
    let hash = location.hash.replace(/([?&])lang=(en|uk)(&|$)/, (m, a, b, c) => (c ? a : ''));
    if (!hash || hash === '#') hash = '#overview';
    history.replaceState(null, '', hash + (hash.indexOf('?') < 0 ? '?' : '&') + 'lang=' + lang);
    location.reload();
  };
  const tr = LM.tr;
  /* дата з ISO: 30.11.2026 українською, 30 Nov 2026 англійською */
  LM.fmtDate = (iso) => (LM.lang === 'en'
    ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z'))
    : iso.split('-').reverse().join('.'));
  const ARRAYS = { uint8: Uint8Array, uint16: Uint16Array, float32: Float32Array };
  const NO_HROMADA = 65535;

  /* Файли даних зашифровані (AES-256-GCM): 12 байтів одноразового числа, далі шифротекст.
   * Ключ приходить із посилання (частина після «#», на сервер вона не передається).
   * Помилка з kind = 'locked' означає, що ключ не підходить. */
  function importKey(text) {
    const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
    const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  }

  async function fetchPlain(name, key) {
    // позначка версії даних (її ставить build_dashboard.py) змінює адресу файлу, коли змінюються дані
    const mark = document.querySelector('meta[name="lm-data"]');
    const resp = await fetch('data/' + name + '.enc' + (mark && mark.content ? '?v=' + mark.content : ''));
    if (!resp.ok) throw new Error(tr('Не вдалося завантажити ', 'Could not load ') + name + ' (' + resp.status + ')');
    const buf = await resp.arrayBuffer();
    let packed;
    try {
      packed = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: new Uint8Array(buf, 0, 12), additionalData: new TextEncoder().encode(name) },
        key, new Uint8Array(buf, 12));
    } catch (err) {
      throw Object.assign(new Error(tr('Ключ не підходить', 'The key does not fit')), { kind: 'locked' });
    }
    const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).arrayBuffer();
  }

  async function fetchJson(name, key) {
    return JSON.parse(new TextDecoder().decode(await fetchPlain(name, key)));
  }

  async function fetchTable(name, info, key) {
    const buf = await fetchPlain(name, key);
    const table = { n: info.rows };
    for (const col of info.columns) {
      table[col.name] = new ARRAYS[col.type](buf, col.offset, col.length);
    }
    return table;
  }

  /* Календар: день 0 = дата відкриття ринку (1 липня 2021), це початок кварталу,
   * тож місяць 0 і квартал 0 починаються того самого дня. */
  function buildCalendar(epoch, days) {
    const parts = epoch.split('-').map(Number);
    const y0 = parts[0], m0 = parts[1] - 1;
    const base = Date.UTC(y0, m0, parts[2]);
    const dayMonth = new Uint8Array(days), dayQuarter = new Uint8Array(days);
    for (let d = 0; d < days; d++) {
      const dt = new Date(base + d * 864e5);
      const y = dt.getUTCFullYear(), m = dt.getUTCMonth();
      dayMonth[d] = (y - y0) * 12 + (m - m0);
      dayQuarter[d] = (y * 4 + Math.floor(m / 3)) - (y0 * 4 + Math.floor(m0 / 3));
    }
    const q0abs = y0 * 4 + Math.floor(m0 / 3);
    const MONTHS = tr(['січ', 'лют', 'бер', 'кві', 'тра', 'чер', 'лип', 'сер', 'вер', 'жов', 'лис', 'гру'],
      ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
    return {
      dayMonth, dayQuarter, base,
      qYear: (q) => Math.floor((q0abs + q) / 4),
      qNum: (q) => (q0abs + q) % 4 + 1,
      qLabel: (q) => Math.floor((q0abs + q) / 4) + ' Q' + ((q0abs + q) % 4 + 1),
      qIndex: (year, num) => year * 4 + (num - 1) - q0abs,
      mLabel: (m) => MONTHS[(m0 + m) % 12] + ' ' + (y0 + Math.floor((m0 + m) / 12)),
      dayOf: (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - base) / 864e5),
    };
  }

  function addPeriods(table, cal) {
    const n = table.n, q = new Uint8Array(n), m = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      q[i] = cal.dayQuarter[table.day[i]];
      m[i] = cal.dayMonth[table.day[i]];
    }
    table.q = q;
    table.m = m;
  }

  /* останній день із даними: номер кварталу й місяця та чи закритий цей квартал */
  function lastPeriod(cal, iso) {
    const d = cal.dayOf(iso);
    const q = cal.dayQuarter[d];
    const nextDate = new Date(cal.base + (d + 1) * 864e5);   // наступний день — уже новий місяць / квартал?
    const mClosed = nextDate.getUTCDate() === 1;
    const closed = mClosed && nextDate.getUTCMonth() % 3 === 0;
    return { day: d, q, m: cal.dayMonth[d], closed, mClosed, date: LM.fmtDate(iso) };
  }

  LM.load = async function (keyText) {
    let key;
    try { key = await importKey(keyText); } catch (err) { throw Object.assign(new Error(tr('Ключ не підходить', 'The key does not fit')), { kind: 'locked' }); }
    // довідник маленький: якщо ключ не той, дізнаємось про це, не качаючи таблиць
    const meta = await fetchJson('meta', key);
    const [geo, sale, lease] = await Promise.all([fetchJson('geo', key), fetchTable('sale', meta.sale, key), fetchTable('lease', meta.lease, key)]);
    // назви: bare — область без слова «область» (для карт і списків); англійські беруться з довідника
    const en = LM.lang === 'en';
    meta.oblasts.forEach((o) => {
      o.bare = en ? o.name_en : o.name.replace(' область', '');
      if (en) { o.name = o.name_en + ' oblast'; o.short = o.short_en; }
    });
    if (en) {
      meta.hromadas.forEach((h) => { h.name = h.name_en; h.raion = h.raion_en; });
      meta.sale.purposes.concat(meta.lease.purposes).forEach((p) => { p.label = p.label_en; });
    }
    const days = meta.usd.length;
    const cal = buildCalendar(meta.epoch, days);
    addPeriods(sale, cal);
    addPeriods(lease, cal);
    const rate = new Float64Array(days);
    for (let d = 0; d < days; d++) rate[d] = meta.usd[d] == null ? NaN : meta.usd[d];

    sale.last = lastPeriod(cal, meta.sale.last_date);
    lease.last = lastPeriod(cal, meta.lease.last_date);
    cal.nQ = Math.max(sale.last.q, lease.last.q) + 1;

    Object.assign(LM, { meta, geo, sale, lease, cal, rate, NO_HROMADA });
  };

  /* ── вибірка й групування ─────────────────────────────────────────────── */

  /* номери рядків, що проходять фільтр.
   * bit: 0 — усі рядки; для продажів 1 — після обрізки; для оренди 1 — успішні,
   * 2 — успішні після обрізки. */
  LM.pick = function (table, bit, f) {
    const n = table.n, out = new Uint32Array(n);
    const flag = table.flag, Q = table.q, O = table.obl, P = table.pur, H = table.hrom;
    const qm = f.qmask || null;
    const obl = f.obl == null ? -1 : f.obl;
    const pur = f.pur == null ? -1 : f.pur;
    const hrom = f.hrom == null ? -1 : f.hrom;
    let c = 0;
    for (let i = 0; i < n; i++) {
      if (bit && !(flag[i] & bit)) continue;
      if (qm && !qm[Q[i]]) continue;
      if (obl >= 0 && O[i] !== obl) continue;
      if (pur >= 0 && P[i] !== pur) continue;
      if (hrom >= 0 && H[i] !== hrom) continue;
      out[c++] = i;
    }
    return out.subarray(0, c);
  };

  /* розкладає рядки по групах; keyOf(i) < 0 або >= nGroups — рядок не входить */
  LM.group = function (rows, keyOf, nGroups) {
    const start = new Uint32Array(nGroups + 1), keys = new Int32Array(rows.length);
    for (let j = 0; j < rows.length; j++) {
      let k = keyOf(rows[j]);
      if (k < 0 || k >= nGroups) k = -1;
      keys[j] = k;
      if (k >= 0) start[k + 1]++;
    }
    for (let k = 0; k < nGroups; k++) start[k + 1] += start[k];
    const pos = start.slice(0, nGroups), out = new Uint32Array(start[nGroups]);
    for (let j = 0; j < rows.length; j++) {
      const k = keys[j];
      if (k >= 0) out[pos[k]++] = rows[j];
    }
    return (k) => out.subarray(start[k], start[k + 1]);
  };

  function median(values, n) {
    if (!n) return NaN;
    const v = n === values.length ? values : values.subarray(0, n);
    v.sort();
    const mid = n >> 1;
    return n % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
  }
  LM.median = median;

  /* ── показники продажу ────────────────────────────────────────────────── */

  LM.saleStats = function (rows, usd) {
    const S = LM.sale, rate = LM.rate, n = rows.length;
    if (!n) return { n: 0 };
    const pha = new Float64Array(n), plots = new Float64Array(n);
    let area = 0, vol = 0, sumPha = 0, inv = 0, invN = 0, tsv = 0;
    for (let j = 0; j < n; j++) {
      const i = rows[j], a = S.area[i], p = S.price[i];
      const perHa = p / a;                      // грн/га
      const ngo = S.ngo[i];
      if (ngo === ngo && perHa > 0) { inv += ngo / perHa; invN++; }
      const k = usd ? 1 / rate[S.day[i]] : 1;   // курс НБУ на день угоди
      pha[j] = perHa * k;
      plots[j] = a;
      area += a;
      vol += p * k;
      sumPha += perHa * k;
      if (S.pur[i] === 0) tsv++;
    }
    return {
      n, area, vol,
      avg: sumPha / n,
      med: median(pha, n),
      wavg: vol / area,
      base: invN && inv > 0 ? invN / inv : NaN,
      plotAvg: area / n,
      plotMed: median(plots, n),
      tsv: tsv / n * 100,
    };
  };

  /* медіана «ціна / НГО» по угодах із заповненою оцінкою */
  LM.saleRatioMedian = function (rows) {
    const S = LM.sale, r = new Float64Array(rows.length);
    let c = 0;
    for (let j = 0; j < rows.length; j++) {
      const i = rows[j], ngo = S.ngo[i];
      if (ngo > 0) r[c++] = S.price[i] / S.area[i] / ngo;
    }
    return { n: c, value: median(r, c) };
  };

  /* ── показники оренди ─────────────────────────────────────────────────── */

  LM.leaseStats = function (rows, usd) {
    const L = LM.lease, rate = LM.rate, n = rows.length;
    if (!n) return { n: 0 };
    const pha = new Float64Array(n), plots = new Float64Array(n), toNgo = new Float64Array(n);
    let area = 0, vol = 0, sumPha = 0, income = 0, start = 0, bids = 0, one = 0, tsv = 0, osg = 0, ngoN = 0;
    for (let j = 0; j < n; j++) {
      const i = rows[j], a = L.area[i], inc = L.income[i];
      const k = usd ? 1 / rate[L.day[i]] : 1;   // курс НБУ на день аукціону
      pha[j] = inc / a * k;
      plots[j] = a;
      area += a;
      vol += inc * k;
      sumPha += pha[j];
      income += inc;
      start += L.start[i];
      bids += L.bids[i];
      if (L.bids[i] === 1) one++;
      if (L.pur[i] === 0) tsv++;
      if (L.pur[i] === 1) osg++;
      if (L.ngo[i] > 0) toNgo[ngoN++] = inc / L.ngo[i] * 100;
    }
    return {
      n, area, vol,
      avg: sumPha / n,
      med: median(pha, n),
      wavg: vol / area,
      base: start > 0 ? income / start * 100 : NaN,
      bids: bids / n,
      one, oneShare: one / n * 100,
      plotAvg: area / n,
      plotMed: median(plots, n),
      tsv: tsv / n * 100,
      tsvN: tsv, osgN: osg,
      rentNgo: median(toNgo, ngoN),
    };
  };

  /* усі аукціони оренди: частка успішних і сума плати за всіма успішними */
  LM.leaseBase = function (rows, usd) {
    const L = LM.lease, rate = LM.rate;
    let succ = 0, vol = 0;
    for (let j = 0; j < rows.length; j++) {
      const i = rows[j];
      if (L.flag[i] & 1) {
        succ++;
        vol += usd ? L.income[i] / rate[L.day[i]] : L.income[i];
      }
    }
    return { n: rows.length, succ, share: rows.length ? succ / rows.length * 100 : NaN, vol };
  };
})();
