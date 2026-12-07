/* =============================================================
   SPR walkthrough — engine (runs in the browser and in Node)

   Contents
     1. Model: shortest paths (by delay for SPR, by cost for TSA), J weights
     2. One shared evaluator: a "program" (tree of moves) -> arrival times,
        bandwidth, setup, J. SPR and TSA are both compiled to programs, so
        both are timed and costed by exactly the same rules.
     3. Destination hierarchy (complete linkage) and group centres
     4. SPR: skeleton, candidates, Pass A (cheapest), Pass B (repair M1/M2/M3,
        pair moves when a single move cannot help), full trace for the UI
     5. TSA (Ren et al., IEEE JSAC 2019): Stage 1 overlay shortest path +
        Steiner tree (KMB), capacity fix; Stage 2 adds last-VNF instances
        backwards for independent paths.
   ============================================================= */
(function (root) {
'use strict';

const INF = Infinity;
const EPS = 1e-9;

/* ---------------- 1. Model ---------------- */

function floyd(n, links, primary, secondary) {
  const D = [], S = [], nx = [];
  for (let i = 0; i < n; i++) {
    D.push(new Array(n).fill(INF)); S.push(new Array(n).fill(INF)); nx.push(new Array(n).fill(-1));
    D[i][i] = 0; S[i][i] = 0; nx[i][i] = i;
  }
  for (const L of links) {
    for (const [a, b] of [[L.a, L.b], [L.b, L.a]]) {
      const p = L[primary], q = L[secondary];
      if (p < D[a][b] - EPS || (Math.abs(p - D[a][b]) < EPS && q < S[a][b])) {
        D[a][b] = p; S[a][b] = q; nx[a][b] = b;
      }
    }
  }
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
    if (D[i][k] === INF) continue;
    for (let j = 0; j < n; j++) {
      const p = D[i][k] + D[k][j], q = S[i][k] + S[k][j];
      if (p < D[i][j] - EPS || (Math.abs(p - D[i][j]) < EPS && q < S[i][j] - EPS)) {
        D[i][j] = p; S[i][j] = q; nx[i][j] = nx[i][k];
      }
    }
  }
  return { D, S, nx };
}

function buildModel(cfg) {
  const n = cfg.nodes.length;
  const linkMap = {};
  for (const L of cfg.links) { linkMap[L.a + '-' + L.b] = L; linkMap[L.b + '-' + L.a] = L; }
  const byDelay = floyd(n, cfg.links, 'delay', 'bw');   // SPR routes: quickest, ties by cheaper
  const byCost = floyd(n, cfg.links, 'bw', 'delay');    // TSA routes: cheapest, ties by quicker
  const adj = Array.from({ length: n }, () => []);
  for (const L of cfg.links) { adj[L.a].push(L.b); adj[L.b].push(L.a); }
  const V = cfg.vnfs.map((v, i) => Object.assign({ id: i }, v));
  const levels = [...new Set(V.map((v) => v.level))].sort((a, b) => a - b);
  const layers = levels.map((lv) => V.filter((v) => v.level === lv).map((v) => v.id));
  const pre = new Set(cfg.pre.map(([f, v]) => f + ':' + v));
  const M = {
    cfg, n, nodes: cfg.nodes, links: cfg.links, linkMap, adj, V, layers, L: layers.length, pre,
    d: byDelay.D, bwP: byDelay.S, nxD: byDelay.nx,
    c: byCost.D, dC: byCost.S, nxC: byCost.nx,
    src: cfg.src, dsts: cfg.dsts.slice(),
    trep: +cfg.trep, tint: +cfg.tint, tcp: +cfg.tcp, tmax: +cfg.tmax,
    omega: +cfg.omega, theta: +cfg.theta,
  };
  M.BW0 = M.dsts.reduce((s, d) => s + M.bwP[M.src][d], 0);
  M.S0 = V.reduce((s, v) => s + v.setup, 0);
  M.wBw = M.omega / M.BW0;
  M.wSet = M.theta / M.S0;
  return M;
}

const isPre = (M, f, v) => M.pre.has(f + ':' + v);
const nn = (M, v) => M.nodes[v].short || M.nodes[v].name;
const vn = (M, f) => M.V[f].name;

function pathOf(M, a, b, byCost) {
  const nx = byCost ? M.nxC : M.nxD;
  if (a === b) return [a];
  if (nx[a][b] < 0) return null;
  const p = [a];
  let u = a;
  while (u !== b) { u = nx[u][b]; p.push(u); }
  return p;
}

/* ---------------- 2. Shared evaluator ----------------
   Program items (executed from a current (node, time)):
     {t:'go', to}                 travel along the quickest route
     {t:'hop', to}                travel one explicit link (TSA uses cost routes)
     {t:'vnf', f, at}             go to host 'at', process f
     {t:'par', branches:[[{f,at}..],..], merge}   parallel block
     {t:'split', kids:[[items],..]}  multicast copy (t_cp once per arrival at a node)
     {t:'dest', d}                go to destination d, record arrival
     {t:'mark', d}                record arrival of d at the current node (pass-through)
     {t:'tag', ...}               no-op label used by the UI
*/
function evaluate(M, prog) {
  const arr = {}, transfers = [], events = [], inst = {};
  let maxCopy = 0;
  function travel(st, to, byCost) {
    if (st.v === to) return;
    const p = pathOf(M, st.v, to, byCost);
    for (let i = 0; i + 1 < p.length; i++) {
      const L = M.linkMap[p[i] + '-' + p[i + 1]];
      transfers.push({ a: p[i], b: p[i + 1], bw: L.bw, t0: st.t, t1: st.t + L.delay, done: st.done.slice() });
      st.t += L.delay;
    }
    if (st.log) st.log.push({ k: 'go', path: p, t0: st.t - p.slice(1).reduce((acc, x, i) => acc + M.linkMap[p[i] + '-' + x].delay, 0), t1: st.t });
    st.v = to; st.fresh = false;
  }
  function hop(st, to) {
    const L = M.linkMap[st.v + '-' + to];
    transfers.push({ a: st.v, b: to, bw: L.bw, t0: st.t, t1: st.t + L.delay, done: st.done.slice() });
    if (st.log) {
      const last = st.log[st.log.length - 1];
      if (last && last.k === 'go' && last.t1 === st.t && last.path[last.path.length - 1] === st.v) { last.path.push(to); last.t1 += L.delay; }
      else st.log.push({ k: 'go', path: [st.v, to], t0: st.t, t1: st.t + L.delay });
    }
    st.t += L.delay; st.v = to; st.fresh = false;
  }
  function useInst(f, v) {
    const k = f + '@' + v;
    if (!inst[k]) inst[k] = { f, v, isNew: !isPre(M, f, v), uses: 0 };
    inst[k].uses++;
  }
  function runVnf(st, f, at) {
    travel(st, at);
    events.push({ k: 'vnf', f, v: at, t0: st.t, t1: st.t + M.V[f].proc });
    if (st.log) st.log.push({ k: 'vnf', f, v: at, t0: st.t, t1: st.t + M.V[f].proc });
    st.t += M.V[f].proc; st.done = st.done.concat([f]); st.fresh = false;
    useInst(f, at);
  }
  function lastShared(e, firsts) {
    const routes = firsts.map((h) => pathOf(M, e, h));
    let r = e;
    for (let i = 0; ; i++) {
      const x = routes[0][i];
      if (x === undefined || !routes.every((p) => p[i] === x)) break;
      r = x;
    }
    return r;
  }
  function run(st, items) {
    for (const it of items) {
      if (it.t === 'go') travel(st, it.to, it.byCost);
      else if (it.t === 'hop') hop(st, it.to);
      else if (it.t === 'vnf') runVnf(st, it.f, it.at);
      else if (it.t === 'par') {
        const r = lastShared(st.v, it.branches.map((b) => b[0].at));
        travel(st, r);
        const pt0 = st.t;
        events.push({ k: 'rep', v: r, t0: st.t, t1: st.t + M.trep });
        st.t += M.trep;
        const base = st.done.slice();
        let fin = 0, done = base.slice();
        for (const br of it.branches) {
          const b = { v: r, t: st.t, done: base.slice(), fresh: false, log: null };
          for (const x of br) runVnf(b, x.f, x.at);
          travel(b, it.merge);
          fin = Math.max(fin, b.t);
          for (const x of br) done.push(x.f);
        }
        events.push({ k: 'int', v: it.merge, t0: fin, t1: fin + M.tint });
        if (st.log) st.log.push({ k: 'par', r, merge: it.merge, fs: it.branches.flat().map((x) => x.f), t0: pt0, t1: fin + M.tint });
        st.v = it.merge; st.t = fin + M.tint; st.done = done; st.fresh = false;
      } else if (it.t === 'split') {
        if (!st.fresh) {
          events.push({ k: 'copy', v: st.v, t0: st.t, t1: st.t + M.tcp });
          if (st.log) st.log.push({ k: 'copy', v: st.v, t0: st.t, t1: st.t + M.tcp });
          st.t += M.tcp; maxCopy++;
        }
        for (const kid of it.kids) run({ v: st.v, t: st.t, done: st.done.slice(), fresh: true, log: st.log.slice() }, kid);
        return;
      } else if (it.t === 'dest') {
        travel(st, it.d, it.byCost);
        arr[it.d] = { t: st.t, done: st.done.slice(), log: st.log.slice() };
      } else if (it.t === 'mark') {
        arr[it.d] = { t: st.t, done: st.done.slice(), log: st.log.slice() };
      }
    }
  }
  run({ v: M.src, t: 0, done: [], fresh: false, log: [] }, prog);
  const BW = transfers.reduce((s, x) => s + x.bw, 0);
  let setup = 0, nNew = 0, nReuse = 0;
  const capUse = {};
  for (const k in inst) {
    const I = inst[k];
    if (I.isNew) { setup += M.V[I.f].setup; nNew++; capUse[I.v] = (capUse[I.v] || 0) + M.V[I.f].dem; }
    else nReuse++;
  }
  let capOk = true;
  for (const v in capUse) if (capUse[v] > M.nodes[v].cap + EPS) capOk = false;
  let late = 0, worst = -INF, allServed = true, orderOk = true;
  const full = M.V.length;
  for (const d of M.dsts) {
    const a = arr[d];
    if (!a) { allServed = false; continue; }
    if (new Set(a.done).size !== full) orderOk = false;
    late += Math.max(0, a.t - M.tmax);
    worst = Math.max(worst, a.t);
  }
  const J = M.wBw * BW + M.wSet * setup;
  return { arr, transfers, events, inst, BW, setup, nNew, nReuse, J, late, worst,
    feasible: allServed && orderOk && capOk && late < EPS, capOk, orderOk, allServed };
}

/* Independent checker: dependency order along every destination's history. */
function checkOrder(M, res) {
  for (const d of M.dsts) {
    const done = res.arr[d] ? res.arr[d].done : [];
    const lvl = done.map((f) => M.V[f].level);
    for (let i = 1; i < lvl.length; i++) if (lvl[i] < lvl[i - 1]) return false;
    if (new Set(done).size !== M.V.length || done.length !== M.V.length) return false;
  }
  return true;
}

/* ---------------- 3. Hierarchy ---------------- */

function buildHierarchy(M) {
  const D = M.dsts;
  const groups = [];
  let active = D.map((d) => {
    groups.push({ id: groups.length, members: [d], children: [], height: 0, parent: -1 });
    return groups.length - 1;
  });
  const merges = [];
  const link = (A, B) => {
    let m = 0;
    for (const a of groups[A].members) for (const b of groups[B].members) m = Math.max(m, M.d[a][b]);
    return m;
  };
  while (active.length > 1) {
    let best = null;
    for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) {
      const x = link(active[i], active[j]);
      if (!best || x < best.x - EPS) best = { i, j, x };
    }
    const A = active[best.i], B = active[best.j];
    const g = { id: groups.length, members: groups[A].members.concat(groups[B].members), children: [A, B], height: best.x, parent: -1 };
    groups.push(g);
    groups[A].parent = g.id; groups[B].parent = g.id;
    merges.push({ a: A, b: B, g: g.id, x: best.x });
    active = active.filter((_, k) => k !== best.i && k !== best.j).concat([g.id]);
  }
  const rootId = active[0];
  for (const g of groups) {
    g.leaf = g.children.length === 0;
    g.centre = g.leaf ? g.members[0] : groupCentre(M, g.members);
  }
  // labels: G1, G2 ... for non-leaf groups top-down; leaves by destination name
  let k = 0;
  const order = [];
  (function walk(id) { order.push(id); for (const c of groups[id].children) walk(c); })(rootId);
  for (const id of order) {
    const g = groups[id];
    g.label = g.leaf ? nn(M, g.members[0]) : (id === rootId ? 'All' : 'G' + (++k));
  }
  return { groups, root: rootId, merges, order };
}

