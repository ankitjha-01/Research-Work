/* =============================================================
   SPR walkthrough — the story: acts and mini-steps.
   Every number in the text is read from the engine's results; no node
   name is fixed in this file (group names come from STORY.groupNames).
   ============================================================= */
(function (root) {
'use strict';
const E = root.ENGINE;

const ACTS = [
  { id: 1, name: 'Problem' },
  { id: 2, name: 'Skeleton' },
  { id: 3, name: 'Candidates' },
  { id: 4, name: 'Place' },
  { id: 5, name: 'Repair' },
  { id: 6, name: 'Packets' },
  { id: 7, name: 'Compare' },
];

function buildStory(S) {
  const run = E.runSPR(S);
  const M = run.M, H = run.H;
  const T = M.tmax;
  const tsa = E.runTSA(S);
  const runNoPar = E.runSPR(S, { m1: false });
  const runNoPush = E.runSPR(S, { m2: false, m3: false });

  /* ---------- helpers ---------- */
  const nm = (v) => M.nodes[v].short;
  const full = (v) => M.nodes[v].name;
  const vn = (f) => M.V[f].name;
  const fJ = (x) => (x === Infinity ? '∞' : x.toFixed(3));
  const f2 = (x) => (Math.round(x * 100) / 100).toString();
  const sgn = (x) => (x >= 0 ? '+' : '−') + fJ(Math.abs(x));
  const dsts = M.dsts;
  const G = H.groups;
  const rootG = G[H.root];
  const kids = rootG.children.map((c) => G[c]).sort((a, b) => (b.members.includes(M.dsts[0]) ? 1 : 0) - (a.members.includes(M.dsts[0]) ? 1 : 0));
  const names = S.groupNames || {};
  const regionName = (g, i) => names[g.centre] || 'Group ' + (i + 1);
  const REG = kids.map((g, i) => ({ g, name: regionName(g, i), color: i === 0 ? 'var(--north)' : 'var(--south)' }));
  const regOf = (g) => REG.find((r) => g.members.every((d) => r.g.members.includes(d)));
  const colorOf = (g) => { const r = regOf(g); return r ? r.color : 'var(--accent)'; };
  const gl = (g) => {
    if (g.leaf) return nm(g.members[0]);
    if (g.id === H.root) return 'All';
    const r = REG.find((x) => x.g === g);
    return r ? r.name : '{' + g.members.map(nm).join(', ') + '}';
  };
  const glId = (id) => gl(G[id]);
  const arrStr = (res) => dsts.map((d) => {
    const a = res.arr[d].t;
    return `${nm(d)} <b style="color:${a > T ? 'var(--bad)' : 'var(--ok)'}">${a}</b>`;
  }).join(' · ');
  const lateList = (res) => dsts.filter((d) => res.arr[d].t > T);
  const tagKind = (k) => `<span class="tag ${k}">${k === 'path' ? 'on the route' : k === 'near' ? 'one hop away' : 'detour'}</span>`;
  const wBw = M.wBw, wSet = M.wSet;
  const groupHalos = (list) => list.map((g) => ({ members: g.members, label: gl(g), color: colorOf(g), pad: 16 + 5 * g.members.length,
    labelBelow: list.some((o) => o !== g && o.members.length > g.members.length && g.members.every((d) => o.members.includes(d))) }));
  const worstOf = (res) => dsts.reduce((a, d) => (res.arr[d].t > res.arr[a].t ? d : a), dsts[0]);
  const instTag = (f, v) => (M.pre.has(f + ':' + v) ? '<span class="tag pre">running</span>' : '<span class="tag new">new</span>');

  function timeline(res, d) {
    const log = res.arr[d].log;
    const tot = Math.max(res.arr[d].t, T);
    const rows = log.map((x) => {
      let lab, cls;
      if (x.k === 'go') { lab = 'travel ' + x.path.map(nm).join('→'); cls = 'go'; }
      else if (x.k === 'vnf') { lab = vn(x.f) + ' at ' + nm(x.v); cls = 'vnf'; }
      else if (x.k === 'par') { lab = 'parallel ' + x.fs.map(vn).join('·') + ' (merge ' + nm(x.merge) + ')'; cls = 'par'; }
      else { lab = 'copy at ' + nm(x.v); cls = 'copy'; }
      const dt = x.t1 - x.t0;
      return `<div class="tl-row"><div>${lab}</div><div style="position:relative;height:14px"><div class="tl-bar ${cls}" style="position:absolute;left:${(x.t0 / tot) * 100}%;width:${Math.max(0.8, (dt / tot) * 100)}%"></div></div><div class="tl-num">+${dt} → ${x.t1}</div></div>`;
    });
    return `<div class="timeline">${rows.join('')}</div>`;
  }
  function planRows(plan) {
    const rows = [];
    for (const g of G) {
      const recs = plan.seg[g.id];
      if (!recs.length) continue;
      const txt = recs.map((r) => r.mode === 'par'
        ? r.branches.map((b) => b.map((x) => `${vn(x.f)}@${nm(x.at)}`).join(' → ')).map((s, i, a) => (s.includes('→') ? '(' + s + ')' : s)).join(' ∥ ') + ` <span class="muted">merge ${nm(r.merge)}</span>`
        : r.order.map((x) => `${vn(x.f)}@${nm(x.at)}`).join(' → ')).join(' ; ');
      rows.push(`<tr><td><b>${gl(g)}</b></td><td>${txt}</td></tr>`);
    }
    return `<table class="t"><tr><th>Part of the tree</th><th>VNFs (layer by layer)</th></tr>${rows.join('')}</table>`;
  }

  const steps = [];
  const add = (act, o) => steps.push(Object.assign({ act }, o));
  const preList = [...M.pre].map((k) => k.split(':').map(Number));
  const dcs = M.nodes.map((n, i) => i).filter((i) => M.nodes[i].kind === 'dc');
  const freeDcs = dcs.filter((v) => M.nodes[v].cap > 0);
  const notRunning = M.V.filter((v) => !preList.some(([f]) => f === v.id)).map((v) => v.id);
  const passA = run.trace[0];
  const final = run.res;
  const trunk = E.pathOf(M, M.src, rootG.centre);
  const slow = M.links.find((L) => L.note);
  const bigLayer = M.layers.reduce((b, l) => (l.length > b.length ? l : b), M.layers[0]);
  const pricey = M.V.reduce((b, v) => (v.setup > b.setup ? v : b), M.V[0]);
  const reusedAndNew = [...new Set(Object.values(final.inst).map((i) => i.f))].filter((f) => Object.values(final.inst).some((i) => i.f === f && i.isNew) && Object.values(final.inst).some((i) => i.f === f && !i.isNew));

  /* ================= ACT 1: PROBLEM ================= */
  add(1, {
    title: `One live stream, ${dsts.length} destinations`,
    map: { showDelays: false, chips: false, showFree: false, hiNodes: [M.src].concat(dsts), dimAll: true },
    html: `<p class="lead">A studio streams one live video to <b>${dsts.length} destinations</b> (${dsts.map(nm).join(', ')}) in ${REG.length} regions.</p>
      <p>Before the video reaches any destination it must pass through a <b>chain of network functions</b>. These run as software (<b>VNFs</b>) on datacenters along the way.</p>
      <p>Every destination gets the <i>same</i> stream, so we use <b>multicast</b>: the stream crosses each link once and is copied only where the routes to different destinations separate. The result is a <b>tree</b> from the studio to all destinations with the VNFs placed on it: a <b>service function tree</b>.</p>
      <div class="box"><h4>Three goals</h4><ol><li><b>Cheap:</b> few link crossings, and as few <i>new</i> VNF instances as possible (reuse what already runs).</li><li><b>Fast:</b> every destination receives the stream within a deadline.</li><li><b>Parallel where it pays:</b> independent VNFs may process copies of the stream at the same time.</li></ol></div>`,
  });
  add(1, {
    title: 'The network',
    map: { chips: false, showFree: false, notes: slow ? [{ v: slow.a, text: slow.note, dx: 150, dy: 160, color: 'var(--ink2)' }] : [] },
    html: `<p class="lead">${dcs.length} datacenters can run VNFs: ${dcs.map(full).join(', ')}. Destinations only receive.</p>
      <p>Every link shows its <b>delay in milliseconds</b>. Every link crossing also costs <b>bandwidth</b>; here every link costs ${[...new Set(M.links.map((L) => L.bw))].join(' or ')} per crossing.</p>
      ${slow ? `<p>Notice the link ${nm(slow.a)}–${nm(slow.b)}: <b>${slow.delay} ms</b>, but only <b>bw ${slow.bw}</b>. A ${slow.note}. A method that only looks at cost will like it. Remember it for the comparison at the end.</p>` : ''}
      <div class="box math"><h4>Two numbers for every path</h4><p><b>d(a, b)</b> = delay of the quickest path from a to b (sum of link delays).<br><b>bw(a, b)</b> = bandwidth cost of one copy along that path.</p>
      <p class="calc">Example: ${E.pathOf(M, M.src, dsts[0]).map(nm).join(' → ')}: d = ${M.d[M.src][dsts[0]]} ms, bw = ${M.bwP[M.src][dsts[0]]}</p></div>`,
  });
  add(1, {
    title: 'The service chain, in layers',
    map: { chips: false, showFree: false, dimAll: true, hiNodes: dcs },
    html: `<p class="lead">The chain is given as <b>layers</b>. VNFs in the same layer are <b>independent</b>: none needs another's output, so they can run in any order or <b>at the same time</b> on copies of the stream. A layer starts only after the whole previous layer is done.</p>
      <div class="chain">${M.layers.map((lay, i) => `<div class="layer"><div class="lh">Layer ${i + 1}</div><div class="vs">${lay.map((f) => `<div class="vnf">${vn(f)}<small>${M.V[f].full}</small><small>${M.V[f].proc} ms</small></div>`).join('')}</div></div>${i + 1 < M.L ? '<div class="arrow">→</div>' : ''}`).join('')}</div>
      <div class="box math"><h4>How long a layer takes</h4>
        <p><b>Serial</b> A → B: delay(A) + delay(B).<br><b>Parallel</b> A ∥ B: copy the stream (t<sub>rep</sub> = ${M.trep} ms), run both at once, merge the copies (t<sub>int</sub> = ${M.tint} ms): t<sub>rep</sub> + max(delay(A), delay(B)) + t<sub>int</sub>.</p>
        ${bigLayer.length > 1 ? `<p class="calc">Layer ${M.layers.indexOf(bigLayer) + 1} serial, all on one node: ${bigLayer.map((f) => M.V[f].proc).join(' + ')} = ${bigLayer.reduce((s, f) => s + M.V[f].proc, 0)} ms<br>Layer ${M.layers.indexOf(bigLayer) + 1} parallel, all on one node: ${M.trep} + max(${bigLayer.map((f) => M.V[f].proc).join(', ')}) + ${M.tint} = ${M.trep + Math.max(...bigLayer.map((f) => M.V[f].proc)) + M.tint} ms</p>` : ''}</div>
      <p class="muted">Parallel is not free: every copy that travels to another node costs bandwidth, and every block pays t<sub>rep</sub> + t<sub>int</sub>. So the algorithm decides when it pays.</p>`,
  });
  add(1, {
    title: 'What already runs, and what must be new',
    map: { chips: true, showFree: true },
    html: `<p class="lead">Some VNFs are <b>already running</b> on the operator's datacenters. Reusing them costs no setup.</p>
      <table class="t"><tr><th>VNF</th><th>Already running at</th><th class="num">Setup γ if new</th><th class="num">Capacity needed</th></tr>
      ${M.V.map((v) => `<tr><td><b>${v.name}</b> <span class="muted">${v.full}</span></td><td>${preList.filter(([f]) => f === v.id).map(([, n]) => full(n)).join(', ') || '<span class="tag new">nowhere</span>'}</td><td class="num">${v.setup}</td><td class="num">${v.dem}</td></tr>`).join('')}</table>
      ${notRunning.length ? `<p><b>${notRunning.map(vn).join(' and ')}</b> ${notRunning.length > 1 ? 'run' : 'runs'} nowhere yet, so ${notRunning.length > 1 ? 'they' : 'it'} must be created new.</p>` : ''}
      <p>A <b>new</b> instance costs its setup γ and needs <b>free capacity</b> at its datacenter: ${freeDcs.map((v) => `<b>${full(v)}</b> (free ${M.nodes[v].cap})`).join(', ')}.</p>`,
  });
  add(1, {
    title: 'The deadline',
    map: { chips: true, dimAll: true, hiNodes: dsts },
    html: `<p class="lead">Every destination must receive the processed stream within <b>T<sub>max</sub> = ${T} ms</b>.</p>
      <table class="t"><tr><th>Overhead</th><th class="num">ms</th><th>When it is paid</th></tr>
        <tr><td>t<sub>rep</sub>, replicate</td><td class="num">${M.trep}</td><td>start of a parallel block (copy for the branches)</td></tr>
        <tr><td>t<sub>int</sub>, integrate</td><td class="num">${M.tint}</td><td>end of a parallel block (merge the branches)</td></tr>
        <tr><td>t<sub>cp</sub>, multicast copy</td><td class="num">${M.tcp}</td><td>where the tree splits towards different destinations (once per node)</td></tr></table>
      <div class="box warn"><h4>Important</h4><p>Delay is a <b>hard constraint</b>, never part of the cost. Among all trees that meet the deadline, we want the cheapest.</p></div>`,
  });
  add(1, {
    title: 'The cost J',
    map: { chips: true },
    html: `<p class="lead">A tree costs two things: <b>bandwidth</b> (every link crossing) and <b>setup</b> of new instances. They have different units, so each is divided by a yardstick and weighted.</p>
      <div class="box math"><div class="formula">J = ω · BW / BW0 + θ · (setup of new instances) / S0</div>
      <p class="calc">BW0 = unicast to every destination on its quickest route = ${dsts.map((d) => M.bwP[M.src][d]).join(' + ')} = ${M.BW0}<br>
      S0 = one new instance of every VNF = ${M.V.map((v) => v.setup).join(' + ')} = ${M.S0}<br>
      ω = θ = ${M.omega}</p></div>
      <table class="t"><tr><th>Unit price</th><th class="num">in J</th></tr>
        <tr><td>one link crossing: ω / BW0 = ${M.omega} / ${M.BW0}</td><td class="num">${fJ(wBw)}</td></tr>
        <tr><td>one unit of setup: θ / S0 = ${M.theta} / ${M.S0}</td><td class="num">${fJ(wSet)}</td></tr>
        <tr><td>a new ${pricey.name} (γ = ${pricey.setup})</td><td class="num">${fJ(wSet * pricey.setup)}</td></tr></table>
      <p>So one new ${pricey.name} costs as much as about <b>${f2((wSet * pricey.setup) / wBw)} link crossings</b>. Reuse is valuable, but not at any price.</p>`,
  });

  /* ================= ACT 2: SKELETON ================= */
  const m0 = H.merges[0];
  add(2, {
    title: 'Think from the destinations: who is close to whom?',
    map: { chips: false, showFree: false, dimAll: true, hiNodes: dsts },
    html: `<p class="lead">SPR starts from the <b>destinations</b>, not from the source. Destinations close to each other in delay should share one branch of the tree as long as possible.</p>
      <p>Delay between two destinations = d(a, b), the quickest path:</p>
      <table class="t mat"><tr><th></th>${dsts.map((d) => `<th>${nm(d)}</th>`).join('')}</tr>${dsts.map((a) => `<tr><th>${nm(a)}</th>${dsts.map((b) => `<td>${M.d[a][b]}</td>`).join('')}</tr>`).join('')}</table>
      <p class="muted">Example: d(${glId(m0.a)}, ${glId(m0.b)}) = ${E.pathOf(M, G[m0.a].members[0], G[m0.b].members[0]).map(nm).join(' → ')} = ${M.d[G[m0.a].members[0]][G[m0.b].members[0]]} ms.</p>`,
  });
  const linkD = (A, B) => { let m = -1, pair = null; for (const a of A.members) for (const b of B.members) if (M.d[a][b] > m) { m = M.d[a][b]; pair = [a, b]; } return { m, pair }; };
  H.merges.forEach((mg, i) => {
    const A = G[mg.a], B = G[mg.b], NG = G[mg.g];
    const active = new Set(dsts.map((d) => G.findIndex((g) => g.leaf && g.members[0] === d)));
    for (const m2 of H.merges.slice(0, i)) { active.delete(m2.a); active.delete(m2.b); active.add(m2.g); }
    const act = [...active];
    const pairs = [];
    for (let x = 0; x < act.length; x++) for (let y = x + 1; y < act.length; y++) pairs.push({ a: G[act[x]], b: G[act[y]], ...linkD(G[act[x]], G[act[y]]) });
    pairs.sort((p, q) => p.m - q.m);
    const isRoot = mg.g === H.root;
    const shown = isRoot ? [NG, A, B] : act.filter((x) => x !== mg.a && x !== mg.b).map((x) => G[x]).concat([NG]).filter((g) => !g.leaf);
    add(2, {
      title: isRoot ? `Merge ${i + 1}: the last two groups become one` : `Merge ${i + 1}: ${gl(A)} + ${gl(B)}`,
      map: { chips: false, showFree: false, groups: groupHalos(shown), dimAll: true, hiNodes: dsts },
      html: `<p class="lead">Distance between two <b>groups</b> = the delay of their <b>farthest</b> pair (complete linkage). Merge the closest pair of groups.</p>
        <table class="t"><tr><th>Group pair</th><th>Farthest pair</th><th class="num">Distance</th></tr>
        ${pairs.slice(0, 5).map((p, k) => `<tr class="${k === 0 ? 'pick' : ''}"><td>${gl(p.a)} + ${gl(p.b)}</td><td>${nm(p.pair[0])}–${nm(p.pair[1])}</td><td class="num">${p.m} ms</td></tr>`).join('')}</table>
        <p>Merge <b>${gl(A)}</b> and <b>${gl(B)}</b> at height <b>${mg.x} ms</b>${isRoot ? ': the whole set of destinations.' : (REG.some((r) => r.g === NG) ? `: this is the <b>${gl(NG)}</b> region.` : '.')}</p>
        ${i === 0 ? '<p class="muted">Why the farthest pair? Then a group\'s height is the worst delay between any two of its members. A low height means one shared branch can serve all of them in time. The closest pair would chain far destinations together.</p>' : ''}
        ${isRoot ? `<div class="box good"><h4>Result</h4><p>${REG.map((r) => `<b>${r.name}</b> = {${r.g.members.map(nm).join(', ')}}`).join(' and ')}. The tree may only split along these groups.</p></div>` : ''}`,
    });
  });
  const centreRow = (g) => { const c = g.centre; const far = g.members.reduce((m, d) => Math.max(m, M.d[c][d]), 0); return `<tr><td><b>${gl(g)}</b> {${g.members.map(nm).join(', ')}}</td><td><b>${full(c)}</b></td><td class="num">${far} ms</td></tr>`; };
  add(2, {
    title: 'Every group gets a centre',
    map: { chips: false, showFree: false, groups: groupHalos(kids), hiNodes: [rootG.centre].concat(kids.map((g) => g.centre)), dimAll: true,
      notes: [{ v: rootG.centre, text: 'centre of All', dx: 0, dy: 40, color: 'var(--accent)' }].concat(REG.map((r) => ({ v: r.g.centre, text: 'centre of ' + r.name, dx: 110, dy: 0, color: r.color }))) },
    html: `<p class="lead">The <b>centre</b> of a group is the node whose <b>farthest</b> member is closest. It is the natural place for the group's branch to split.</p>
      <table class="t"><tr><th>Group</th><th>Centre</th><th class="num">Farthest member</th></tr>${[rootG].concat(kids).map(centreRow).join('')}</table>`,
  });
  const brs = REG.map((r) => ({ r, p: E.pathOf(M, rootG.centre, r.g.centre) }));
  add(2, {
    title: 'The skeleton of the tree',
    map: { chips: false, showFree: false, groups: groupHalos(kids),
      routes: [{ nodes: trunk, color: 'var(--accent)', width: 8 }].concat(brs.map(({ r, p }) => ({ nodes: p, color: r.color, width: 6, dash: '10 6' }))),
      splits: [rootG.centre] },
    html: `<p class="lead">The skeleton connects the source to the centres along the quickest paths:</p>
      <ul><li><b>Trunk:</b> ${trunk.map(nm).join(' → ')} (${M.d[M.src][rootG.centre]} ms). Shared by all ${dsts.length} destinations.</li>
      ${brs.map(({ r, p }) => `<li><b>${r.name} branch:</b> ${p.map(nm).join(' → ')}, then out to ${r.g.members.map(nm).join(', ')}.</li>`).join('')}</ul>
      <div class="box math"><h4>Split depth k</h4><p>For every split we keep k = how many layers are already done when the stream is copied there. <b>Start: k = ${M.L} (all layers) everywhere.</b> Every VNF runs once on the trunk and is shared by all destinations: the cheapest possible start. Repair may later lower k for a group, so that a layer runs separately in each branch.</p></div>`,
  });

  /* ================= ACT 3: CANDIDATES ================= */
  const pa = run.passA.steps;
  const trunkNear = [...new Set(trunk.flatMap((v) => M.adj[v]))].filter((v) => !trunk.includes(v));
  add(3, {
    title: 'Where can a VNF run? Three kinds of candidates',
    map: { chips: true, routes: [{ nodes: trunk, color: 'var(--accent)', width: 8 }],
      cands: trunk.map((v) => ({ v, kind: 'path' })).concat(trunkNear.map((v) => ({ v, kind: 'near' }))) },
    html: `<p class="lead">For every VNF, SPR only looks at a short list of <b>candidate hosts</b>, never at the whole network:</p>
      <ol><li>${tagKind('path')} every node on the skeleton route. Trunk: ${trunk.map(nm).join(', ')}.</li>
        <li>${tagKind('near')} nodes <b>one hop</b> from that route: ${trunkNear.map(nm).join(', ')}. This lets the VNFs of a layer sit on neighbouring nodes so they can really run in parallel.</li>
        <li>${tagKind('detour')} every node where this VNF <b>already runs</b>, anywhere in the network, reached by leaving the route and coming back.</li></ol>
      <p>A <b>new</b> instance is a candidate only where there is enough free capacity: ${freeDcs.map((v) => `${nm(v)} (${M.nodes[v].cap})`).join(', ')}.</p>
      <p class="muted">Why only one hop? Two or more hops make the list grow fast and rarely help. It is a deliberate limit.</p>`,
  });
  // the largest detour Pass A paid for a running instance
  let ex = null;
  for (const s of pa) for (const p of s.why.picks) if (p.pre && p.xd > 0 && (!ex || p.xd > ex.p.xd)) ex = { s, p };
  if (!ex) ex = { s: pa[pa.length - 1], p: pa[pa.length - 1].why.picks[0] };
  const exW = ex.s.why, exF = ex.p.f, exRows = exW.tables[exF].rows;
  add(3, {
    title: 'Pricing a candidate: the detour',
    map: { chips: true, cands: exRows.map((r) => ({ v: r.v, kind: r.kind })), hiNodes: [exW.cur],
      routes: [{ nodes: E.pathOf(M, exW.cur, ex.p.v), color: 'var(--s3)', width: 6, dash: '4 4' }, { nodes: E.pathOf(M, ex.p.v, exW.tgt), color: 'var(--s3)', width: 6, dash: '4 4', off: 6 }] },
    html: `<p class="lead">Visiting a host that is off the route costs extra. The flow goes from where it is (<b>a</b>) to the host (<b>v</b>), then on to where it was heading (<b>b</b>):</p>
      <div class="box math"><div class="formula">extra delay = d(a, v) + d(v, b) − d(a, b)</div><div class="formula">extra bw = bw(a, v) + bw(v, b) − bw(a, b)</div></div>
      <p>Example: ${vn(exF)} (layer ${ex.s.l}), flow at a = ${nm(exW.cur)}, heading for b = ${nm(exW.tgt)}:</p>
      <table class="t"><tr><th>Host v</th><th>Kind</th><th class="num">Extra delay</th><th class="num">Extra bw</th><th class="num">Setup</th></tr>
      ${exRows.map((r) => `<tr><td>${vn(exF)}@${nm(r.v)} ${instTag(exF, r.v)}</td><td>${tagKind(r.kind)}</td><td class="num">${M.d[exW.cur][r.v]} + ${M.d[r.v][exW.tgt]} − ${M.d[exW.cur][exW.tgt]} = ${r.xd}</td><td class="num">${r.xb}</td><td class="num">${r.setup}</td></tr>`).join('')}</table>
      <p>A host <b>on</b> the route has extra delay 0 and extra bw 0: it is free to visit.</p>`,
  });

  /* ================= ACT 4: PLACE (Pass A) ================= */
  const rowsOf = (w, f, pick) => w.tables[f].rows.map((r) => `<tr class="${r.v === pick ? 'pick' : ''}"><td>${vn(f)}@${nm(r.v)} ${instTag(f, r.v)}</td><td>${tagKind(r.kind)}</td><td class="num">${r.xb}</td><td class="num">${r.setup}</td><td class="num">${fJ(wBw)}·${r.xb} + ${fJ(wSet)}·${r.setup} = <b>${fJ(r.cost)}</b></td></tr>`).join('');
  const tableHead = '<tr><th>Candidate</th><th>Kind</th><th class="num">Extra bw</th><th class="num">Setup</th><th class="num">Extra J</th></tr>';
  const routeSoFar = (k) => {
    const pts = [M.src];
    for (const s of pa.slice(0, k)) for (const x of s.why.order) pts.push(x.at);
    const seq = [];
    for (let i = 0; i + 1 < pts.length; i++) { const p = E.pathOf(M, pts[i], pts[i + 1]); if (p.length > 1) seq.push(p); }
    return seq.map((p, i) => ({ nodes: p, color: 'var(--s2)', width: 6, off: (i % 2) * 5 }));
  };
  const placedGhost = (k) => pa.slice(0, k).flatMap((s) => s.why.order.map((x) => ({ f: x.f, v: x.at })));
  add(4, {
    title: 'Pass A: cheapest first, ignore the deadline',
    map: { chips: true, routes: [{ nodes: trunk, color: 'var(--accent)', width: 8 }] },
    html: `<p class="lead">First SPR builds the <b>cheapest</b> tree it can, without looking at time. Layer by layer, everything on the trunk (k = ${M.L}):</p>
      <div class="box"><h4>Two steps per layer</h4><ol><li><b>(a) Host:</b> every VNF of the layer takes its candidate with the lowest <b>extra J</b> = ${fJ(wBw)} · extra bw + ${fJ(wSet)} · setup (setup = 0 if it already runs).<br><span class="muted">Ties: smaller extra delay, then nearer to where the flow is.</span></li>
      <li><b>(b) Order:</b> visit the chosen hosts in the order that makes the route cheapest (then quickest).</li></ol></div>
      <p>The layer's exit (where its last VNF ran) is where the next layer starts.</p>`,
  });
  pa.forEach((s, k) => {
    const w = s.why;
    const fs = M.layers[s.l - 1];
    const news = w.picks.filter((p) => !p.pre && !p.shared);
    add(4, {
      title: `Layer ${s.l}: ${fs.map(vn).join(', ')}`,
      map: { chips: true, routes: routeSoFar(k + 1), ghost: placedGhost(k + 1), hiNodes: [w.cur], cands: fs.flatMap((f) => w.tables[f].rows.map((r) => ({ v: r.v, kind: r.kind }))).filter((c, i, a) => a.findIndex((x) => x.v === c.v) === i) },
      html: `<p class="lead">The flow is at <b>${nm(w.cur)}</b>, heading for <b>${nm(w.tgt)}</b> (end of the trunk).</p>
        <p><b>(a) Cheapest host for each VNF</b></p>
        <table class="t">${tableHead}${fs.map((f) => rowsOf(w, f, w.picks.find((p) => p.f === f).v)).join('')}</table>
        ${news.length ? `<p>${news.map((p) => `<b>${vn(p.f)}</b>`).join(', ')} ${news.length > 1 ? 'run' : 'runs'} nowhere, so ${news.length > 1 ? 'they are' : 'it is'} created <b>new</b> at the cheapest node with free capacity.</p>` : ''}
        ${fs.length > 1 ? `<p><b>(b) Order:</b> ${w.order.map((x) => `${vn(x.f)}@${nm(x.at)}`).join(' → ')}: route ${nm(w.cur)} → … → ${nm(w.tgt)} costs bw ${w.routeBw}, ${w.routeDelay} ms of travel.</p>` : ''}
        ${fs.length > 1 && new Set(w.order.map((x) => x.at)).size > 1 && w.routeDelay > 6 ? `<p class="muted">Step (a) picks each host on its own, so the hosts of one layer can be far apart (${[...new Set(w.order.map((x) => nm(x.at)))].join(', ')}). Cheap, but slow: repair will deal with it.</p>` : ''}`,
    });
  });
  const lastHost = pa[pa.length - 1].why.order.slice(-1)[0].at;
  add(4, {
    title: `The stream splits where the last shared VNF ends: ${nm(lastHost)}`,
    map: { chips: true, res: passA.res, badges: false, splits: [lastHost], groups: groupHalos(kids) },
    html: `<p class="lead">All VNFs run on the shared part of the tree, so the stream is fully processed at <b>${full(lastHost)}</b>. Going back to ${nm(rootG.centre)} just to split there would waste time and bandwidth.</p>
      <div class="box math"><h4>Rule</h4><p>The tree splits <b>where the last shared VNF finishes</b>. If the shared part runs no VNF, it splits at the group's centre.</p></div>
      <p>From ${nm(lastHost)}: ${REG.map((r) => `${r.name} centre ${nm(r.g.centre)} is ${M.d[lastHost][r.g.centre]} ms away`).join(', ')}.</p>`,
  });
  const worstA = worstOf(passA.res);
  add(4, {
    title: `Result of Pass A: cheap, but ${lateList(passA.res).length === dsts.length ? 'everyone is' : lateList(passA.res).length ? 'some are' : 'no one is'} late`,
    map: { chips: true, res: passA.res, tmax: T },
    bars: passA.res, kpi: passA.res,
    html: `<p class="lead">Arrivals: ${arrStr(passA.res)}.</p>
      <p>J = <b>${fJ(passA.res.J)}</b>, with ${passA.res.BW} link crossings, ${passA.res.nNew} new instances and ${passA.res.nReuse} reused. This is the cheapest tree SPR finds.${lateList(passA.res).length ? ` But ${lateList(passA.res).length} of ${dsts.length} destinations are late.` : ''}</p>
      <p><b>Where the time goes</b> for ${nm(worstA)} (the latest):</p>${timeline(passA.res, worstA)}
      <p class="muted">Every layer runs serially, and the hosts are wherever they are cheapest, even if far apart.</p>`,
  });

  /* ================= ACT 5: REPAIR ================= */
  const L0 = passA.res.lateSum;
  add(5, {
    title: 'Pass B: repair, one move at a time',
    map: { chips: true, res: passA.res, tmax: T }, bars: passA.res, kpi: passA.res,
    html: `<p class="lead">While some destination is late, try every possible <b>repair move</b>, and apply the one that buys the most lateness per unit of extra cost.</p>
      <div class="box math"><div class="formula">lateness = Σ over destinations of max(0, arrival − T<sub>max</sub>)</div><div class="formula">score of a move = lateness removed ÷ extra J</div>
      <p class="calc">Now: ${dsts.map((d) => `${Math.max(0, passA.res.arr[d].t - T)}`).join(' + ')} = <b>${L0} ms</b></p></div>
      <table class="t"><tr><th>Move</th><th>What it does</th><th>Pays</th></tr>
        <tr><td><b>M1</b> parallelise</td><td>run the VNFs of one layer on copies at the same time (two branches)</td><td>t<sub>rep</sub> + t<sub>int</sub>, maybe extra bw</td></tr>
        <tr><td><b>M2</b> push below a split</td><td>lower k for a group: its last shared layer runs separately in each child branch</td><td>more instances or bw</td></tr>
        <tr><td><b>M3</b> replace a detour</td><td>swap a running instance reached by a detour for a new one on the route</td><td>setup γ</td></tr></table>
      <p class="muted">A move that removes lateness and does not cost more is taken first. Stop when every destination is on time (feasible), or when no move (or pair of moves) helps (infeasible).</p>`,
  });
  const moveList = (opts, bestText) => `<div class="moves">${opts.slice().sort((a, b) => (b.score === -Infinity ? -1e18 : b.score) - (a.score === -Infinity ? -1e18 : a.score)).map((o) => `<div class="move ${o.text === bestText ? 'best' : ''} ${o.score === -Infinity ? 'none' : ''}"><div class="mt">${o.text}</div><div class="ms">removes <b>${o.gain}</b> ms · ΔJ <b>${sgn(o.dJ)}</b><br>score <b>${o.score === -Infinity ? '–' : o.score >= 1e8 ? 'free' : Math.round(o.score)}</b></div></div>`).join('')}</div>`;
  let round = 0;
  run.trace.slice(1).forEach((tr) => {
    const mv = tr.move;
    const prev = tr.prev;
    if (tr.pair !== 'second') {
      round++;
      const best = tr.pair ? `Best pair: <b>${mv.kind}</b> then <b>${run.trace[run.trace.indexOf(tr) + 1].move.kind}</b>, removing ${tr.pairInfo.gain} ms for ΔJ ${sgn(tr.pairInfo.dJ)}: score <b>${Math.round(tr.pairInfo.score)}</b>.`
        : `Winner: removes <b>${mv.gain} ms</b> for ΔJ ${sgn(mv.dJ)}: ${mv.score >= 1e8 ? '<b>cheaper and faster</b>, taken first' : `score ${mv.gain} ÷ ${fJ(mv.dJ)} = <b>${Math.round(mv.score)}</b>`}.`;
      add(5, {
        title: `Round ${round}: ${tr.pair ? 'no single move helps' : 'which move helps most?'}`,
        map: { chips: true, res: prev, tmax: T }, bars: prev, kpi: prev,
        html: `<p class="lead">Every possible move is tried on the whole tree, with exact arrival times recomputed (lateness now ${prev.lateSum} ms):</p>
          ${moveList(tr.options, tr.pair ? '' : mv.text)}
          ${tr.pair ? '<div class="box math"><h4>Pair moves</h4><p>When no single move helps, SPR <b>looks one move ahead</b>: every move followed by every move, scored as a pair.</p></div>' : ''}
          <p>${best}</p>`,
      });
    }
    let body = '';
    if (mv.kind === 'M1') {
      const rec = tr.plan.seg[mv.g].find((r) => r.l === mv.l);
      const sorted = M.layers[mv.l - 1].slice().sort((a, b) => M.V[b].proc - M.V[a].proc || a - b);
      const lpt = []; const ld = [0, 0];
      for (const f of sorted) { const k = ld[0] <= ld[1] ? 0 : 1; lpt.push(`${vn(f)} (${M.V[f].proc} ms) → branch ${k + 1} (work so far ${ld[0]} vs ${ld[1]})`); ld[k] += M.V[f].proc; }
      const dd = G[mv.g].members[0];
      const pl = tr.res.arr[dd].log.find((x) => x.k === 'par' && x.merge === rec.merge && x.fs.length === rec.branches.flat().length);
      const sl = prev.arr[dd].log.filter((x) => x.k === 'vnf' && M.V[x.f].level === mv.l);
      const spl = prev.arr[dd].log.find((x) => x.k === 'par' && x.fs.every((f) => M.V[f].level === mv.l));
      const endSerial = sl.length ? Math.max(...sl.map((x) => x.t1)) : spl ? spl.t1 : null;
      let brLines = '';
      if (pl) {
        const t0 = pl.t0 + M.trep;
        brLines = rec.branches.map((br, bi) => {
          let t = t0, p = pl.r; const parts = [];
          for (const x of br) { const tr2 = M.d[p][x.at]; t += tr2 + M.V[x.f].proc; parts.push(`${tr2 ? `travel ${nm(p)}→${nm(x.at)} ${tr2} + ` : ''}${vn(x.f)} ${M.V[x.f].proc}`); p = x.at; }
          const back = M.d[p][rec.merge];
          return `branch ${bi + 1}: ${parts.join(' + ')}${back ? ` + travel to ${nm(rec.merge)} ${back}` : ''} → ${t + back}`;
        }).join('<br>');
        body = `<p class="lead"><b>Two-branch rule:</b> sort the layer's VNFs by processing time, longest first, and put each into the branch with less work so far. Inside a branch they stay serial.</p>
          <ul>${lpt.map((x) => `<li>${x}</li>`).join('')}</ul>
          <div class="box math"><h4>Exact times (${gl(G[mv.g])})</h4><p class="calc">copy at ${nm(pl.r)} (last node shared by the branch routes): ${pl.t0} → ${t0}<br>${brLines}<br>merge at ${nm(rec.merge)}: ${pl.t1 - M.tint} + t<sub>int</sub> = <b>${pl.t1}</b></p>
          ${endSerial !== null ? `<p>Before: layer ${mv.l} ended at <b>${endSerial}</b>. Now: <b>${pl.t1}</b>. Saves <b>${endSerial - pl.t1} ms</b> for everyone below.</p>` : ''}</div>`;
      }
      if (mv.dJ < 0) body += `<p>It is even <b>cheaper</b> (ΔJ ${sgn(mv.dJ)}): the zig-zag of the serial order is gone, so fewer link crossings.</p>`;
    } else if (mv.kind === 'M2') {
      const g = G[mv.g];
      const items = g.children.map((c) => {
        const w = mv.why[c];
        return `<li><b>${gl(G[c])}</b> (from ${nm(w.cur)}, heading for ${nm(w.tgt)}): ${w.picks.map((p) => `${vn(p.f)}@${nm(p.v)} ${instTag(p.f, p.v)}${p.xd > 0 ? ` <span class="tag detour">detour +${p.xd} ms</span>` : ''}`).join(', ')}</li>`;
      }).join('');
      body = `<p class="lead">Lower k for the split of <b>${gl(g)}</b>: layer ${mv.l} (${M.layers[mv.l - 1].map(vn).join(', ')}) is no longer shared. Each child branch gets its own, placed by the Pass A rule (cheapest):</p><ul>${items}</ul>
        <p>The shared part now ends earlier, so the stream splits at <b>${nm(E.segEnd(M, H, tr.plan, mv.g))}</b>.</p>`;
    } else if (mv.kind === 'M3') {
      body = `<p class="lead">In <b>${gl(G[mv.g])}</b>, ${vn(mv.f)}@${nm(mv.from)} (already running) is reached by a <b>+${mv.xdOld} ms</b> detour. Replace it with a <b>new</b> ${vn(mv.f)} at ${nm(mv.to)} (detour +${mv.xdNew} ms).</p>
        <p class="calc">setup ${M.V[mv.f].setup} → +${fJ(wSet * M.V[mv.f].setup)} in J, while the detour's link crossings disappear</p>
        <div class="box new"><h4>New beats old</h4><p>${gl(G[mv.g])} now uses a new ${vn(mv.f)}; ${Object.values(tr.res.inst).some((I) => I.f === mv.f && !I.isNew) ? `the running ${vn(mv.f)}@${nm(mv.from)} still serves the others` : 'the old instance is no longer used'}.</p></div>`;
    }
    add(5, {
      title: mv.kind === 'M1' ? `M1: parallelise layer ${mv.l}${mv.g !== H.root ? ' in ' + glId(mv.g) : ''}` : mv.kind === 'M2' ? `M2: push layer ${mv.l} below the split${mv.g !== H.root ? ' of ' + glId(mv.g) : ''}` : `M3: a new ${vn(mv.f)} at ${nm(mv.to)} for ${glId(mv.g)}`,
      map: { chips: true, res: tr.res, tmax: T, groups: mv.kind === 'M1' ? [] : groupHalos(kids) }, bars: tr.res, kpi: tr.res, prev,
      html: `${body}<p>Arrivals: ${arrStr(tr.res)}. Lateness ${prev.lateSum} → <b>${tr.res.lateSum} ms</b>. J ${fJ(prev.J)} → <b>${fJ(tr.res.J)}</b>.</p>
        ${tr.pair === 'second' ? `<div class="box good"><h4>Pair score</h4><p>Together: ${tr.pairInfo.gain} ms removed for ΔJ ${sgn(tr.pairInfo.dJ)}: score ${Math.round(tr.pairInfo.score)}.</p></div>` : ''}`,
    });
  });
  const instRows = Object.values(final.inst).sort((a, b) => M.V[a.f].level - M.V[b.f].level || a.f - b.f).map((I) => `<tr><td><b>${vn(I.f)}</b>@${full(I.v)}</td><td>${I.isNew ? '<span class="tag new">new</span>' : '<span class="tag pre">reused</span>'}</td><td class="num">${I.isNew ? M.V[I.f].setup : 0}</td></tr>`).join('');
  add(5, {
    title: run.status === 'feasible' ? 'Every destination on time: stop' : 'No move helps: infeasible',
    map: { chips: true, res: final, tmax: T, groups: groupHalos(kids) }, bars: final, kpi: final,
    html: `<p class="lead">${run.status === 'feasible' ? 'All arrivals ≤ ' + T + ' ms, so the loop stops.' : 'The loop stops without a feasible tree.'}</p>
      ${planRows(run.plan)}
      <table class="t"><tr><th>Instance</th><th></th><th class="num">Setup</th></tr>${instRows}</table>
      ${reusedAndNew.length ? `<p>${reusedAndNew.map((f) => `<b>${vn(f)}</b>: the running instance serves part of the tree, a new one serves the rest`).join('; ')}.</p>` : ''}
      <div class="box math"><h4>The price of being on time</h4><p class="calc">J = ${fJ(wBw)}·${final.BW} + ${fJ(wSet)}·${final.setup} = ${fJ(wBw * final.BW)} + ${fJ(wSet * final.setup)} = <b>${fJ(final.J)}</b><br>
      cheapest (late) tree: ${fJ(passA.res.J)} → extra <b>${fJ(final.J - passA.res.J)}</b></p></div>
      <p class="muted">${run.trace.length - 1} moves, computed in ${f2(run.ms)} ms in the browser.</p>`,
  });

  /* ================= ACT 6: PACKETS ================= */
  const evList = (res) => res.events.slice().sort((a, b) => a.t0 - b.t0 || a.v - b.v).map((e) => `<tr><td class="num">${e.t0}–${e.t1}</td><td>${nm(e.v)}</td><td>${e.k === 'vnf' ? vn(e.f) + (M.pre.has(e.f + ':' + e.v) ? '' : ' <span class="tag new">new</span>') : e.k === 'rep' ? 'replicate (parallel block starts)' : e.k === 'int' ? 'merge the parallel copies' : 'multicast copy'}</td></tr>`).join('');
  add(6, {
    title: 'Watch the final tree',
    map: { chips: true, res: final, tmax: T, treeOpacity: 0.35 }, bars: final, kpi: final, autoplay: true, legend: 'flow',
    html: `<p class="lead">Each dot is the stream; its colour shows how much of the chain it has passed.</p>
      <table class="t"><tr><th class="num">ms</th><th>Where</th><th>What</th></tr>${evList(final)}</table>
      <p class="muted">Press ▶ Play packets (or P) to replay.</p>`,
  });
  add(6, {
    title: 'Compare: the cheapest tree (Pass A)',
    map: { chips: true, res: passA.res, tmax: T, treeOpacity: 0.35 }, bars: passA.res, kpi: passA.res, autoplay: true, legend: 'flow',
    html: `<p class="lead">Same network, the cheapest tree: everything shared in one serial line, hosts wherever they are cheapest.</p>
      <table class="t"><tr><th class="num">ms</th><th>Where</th><th>What</th></tr>${evList(passA.res)}</table>`,
  });

  /* ================= ACT 7: COMPARE ================= */
  const tHosts = tsa.stage1.hosts;
  const tChain = tsa.chain;
  const tWorst = worstOf(tsa.res);
  add(7, {
    title: 'The traditional way: a serial service function tree',
    map: { chips: true, res: tsa.res, badges: false, showBw: true },
    html: `<p class="lead">Ren et al. (IEEE JSAC 2019) build a <b>minimum-cost</b> service function tree. The chain is <b>serial</b> in a fixed order, and <b>delay is not considered</b>.</p>
      <div class="box"><h4>Stage 1</h4><ol><li>For every possible node of the last VNF, find the cheapest way to run the whole chain in order from the source (a shortest path in a layered "overlay" graph: one column per VNF, setup cost on the nodes, path cost on the edges).</li>
      <li>Connect that node to all destinations with a minimum-cost <b>Steiner tree</b>.</li><li>Keep the cheapest total.</li></ol></div>
      <table class="t"><tr><th>Last VNF (${vn(tChain[tChain.length - 1])}) at</th><th class="num">Chain + tree cost</th></tr>${tsa.stage1.tried.slice().sort((a, b) => a.cost - b.cost).slice(0, 5).map((x) => `<tr class="${x.vt === tHosts[tHosts.length - 1] ? 'pick' : ''}"><td>${full(x.vt)}</td><td class="num">${fJ(x.cost)}</td></tr>`).join('')}</table>
      <p>Chain: ${tChain.map((f, i) => `${vn(f)}@${nm(tHosts[i])}`).join(' → ')}.</p>
      <p>Slowest destination ${nm(tWorst)}: ${tsa.res.arr[tWorst].log.filter((x) => x.k === 'go').map((x) => x.path.map(nm).join('→')).join(', ')}.${slow ? ` The tree uses the cheap ${slow.delay} ms link ${nm(slow.a)}–${nm(slow.b)} where that is cheapest.` : ''}</p>`,
  });
  add(7, {
    title: 'Traditional result: cheapest, but late',
    map: { chips: true, res: tsa.res, tmax: T }, bars: tsa.res, kpi: tsa.res,
    html: `<p class="lead"><b>Stage 2</b> adds new last-VNF instances for branches that share no link with the chain, if that is cheaper.</p>
      ${tsa.stage2Log.length ? `<table class="t"><tr><th>Branch</th><th class="num">Now</th><th>Best new site</th><th class="num">Cost</th><th></th></tr>${tsa.stage2Log.map((x) => `<tr><td>{${x.group.map(nm).join(', ')}} (${vn(x.f)})</td><td class="num">${fJ(x.curCost)}</td><td>${x.best >= 0 ? nm(x.best) : '–'}</td><td class="num">${fJ(x.bestCost)}</td><td>${x.bestCost < x.curCost ? '<span class="tag ok">added</span>' : '<span class="tag bad">rejected</span>'}</td></tr>`).join('')}</table>` : '<p>No branch qualifies.</p>'}
      <p>Arrivals: ${arrStr(tsa.res)}. J = <b>${fJ(tsa.res.J)}</b>.</p>
      <div class="box warn"><h4>Why it misses the deadline</h4><ul><li>No parallelism: every layer runs serially.</li><li>A fixed serial order can force zig-zags between datacenters.</li><li>Routes and new instances are chosen by cost only, never by time.</li></ul></div>`,
  });
  add(7, {
    title: 'Are both ideas needed? Switch them off',
    interactive: 'whatif',
    map: { chips: true, res: final, tmax: T }, bars: final, kpi: final,
    html: `<p class="lead">Run SPR again with one idea switched off, at the same deadline (${T} ms):</p>
      <div class="toggles"><button class="btn small on" data-opt="par">Parallel layers (M1): on</button><button class="btn small on" data-opt="push">Push below splits (M2, M3): on</button></div>
      <table class="t" id="whatifTable"></table>
      <p class="muted">The table runs all four combinations. The buttons change which one is drawn on the map.</p>`,
    variants: { 'par,push': run, push: runNoPar, par: runNoPush, '': E.runSPR(S, { m1: false, m2: false, m3: false }) },
  });
  add(7, {
    title: 'Deadline sweep',
    interactive: 'sweep',
    map: { chips: true, res: final, tmax: T }, bars: final, kpi: final,
    html: `<p class="lead">How tight can the deadline be? Move the slider: every method is rerun at that deadline.</p>
      <div class="slider-row"><span>T<sub>max</sub></span><input type="range" id="tSlider" min="30" max="75" value="${T}"><span class="val" id="tVal">${T} ms</span></div>
      <svg class="chart" id="sweepChart" viewBox="0 0 520 230"></svg>
      <table class="t" id="sweepTable"></table>`,
  });
  add(7, {
    title: 'What SPR adds to the traditional tree',
    map: { chips: true, res: final, tmax: T }, bars: final, kpi: final,
    html: `<table class="t"><tr><th></th><th>Traditional SFT (Ren 2019)</th><th>SPR</th></tr>
      <tr><td>Chain</td><td>serial, fixed order</td><td><b>layers; parallel where it pays</b> (M1)</td></tr>
      <tr><td>Grouping</td><td>Steiner tree from the last VNF</td><td><b>from the destinations:</b> complete-linkage groups, splits at centres</td></tr>
      <tr><td>Deadline</td><td>not considered</td><td><b>hard constraint</b>, repaired move by move</td></tr>
      <tr><td>Existing VNFs</td><td>reused</td><td>reused; a <b>new</b> one only where it beats the detour (M3)</td></tr>
      <tr><td>Per-region VNFs</td><td>last VNFs only, cost-driven</td><td>any layer can be pushed below a split (M2)</td></tr>
      <tr><td>This example (${T} ms)</td><td>J ${fJ(tsa.res.J)}, slowest ${tsa.res.worst} ms ${tsa.res.feasible ? '<span class="tag ok">on time</span>' : '<span class="tag bad">late</span>'}</td><td>J ${fJ(final.J)}, slowest ${final.worst} ms ${run.status === 'feasible' ? '<span class="tag ok">on time</span>' : '<span class="tag bad">late</span>'}</td></tr></table>
      <div class="box"><h4>In one sentence</h4><p>The cheapest tree is not on time. Parallel alone is not enough, and splitting alone is not enough. SPR finds the combination with a few scored repair moves, in milliseconds.</p></div>
      <p class="muted">Limits to keep in mind: repair is greedy (one move, or a pair, at a time); splits only at group centres or where the shared VNFs end; candidates only one hop from the route.</p>`,
  });

  return { steps, M, H, run, tsa, T };
}

root.STORY_BUILD = { buildStory, ACTS };
})(window);
