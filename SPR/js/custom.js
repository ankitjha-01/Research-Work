/* =============================================================
   SPR — custom network: setup editor + short walkthrough
   Your network is saved in this browser (localStorage) and can be
   exported / imported as JSON. The story page is not affected.
   ============================================================= */
(function () {
'use strict';
const E = window.ENGINE, R = window.RENDER;
const $ = (id) => document.getElementById(id);
const KEY = 'spr-custom-cfg-v1';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fJ = (x) => (x === Infinity || x === undefined ? '–' : x.toFixed(3));

let cfg = load() || clonePreset(PRESETS[0].cfg);

function load() { try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* ignore */ } }

/* ---------------- setup: forms ---------------- */
$('presetSel').innerHTML = PRESETS.map((p, i) => `<option value="${i}">${esc(p.label)}</option>`).join('');
$('loadPreset').onclick = () => { cfg = clonePreset(PRESETS[+$('presetSel').value].cfg); delete cfg.groupNames; changed(true); };
$('clearAll').onclick = () => {
  cfg = { nodes: [{ short: 'S', cap: 0, x: 100, y: 350 }, { short: 'A', cap: 10, x: 330, y: 350 }, { short: 'D1', cap: 0, x: 580, y: 250 }, { short: 'D2', cap: 0, x: 580, y: 450 }],
    links: [{ a: 0, b: 1, delay: 2, bw: 1 }, { a: 1, b: 2, delay: 3, bw: 1 }, { a: 1, b: 3, delay: 3, bw: 1 }],
    src: 0, dsts: [2, 3], vnfs: [{ name: 'F1', level: 1, proc: 2, dem: 5, setup: 10 }], pre: [],
    trep: 1, tint: 1, tcp: 1, tmax: 30, omega: 0.5, theta: 0.5 };
  changed(true);
};
$('exportJson').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(cfg, null, 1)], { type: 'application/json' }));
  a.download = 'spr-network.json'; a.click();
};
$('importJson').onchange = (e) => {
  const f = e.target.files[0]; if (!f) return;
  f.text().then((t) => { try { cfg = JSON.parse(t); changed(true); } catch (err) { alert('Not valid JSON: ' + err.message); } });
};