function groupCentre(M, members) {
  let best = -1, bm = INF, bs = INF;
  for (let v = 0; v < M.n; v++) {
    let m = 0, s = 0;
    for (const d of members) { m = Math.max(m, M.d[v][d]); s += M.d[v][d]; }
    if (m < bm - EPS || (Math.abs(m - bm) < EPS && s < bs - EPS)) { best = v; bm = m; bs = s; }
  }
  return best;
}

/* ---------------- 4. SPR ---------------- */

const clone = (x) => JSON.parse(JSON.stringify(x));

// plan = { upto: {g: layers done at end of g's segment}, seg: {g: [layerRec]} }
// layerRec = { l, mode:'serial', order:[{f,at}] }  or  { l, mode:'par', branches:[[{f,at}]], merge }
function parentUpto(H, plan, g) {
  const p = H.groups[g].parent;
  return p < 0 ? 0 : plan.upto[p];
}
function segTarget(H, g) { return H.groups[g].centre; }
function recExit(rec) {
  if (rec.mode === 'par') return rec.merge;
  return rec.order[rec.order.length - 1].at;
}
function segEnd(M, H, plan, g) {
  const recs = plan.seg[g];
  if (H.groups[g].leaf) return H.groups[g].members[0];
  return recs.length ? recExit(recs[recs.length - 1]) : segTarget(H, g);
}
function segStart(M, H, plan, g) {
  const p = H.groups[g].parent;
  return p < 0 ? M.src : segEnd(M, H, plan, p);
}

