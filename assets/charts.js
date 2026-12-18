/* Графіки й карти на чистому SVG: лінії, стовпчики, 100%-стовпчики, картограма. */
(function () {
  'use strict';
  const LM = window.LM, C = LM.charts = {};
  const NS = 'http://www.w3.org/2000/svg';
  const INK = '#1B1F24', GRID = '#E4E8EE', AXIS = '#C9D0D9';

  function svgEl(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  /* ── підказка ─────────────────────────────────────────────────────────── */
  const tip = document.getElementById('tip');
  C.tipShow = function (html, evt) {
    tip.innerHTML = html;
    tip.hidden = false;
    const pad = 14, w = tip.offsetWidth, h = tip.offsetHeight;
    let x = evt.clientX + pad, y = evt.clientY + pad;
    if (x + w > window.innerWidth - 8) x = evt.clientX - w - pad;
    if (y + h > window.innerHeight - 8) y = evt.clientY - h - pad;
    tip.style.left = Math.max(8, x) + 'px';
    tip.style.top = Math.max(8, y) + 'px';
  };
  C.tipHide = function () { tip.hidden = true; };
  C.tipRow = (color, name, value) =>
    '<div><i class="sw" style="background:' + color + '"></i>' + name + ': <b>' + value + '</b></div>';

  function niceTicks(lo, hi, target) {
    if (!(hi > lo)) hi = lo + 1;
    const raw = (hi - lo) / target, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
    const ticks = [];
    for (let v = Math.floor(lo / step) * step; ; v += step) {
      ticks.push(+v.toFixed(10));
      if (v >= hi || ticks.length > 40) break;
    }
    return ticks;
  }

  function isEmpty(container, hasData) {
    if (hasData) return false;
    container.innerHTML = '<p class="empty">' + LM.tr('Немає даних для цього вибору', 'No data for this selection') + '</p>';
    return true;
  }

  /* спільна рамка: сітка, підписи осей, смуга неповного періоду */
  function frame(container, opt, lo, hi) {
    container.innerHTML = '';
    const W = Math.max(260, container.clientWidth || 600), H = opt.height || 220;
    const ticks = niceTicks(lo, hi, opt.ticks || 4);
    const tickText = ticks.map(opt.fmtAxis || opt.fmt);
    const L = Math.max.apply(null, tickText.map((s) => s.length)) * 6.4 + 14;
    const R = opt.right || 12, T = 14, B = 26;
    const svg = svgEl('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, class: 'chart', role: 'img', 'aria-label': opt.aria || LM.tr('Графік', 'Chart') }, container);
    const y0 = ticks[0], y1 = ticks[ticks.length - 1];
    const y = (v) => T + (H - T - B) * (1 - (v - y0) / (y1 - y0));
    const n = opt.labels.length, band = (W - L - R) / n, x = (i) => L + band * (i + 0.5);

    if (opt.partial != null && opt.partial >= 0 && opt.partial < n) {
      svgEl('rect', { x: L + band * opt.partial, y: T, width: band, height: H - T - B, fill: '#F3F5F8' }, svg);
    }
    ticks.forEach((t, i) => {
      svgEl('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), stroke: i === 0 ? AXIS : GRID }, svg);
      svgEl('text', { x: L - 6, y: y(t) + 4, 'text-anchor': 'end' }, svg).textContent = tickText[i];
    });
    const widest = Math.max.apply(null, opt.labels.map((s) => String(s).length)) * 6.2 + 12;
    const step = Math.max(1, Math.ceil(widest / band));
    for (let i = 0; i < n; i++) {
      if ((n - 1 - i) % step) continue;
      const anchor = i === n - 1 && band < widest ? 'end' : 'middle';
      svgEl('text', { x: anchor === 'end' ? W - R : x(i), y: H - 8, 'text-anchor': anchor }, svg).textContent = opt.labels[i];
    }
    return { svg, W, H, L, R, T, B, x, y, band, n };
  }

  /* невидима зона над графіком: показує підказку для найближчого періоду */
  function hover(f, onIndex) {
    const zone = svgEl('rect', { x: f.L, y: f.T, width: f.W - f.L - f.R, height: f.H - f.T - f.B, fill: 'transparent' }, f.svg);
    const at = (evt) => {
      const box = f.svg.getBoundingClientRect();
      const px = (evt.clientX - box.left) * (f.W / box.width);
      return Math.max(0, Math.min(f.n - 1, Math.floor((px - f.L) / f.band)));
    };
    zone.addEventListener('mousemove', (evt) => onIndex(at(evt), evt));
    zone.addEventListener('mouseleave', () => onIndex(-1));
  }

  /* ── лінії ────────────────────────────────────────────────────────────── */
  C.line = function (container, opt) {
    const all = [];
    opt.series.forEach((s) => s.values.forEach((v) => { if (v != null && isFinite(v)) all.push(v); }));
    if (isEmpty(container, all.length)) return;
    if (opt.ref) all.push(opt.ref.value);
    let lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
    const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.1 || 1;
    lo = opt.zero ? Math.min(0, lo) : (lo >= 0 ? Math.max(0, lo - pad) : lo - pad);
    hi += pad;
    const f = frame(container, opt, lo, hi);

    if (opt.ref) {
      const ry = f.y(opt.ref.value);
      svgEl('line', { x1: f.L, x2: f.W - f.R, y1: ry, y2: ry, stroke: '#E08A3C', 'stroke-dasharray': '5 4', 'stroke-width': 1.5 }, f.svg);
      svgEl('text', { x: f.W - f.R - 2, y: ry - 5, 'text-anchor': 'end', style: 'fill:#8A4209' }, f.svg).textContent = opt.ref.label;
    }
    opt.series.forEach((s) => {
      let d = '', pen = false;
      const alone = [];
      s.values.forEach((v, i) => {
        if (v == null || !isFinite(v)) { pen = false; return; }
        d += (pen ? 'L' : 'M') + f.x(i).toFixed(1) + ' ' + f.y(v).toFixed(1);
        const prev = s.values[i - 1], next = s.values[i + 1];
        if ((prev == null || !isFinite(prev)) && (next == null || !isFinite(next))) alone.push(i);
        pen = true;
      });
      svgEl('path', { d, fill: 'none', stroke: s.color, 'stroke-width': s.dash ? 2 : 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': s.dash ? '5 4' : '' }, f.svg);
      alone.forEach((i) => svgEl('circle', { cx: f.x(i), cy: f.y(s.values[i]), r: 3, fill: s.color }, f.svg));
    });
    // вибіркові підписи значень (перша серія): початок, кінець, найбільше й найменше
    if (opt.pointLabels) {
      const v = opt.series[0].values, idx = [];
      v.forEach((x, i) => { if (x != null && isFinite(x)) idx.push(i); });
      if (idx.length) {
        const byVal = idx.slice().sort((a, b) => v[a] - v[b]);
        // спершу кінець ряду, потім максимум, мінімум і початок; підпис, що наліз би на сусідній, пропускаємо
        const placed = [];
        [idx[idx.length - 1], byVal[byVal.length - 1], byVal[0], idx[0]].forEach((i) => {
          if (placed.some((p) => Math.abs(f.x(p) - f.x(i)) < 46)) return;
          placed.push(i);
          // мінімум підписуємо знизу, якщо там є місце над віссю
          const below = i === byVal[0] && byVal.length > 1 && f.y(v[i]) + 18 < f.H - f.B;
          const anchor = i === idx[0] ? 'start' : i === idx[idx.length - 1] ? 'end' : 'middle';
          svgEl('circle', { cx: f.x(i), cy: f.y(v[i]), r: 3.5, fill: opt.series[0].color, stroke: '#FFFFFF', 'stroke-width': 2 }, f.svg);
          svgEl('text', { x: f.x(i), y: f.y(v[i]) + (below ? 16 : -9), 'text-anchor': anchor, class: 'val' }, f.svg).textContent = opt.fmt(v[i]);
        });
      }
    }
    const cross = svgEl('line', { y1: f.T, y2: f.H - f.B, stroke: '#8A939E', 'stroke-width': 1, visibility: 'hidden' }, f.svg);
    const dots = opt.series.map((s) => svgEl('circle', { r: 4, fill: s.color, stroke: '#FFFFFF', 'stroke-width': 2, visibility: 'hidden' }, f.svg));
    hover(f, (i, evt) => {
      if (i < 0) {
        cross.setAttribute('visibility', 'hidden');
        dots.forEach((d) => d.setAttribute('visibility', 'hidden'));
        return C.tipHide();
      }
      cross.setAttribute('x1', f.x(i)); cross.setAttribute('x2', f.x(i)); cross.setAttribute('visibility', 'visible');
      let html = '<span class="t">' + opt.labels[i] + (i === opt.partial ? LM.tr(' · неповний період', ' · incomplete period') : '') + '</span>';
      opt.series.forEach((s, k) => {
        const v = s.values[i], has = v != null && isFinite(v);
        dots[k].setAttribute('visibility', has ? 'visible' : 'hidden');
        if (has) { dots[k].setAttribute('cx', f.x(i)); dots[k].setAttribute('cy', f.y(v)); }
        html += C.tipRow(s.color, s.name, has ? opt.fmt(v) : '—');
      });
      if (opt.tip) html += opt.tip(i);
      C.tipShow(html, evt);
    });
  };

  /* ── стовпчики ────────────────────────────────────────────────────────── */
  C.bars = function (container, opt) {
    const vals = opt.values.filter((v) => v != null && isFinite(v));
    if (isEmpty(container, vals.length)) return;
    const f = frame(container, opt, 0, Math.max.apply(null, vals) * (opt.valueLabels ? 1.12 : 1.04) || 1);
    const bw = Math.max(2, Math.min(f.band - 2, f.band * 0.76, 64));
    const rects = opt.values.map((v, i) => {
      if (v == null || !isFinite(v)) return null;
      const top = f.y(v), h = Math.max(0, f.y(0) - top), r = Math.min(3, bw / 2, h);
      const x0 = f.x(i) - bw / 2;
      const d = 'M' + x0 + ' ' + (top + h) + 'V' + (top + r) + 'Q' + x0 + ' ' + top + ' ' + (x0 + r) + ' ' + top +
        'H' + (x0 + bw - r) + 'Q' + (x0 + bw) + ' ' + top + ' ' + (x0 + bw) + ' ' + (top + r) + 'V' + (top + h) + 'Z';
      const rect = svgEl('path', { d, fill: opt.colors ? opt.colors[i] : opt.color }, f.svg);
      if (opt.valueLabels) svgEl('text', { x: f.x(i), y: top - 5, 'text-anchor': 'middle', class: 'val' }, f.svg).textContent = opt.fmt(v);
      return rect;
    });
    hover(f, (i, evt) => {
      rects.forEach((r, k) => { if (r) r.setAttribute('opacity', i < 0 || k === i ? 1 : 0.55); });
      if (i < 0 || !rects[i]) return C.tipHide();
      let html = '<span class="t">' + opt.labels[i] + (i === opt.partial ? LM.tr(' · неповний період', ' · incomplete period') : '') + '</span>';
      html += opt.tip ? opt.tip(i) : C.tipRow(opt.color, opt.name || '', opt.fmt(opt.values[i]));
      C.tipShow(html, evt);
    });
  };

  /* ── 100%-стовпчики ───────────────────────────────────────────────────── */
  C.stack = function (container, opt) {
    const totals = opt.values.map((row) => row.reduce((a, b) => a + b, 0));
    if (isEmpty(container, totals.some((t) => t > 0))) return;
    const f = frame(container, Object.assign({}, opt, { fmt: (v) => v + '%', fmtAxis: (v) => v + '%' }), 0, 100);
    const bw = Math.max(2, Math.min(f.band - 2, f.band * 0.82, 64));
    const cols = opt.values.map((row, i) => {
      const g = svgEl('g', {}, f.svg);
      let acc = 0;
      row.forEach((v, k) => {
        if (!(totals[i] > 0) || !(v > 0)) return;
        const y1 = f.y(acc / totals[i] * 100), y2 = f.y((acc + v) / totals[i] * 100);
        acc += v;
        // 1 px білого проміжку між сегментами
        svgEl('rect', { x: f.x(i) - bw / 2, y: y2 + 0.5, width: bw, height: Math.max(0.5, y1 - y2 - 1), fill: opt.groups[k].color }, g);
      });
      return g;
    });
    hover(f, (i, evt) => {
      cols.forEach((g, k) => g.setAttribute('opacity', i < 0 || k === i ? 1 : 0.55));
      if (i < 0 || !(totals[i] > 0)) return C.tipHide();
      C.tipShow('<span class="t">' + opt.labels[i] + (i === opt.partial ? LM.tr(' · неповний період', ' · incomplete period') : '') + '</span>' + opt.tip(i), evt);
    });
  };

  /* ── картограма ───────────────────────────────────────────────────────── */
  function isDark(hex) {
    const v = parseInt(hex.slice(1), 16);
    return (0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) < 140;
  }
  const NO_DEALS = '#E4E8EE';
  const FULL_NAMES_FROM = 620;        // ширина карти в пікселях, від якої вміщаються повні назви областей
  // зсув повної назви від центру області, одиниці карти: щоб довга назва не лягала на сусідню область
  const OBL_LABEL_SHIFT = { UA56: [-20, -140], UA21: [105, 220], UA61: [30, 0], UA77: [40, 30], UA32: [-530, 480] };
  let mapSeq = 0;

  C.Map = class {
    /* opt.onClick(level, index), opt.aria */
    constructor(container, opt) {
      const geo = LM.geo, meta = LM.meta;
      this.opt = opt;
      this.full = '0 0 ' + geo.w + ' ' + geo.h;
      const svg = this.svg = svgEl('svg', { viewBox: this.full, class: 'map', role: 'img', 'aria-label': opt.aria || LM.tr('Карта', 'Map') });
      const hatch = this.hatch = 'hatch' + (++mapSeq);
      const defs = svgEl('defs', {}, svg);
      const pat = svgEl('pattern', { id: hatch, width: 70, height: 70, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
      svgEl('rect', { width: 70, height: 70, fill: '#FFFFFF' }, pat);
      svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 70, stroke: '#B8C0CA', 'stroke-width': 26 }, pat);

      this.gHrom = svgEl('g', {}, svg);
      this.gObl = svgEl('g', {}, svg);
      this.gSel = svgEl('g', { 'pointer-events': 'none' }, svg);
      this.gText = svgEl('g', {}, svg);

      // області з даними — за номером із довідника; решта (Крим, Київ, Севастополь) — штриховка
      this.obl = [];
      this.oblLabel = [];
      this.oblAt = [];
      const known = {};
      meta.oblasts.forEach((o, i) => { known[o.pcode] = i; });
      Object.keys(geo.adm1).forEach((pcode) => {
        const shape = geo.adm1[pcode], i = known[pcode];
        const path = svgEl('path', { d: shape.d, stroke: '#FFFFFF', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }, this.gObl);
        if (i == null) {
          path.setAttribute('fill', 'url(#' + hatch + ')');
          path.setAttribute('stroke', '#B8C0CA');
          path.setAttribute('pointer-events', 'none');
          this.nodata = (this.nodata || []).concat(path);
          return;
        }
        path.dataset.l = 'obl';
        path.dataset.i = i;
        path.classList.add('unit');
        this.obl[i] = path;
        this.oblLabel[i] = svgEl('text', { 'text-anchor': 'middle', 'stroke-linejoin': 'round', 'paint-order': 'stroke' }, this.gText);
        this.oblAt[i] = shape.c;
      });
      this.hrom = null;
      this.labelMode = null;
      // повні назви не вміщаються на вузькій карті (телефон) — там лишаються скорочення
      if (window.ResizeObserver) new ResizeObserver(() => this.fitLabels()).observe(svg);

      svg.addEventListener('mousemove', (evt) => {
        const d = evt.target.dataset;
        if (!d || d.i == null || !this.tip) return C.tipHide();
        C.tipShow(this.tip(d.l, +d.i), evt);
      });
      svg.addEventListener('mouseleave', C.tipHide);
      svg.addEventListener('click', (evt) => {
        const d = evt.target.dataset;
        if (d && d.i != null && opt.onClick) opt.onClick(d.l, +d.i);
      });
      container.innerHTML = '';
      container.appendChild(svg);
    }

    /* підписи областей: повна назва, а на карті вужчій за FULL_NAMES_FROM пікселів — скорочення */
    fitLabels() {
      const width = this.svg.getBoundingClientRect().width;
      const mode = width && width < FULL_NAMES_FROM ? 'short' : 'full';
      if (mode === this.labelMode) return;
      this.labelMode = mode;
      const size = mode === 'full' ? 108 : 170, line = size * 1.08;
      LM.meta.oblasts.forEach((o, i) => {
        const t = this.oblLabel[i];
        if (!t) return;
        const name = o.bare;
        // подвійну назву (Івано-Франківська) ділимо на два рядки
        const parts = mode === 'short' ? [o.short] : name.split(/(?<=-)/);
        const shift = OBL_LABEL_SHIFT[o.pcode] || [0, 0];
        const x = this.oblAt[i][0] + (mode === 'full' ? shift[0] : 0);
        const y = this.oblAt[i][1] + (mode === 'full' ? shift[1] : 0) + size * 0.35 - (parts.length - 1) * line / 2;
        t.textContent = '';
        t.setAttribute('font-size', size);
        t.setAttribute('stroke-width', mode === 'full' ? 26 : 0);
        parts.forEach((p, k) => { svgEl('tspan', { x, y: y + k * line }, t).textContent = p; });
      });
    }

    buildHromadas() {
      const geo = LM.geo, meta = LM.meta;
      this.hrom = geo.hrom.map((d, i) => {
        const path = svgEl('path', { d, stroke: '#FFFFFF', 'stroke-width': 0.5 }, this.gHrom);
        if (meta.hromadas[i].obl < 0) {
          path.setAttribute('fill', 'url(#' + this.hatch + ')');
          path.setAttribute('pointer-events', 'none');
        } else {
          path.dataset.l = 'hrom';
          path.dataset.i = i;
          path.classList.add('unit');
        }
        return path;
      });
    }

    /* u.level 'obl' | 'hrom'; u.fill(i) → колір або null (немає угод / менше порогу);
     * u.tip(level, i) → html; u.selObl, u.selHrom — масиви номерів; u.zoomObl — номер області */
    update(u) {
      const meta = LM.meta, isHrom = u.level === 'hrom';
      this.tip = u.tip;
      if (isHrom && !this.hrom) this.buildHromadas();
      this.gHrom.setAttribute('display', isHrom ? '' : 'none');
      this.gText.setAttribute('display', isHrom ? 'none' : '');
      (this.nodata || []).forEach((p) => p.setAttribute('fill', isHrom ? 'none' : 'url(#' + this.hatch + ')'));

      this.obl.forEach((path, i) => {
        if (isHrom) {
          path.setAttribute('fill', 'none');
          path.setAttribute('pointer-events', 'none');
          path.setAttribute('stroke-width', 1.6);
          return;
        }
        const color = u.fill(i) || NO_DEALS;
        path.setAttribute('fill', color);
        path.setAttribute('pointer-events', 'auto');
        path.setAttribute('stroke-width', 1.2);
        this.oblLabel[i].setAttribute('fill', isDark(color) ? '#FFFFFF' : INK);
        this.oblLabel[i].setAttribute('stroke', color);   // обвідка кольору області: назву видно й там, де вона виходить за межу
      });
      if (isHrom) {
        this.hrom.forEach((path, i) => {
          if (meta.hromadas[i].obl >= 0) path.setAttribute('fill', u.fill(i) || NO_DEALS);
        });
      }

      this.gSel.innerHTML = '';
      const outline = (path) => svgEl('path', { d: path.getAttribute('d'), fill: 'none', stroke: '#E08A3C', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }, this.gSel);
      (u.selObl || []).forEach((i) => { if (this.obl[i]) outline(this.obl[i]); });
      if (isHrom) (u.selHrom || []).forEach((i) => { if (this.hrom[i]) outline(this.hrom[i]); });

      // наближення до обраної області (лише на рівні громад)
      let box = this.full;
      if (isHrom && u.zoomObl != null && u.zoomObl >= 0 && this.obl[u.zoomObl]) {
        const b = this.obl[u.zoomObl].getBBox(), geo = LM.geo, ratio = geo.w / geo.h;
        let w = b.width * 1.12, h = b.height * 1.12;
        if (w / h > ratio) h = w / ratio; else w = h * ratio;
        box = [b.x + b.width / 2 - w / 2, b.y + b.height / 2 - h / 2, w, h].map((v) => Math.round(v)).join(' ');
      }
      this.svg.setAttribute('viewBox', box);
      this.fitLabels();
    }
  };

  /* ── шкали кольору ────────────────────────────────────────────────────── */

  /* п'ять класів за квінтилями показаних значень */
  C.quantileScale = function (values, palette) {
    const v = values.filter((x) => x != null && isFinite(x)).sort((a, b) => a - b);
    const breaks = [];
    for (let k = 1; k < palette.length; k++) {
      const b = v[Math.min(v.length - 1, Math.floor(v.length * k / palette.length))];
      if (b != null && (!breaks.length || b > breaks[breaks.length - 1])) breaks.push(b);
    }
    return C.thresholdScale(breaks, palette.slice(palette.length - breaks.length - 1));
  };

  /* класи за фіксованими межами: значення ≥ межі потрапляє у вищий клас */
  C.thresholdScale = function (breaks, palette) {
    const scale = (x) => {
      if (x == null || !isFinite(x)) return null;
      let k = 0;
      while (k < breaks.length && x >= breaks[k]) k++;
      return palette[k];
    };
    scale.breaks = breaks;
    scale.palette = palette;
    return scale;
  };
})();
