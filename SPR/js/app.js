/* =============================================================
   SPR walkthrough — controller
   Keys: → / Space / PageDown next · ← / PageUp previous · P play packets
         1–7 jump to an act · Home first step
   ============================================================= */
(function () {
'use strict';
const E = window.ENGINE, R = window.RENDER, SB = window.STORY_BUILD;
const $ = (id) => document.getElementById(id);
const story = SB.buildStory(STORY);
const { steps, M, T } = story;
const ACTS = SB.ACTS;
let cur = 0, anim = null, lastRes = null;
let mapSpec = null, mapRes = null;

function stopAnim() { if (anim) { anim.stop(); anim = null; } $('clock').textContent = ''; $('play').textContent = '▶ Play packets'; }
function play() {
  if (anim) { stopAnim(); return; }
  if (!mapRes) return;
  $('play').textContent = '■ Stop';
  anim = R.animate($('map'), M, mapRes, mapSpec.tmax || T,
    (t) => { $('clock').textContent = 't = ' + t.toFixed(1) + ' ms'; },
    () => { anim = null; $('play').textContent = '▶ Play packets'; });
}

function setMap(spec) {
  stopAnim();
  mapSpec = Object.assign({ tmax: T }, spec);
  mapRes = spec.res || null;
  R.drawMap($('map'), M, mapSpec);
  $('play').disabled = !mapRes;
}
function setBottom(res, prev, empty) {
  R.drawBars($('bars'), M, res, T, { empty });
  R.drawKpis($('kpis'), M, res, prev);
}

function show(i, dir = 0) {
  cur = Math.max(0, Math.min(steps.length - 1, i));
  const s = steps[cur];
  const act = ACTS.find((a) => a.id === s.act);
  const inAct = steps.map((x, k) => [x, k]).filter(([x]) => x.act === s.act);
  const pos = inAct.findIndex(([, k]) => k === cur);
  // acts nav
  $('acts').innerHTML = ACTS.map((a) => {
    const first = steps.findIndex((x) => x.act === a.id);
    return `<button class="act ${a.id === s.act ? 'on' : (first < cur ? 'done' : '')}" data-k="${first}"><b>${a.id}</b>${a.name}</button>`;
  }).join('');
  $('dots').innerHTML = inAct.map(([, k]) => `<div class="dot ${k === cur ? 'on' : k < cur ? 'past' : ''}" data-k="${k}" title="${act.id}.${inAct.findIndex(([, kk]) => kk === k) + 1}"></div>`).join('');
  $('counter').textContent = `${act.id}.${pos + 1} · ${cur + 1}/${steps.length}`;
  $('prev').disabled = cur === 0; $('next').disabled = cur === steps.length - 1;
  // card
  $('card').innerHTML = `<div class="eyebrow">Act ${act.id} · ${act.name} · step ${pos + 1} of ${inAct.length}</div><h2>${s.title}</h2>${s.html}`;
  $('card').scrollTop = 0;
  $('mapTitle').textContent = s.map && s.map.res ? (s.mapTitle || '') : '';
  // map + bottom
  setMap(s.map || {});
  const res = s.bars || null;
  setBottom(res, s.prev || (dir > 0 ? lastRes : null), s.act <= 3 ? 'Arrival times appear once VNFs are placed (Act 4).' : undefined);
  if (s.kpi) R.drawKpis($('kpis'), M, s.kpi, s.prev || null);
  lastRes = res;
  $('legend').innerHTML = R.legendHtml(s.legend || (s.map && s.map.res ? 'flow' : 'chips'));
  if (s.interactive === 'whatif') mountWhatIf(s);
  if (s.interactive === 'sweep') mountSweep(s);
  if (s.autoplay) setTimeout(() => { if (steps[cur] === s && !anim) play(); }, 350);
  history.replaceState(null, '', '#' + (cur + 1));
}

/* ---------- interactive: what-if ---------- */
function mountWhatIf(s) {
  const st = { par: true, push: true };
  const names = { 'par,push': 'SPR (both)', push: 'No parallel (serial layers only)', par: 'No pushing below splits', '': 'Neither (Pass A only)' };
  const row = (key) => {
    const r = s.variants[key];
    const ok = r.status === 'feasible';
    return `<tr><td>${names[key]}</td><td class="num">${r.res.J.toFixed(3)}</td><td class="num">${r.res.worst} ms</td><td>${ok ? '<span class="tag ok">on time</span>' : '<span class="tag bad">late</span>'}</td></tr>`;
  };
  const tsa = story.tsa;
  $('whatifTable').innerHTML = `<tr><th>Variant</th><th class="num">J</th><th class="num">Slowest city</th><th></th></tr>` +
    ['par,push', 'push', 'par', ''].map(row).join('') +
    `<tr class="dim"><td>Traditional SFT (Ren 2019)</td><td class="num">${tsa.res.J.toFixed(3)}</td><td class="num">${tsa.res.worst} ms</td><td><span class="tag bad">late</span></td></tr>`;
  const btns = [...document.querySelectorAll('[data-opt]')];
  const redraw = () => {
    const key = ['par', 'push'].filter((k) => st[k]).join(',');
    const r = s.variants[key];
    btns.forEach((b) => { const on = st[b.dataset.opt]; b.classList.toggle('on', on); b.textContent = (b.dataset.opt === 'par' ? 'Parallel layers (M1)' : 'Push below splits (M2, M3)') + ': ' + (on ? 'on' : 'off'); });
    setMap(Object.assign({}, s.map, { res: r.res }));
    setBottom(r.res, null);
  };
  btns.forEach((b) => b.addEventListener('click', () => { st[b.dataset.opt] = !st[b.dataset.opt]; redraw(); }));
}

/* ---------- interactive: deadline sweep ---------- */
let sweepCache = null;
function sweepData() {
  if (sweepCache) return sweepCache;
  const methods = [
    { key: 'spr', name: 'SPR', color: 'var(--accent)', run: (c) => E.runSPR(c) },
    { key: 'nopar', name: 'SPR, no parallel', color: '#8a91a0', run: (c) => E.runSPR(c, { m1: false }) },
    { key: 'nopush', name: 'SPR, no pushing', color: 'var(--south)', run: (c) => E.runSPR(c, { m2: false, m3: false }) },
    { key: 'tsa', name: 'Traditional SFT', color: 'var(--bad)', run: (c) => E.runTSA(c) },
  ];
  const Ts = []; for (let t = 30; t <= 75; t++) Ts.push(t);
  for (const m of methods) {
    m.pts = Ts.map((t) => { const r = m.run(Object.assign({}, STORY, { tmax: t })); return { t, J: r.res.feasible ? r.res.J : null, r }; });
    const f = m.pts.find((p) => p.J !== null);
    m.minT = f ? f.t : Infinity;
  }
  sweepCache = { methods, Ts };
  return sweepCache;
}
function mountSweep(s) {
  const D = sweepData();
  const svg = $('sweepChart');
  const W = 520, Hh = 230, pl = 44, pr = 12, pt = 12, pb = 30;
  const Js = D.methods.flatMap((m) => m.pts.map((p) => p.J).filter((x) => x !== null));
  const jMin = 0.2, jMax = Math.max(...Js) + 0.05;
  const X = (t) => pl + ((t - D.Ts[0]) / (D.Ts[D.Ts.length - 1] - D.Ts[0])) * (W - pl - pr);
  const Y = (j) => pt + (1 - (j - jMin) / (jMax - jMin)) * (Hh - pt - pb);
  function draw(T0) {
    let h = '';
    for (let j = 0.2; j <= jMax + 1e-9; j += 0.05) h += `<line x1="${pl}" x2="${W - pr}" y1="${Y(j)}" y2="${Y(j)}" stroke="#ecebe6"/><text x="${pl - 6}" y="${Y(j) + 4}" font-size="10" text-anchor="end" fill="#8a91a0">${j.toFixed(2)}</text>`;
    for (let t = 30; t <= 75; t += 5) h += `<text x="${X(t)}" y="${Hh - 10}" font-size="10" text-anchor="middle" fill="#8a91a0">${t}</text>`;
    h += `<text x="${W - pr}" y="${Hh - 10}" font-size="10" text-anchor="end" fill="#8a91a0" dy="-12">deadline (ms)</text><text x="6" y="${pt + 4}" font-size="10" fill="#8a91a0">J</text>`;
    h += `<line x1="${X(T0)}" x2="${X(T0)}" y1="${pt}" y2="${Hh - pb}" stroke="var(--ink)" stroke-dasharray="4 3" opacity=".6"/>`;
    for (const m of D.methods) {
      let d = '', pen = false;
      for (const p of m.pts) { if (p.J === null) { pen = false; continue; } d += (pen ? 'L' : 'M') + X(p.t) + ',' + Y(p.J) + ' '; pen = true; }
      h += `<path d="${d}" fill="none" stroke="${m.color}" stroke-width="2.5" ${m.key === 'tsa' ? 'stroke-dasharray="6 4"' : ''}/>`;
      if (m.minT < Infinity) h += `<circle cx="${X(m.minT)}" cy="${Y(m.pts.find((p) => p.t === m.minT).J)}" r="4" fill="${m.color}"/>`;
    }
    svg.innerHTML = h;
    $('sweepTable').innerHTML = `<tr><th>Method</th><th class="num">Tightest feasible deadline</th><th class="num">At ${T0} ms: J</th><th class="num">slowest city</th><th></th></tr>` +
      D.methods.map((m) => { const p = m.pts.find((x) => x.t === T0); const ok = p.J !== null;
        return `<tr><td><span style="display:inline-block;width:12px;height:4px;background:${m.color};vertical-align:middle;margin-right:6px;border-radius:2px"></span>${m.name}</td><td class="num">${m.minT === Infinity ? '> 75' : m.minT + ' ms'}</td><td class="num">${p.r.res.J.toFixed(3)}</td><td class="num">${p.r.res.worst} ms</td><td>${ok ? '<span class="tag ok">on time</span>' : '<span class="tag bad">late</span>'}</td></tr>`; }).join('');
    const spr = D.methods[0].pts.find((x) => x.t === T0).r;
    setMap(Object.assign({}, s.map, { res: spr.res, tmax: T0 }));
    R.drawBars($('bars'), M, spr.res, T0);
    R.drawKpis($('kpis'), M, spr.res, null);
  }
  const sl = $('tSlider');
  sl.addEventListener('input', () => { $('tVal').textContent = sl.value + ' ms'; draw(+sl.value); });
  draw(+sl.value);
}

/* ---------- events ---------- */
$('next').addEventListener('click', () => show(cur + 1, 1));
$('prev').addEventListener('click', () => show(cur - 1, -1));
$('play').addEventListener('click', play);
$('acts').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) show(+b.dataset.k, 0); });
$('dots').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) show(+b.dataset.k, 0); });
document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); show(cur + 1, 1); }
  else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); show(cur - 1, -1); }
  else if (e.key === 'Home') show(0);
  else if (e.key === 'p' || e.key === 'P') play();
  else if (/^[1-7]$/.test(e.key)) { const k = steps.findIndex((x) => x.act === +e.key); if (k >= 0) show(k); }
});
const h = parseInt(location.hash.slice(1), 10);
show(Number.isFinite(h) ? h - 1 : 0);
})();