function compile(M, H, plan) {
  function segProg(g) {
    const G = H.groups[g];
    const items = [];
    for (const r of plan.seg[g]) {
      if (r.mode === 'serial') for (const x of r.order) items.push({ t: 'vnf', f: x.f, at: x.at });
      else items.push({ t: 'par', branches: r.branches, merge: r.merge });
    }
    if (G.leaf) { items.push({ t: 'dest', d: G.members[0] }); return items; }
    if (!plan.seg[g].length) items.push({ t: 'go', to: G.centre });
    items.push({ t: 'split', kids: G.children.map(segProg) });
    return items;
  }
  return segProg(H.root);
}

// Candidate hosts of f inside segment g (skeleton route start -> target):
// route nodes, one-hop neighbours, and every existing instance of f (detour).
function candidates(M, H, plan, g, f, newUse) {
  const start = segStart(M, H, plan, g), tgt = segTarget(H, g);
  const route = pathOf(M, start, tgt);
  const out = new Map();
  const add = (v, kind) => { if (!out.has(v)) out.set(v, kind); };
  for (const v of route) add(v, 'path');
  for (const v of route) for (const u of M.adj[v]) add(u, 'near');
  for (let v = 0; v < M.n; v++) if (isPre(M, f, v)) out.set(v, out.has(v) ? out.get(v) : 'detour');
  const res = [];
  for (const [v, kind] of out) {
    const pre = isPre(M, f, v);
    const shared = newUse && newUse[f + '@' + v];
    if (!pre && !shared) {
      const used = (newUse && newUse.cap && newUse.cap[v]) || 0;
      if (M.nodes[v].cap - used < M.V[f].dem - EPS) continue;
    }
    res.push({ v, kind, pre, shared: !!shared });
  }
  return { route, list: res };
}

function newInstances(M, plan) {
  const use = { cap: {} };
  for (const g in plan.seg) for (const r of plan.seg[g]) {
    const xs = r.mode === 'serial' ? r.order : r.branches.flat();
    for (const x of xs) if (!isPre(M, x.f, x.at) && !use[x.f + '@' + x.at]) {
      use[x.f + '@' + x.at] = true;
      use.cap[x.at] = (use.cap[x.at] || 0) + M.V[x.f].dem;
    }
  }
  return use;
}

const detourDelay = (M, a, v, b) => M.d[a][v] + M.d[v][b] - M.d[a][b];
const detourBw = (M, a, v, b) => M.bwP[a][v] + M.bwP[v][b] - M.bwP[a][b];

