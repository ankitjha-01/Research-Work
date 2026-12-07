/* =============================================================
   SPR walkthrough — drawing: map (SVG), arrival bars, KPIs, packets
   ============================================================= */
(function (root) {
'use strict';
const NS = 'http://www.w3.org/2000/svg';
const STAGE = ['var(--s0)', 'var(--s1)', 'var(--s2)', 'var(--s3)'];
const el = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
};
const txt = (parent, x, y, s, attrs = {}) => { const t = el('text', Object.assign({ x, y }, attrs), parent); t.textContent = s; return t; };

function linkGeom(M, a, b) {
  const A = M.nodes[a], B = M.nodes[b];
  const L = M.linkMap[a + '-' + b];
  if (L && L.curve) {
    // bow to the right of the map
    const cx = Math.max(A.x, B.x) + (L.curveOff || 175), cy = (A.y + B.y) / 2;
    const pt = (t) => ({ x: (1 - t) * (1 - t) * A.x + 2 * (1 - t) * t * cx + t * t * B.x, y: (1 - t) * (1 - t) * A.y + 2 * (1 - t) * t * cy + t * t * B.y });
    return { d: `M${A.x},${A.y} Q${cx},${cy} ${B.x},${B.y}`, pt, mid: pt(0.5), curve: true };
  }
  const pt = (t) => ({ x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t });
  return { d: `M${A.x},${A.y} L${B.x},${B.y}`, pt, mid: pt(0.5), curve: false };
}
function offsetGeom(M, a, b, off) {
  const g = linkGeom(M, a, b);
  if (!off) return g;
  const A = M.nodes[a], B = M.nodes[b];
  const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1;
  const ox = (-dy / len) * off, oy = (dx / len) * off;
  if (g.curve) {
    const L = M.linkMap[a + '-' + b]; const cx = Math.max(A.x, B.x) + ((L && L.curveOff) || 175) + ox, cy = (A.y + B.y) / 2 + oy;
    return { d: `M${A.x + ox},${A.y + oy} Q${cx},${cy} ${B.x + ox},${B.y + oy}` };
  }
  return { d: `M${A.x + ox},${A.y + oy} L${B.x + ox},${B.y + oy}` };
}

function layersDone(M, done) {
  let k = 0;
  for (const lay of M.layers) { if (lay.every((f) => done.includes(f))) k++; else break; }
  return k;
}

const DCW = 62, DCH = 26;

function drawMap(svg, M, spec) {
  svg.innerHTML = '';
  const defs = el('defs', {}, svg);
  STAGE.forEach((c, i) => {
    const m = el('marker', { id: 'ar' + i, viewBox: '0 0 10 10', refX: 5, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto-start-reverse' }, defs);
    el('path', { d: 'M0,0 L10,5 L0,10 z', fill: c }, m);
  });
  const gGroups = el('g', {}, svg), gLinks = el('g', {}, svg), gOver = el('g', {}, svg), gRoutes = el('g', {}, svg),
    gLabels = el('g', {}, svg), gNodes = el('g', {}, svg), gTop = el('g', {}, svg);
  svg._layers = { gTop, gOver };
  const hiN = new Set(spec.hiNodes || []);
  const hiL = new Set((spec.hiLinks || []).map(([a, b]) => Math.min(a, b) + '-' + Math.max(a, b)));
  const dim = !!spec.dimAll;

  // groups (halos)
  for (const g of spec.groups || []) {
    const pts = g.members.map((v) => M.nodes[v]);
    const pad = g.pad || 30;
    const x0 = Math.min(...pts.map((p) => p.x)) - pad, x1 = Math.max(...pts.map((p) => p.x)) + pad;
    const y0 = Math.min(...pts.map((p) => p.y)) - pad, y1 = Math.max(...pts.map((p) => p.y)) + pad;
    const gg = el('g', { class: 'grp' }, gGroups);
    el('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 22, fill: g.color, stroke: g.color }, gg);
    txt(gg, g.labelBelow ? x1 - 10 : x0 + 10, g.labelBelow ? y1 - 8 : y0 + 15, g.label, { fill: g.color, 'text-anchor': g.labelBelow ? 'end' : 'start' });
  }
  // links
  for (const L of M.links) {
    const key = Math.min(L.a, L.b) + '-' + Math.max(L.a, L.b);
    const g = linkGeom(M, L.a, L.b);
    const isHi = hiL.has(key);
    el('path', { d: g.d, class: 'l-base' + (dim && !isHi ? ' dim' : '') }, gLinks);
    if (isHi) el('path', { d: g.d, class: 'l-hi' }, gLinks);
    if (spec.showDelays !== false) {
      const lab = el('g', { class: 'l-lab' + (dim && !isHi ? ' dim' : '') }, gLabels);
      const s = L.delay + ' ms' + (spec.showBw ? ' · bw ' + L.bw : '');
      const w = s.length * 5.6 + 10;
      el('rect', { x: g.mid.x - w / 2, y: g.mid.y - 8, width: w, height: 16, rx: 8 }, lab);
      txt(lab, g.mid.x, g.mid.y + 4, s, { 'text-anchor': 'middle' });
    }
  }
  // routes (skeleton etc.)
  for (const r of spec.routes || []) {
    for (let i = 0; i + 1 < r.nodes.length; i++) {
      const g = offsetGeom(M, r.nodes[i], r.nodes[i + 1], r.off || 0);
      el('path', { d: g.d, fill: 'none', stroke: r.color || 'var(--accent)', 'stroke-width': r.width || 6, 'stroke-linecap': 'round',
        'stroke-dasharray': r.dash || '', opacity: r.opacity || 0.75 }, gRoutes);
    }
  }
  // result tree overlay
  if (spec.res) drawTree(gOver, M, spec.res, spec.treeOpacity);
  // nodes
  const used = {};
  if (spec.res) for (const k in spec.res.inst) { const I = spec.res.inst[k]; (used[I.v] = used[I.v] || {})[I.f] = I.isNew ? 'new' : 'used'; }
  const ghosts = {};
  for (const gh of spec.ghost || []) (ghosts[gh.v] = ghosts[gh.v] || {})[gh.f] = true;
  M.nodes.forEach((N, v) => {
    const isDim = dim && !hiN.has(v);
    if (N.kind === 'dc') {
      const g = el('g', { class: 'n n-dc' + (isDim ? ' dim' : '') + (hiN.has(v) ? ' hi' : '') }, gNodes);
      el('rect', { class: 'body', x: N.x - DCW / 2, y: N.y - DCH / 2, width: DCW, height: DCH, rx: 8 }, g);
      txt(g, N.x, N.y + 4, N.short, { class: 'nm', 'text-anchor': 'middle' });
      if (N.cap > 0 && spec.showFree !== false) txt(g, N.x + DCW / 2 + 4, N.y - 8, 'free ' + N.cap, { class: 'free' });
      // chips
      const list = [];
      for (const f of M.V.map((x) => x.id)) {
        const pre = M.pre.has(f + ':' + v);
        const u = used[v] && used[v][f];
        const gh = ghosts[v] && ghosts[v][f];
        if (u === 'new') list.push([f, 'new']);
        else if (u === 'used') list.push([f, 'used']);
        else if (gh) list.push([f, 'ghost']);
        else if (pre && spec.chips !== false) list.push([f, 'idle']);
      }
      const cw = 30, gap = 3, tot = list.length * cw + (list.length - 1) * gap;
      list.forEach(([f, st], i) => {
        const cg = el('g', { class: 'chip ' + st }, g);
        const x = N.x - tot / 2 + i * (cw + gap), y = N.y + DCH / 2 + 3;
        el('rect', { x, y, width: cw, height: 15, rx: 4 }, cg);
        txt(cg, x + cw / 2, y + 11, M.V[f].name, { 'text-anchor': 'middle' });
      });
    } else {
      const isSrc = N.kind === 'src';
      const g = el('g', { class: 'n ' + (isSrc ? 'n-src' : 'n-city') + (isDim ? ' dim' : '') + (hiN.has(v) ? ' hi' : '') }, gNodes);
      el('circle', { class: 'body', cx: N.x, cy: N.y, r: isSrc ? 13 : 11 }, g);
      if (isSrc) el('path', { d: `M${N.x - 4},${N.y - 6} L${N.x + 6},${N.y} L${N.x - 4},${N.y + 6} z`, fill: '#fff' }, g);
      const below = N.y > 300;
      txt(g, N.x, below ? N.y + 27 : N.y - 17, N.short, { class: 'nm', 'text-anchor': 'middle' });
    }
  });
  // candidates
  for (const c of spec.cands || []) {
    const N = M.nodes[c.v];
    if (N.kind === 'dc') el('rect', { class: 'cand pulse ' + c.kind, x: N.x - DCW / 2 - 6, y: N.y - DCH / 2 - 6, width: DCW + 12, height: DCH + 12, rx: 11 }, gTop);
    else el('circle', { class: 'cand pulse ' + c.kind, cx: N.x, cy: N.y, r: 19 }, gTop);
  }
  // split marks
  for (const v of spec.splits || []) {
    const N = M.nodes[v];
    const g = el('g', { class: 'split-mark' }, gTop);
    el('circle', { cx: N.x - DCW / 2 - 4, cy: N.y - DCH / 2 - 2, r: 7 }, g);
    txt(g, N.x - DCW / 2 - 4, N.y - DCH / 2 + 2, '⑂', { 'text-anchor': 'middle', fill: '#fff', 'font-size': 10 });
  }
  // notes
  for (const nt of spec.notes || []) {
    const N = M.nodes[nt.v];
    const g = el('g', { class: 'note' }, gTop);
    const x = N.x + (nt.dx || 0), y = N.y + (nt.dy || 0);
    const w = nt.text.length * 6.1 + 14;
    el('rect', { x: x - (nt.anchor === 'end' ? w : nt.anchor === 'start' ? 0 : w / 2), y: y - 12, width: w, height: 18, rx: 9, fill: nt.bg || '#fff', stroke: nt.color || 'var(--ink2)' }, g);
    txt(g, x + (nt.anchor === 'end' ? -w / 2 : nt.anchor === 'start' ? w / 2 : 0), y + 1, nt.text, { 'text-anchor': 'middle', fill: nt.color || 'var(--ink2)' });
  }
  // arrival badges
  if (spec.res && spec.badges !== false) drawBadges(gTop, M, spec.res, spec.tmax, spec.badgeUntil);
}

function drawBadges(parent, M, res, T, until) {
  const g = el('g', { class: 'badges' }, parent);
  for (const d of M.dsts) {
    const a = res.arr[d];
    if (!a) continue;
    if (until !== undefined && a.t > until) continue;
    const N = M.nodes[d];
    const late = a.t > T + 1e-9;
    const s = a.t + ' ms';
    const w = s.length * 6.6 + 10;
    const right = N.x < 230 ? false : true;
    const x = right ? N.x + 15 : N.x - 15 - w;
    const bg = el('g', { class: 'arr-badge' }, g);
    el('rect', { x, y: N.y - 9, width: w, height: 18, rx: 9, fill: late ? 'var(--bad)' : 'var(--ok)' }, bg);
    txt(bg, x + w / 2, N.y + 4, s, { 'text-anchor': 'middle' });
  }
  return g;
}

function drawTree(parent, M, res, opacity) {
  // aggregate transfers per undirected link and stage
  const agg = new Map();
  for (const t of res.transfers) {
    const st = layersDone(M, t.done);
    const k = Math.min(t.a, t.b) + '-' + Math.max(t.a, t.b);
    if (!agg.has(k)) agg.set(k, []);
    const arr = agg.get(k);
    let e = arr.find((x) => x.st === st && x.a === t.a);
    if (!e) { e = { a: t.a, b: t.b, st, n: 0 }; arr.push(e); }
    e.n++;
  }
  for (const [, arr] of agg) {
    const tot = arr.reduce((s, x) => s + x.n, 0);
    let i = 0;
    for (const e of arr) for (let c = 0; c < e.n; c++) {
      const off = (i - (tot - 1) / 2) * 6;
      const g = offsetGeom(M, e.a, e.b, off);
      el('path', { d: g.d, fill: 'none', stroke: STAGE[e.st], 'stroke-width': 4.5, 'stroke-linecap': 'round', opacity: opacity || 0.9,
        'marker-mid': '' }, parent);
      // direction arrow at 60%
      const gg = linkGeom(M, e.a, e.b);
      const p1 = gg.pt(0.55), p2 = gg.pt(0.6);
      const A = M.nodes[e.a], B = M.nodes[e.b];
      const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1;
      const ox = (-dy / len) * off, oy = (dx / len) * off;
      const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
      const cx = p2.x + ox, cy = p2.y + oy;
      el('path', { d: `M${cx + 7 * Math.cos(ang)},${cy + 7 * Math.sin(ang)} L${cx + 6 * Math.cos(ang + 2.5)},${cy + 6 * Math.sin(ang + 2.5)} L${cx + 6 * Math.cos(ang - 2.5)},${cy + 6 * Math.sin(ang - 2.5)} z`, fill: STAGE[e.st] }, parent);
      i++;
    }
  }
}

/* ---------- bars + KPIs ---------- */
function drawBars(box, M, res, T, opts = {}) {
  if (!res) { box.className = 'bars empty'; box.innerHTML = opts.empty || 'Arrival times appear once VNFs are placed.'; return; }
  box.className = 'bars';
  const max = Math.max(T + 12, ...M.dsts.map((d) => (res.arr[d] ? res.arr[d].t : 0))) + 2;
  box.innerHTML = M.dsts.map((d) => {
    const a = res.arr[d] ? res.arr[d].t : NaN;
    const late = a > T + 1e-9;
    const st = late ? `late +${a - T} ms` : `on time · ${T - a} spare`;
    return `<div class="bar ${late ? 'bad' : 'ok'}">
      <div class="bn">${M.nodes[d].short}<span>${a} ms</span></div>
      <div class="track"><div class="fill" style="width:${(a / max) * 100}%"></div>
        <div class="tline" style="left:${(T / max) * 100}%" title="deadline ${T} ms"></div></div>
      <div class="st">${st}</div></div>`;
  }).join('');
}
function drawKpis(box, M, res, prev) {
  const fmtJ = (x) => x.toFixed(3);
  const items = res ? [
    ['J (cost)', fmtJ(res.J), `bandwidth ${fmtJ(M.wBw * res.BW)} + setup ${fmtJ(M.wSet * res.setup)}`, prev && Math.abs(prev.J - res.J) > 1e-9],
    ['Bandwidth', res.BW, 'link crossings', prev && prev.BW !== res.BW],
    ['New VNFs', res.nNew, `${res.nReuse} reused`, prev && prev.nNew !== res.nNew],
    ['Lateness', (res.lateSum || 0) + ' ms', 'sum over destinations', prev && prev.lateSum !== res.lateSum],
  ] : [['J (cost)', '–', '', false], ['Bandwidth', '–', '', false], ['New VNFs', '–', '', false], ['Lateness', '–', '', false]];
  box.innerHTML = items.map(([l, v, s, fl]) => `<div class="kpi${fl ? ' flash' : ''}"><div class="kl">${l}</div><div class="kv">${v}</div><div class="ks">${s}</div></div>`).join('');
}

/* ---------- packet animation ---------- */
function animate(svg, M, res, T, onClock, onEnd) {
  const { gTop } = svg._layers;
  const layer = el('g', { class: 'anim' }, gTop);
  const oldBadges = gTop.querySelector('.badges');
  if (oldBadges) oldBadges.style.display = 'none';
  const tEnd = Math.max(...M.dsts.map((d) => (res.arr[d] ? res.arr[d].t : 0))) + 1.5;
  const msPerUnit = 170;
  let start = null, raf = 0, stopped = false;
  let badgeLayer = null;
  function frame(ts) {
    if (stopped) return;
    if (start === null) start = ts;
    const t = Math.min(tEnd, (ts - start) / msPerUnit);
    layer.innerHTML = '';
    // processing glows
    for (const e of res.events) {
      if (t < e.t0 || t > e.t1) continue;
      const N = M.nodes[e.v];
      if (e.k === 'vnf') {
        el('rect', { class: 'proc-glow', x: N.x - DCW / 2 - 4, y: N.y - DCH / 2 - 4, width: DCW + 8, height: DCH + 8, rx: 10, stroke: 'var(--s2)' }, layer);
        txt(layer, N.x, N.y - DCH / 2 - 9, `${M.V[e.f].name} ${Math.max(0, Math.ceil(e.t1 - t))} ms`, { class: 'proc-lab', 'text-anchor': 'middle', fill: 'var(--s2)' });
      } else {
        const c = e.k === 'copy' ? 'var(--new)' : 'var(--s1)';
        el('circle', { cx: N.x, cy: N.y, r: 22, fill: 'none', stroke: c, 'stroke-width': 3, opacity: 0.9 }, layer);
        txt(layer, N.x + 26, N.y - 14, e.k === 'copy' ? 'copy' : e.k === 'rep' ? 'replicate' : 'merge', { class: 'proc-lab', fill: c });
      }
    }
    // packets
    for (const tr of res.transfers) {
      if (t < tr.t0 || t > tr.t1) continue;
      const f = tr.t1 > tr.t0 ? (t - tr.t0) / (tr.t1 - tr.t0) : 1;
      const g = linkGeom(M, tr.a, tr.b);
      const p = g.pt(f);
      el('circle', { class: 'pkt', cx: p.x, cy: p.y, r: 7, fill: STAGE[layersDone(M, tr.done)] }, layer);
    }
    if (badgeLayer) badgeLayer.remove();
    badgeLayer = drawBadges(layer, M, res, T, t);
    onClock && onClock(t);
    if (t < tEnd) raf = requestAnimationFrame(frame);
    else { stopped = true; if (oldBadges) oldBadges.style.display = ''; layer.remove(); onEnd && onEnd(); }
  }
  raf = requestAnimationFrame(frame);
  return { stop() { stopped = true; cancelAnimationFrame(raf); layer.remove(); if (oldBadges) oldBadges.style.display = ''; } };
}

function legendHtml(kind) {
  const flow = `<span><i style="background:var(--s0)"></i>raw stream</span><span><i style="background:var(--s1)"></i>after FW</span><span><i style="background:var(--s2)"></i>after IDS·MON·WM</span><span><i style="background:var(--s3)"></i>fully processed</span>`;
  const chips = `<span><span class="chip" style="background:#f2f3f6;color:var(--pre);border:1px solid #c3c7d0">FW</span>running, unused</span><span><span class="chip" style="background:var(--s2);color:#fff">FW</span>reused</span><span><span class="chip" style="background:var(--new);color:#fff">TC</span>new instance</span>`;
  return kind === 'flow' ? flow + chips : chips;
}

root.RENDER = { drawMap, drawBars, drawKpis, animate, legendHtml, layersDone };
})(window);
