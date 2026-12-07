# SPR walkthrough (Skeleton · Place · Repair)

Open `index.html` in a browser (no server, no install).

Story-style walkthrough of SPR on one example (v2): a live stream from a studio to 8 destinations
(dest1–dest8, two regions), chain FW → {IDS, MON, WM} → {TC, ENC}, WM and ENC running nowhere, deadline 42 ms.
7 acts, 39 mini-steps:

1. Problem: network, chain in layers, running VNFs, deadline, cost J
2. Skeleton: city distances, 5 merges (complete linkage), centres, trunk and branches
3. Candidates: route / one hop / detour, detour pricing
4. Place (Pass A): per layer (a) cheapest host, (b) visiting order; split where the last shared VNF ends
5. Repair (Pass B): lateness and score, M1 parallel (two-branch rule), pair move M2 → M3
6. Packets: animation of the final tree and of the cheapest tree
7. Compare: traditional serial SFT (Ren et al., JSAC 2019, TSA), what-if toggles, deadline sweep, summary

Keys: → / Space / PageDown next, ← / PageUp back, P play packets, 1–7 jump to an act. `#N` in the URL opens step N.

## Files
- `data/network.js`: the example (edit here; every number on screen is recomputed)
- `js/engine.js`: shared evaluator (one delay/cost model for all methods), hierarchy, SPR, TSA
- `js/story.js`: acts and mini-steps (text is built from engine results)
- `js/render.js`: map, bars, KPIs, packet animation · `js/app.js`: navigation and interactive steps
- `tools/`: Node scripts. `node tools/test.js` (engine checks on the story, preset A and 300 random networks),
  `node tools/dump.js` (all numbers of the story), `node tools/design.js` / `tools/search.js` (how the example was chosen)

## Algorithm rules fixed while implementing (agreed 2026-12-06)
- Pass A per layer: (a) each VNF takes its cheapest candidate (extra J = wBw·extra bw + wSet·setup; ties: smaller extra delay, nearer, smaller id), (b) hosts visited in the cheapest route order.
- The tree splits where the last shared VNF finishes (or at the group centre if the shared part runs no VNF).
- Pair moves: if no single move removes lateness, try every move followed by every move; score the pair as a whole.
- Ties in score: lower J, then lower worst arrival, then the smaller change (M1, M3, M2).
- t_cp is charged once per fan-out node; bandwidth = sum of all transfers (no link merging).

## Numbers (computed, story v2, T_max 42)
Pass A J 0.451 (all late) → M1 0.435 → M2 0.474 → M3 0.548, all on time (slowest 42), 4 new instances
(WM@HYD, ENC@BPL, ENC@BLR, TC@BLR) and TC@BPL reused for the North.
Tightest deadline: SPR 42, no parallel 47, no pushing 59, traditional SFT 70 (at 42: J 0.373, South 65–70 ms).
- Rule added 2026-12-06: M3 may also replace a detoured host inside a parallel block.
- The first story (v1, 6 cities) is a preset in custom.html ("Old story").

## Custom network (`custom.html`)
Link "Custom network →" in the story header. Setup: start from a preset (`data/presets.js`) or an empty network,
then edit nodes (name, role source/destination/node, free capacity), links (delay, bandwidth cost),
VNFs (layer, processing time, capacity need, setup cost), which VNFs already run where, and the parameters
(T_max, t_rep, t_int, t_cp, ω, θ). Drag nodes on the small map. Your network is kept in this browser
and can be exported/imported as JSON. "Run SPR" gives a short walkthrough: network, groups, Pass A per layer
(candidate table), every repair move with its score, final tree with packets, traditional SFT, and a comparison
table with the tightest deadline of each method. The story page (`index.html`) is not changed by any of this.