// Pass A for one layer inside segment g, starting at node cur; cheapest first.
// Returns the layer record and an explanation list (one entry per VNF chosen).
// Step (a): every VNF of the layer takes its cheapest candidate host
//           (extra J = detour bandwidth + setup if new; ties: smaller detour delay,
//           nearer to the layer entry, smaller node id).
// Step (b): the chosen hosts are visited in the order that gives the cheapest
//           route entry -> hosts -> target (ties: quicker, then VNF id order).
function placeLayerCheapest(M, H, plan, g, l, cur) {
  const tgt = segTarget(H, g);
  const fs = M.layers[l - 1].slice();
  const use = newInstances(M, plan);
  const picks = [], tables = {};
  for (const f of fs) {
    const C = candidates(M, H, plan, g, f, use);
    let best = null;
    const table = [];
    for (const c of C.list) {
      const xb = detourBw(M, cur, c.v, tgt), xd = detourDelay(M, cur, c.v, tgt);
      const setup = c.pre || c.shared ? 0 : M.V[f].setup;
      const cost = M.wBw * xb + M.wSet * setup;
      const row = { f, v: c.v, kind: c.kind, pre: c.pre, shared: c.shared, xb, xd, setup, cost };
      table.push(row);
      if (!best || cost < best.cost - EPS ||
          (Math.abs(cost - best.cost) < EPS && (xd < best.xd - EPS ||
          (Math.abs(xd - best.xd) < EPS && (M.d[cur][c.v] < M.d[cur][best.v] - EPS ||
          (Math.abs(M.d[cur][c.v] - M.d[cur][best.v]) < EPS && c.v < best.v))))))
        best = row;
    }
    if (!best) return null;
    table.sort((a, b) => a.cost - b.cost || a.xd - b.xd || a.v - b.v);
    tables[f] = { route: C.route, rows: table };
    picks.push({ f, at: best.v, row: best });
    if (!best.pre && !best.shared && !use[f + '@' + best.v]) {
      use[f + '@' + best.v] = true; use.cap[best.v] = (use.cap[best.v] || 0) + M.V[f].dem;
    }
  }
  // (b) visiting order
  let bestOrd = null;
  for (const perm of permutations(picks)) {
    let p = cur, bw = 0, dl = 0;
    for (const x of perm) { bw += M.bwP[p][x.at]; dl += M.d[p][x.at]; p = x.at; }
    bw += M.bwP[p][tgt]; dl += M.d[p][tgt];
    const key = perm.map((x) => x.f).join(',');
    if (!bestOrd || bw < bestOrd.bw - EPS || (Math.abs(bw - bestOrd.bw) < EPS && (dl < bestOrd.dl - EPS ||
        (Math.abs(dl - bestOrd.dl) < EPS && key < bestOrd.key)))) bestOrd = { perm, bw, dl, key };
  }
  const order = bestOrd.perm.map((x) => ({ f: x.f, at: x.at }));
  return { rec: { l, mode: 'serial', order }, why: { cur, tgt, tables, picks: picks.map((x) => x.row), order, routeBw: bestOrd.bw, routeDelay: bestOrd.dl } };
}
function permutations(a) {
  if (a.length <= 1) return [a.slice()];
  const out = [];
  a.forEach((x, i) => { for (const p of permutations(a.slice(0, i).concat(a.slice(i + 1)))) out.push([x].concat(p)); });
  return out;
}

function initialPlan(M, H) {
  const plan = { upto: {}, seg: {} };
  for (const g of H.groups) { plan.upto[g.id] = M.L; plan.seg[g.id] = []; }
  return plan;
}

function passA(M, H) {
  const plan = initialPlan(M, H);
  const g = H.root;
  let cur = M.src;
  const steps = [];
  for (let l = 1; l <= M.L; l++) {
    const r = placeLayerCheapest(M, H, plan, g, l, cur);
    if (!r) throw new Error(`Layer ${l} (${M.layers[l - 1].map((f) => M.V[f].name).join(', ')}): some VNF has no possible host. It must be running somewhere, or some node needs enough free capacity.`);
    plan.seg[g].push(r.rec);
    steps.push({ l, why: r.why });
    cur = recExit(r.rec);
  }
  return { plan, steps };
}

const latenessOf = (M, res) => M.dsts.reduce((s, d) => s + Math.max(0, (res.arr[d] ? res.arr[d].t : INF) - M.tmax), 0);

function evalPlan(M, H, plan) {
  const res = evaluate(M, compile(M, H, plan));
  res.lateSum = latenessOf(M, res);
  return res;
}

function capacityOk(M, plan) {
  const use = newInstances(M, plan);
  for (const v in use.cap) if (use.cap[v] > M.nodes[v].cap + EPS) return false;
  return true;
}

// ---- moves ----
function movesM1(M, H, plan) {
  const out = [];
  for (const g of H.groups) {
    plan.seg[g.id].forEach((r, i) => {
      // already-parallel layer: a branch that is still a serial chain of >= 2 VNFs can be
      // split again (same greedy rule, same merge node), giving one more branch per move
      if (r.mode === 'par') {
        r.branches.forEach((b, bi) => {
          if (b.length < 2) return;
          const its = b.slice().sort((a, c) => M.V[c.f].proc - M.V[a.f].proc || a.f - c.f);
          const sb = [[], []], ld = [0, 0];
          for (const x of its) { const k = ld[0] <= ld[1] ? 0 : 1; sb[k].push(x); ld[k] += M.V[x.f].proc; }
          if (!sb[1].length) return;
          const pos = (x) => b.findIndex((y) => y.f === x.f);
          for (const q of sb) q.sort((a, c) => pos(a) - pos(c));
          const p = clone(plan);
          const nb = clone(r.branches); nb.splice(bi, 1, ...clone(sb));
          p.seg[g.id][i] = { l: r.l, mode: 'par', branches: nb, merge: r.merge };
          out.push({ kind: 'M1', g: g.id, l: r.l, merge: r.merge, plan: p,
            text: `M1 · split a branch of layer ${r.l} in ${g.label} again: ${brStr(M, nb)}, merge at ${nn(M, r.merge)}` });
        });
        return;
      }
      if (r.mode !== 'serial' || r.order.length < 2) return;
      // two-branch rule: longest processing first, into the branch with less load
      const items = r.order.slice().sort((a, b) => M.V[b.f].proc - M.V[a.f].proc || a.f - b.f);
      const br = [[], []], load = [0, 0];
      for (const x of items) { const k = load[0] <= load[1] ? 0 : 1; br[k].push(x); load[k] += M.V[x.f].proc; }
      if (!br[1].length) return;
      // inside a branch keep the serial order of Pass A
      const pos = (x) => r.order.findIndex((y) => y.f === x.f);
      for (const b of br) b.sort((a, c) => pos(a) - pos(c));
      const hosts = [...new Set(r.order.map((x) => x.at))];
      for (const m of hosts) {
        const p = clone(plan);
        p.seg[g.id][i] = { l: r.l, mode: 'par', branches: clone(br), merge: m };
        out.push({ kind: 'M1', g: g.id, l: r.l, merge: m, plan: p,
          text: `M1 · parallelise layer ${r.l} in ${g.label}: ${brStr(M, br)}, merge at ${nn(M, m)}` });
      }
    });
  }
  return out;
}
function brStr(M, br) {
  return br.map((b) => b.map((x) => vn(M, x.f) + '@' + nn(M, x.at)).join(' → ')).map((s, i, a) => a.length > 1 && s.includes('→') ? '(' + s + ')' : s).join(' ∥ ');
}