const role = (v) => (v === cfg.src ? 'src' : cfg.dsts.includes(v) ? 'dst' : 'node');
const nodeName = (v) => (cfg.nodes[v] ? cfg.nodes[v].short || cfg.nodes[v].name || 'n' + v : '?');
const nodeOpts = (sel) => cfg.nodes.map((n, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(nodeName(i))}</option>`).join('');
const num = (path, v, step = 1, min = 0) => `<input type="number" data-p="${path}" value="${v}" step="${step}" min="${min}">`;

function renderForms() {
  $('nodeTab').innerHTML = '<tr><th>Name</th><th>Role</th><th>Free cap.</th><th></th></tr>' + cfg.nodes.map((n, i) => `<tr>
    <td><input data-p="nodes.${i}.short" value="${esc(nodeName(i))}"></td>
    <td><select data-role="${i}"><option value="node" ${role(i) === 'node' ? 'selected' : ''}>node / datacenter</option><option value="dst" ${role(i) === 'dst' ? 'selected' : ''}>destination</option><option value="src" ${role(i) === 'src' ? 'selected' : ''}>source</option></select></td>
    <td>${num(`nodes.${i}.cap`, n.cap || 0)}</td><td><button class="x" data-delnode="${i}" title="Delete">×</button></td></tr>`).join('');
  $('linkTab').innerHTML = '<tr><th>From</th><th>To</th><th>Delay (ms)</th><th>Bandwidth cost</th><th></th></tr>' + cfg.links.map((L, i) => `<tr>
    <td><select data-p="links.${i}.a">${nodeOpts(L.a)}</select></td><td><select data-p="links.${i}.b">${nodeOpts(L.b)}</select></td>
    <td>${num(`links.${i}.delay`, L.delay, 1)}</td><td>${num(`links.${i}.bw`, L.bw, 1)}</td><td><button class="x" data-dellink="${i}">×</button></td></tr>`).join('');
  $('vnfTab').innerHTML = '<tr><th>Name</th><th>Layer</th><th>Processing (ms)</th><th>Capacity need</th><th>Setup cost</th><th></th></tr>' + cfg.vnfs.map((v, i) => `<tr>
    <td><input data-p="vnfs.${i}.name" value="${esc(v.name)}"></td><td>${num(`vnfs.${i}.level`, v.level, 1, 1)}</td>
    <td>${num(`vnfs.${i}.proc`, v.proc)}</td><td>${num(`vnfs.${i}.dem`, v.dem)}</td><td>${num(`vnfs.${i}.setup`, v.setup)}</td>
    <td><button class="x" data-delvnf="${i}">×</button></td></tr>`).join('');
  const hosts = cfg.nodes.map((_, i) => i).filter((i) => role(i) === 'node');
  $('preGrid').innerHTML = `<table class="t"><tr><th></th>${hosts.map((h) => `<th>${esc(nodeName(h))}</th>`).join('')}</tr>` + cfg.vnfs.map((v, f) => `<tr><th>${esc(v.name)}</th>${hosts.map((h) => {
    const on = cfg.pre.some(([a, b]) => a === f && b === h);
    return `<td><input type="checkbox" data-pre="${f},${h}" ${on ? 'checked' : ''}></td>`;
  }).join('')}</tr>`).join('') + '</table>';
  const P = [['tmax', 'Deadline T<sub>max</sub> (ms)'], ['trep', 't<sub>rep</sub> replicate (ms)'], ['tint', 't<sub>int</sub> merge (ms)'], ['tcp', 't<sub>cp</sub> multicast copy (ms)'], ['omega', 'ω bandwidth weight'], ['theta', 'θ setup weight']];
  $('params').innerHTML = P.map(([k, l]) => `<label>${l}${num(k, cfg[k], k === 'omega' || k === 'theta' ? 0.1 : 1)}</label>`).join('');
}

function setPath(path, val) {
  const ks = path.split('.');
  let o = cfg;
  for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
  const k = ks[ks.length - 1];
  o[k] = typeof o[k] === 'number' || ['a', 'b', 'delay', 'bw', 'cap', 'level', 'proc', 'dem', 'setup', 'tmax', 'trep', 'tint', 'tcp', 'omega', 'theta'].includes(k) ? +val : val;
}

document.querySelector('.cols').addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.p) setPath(t.dataset.p, t.value);
  else if (t.dataset.role !== undefined) {
    const v = +t.dataset.role;
    cfg.dsts = cfg.dsts.filter((d) => d !== v);
    if (t.value === 'dst') cfg.dsts.push(v);
    if (t.value === 'src') cfg.src = v; else if (cfg.src === v) cfg.src = -1;
    cfg.pre = cfg.pre.filter(([, h]) => role(h) === 'node');
  } else if (t.dataset.pre) {
    const [f, h] = t.dataset.pre.split(',').map(Number);
    cfg.pre = cfg.pre.filter(([a, b]) => !(a === f && b === h));
    if (t.checked) cfg.pre.push([f, h]);
  }
  changed(true);
});
document.querySelector('.cols').addEventListener('click', (e) => {
  const t = e.target;
  if (t.dataset.delnode !== undefined) delNode(+t.dataset.delnode);
  else if (t.dataset.dellink !== undefined) cfg.links.splice(+t.dataset.dellink, 1);
  else if (t.dataset.delvnf !== undefined) {
    const f = +t.dataset.delvnf;
    cfg.vnfs.splice(f, 1);
    cfg.pre = cfg.pre.filter(([a]) => a !== f).map(([a, b]) => [a > f ? a - 1 : a, b]);
  } else return;
  changed(true);
});
function delNode(v) {
  cfg.nodes.splice(v, 1);
  const m = (x) => (x > v ? x - 1 : x);
  cfg.links = cfg.links.filter((L) => L.a !== v && L.b !== v).map((L) => Object.assign(L, { a: m(L.a), b: m(L.b) }));
  cfg.pre = cfg.pre.filter(([, h]) => h !== v).map(([f, h]) => [f, m(h)]);
  cfg.dsts = cfg.dsts.filter((d) => d !== v).map(m);
  cfg.src = cfg.src === v ? -1 : m(cfg.src);
}
$('addNode').onclick = () => { cfg.nodes.push({ short: 'N' + cfg.nodes.length, cap: 0, x: 350, y: 350 }); changed(true); };
$('addLink').onclick = () => { cfg.links.push({ a: 0, b: Math.min(1, cfg.nodes.length - 1), delay: 1, bw: 1 }); changed(true); };
$('addVnf').onclick = () => {
  const lv = cfg.vnfs.length ? Math.max(...cfg.vnfs.map((v) => v.level)) : 1;
  cfg.vnfs.push({ name: 'V' + (cfg.vnfs.length + 1), level: lv, proc: 2, dem: 5, setup: 8 }); changed(true);
};

/* ---------------- setup: network editor ---------------- */
function drawEditor() {
  const svg = $('ed');
  const NS = 'http://www.w3.org/2000/svg';
  let h = '';
  cfg.links.forEach((L) => {
    const A = cfg.nodes[L.a], B = cfg.nodes[L.b];
    if (!A || !B) return;
    h += `<line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}"/><text class="el" x="${(A.x + B.x) / 2 + 4}" y="${(A.y + B.y) / 2 - 4}">${L.delay}ms·${L.bw}</text>`;
  });
  cfg.nodes.forEach((n, i) => {
    const r = role(i);
    const fill = r === 'src' ? '#1d2330' : r === 'dst' ? '#fff' : '#eef0f6';
    const stroke = r === 'dst' ? 'var(--ok)' : '#8a91a0';
    const shape = r === 'node' ? `<rect x="${n.x - 26}" y="${n.y - 14}" width="52" height="28" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`
      : `<circle cx="${n.x}" cy="${n.y}" r="15" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>`;
    const pre = cfg.pre.filter(([, hh]) => hh === i).map(([f]) => cfg.vnfs[f] && cfg.vnfs[f].name).join(' ');
    h += `<g class="en" data-n="${i}">${shape}<text x="${n.x}" y="${r === 'node' ? n.y + 5 : n.y - 20}" text-anchor="middle" fill="${r === 'src' && false ? '#fff' : 'var(--ink)'}">${esc(nodeName(i))}</text>
      ${n.cap > 0 ? `<text x="${n.x + 30}" y="${n.y - 12}" style="font-size:10px;fill:var(--new)">free ${n.cap}</text>` : ''}
      ${pre ? `<text x="${n.x}" y="${n.y + 30}" text-anchor="middle" style="font-size:10px;fill:var(--s2)">${esc(pre)}</text>` : ''}</g>`;
  });
  svg.innerHTML = h;
}
(function drag() {
  const svg = $('ed');
  let cur = -1;
  const pt = (e) => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
  svg.addEventListener('pointerdown', (e) => { const g = e.target.closest('[data-n]'); if (!g) return; cur = +g.dataset.n; svg.setPointerCapture(e.pointerId); });
  svg.addEventListener('pointermove', (e) => {
    if (cur < 0) return;
    const p = pt(e);
    cfg.nodes[cur].x = Math.round(Math.max(20, Math.min(680, p.x)));
    cfg.nodes[cur].y = Math.round(Math.max(20, Math.min(680, p.y)));
    drawEditor();
  });
  svg.addEventListener('pointerup', () => { if (cur >= 0) { cur = -1; save(); } });
})();