function movesM2(M, H, plan) {
  const out = [];
  for (const g of H.groups) {
    if (g.leaf) continue;
    const recs = plan.seg[g.id];
    if (!recs.length) continue;
    if (plan.upto[g.id] <= parentUpto(H, plan, g.id)) continue;
    const p = clone(plan);
    const moved = p.seg[g.id].pop();
    p.upto[g.id]--;
    const why = {};
    let ok = true;
    for (const c of g.children) {
      const start = segEnd(M, H, p, g.id);
      const r = placeLayerCheapest(M, H, p, c, moved.l, start);
      if (!r) { ok = false; break; }
      p.seg[c].unshift(r.rec);
      why[c] = r.why;
    }
    if (!ok || !capacityOk(M, p)) continue;
    out.push({ kind: 'M2', g: g.id, l: moved.l, plan: p, why,
      text: `M2 · push layer ${moved.l} below the split of ${g.label}: each of ${g.children.map((c) => H.groups[c].label).join(', ')} gets its own` });
  }
  return out;
}

function movesM3(M, H, plan) {
  const out = [];
  for (const g of H.groups) {
    plan.seg[g.id].forEach((r, i) => {
      if (r.mode === 'par') {
        // inside a parallel block: a branch host reached by a detour (from the block's
        // entry towards the block's merge node) may be replaced by a new instance
        const entry = i === 0 ? segStart(M, H, plan, g.id) : recExit(plan.seg[g.id][i - 1]);
        r.branches.forEach((br, bi) => br.forEach((x, j) => {
          if (!isPre(M, x.f, x.at)) return;
          const prev = j === 0 ? entry : br[j - 1].at;
          const next = j + 1 < br.length ? br[j + 1].at : (i + 1 < plan.seg[g.id].length ? r.merge : segTarget(H, g.id));
          const xd = detourDelay(M, prev, x.at, next);
          if (xd < EPS) return;
          const use = newInstances(M, plan);
          for (const c of candidates(M, H, plan, g.id, x.f, use).list) {
            if (c.v === x.at || c.pre) continue;
            const nd = detourDelay(M, prev, c.v, next);
            if (nd >= xd - EPS) continue;
            const p = clone(plan);
            const rb = p.seg[g.id][i];
            rb.branches[bi][j] = { f: x.f, at: c.v };
            if (rb.merge === x.at && !rb.branches.flat().some((y) => y.at === x.at)) rb.merge = c.v;
            if (!capacityOk(M, p)) continue;
            out.push({ kind: 'M3', g: g.id, l: r.l, f: x.f, from: x.at, to: c.v, plan: p, xdOld: xd, xdNew: nd,
              text: `M3 · in ${g.label}, replace the detour to ${vn(M, x.f)}@${nn(M, x.at)} (+${xd} ms) by a new ${vn(M, x.f)}@${nn(M, c.v)} (+${nd} ms)` });
          }
        }));
        return;
      }
      r.order.forEach((x, j) => {
        if (!isPre(M, x.f, x.at)) return;
        const prev = j === 0 ? (i === 0 ? segStart(M, H, plan, g.id) : recExit(plan.seg[g.id][i - 1])) : r.order[j - 1].at;
        const next = j + 1 < r.order.length ? r.order[j + 1].at
          : (i + 1 < plan.seg[g.id].length ? firstHost(plan.seg[g.id][i + 1]) : segTarget(H, g.id));
        const xd = detourDelay(M, prev, x.at, next);
        if (xd < EPS) return;
        const use = newInstances(M, plan);
        const C = candidates(M, H, plan, g.id, x.f, use);
        for (const c of C.list) {
          if (c.v === x.at || c.pre) continue;
          const nd = detourDelay(M, prev, c.v, next);
          if (nd >= xd - EPS) continue;
          const p = clone(plan);
          p.seg[g.id][i].order[j] = { f: x.f, at: c.v };
          if (!capacityOk(M, p)) continue;
          out.push({ kind: 'M3', g: g.id, l: r.l, f: x.f, from: x.at, to: c.v, plan: p, xdOld: xd, xdNew: nd,
            text: `M3 · in ${g.label}, replace the detour to ${vn(M, x.f)}@${nn(M, x.at)} (+${xd} ms) by a new ${vn(M, x.f)}@${nn(M, c.v)} (+${nd} ms)` });
        }
      });
    });
  }
  return out;
}
const firstHost = (r) => (r.mode === 'serial' ? r.order[0].at : r.branches[0][0].at);

function allMoves(M, H, plan, opt) {
  let mv = [];
  if (opt.m1 !== false) mv = mv.concat(movesM1(M, H, plan));
  if (opt.m2 !== false) mv = mv.concat(movesM2(M, H, plan));
  if (opt.m3 !== false) mv = mv.concat(movesM3(M, H, plan));
  return mv;
}

function scoreMove(base, res) {
  const gain = base.lateSum - res.lateSum;
  const dJ = res.J - base.J;
  let score;
  if (gain <= EPS) score = -INF;
  else if (dJ <= EPS) score = 1e9 + gain;     // removes lateness for free: take first
  else score = gain / dJ;
  return { gain, dJ, score };
}
function better(a, b) {   // a better than b ?
  if (!b) return true;
  if (a.score > b.score + EPS) return true;
  if (Math.abs(a.score - b.score) < EPS) {
    if (a.res.J < b.res.J - EPS) return true;
    if (Math.abs(a.res.J - b.res.J) < EPS) {
      if (a.res.worst < b.res.worst - EPS) return true;
      // still tied: the smaller change wins (M1, then M3, then M2)
      const rank = { M1: 0, M3: 1, M2: 2 };
      const ka = a.kind || (a.m2 && a.m2.kind), kb = b.kind || (b.m2 && b.m2.kind);
      if (Math.abs(a.res.worst - b.res.worst) < EPS && rank[ka] < rank[kb]) return true;
    }
  }
  return false;
}

function runSPR(cfg, opt = {}) {
  const t0 = now();
  const M = buildModel(cfg);
  const H = buildHierarchy(M);
  const A = passA(M, H);
  let plan = A.plan;
  let res = evalPlan(M, H, plan);
  const trace = [{ kind: 'A', plan: clone(plan), res, text: 'Pass A: cheapest placement, everything shared' }];
  let status = res.lateSum < EPS ? 'feasible' : 'running';
  let it = 0;
  while (status === 'running' && it++ < 40) {
    const moves = allMoves(M, H, plan, opt);
    const scored = moves.map((m) => {
      const r = evalPlan(M, H, m.plan);
      return Object.assign(m, { res: r }, scoreMove(res, r));
    });
    let best = null;
    for (const m of scored) if (m.score > -INF && better(m, best)) best = m;
    if (best) {
      plan = best.plan; const prev = res; res = best.res;
      trace.push({ kind: best.kind, plan: clone(plan), res, prev, move: strip(best), options: scored.map(strip) });
    } else if (opt.pairs !== false) {
      // no single move removes lateness: look one move ahead (pair moves)
      let bp = null;
      for (const m1 of scored) {
        const second = allMoves(M, H, m1.plan, opt);
        for (const m2 of second) {
          const r2 = evalPlan(M, H, m2.plan);
          const s = scoreMove(res, r2);
          const cand = Object.assign({ m1, m2, res: r2 }, s);
          if (s.score > -INF && better(cand, bp)) bp = cand;
        }
      }
      if (!bp) { status = 'infeasible'; break; }
      const prev = res;
      trace.push({ kind: bp.m1.kind, plan: clone(bp.m1.plan), res: bp.m1.res, prev, move: strip(bp.m1), options: scored.map(strip), pair: 'first', pairInfo: { gain: bp.gain, dJ: bp.dJ, score: bp.score } });
      const r2 = evalPlan(M, H, bp.m2.plan);
      bp.m2.res = r2; Object.assign(bp.m2, scoreMove(bp.m1.res, r2));
      trace.push({ kind: bp.m2.kind, plan: clone(bp.m2.plan), res: r2, prev: bp.m1.res, move: strip(bp.m2), options: [], pair: 'second', pairInfo: { gain: bp.gain, dJ: bp.dJ, score: bp.score } });
      plan = bp.m2.plan; res = r2;
    } else { status = 'infeasible'; break; }
    if (res.lateSum < EPS) status = 'feasible';
  }
  if (status === 'running') status = 'infeasible';
  return { M, H, passA: A, plan, res, trace, status, ms: now() - t0, prog: compile(M, H, plan) };
}
function strip(m) {
  return { kind: m.kind, text: m.text, g: m.g, l: m.l, gain: m.gain, dJ: m.dJ, score: m.score,
    J: m.res ? m.res.J : undefined, lateSum: m.res ? m.res.lateSum : undefined, worst: m.res ? m.res.worst : undefined,
    f: m.f, from: m.from, to: m.to, merge: m.merge, xdOld: m.xdOld, xdNew: m.xdNew, why: m.why };
}
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/* ---------------- 5. TSA (Ren et al., JSAC 2019) ----------------
   Link cost c_uv = (omega/BW0) * bw, setup cost = (theta/S0) * gamma (0 if
   already deployed): the paper's objective (link cost + setup) in our units.
   The paper's SFC is serial: we use the chain in the listed order.          */