/* ---------------- validation ---------------- */
function validate() {
  const errs = [], warns = [];
  const n = cfg.nodes.length;
  if (n < 2) errs.push('Need at least 2 nodes.');
  if (!(cfg.src >= 0 && cfg.src < n)) errs.push('Choose a source (Role = source).');
  if (!cfg.dsts.length) errs.push('Choose at least one destination.');
  if (!cfg.vnfs.length) errs.push('Add at least one VNF.');
  const names = cfg.vnfs.map((v) => v.name.trim());
  if (names.some((x) => !x)) errs.push('Every VNF needs a name.');
  if (new Set(names).size !== names.length) errs.push('VNF names must be different.');
  const seen = new Set();
  cfg.links.forEach((L, i) => {
    if (L.a === L.b) errs.push(`Link ${i + 1} connects a node to itself.`);
    const k = Math.min(L.a, L.b) + '-' + Math.max(L.a, L.b);
    if (seen.has(k)) errs.push(`Link ${nodeName(L.a)}–${nodeName(L.b)} appears twice.`);
    seen.add(k);
    if (!(L.delay >= 0) || !(L.bw >= 0)) errs.push(`Link ${i + 1}: delay and bandwidth must be ≥ 0.`);
  });
  // connectivity from the source
  if (cfg.src >= 0 && cfg.src < n) {
    const adj = cfg.nodes.map(() => []);
    for (const L of cfg.links) if (L.a !== L.b) { adj[L.a].push(L.b); adj[L.b].push(L.a); }
    const vis = new Set([cfg.src]); const st = [cfg.src];
    while (st.length) { const u = st.pop(); for (const w of adj[u]) if (!vis.has(w)) { vis.add(w); st.push(w); } }
    for (const d of cfg.dsts) if (!vis.has(d)) errs.push(`${nodeName(d)} cannot be reached from the source.`);
  }
  const byLevel = {};
  cfg.vnfs.forEach((v) => { byLevel[v.level] = (byLevel[v.level] || 0) + 1; });
  for (const l in byLevel) if (byLevel[l] > 4) errs.push(`Layer ${l} has ${byLevel[l]} VNFs (max 4).`);
  cfg.vnfs.forEach((v, f) => {
    const running = cfg.pre.some(([a]) => a === f);
    const room = cfg.nodes.some((nd, i) => role(i) === 'node' && (nd.cap || 0) >= v.dem);
    if (!running && !room) errs.push(`${v.name} is not running anywhere and no node has free capacity ≥ ${v.dem}.`);
  });
  if (n > 40) warns.push('More than 40 nodes: the walkthrough may get slow.');
  return { errs, warns };
}