function steinerKMB(M, terms) {
  terms = [...new Set(terms)];
  if (terms.length <= 1) return { edges: [], nodes: new Set(terms) };
  // 1. MST on the metric closure of the terminals (cost metric)
  const inT = new Set([terms[0]]);
  const closureEdges = [];
  while (inT.size < terms.length) {
    let b = null;
    for (const a of inT) for (const t of terms) if (!inT.has(t)) {
      const x = M.c[a][t];
      if (!b || x < b.x - EPS || (Math.abs(x - b.x) < EPS && (a < b.a || (a === b.a && t < b.t)))) b = { a, t, x };
    }
    inT.add(b.t); closureEdges.push(b);
  }
  // 2. expand to network paths
  const sub = new Map();
  for (const e of closureEdges) {
    const p = pathOf(M, e.a, e.t, true);
    for (let i = 0; i + 1 < p.length; i++) {
      const u = Math.min(p[i], p[i + 1]), v = Math.max(p[i], p[i + 1]);
      sub.set(u + '-' + v, { u, v, w: M.linkMap[u + '-' + v].bw });
    }
  }
  // 3. MST of the subgraph (Kruskal), 4. prune non-terminal leaves
  const es = [...sub.values()].sort((a, b) => a.w - b.w || a.u - b.u || a.v - b.v);
  const par = {};
  const find = (x) => (par[x] === undefined || par[x] === x ? (par[x] = x) : (par[x] = find(par[x])));
  let edges = [];
  for (const e of es) { const a = find(e.u), b = find(e.v); if (a !== b) { par[a] = b; edges.push(e); } }
  const T = new Set(terms);
  let changed = true;
  while (changed) {
    changed = false;
    const deg = {};
    for (const e of edges) { deg[e.u] = (deg[e.u] || 0) + 1; deg[e.v] = (deg[e.v] || 0) + 1; }
    const before = edges.length;
    edges = edges.filter((e) => !((deg[e.u] === 1 && !T.has(e.u)) || (deg[e.v] === 1 && !T.has(e.v))));
    if (edges.length !== before) changed = true;
  }
  const nodes = new Set(terms);
  for (const e of edges) { nodes.add(e.u); nodes.add(e.v); }
  return { edges, nodes };
}
const steinerCost = (M, st) => st.edges.reduce((s, e) => s + M.wBw * e.w, 0);

function tsaChainOrder(M) { return M.V.map((v) => v.id).sort((a, b) => M.V[a].level - M.V[b].level || a - b); }
const setupC = (M, f, v) => (isPre(M, f, v) ? 0 : M.wSet * M.V[f].setup);
const eligible = (M, f, v, capLeft) => isPre(M, f, v) || capLeft[v] >= M.V[f].dem - EPS;

function runTSA(cfg) {
  const t0 = now();
  const M = buildModel(cfg);
  const chain = tsaChainOrder(M);
  const n = chain.length;
  const capLeft0 = M.nodes.map((x) => x.cap);
  let best = null;
  const tried = [];
  for (let vt = 0; vt < M.n; vt++) {
    if (!eligible(M, chain[n - 1], vt, capLeft0)) continue;
    // Stage 1, step 2: shortest path in the (expanded) overlay network, ending at vt
    let dist = new Array(M.n).fill(INF), from = [];
    for (let v = 0; v < M.n; v++) if (eligible(M, chain[0], v, capLeft0)) dist[v] = M.wBw * M.c[M.src][v] + setupC(M, chain[0], v);
    from.push(null);
    for (let j = 1; j < n; j++) {
      const nd = new Array(M.n).fill(INF), fr = new Array(M.n).fill(-1);
      for (let v = 0; v < M.n; v++) {
        if (!eligible(M, chain[j], v, capLeft0)) continue;
        for (let u = 0; u < M.n; u++) {
          if (dist[u] === INF) continue;
          const x = dist[u] + M.wBw * M.c[u][v] + setupC(M, chain[j], v);
          if (x < nd[v] - EPS) { nd[v] = x; fr[v] = u; }
        }
      }
      dist = nd; from.push(fr);
    }
    if (dist[vt] === INF) continue;
    const hosts = new Array(n);
    hosts[n - 1] = vt;
    for (let j = n - 1; j > 0; j--) hosts[j - 1] = from[j][hosts[j]];
    // capacity check and node adjustment (Stage 1, overload fix)
    const capLeft = capLeft0.slice();
    for (let j = 0; j < n; j++) {
      const f = chain[j];
      if (isPre(M, f, hosts[j])) continue;
      if (capLeft[hosts[j]] >= M.V[f].dem - EPS) { capLeft[hosts[j]] -= M.V[f].dem; continue; }
      const prev = j === 0 ? M.src : hosts[j - 1], next = j + 1 < n ? hosts[j + 1] : hosts[j];
      let bv = -1, bc = INF;
      for (let v = 0; v < M.n; v++) {
        if (!eligible(M, f, v, capLeft)) continue;
        const x = M.wBw * (M.c[prev][v] + M.c[v][next]) + setupC(M, f, v);
        if (x < bc - EPS) { bc = x; bv = v; }
      }
      if (bv < 0) { hosts.length = 0; break; }
      hosts[j] = bv; if (!isPre(M, f, bv)) capLeft[bv] -= M.V[f].dem;
    }
    if (!hosts.length) continue;
    let pc = 0, cur = M.src;
    for (let j = 0; j < n; j++) { pc += M.wBw * M.c[cur][hosts[j]] + setupC(M, chain[j], hosts[j]); cur = hosts[j]; }
    const st = steinerKMB(M, [hosts[n - 1]].concat(M.dsts));
    const total = pc + steinerCost(M, st);
    tried.push({ vt, hosts: hosts.slice(), cost: total });
    if (!best || total < best.total - EPS) best = { vt: hosts[n - 1], hosts: hosts.slice(), st, total, capLeft };
  }
  if (!best) return { M, status: 'none' };
  const stage1 = { hosts: best.hosts.slice(), st: best.st, total: best.total, tried };

  // ---- Stage 2: independent paths get their own last-VNF instances ----
  const sfcEdges = new Set();
  {
    let cur = M.src;
    for (const h of best.hosts) {
      const p = pathOf(M, cur, h, true);
      for (let i = 0; i + 1 < p.length; i++) sfcEdges.add(Math.min(p[i], p[i + 1]) + '-' + Math.max(p[i], p[i + 1]));
      cur = h;
    }
  }
  const adjT = {};
  for (const e of best.st.edges) { (adjT[e.u] = adjT[e.u] || []).push(e.v); (adjT[e.v] = adjT[e.v] || []).push(e.u); }
  const vt = best.vt;
  const subtrees = [];
  for (const x of adjT[vt] || []) {
    const nodes = new Set([x]), edges = [Math.min(vt, x) + '-' + Math.max(vt, x)];
    const stack = [x];
    while (stack.length) {
      const u = stack.pop();
      for (const w of adjT[u]) if (w !== vt && !nodes.has(w)) { nodes.add(w); edges.push(Math.min(u, w) + '-' + Math.max(u, w)); stack.push(w); }
    }
    const dests = M.dsts.filter((d) => nodes.has(d));
    const dependent = edges.some((e) => sfcEdges.has(e));
    subtrees.push({ x, nodes, dests, dependent });
  }
  // groups that may get their own instances
  const capLeft = best.capLeft.slice();
  const groups = subtrees.filter((s) => !s.dependent && s.dests.length).map((s) => {
    const conn = s.dests.slice().sort((a, b) => M.c[M.src][a] - M.c[M.src][b] || a - b)[0];
    return { dests: s.dests, conn, own: {}, div: n, x: s.x };   // own[j] = host of chain[j] for this group
  });
  const stage2Log = [];
  for (let j = n - 1; j >= 0; j--) {
    let added = false;
    for (const gr of groups) {
      if (gr.div !== j + 1) continue;       // only groups that already diverged below j
      const f = chain[j];
      const servedFrom = best.hosts[j];               // current shared instance of f
      const connNode = j === n - 1 ? gr.conn : gr.own[j + 1];
      const prevHost = j === 0 ? M.src : best.hosts[j - 1];
      const curCost = M.wBw * M.c[connNode][servedFrom];
      let bv = -1, bc = INF;
      for (let v = 0; v < M.n; v++) {
        if (v === servedFrom || !eligible(M, f, v, capLeft)) continue;
        const x = M.wBw * (M.c[connNode][v] + M.c[v][prevHost]) + setupC(M, f, v);
        if (x < bc - EPS) { bc = x; bv = v; }
      }
      stage2Log.push({ f, group: gr.dests.slice(), conn: connNode, curCost, best: bv, bestCost: bc });
      if (bv >= 0 && bc < curCost - EPS) {
        gr.own[j] = bv; gr.div = j; added = true;
        if (!isPre(M, f, bv)) capLeft[bv] -= M.V[f].dem;
      }
    }
    if (!added) break;
  }
  // ---- compile TSA to a program (cost routes = explicit links) ----
  const hopsTo = (a, b) => { const p = pathOf(M, a, b, true); return p.slice(1).map((v) => ({ t: 'hop', to: v })); };
  const dGroups = new Set();
  for (const gr of groups) if (gr.div < n) gr.dests.forEach((d) => dGroups.add(d));
  const mainDests = M.dsts.filter((d) => !dGroups.has(d));
  // the main tree: Steiner edges minus removed subtrees
  const removed = new Set();
  for (const gr of groups) if (gr.div < n) { const s = subtrees.find((x) => x.x === gr.x); s.nodes.forEach((v) => removed.add(v)); }
  const mainEdges = best.st.edges.filter((e) => !removed.has(e.u) && !removed.has(e.v));
  function treeProg(rootNode, edges, dests) {
    const A = {};
    for (const e of edges) { (A[e.u] = A[e.u] || []).push(e.v); (A[e.v] = A[e.v] || []).push(e.u); }
    const D = new Set(dests);
    function walk(u, p) {
      const kids = (A[u] || []).filter((w) => w !== p).sort((a, b) => a - b);
      const items = [];
      if (D.has(u)) items.push({ t: 'mark', d: u });
      if (kids.length === 1) return items.concat([{ t: 'hop', to: kids[0] }], walk(kids[0], u));
      if (kids.length > 1) items.push({ t: 'split', kids: kids.map((k) => [{ t: 'hop', to: k }].concat(walk(k, u))) });
      return items;
    }
    return walk(rootNode, -1);
  }
  function groupTree(gr, from) {
    const st = steinerKMB(M, [from].concat(gr.dests));
    return treeProg(from, st.edges, gr.dests);
  }
  function build(j, cur) {   // after chain[j-1] at node cur; continue main chain from j
    const items = [];
    const here = groups.filter((g) => g.div === j && g.div < n);
    const main = [];
    // main continuation
    let c = cur;
    if (j < n) {
      main.push(...hopsTo(c, best.hosts[j]), { t: 'vnf', f: chain[j], at: best.hosts[j] });
      main.push(...build(j + 1, best.hosts[j]));
    } else {
      main.push(...treeProg(c, mainEdges, mainDests));
    }
    const kids = [];
    for (const gr of here) {
      const k = [];
      let p = cur;
      for (let q = j; q < n; q++) { k.push(...hopsTo(p, gr.own[q]), { t: 'vnf', f: chain[q], at: gr.own[q] }); p = gr.own[q]; }
      k.push(...groupTree(gr, p));
      kids.push(k);
    }
    if (!kids.length) return main;
    items.push({ t: 'split', kids: [main].concat(kids) });
    return items;
  }
  const prog = build(0, M.src);
  const res = evaluate(M, prog);
  res.lateSum = latenessOf(M, res);
  return { M, prog, res, chain, stage1, groups, stage2Log, ms: now() - t0, status: res.feasible ? 'feasible' : 'late' };
}

/* ---------------- deadline sweeps ---------------- */
function minFeasible(cfg, solver, lo = 1, hi = 400) {
  for (let T = lo; T <= hi; T++) {
    const r = solver(Object.assign({}, cfg, { tmax: T }));
    if (r.res && r.res.feasible) return T;
  }
  return INF;
}

const API = { buildModel, evaluate, checkOrder, buildHierarchy, groupCentre, pathOf, compile, candidates,
  segStart, segEnd, segTarget, placeLayerCheapest, passA, runSPR, runTSA, steinerKMB, minFeasible,
  detourDelay, detourBw, isPre, nn, vn, INF };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else root.ENGINE = API;
})(typeof window !== 'undefined' ? window : globalThis);