function changed(full) {
  if (full) renderForms();
  drawEditor();
  save();
  const { errs, warns } = validate();
  $('errs').innerHTML = errs.map((x) => `<div class="e">✗ ${esc(x)}</div>`).join('') + warns.map((x) => `<div class="w">! ${esc(x)}</div>`).join('');
  $('runBtn').disabled = errs.length > 0;
}

/* ---------------- run ---------------- */
let W = null, cur = 0, anim = null, mapRes = null, mapT = 0;

function prepared() {
  // a copy for the engine: roles, labels, positions fitted to the map
  const c = JSON.parse(JSON.stringify(cfg));
  const xs = c.nodes.map((n) => n.x), ys = c.nodes.map((n) => n.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const s = Math.min(480 / Math.max(1, x1 - x0), 560 / Math.max(1, y1 - y0), 1.4);
  c.nodes.forEach((n, i) => {
    n.short = n.short || n.name || 'n' + i; n.name = n.name || n.short;
    n.kind = i === c.src ? 'src' : c.dsts.includes(i) ? 'city' : 'dc';
    n.x = 65 + (n.x - x0) * s + (480 - (x1 - x0) * s) / 2;
    n.y = 60 + (n.y - y0) * s + (560 - (y1 - y0) * s) / 2;
  });
  c.vnfs.forEach((v) => { v.full = v.full || v.name; });
  c.links.forEach((L) => { if (L.note) L.curve = 1; });
  return c;
}

$('runBtn').onclick = () => {
  const c = prepared();
  let run, tsa;
  try { run = E.runSPR(c); tsa = E.runTSA(c); }
  catch (err) { $('errs').innerHTML = `<div class="e">✗ ${esc(err.message)}</div>`; return; }
  W = buildSteps(c, run, tsa);
  $('tabRun').disabled = false;
  showRun(true);
  show(0);
};
$('tabSetup').onclick = () => showRun(false);
$('tabRun').onclick = () => { if (W) showRun(true); };
function showRun(on) {
  stopAnim();
  $('setup').hidden = on; $('runView').hidden = !on;
  $('tabSetup').classList.toggle('on', !on); $('tabRun').classList.toggle('on', on);
}

function buildSteps(c, run, tsa) {
  const M = run.M, H = run.H, T = M.tmax;
  const nm = (v) => M.nodes[v].short;
  const vn = (f) => M.V[f].name;
  const G = H.groups, root = G[H.root];
  const late = (res) => M.dsts.filter((d) => res.arr[d] && res.arr[d].t > T);
  const arr = (res) => M.dsts.map((d) => `${esc(nm(d))} <b style="color:${res.arr[d].t > T ? 'var(--bad)' : 'var(--ok)'}">${res.arr[d].t}</b>`).join(' · ');
  const line = (res) => `<p>Arrivals: ${arr(res)}</p><p>J = <b>${fJ(res.J)}</b> · bandwidth ${res.BW} · new ${res.nNew} · reused ${res.nReuse} · lateness ${res.lateSum !== undefined ? res.lateSum : '–'} ms</p>`;
  const kidsG = root.children.map((k) => G[k]);
  const palette = ['var(--north)', 'var(--south)', 'var(--s1)', 'var(--s3)'];
  const halos = kidsG.map((g, i) => ({ members: g.members, label: g.leaf ? nm(g.members[0]) : 'group at ' + nm(g.centre), color: palette[i % 4], pad: 16 + 6 * g.members.length }));
  const trunk = E.pathOf(M, M.src, root.centre);
  const steps = [];
  const add = (o) => steps.push(o);
  const gLabel = (id) => { const g = G[id]; return id === H.root ? 'all destinations' : g.leaf ? nm(g.members[0]) : '{' + g.members.map(nm).join(', ') + '}'; };
  const moveText = (m) => {
    if (!m) return '';
    if (m.kind === 'M1') return `M1: parallelise layer ${m.l} for ${esc(gLabel(m.g))}, merge at ${esc(nm(m.merge))}`;
    if (m.kind === 'M2') return `M2: push layer ${m.l} below the split of ${esc(gLabel(m.g))}`;
    return `M3: replace ${esc(vn(m.f))}@${esc(nm(m.from))} (detour +${m.xdOld} ms) by a new one at ${esc(nm(m.to))}`;
  };

  add({ name: 'Network', map: { chips: true, showBw: true }, html: `<h2>Network</h2>
    <p>${M.n} nodes, ${M.links.length} links, source ${esc(nm(M.src))}, ${M.dsts.length} destinations. Chain: ${M.layers.map((l) => l.map(vn).join(' ∥ ')).join(' → ')}.</p>
    <p>T<sub>max</sub> ${T} ms · BW0 = ${M.BW0} · S0 = ${M.S0} · one link crossing = ${fJ(M.wBw)} · one setup unit = ${fJ(M.wSet)}</p>` });
  if (M.dsts.length > 1) {
    add({ name: 'Groups', map: { chips: false, showFree: false, groups: halos, hiNodes: [root.centre].concat(kidsG.map((g) => g.centre)),
      routes: [{ nodes: trunk, color: 'var(--accent)', width: 8 }].concat(kidsG.map((g, i) => ({ nodes: E.pathOf(M, root.centre, g.centre), color: palette[i % 4], width: 6, dash: '10 6' }))) },
      html: `<h2>Groups and skeleton</h2>
      <table class="t"><tr><th>Merge</th><th class="num">Height</th></tr>${H.merges.map((m) => `<tr><td>${esc(gLabel(m.a))} + ${esc(gLabel(m.b))}</td><td class="num">${m.x} ms</td></tr>`).join('')}</table>
      <p>Centre of all: <b>${esc(nm(root.centre))}</b>. Trunk: ${trunk.map((v) => esc(nm(v))).join(' → ')}. Children: ${kidsG.map((g) => `${esc(gLabel(g.id))} (centre ${esc(nm(g.centre))})`).join(', ')}.</p>` });
  }
  run.passA.steps.forEach((s) => {
    const w = s.why;
    add({ name: `Pass A · L${s.l}`, map: { chips: true, hiNodes: [w.cur], cands: M.layers[s.l - 1].flatMap((f) => w.tables[f].rows.map((r) => ({ v: r.v, kind: r.kind }))) },
      html: `<h2>Pass A · layer ${s.l}</h2><p>Flow at ${esc(nm(w.cur))}, heading for ${esc(nm(w.tgt))}. Order: ${w.order.map((x) => `${esc(vn(x.f))}@${esc(nm(x.at))}`).join(' → ')}.</p>
      <table class="t"><tr><th>Candidate</th><th>Kind</th><th class="num">Extra bw</th><th class="num">Extra delay</th><th class="num">Setup</th><th class="num">Extra J</th></tr>
      ${M.layers[s.l - 1].map((f) => w.tables[f].rows.map((r) => `<tr class="${w.picks.some((p) => p.f === f && p.v === r.v) ? 'pick' : ''}"><td>${esc(vn(f))}@${esc(nm(r.v))}</td><td>${r.kind}</td><td class="num">${r.xb}</td><td class="num">${r.xd}</td><td class="num">${r.setup}</td><td class="num">${fJ(r.cost)}</td></tr>`).join('')).join('')}</table>` });
  });
  run.trace.forEach((tr, i) => {
    const title = i === 0 ? 'Pass A result' : moveText(tr.move);
    const opts = tr.options && tr.options.length ? `<p class="muted">Moves tried this round: ${tr.options.length}${tr.pair === 'first' ? ' (no single move helped, so pairs were tried)' : ''}</p>
      <table class="t"><tr><th>Move</th><th class="num">Lateness removed</th><th class="num">ΔJ</th><th class="num">Score</th></tr>${tr.options.slice().sort((a, b) => (b.score === -Infinity ? -1e18 : b.score) - (a.score === -Infinity ? -1e18 : a.score)).slice(0, 8).map((o) => `<tr class="${o.text === tr.move.text ? 'pick' : ''}"><td>${esc(moveText(o))}</td><td class="num">${o.gain}</td><td class="num">${fJ(o.dJ)}</td><td class="num">${o.score === -Infinity ? '–' : o.score >= 1e8 ? 'free' : Math.round(o.score)}</td></tr>`).join('')}</table>` : '';
    const pair = tr.pairInfo ? `<p>Pair move (${tr.pair} of 2): together remove ${tr.pairInfo.gain} ms for ΔJ ${fJ(tr.pairInfo.dJ)}, score ${Math.round(tr.pairInfo.score)}.</p>` : '';
    const sc = i > 0 && !tr.pair ? `<p>Removes ${tr.move.gain} ms for ΔJ ${fJ(tr.move.dJ)}: score ${tr.move.score >= 1e8 ? 'free' : Math.round(tr.move.score)}.</p>` : '';
    add({ name: i === 0 ? 'Pass A result' : `${tr.move.kind}${tr.pair ? ' (pair)' : ''}`, map: { chips: true, res: tr.res, tmax: T }, res: tr.res, prev: tr.prev,
      html: `<h2>${title}</h2>${opts}${pair}${sc}${line(tr.res)}` });
  });
  const ok = run.status === 'feasible';
  add({ name: ok ? 'Done' : 'Infeasible', map: { chips: true, res: run.res, tmax: T }, res: run.res,
    html: `<h2>${ok ? 'All destinations on time' : 'SPR could not meet the deadline'}</h2>${line(run.res)}
      <table class="t"><tr><th>Instance</th><th></th></tr>${Object.values(run.res.inst).map((I) => `<tr><td>${esc(vn(I.f))}@${esc(nm(I.v))}</td><td>${I.isNew ? '<span class="tag new">new</span>' : '<span class="tag pre">reused</span>'}</td></tr>`).join('')}</table>
      <p class="muted">${run.trace.length - 1} moves · ${run.ms.toFixed(1)} ms</p>`, autoplay: ok });
  if (tsa.res) add({ name: 'Traditional SFT', map: { chips: true, res: tsa.res, tmax: T, showBw: true }, res: tsa.res,
    html: `<h2>Traditional SFT (Ren et al. 2019)</h2><p>Serial chain ${tsa.chain.map((f, k) => `${esc(vn(f))}@${esc(nm(tsa.stage1.hosts[k]))}`).join(' → ')}, Steiner tree by cost, no deadline.</p>${line(tsa.res)}` });
  add({ name: 'Compare', compare: true, map: { chips: true, res: run.res, tmax: T }, res: run.res, html: `<h2>Compare</h2><div id="cmpBox"><p class="muted">Computing…</p></div>` });
  return { M, H, T, steps, run, tsa, cfg: c };
}

function compareHtml() {
  const c = W.cfg, T = W.T;
  const variants = [
    ['SPR', (x) => E.runSPR(x)], ['SPR, no parallel (M1 off)', (x) => E.runSPR(x, { m1: false })],
    ['SPR, no pushing (M2, M3 off)', (x) => E.runSPR(x, { m2: false, m3: false })],
  ];
  const hi = Math.max(T, W.tsa.res ? W.tsa.res.worst : T) + 20;
  const rows = variants.map(([name, f]) => {
    const r = f(c);
    const mT = E.minFeasible(c, f, 1, hi);
    return `<tr><td>${name}</td><td class="num">${fJ(r.res.J)}</td><td class="num">${r.res.worst} ms</td><td>${r.status === 'feasible' ? '<span class="tag ok">on time</span>' : '<span class="tag bad">late</span>'}</td><td class="num">${mT === Infinity ? '> ' + hi : mT + ' ms'}</td></tr>`;
  });
  const t = W.tsa.res;
  if (t) rows.push(`<tr><td>Traditional SFT</td><td class="num">${fJ(t.J)}</td><td class="num">${t.worst} ms</td><td>${t.feasible ? '<span class="tag ok">on time</span>' : '<span class="tag bad">late</span>'}</td><td class="num">${t.worst} ms</td></tr>`);
  return `<p>At T<sub>max</sub> = ${T} ms. Last column: tightest deadline each method can meet.</p>
    <table class="t"><tr><th>Method</th><th class="num">J</th><th class="num">Slowest</th><th></th><th class="num">Tightest</th></tr>${rows.join('')}</table>`;
}

/* ---------------- walkthrough navigation ---------------- */
function stopAnim() { if (anim) { anim.stop(); anim = null; } $('clock').textContent = ''; $('play').textContent = '▶ Play packets'; }
function play() {
  if (anim) { stopAnim(); return; }
  if (!mapRes) return;
  $('play').textContent = '■ Stop';
  anim = R.animate($('map'), W.M, mapRes, mapT, (t) => { $('clock').textContent = 't = ' + t.toFixed(1) + ' ms'; }, () => { anim = null; $('play').textContent = '▶ Play packets'; });
}
function show(i) {
  stopAnim();
  cur = Math.max(0, Math.min(W.steps.length - 1, i));
  const s = W.steps[cur];
  $('steps').innerHTML = W.steps.map((x, k) => `<button class="act ${k === cur ? 'on' : ''}" data-k="${k}">${esc(x.name)}</button>`).join('');
  $('card').innerHTML = s.html;
  const spec = Object.assign({ tmax: W.T }, s.map);
  mapRes = spec.res || null; mapT = spec.tmax;
  R.drawMap($('map'), W.M, spec);
  $('play').disabled = !mapRes;
  R.drawBars($('bars'), W.M, s.res || null, W.T, { empty: 'Arrival times appear once VNFs are placed.' });
  R.drawKpis($('kpis'), W.M, s.res || null, s.prev || null);
  $('legend').innerHTML = R.legendHtml(mapRes ? 'flow' : 'chips');
  if (s.compare) setTimeout(() => { const b = $('cmpBox'); if (b) b.innerHTML = compareHtml(); }, 30);
  if (s.autoplay) setTimeout(() => { if (W.steps[cur] === s && !anim) play(); }, 350);
}
$('steps').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) show(+b.dataset.k); });
$('prev').onclick = () => show(cur - 1);
$('next').onclick = () => show(cur + 1);
$('play').onclick = play;
document.addEventListener('keydown', (e) => {
  if ($('runView').hidden || ['INPUT', 'SELECT'].includes(e.target.tagName)) return;
  if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); show(cur + 1); }
  else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); show(cur - 1); }
  else if (e.key === 'p' || e.key === 'P') play();
});

changed(true);
})();
