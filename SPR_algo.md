# SPR algorithm: design handover (Ankit + Claude)

Location: `/home/ankit/Downloads/RP/CODE/SPR_algo.md`
Written: Sat 2026-12-05, 23:30 IST (end of session 10). Zoom presentation: Mon 2026-12-07.
Read together with `CODE/HANDOVER.md` (the one main handover).
**Cleaned 2026-12-07:** sections 0, 6, 9, 10, 11 and 12 (goals, hand-built example, walkthrough/PPT plans, timeline, teaching plan) were removed because they are done or stale. Section numbers were kept so references still work. The HSPT prototype code and its design note (note 05) were deleted by Ankit on 2026-12-07; they survive only in the cleanup backup tar next to the CODE folder.

**Name:** SPR = **S**keleton, **P**lace, **R**epair. Decided 2026-12-05: **SPR is the method we present.** HSPT was meant to be the exact checker; its code is gone (see section 8).

**Status (updated 2026-12-06): SPR is IMPLEMENTED in CODE/SPR (see section 14). Sections 0 to 13 are the original design; where section 14 differs, section 14 wins.** Accuracy against the exact method is still NOT measured on many instances (only single examples). Numbers marked "hand-built" were worked out by hand in chat and not run through any engine.

---

## 1. How Ankit wants this taught (rules for Claude, unchanged)

- Explain every basic thing: every symbol, every formula, why it exists, how a number is computed. Never assume a term is known.
- Always a worked example with real numbers, and then the general version (any number of VNFs, layers, destinations).
- Native inline visuals (widgets, drawn tables), not images or code blocks. A visual never replaces the written explanation.
- Short parts, one at a time, stop and wait for "start part N".
- He is open to changing the algorithm. If a step is wrong or a simpler or better rule exists, say so immediately.
- He pushes back when an answer is shallow or specific only to the example, or does not say where a number comes from.
- Do not commit or push with git. Ankit does git.

---

## 2. Why we moved from HSPT to SPR

HSPT (deleted 2026-12-07) is exact for its inputs but has too many ideas to explain in 30 minutes: hierarchy, all series-parallel shapes, layer options with Pareto pruning, delay buckets, 4-coordinate tables, SPLIT and CONTINUE, read-out, merge and repair. Ankit's judgment after Part 2: too complex to explain, and it exposes many weak spots.

His own idea (kept): reuse the destination hierarchy, treat **every node on the path as a candidate** host, add **nearby nodes** so parallel branches can host VNFs, and connect existing instances that are off the path by a short detour.

My completion (kept): the **h = 1** rule (candidates are path nodes plus nodes one hop away), a **detour rule** for existing instances, a **cheapest-first placement**, and a **repair loop** that fixes lateness with a small set of moves.

### Comparison made tonight (judgment, unmeasured)

| | HSPT | SPR |
|---|---|---|
| Explain in a meeting | Hard (tables, buckets, Pareto, recurrence) | Easy (4 steps and one loop) |
| Speed | Fine at our sizes (preset C: 61 ms), grows with groups x layers x exits x slots | Milliseconds (a few dozen recomputations of arrival times) |
| Accuracy | Best plan for the fixed grouping, candidates and time slots | Same on easy or loose deadlines; may pay more or miss a feasible plan near the tightest deadline. My guess: usually within a few percent. **Not measured.** |
| Real-world fit | Offline planner or benchmark; needs fine time slots; shared new instances across branches not seen | Online, exact times, repairable when the network changes; shared instances and capacity are just checks |

**Position for the meeting:** SPR is the method. HSPT is the exact checker that tells the professor how good the heuristic is ("how good is your heuristic?" gets a number, not a claim). Do not put an SPR accuracy figure on a slide until it has been measured (section 8).

---

## 3. The problem (same as HSPT, restated so this file stands alone)

- One multicast request: source s, destinations D, every destination gets the flow after the full service chain.
- The chain is split into **layers L1 … LL**. VNFs in the same layer are independent (any order, or parallel on copies). Layer ℓ needs all of layer ℓ−1 first.
- One common deadline **T_max**. Delay is a hard constraint, never part of the cost.
- **Pre-installed instances** cost 0 setup. A **new** instance costs setup γ and needs free capacity cap(v) at its node.
- Cost: **J = ω · BW / BW0 + θ · (sum of setup of NEW instances) / S0**, ω = θ = 0.5. BW = sum of link crossings (bandwidth cost) of all transfers. Reused instances add 0 setup.
- Worked example (preset A, 11 nodes, T_max 40): BW0 = 20, S0 = 45, so one link crossing costs 0.025 and one setup unit 0.0111. **HSPT result: J = 0.364** (BW 11, one new NAT at Z), arrivals 37/38/39/38/39, smallest feasible deadline 38 (serial-only: 43).
- Delay rules (the evaluator, reused from the engine): serial blocks add delays; a parallel block takes t_rep + max over branches + t_int; moving a flow costs the shortest-path delay d(a,b), and bandwidth bw(a,b) (ties broken by smaller bw). The copy-time rule t_cp at splits is the same open point as in HANDOVER (deviation 1): SPR will use whatever rule the engine uses, so both methods are compared on equal terms.

---

## 4. SPR in one paragraph

Build the cheap **skeleton** of the multicast tree first (trunk and branches along shortest paths, splits only at the group centres). Find **candidate hosts** along it. **Place** every VNF at its cheapest candidate, ignoring the deadline. Then check every destination's arrival time. While some destination is late, apply the **repair move** that removes the most lateness per extra cost. Stop when all are on time (done) or no move helps (infeasible).

---

## 5. The algorithm step by step

### Step 0: Destination hierarchy (the same grouping HSPT used)

- Complete-linkage agglomerative clustering on shortest-path delay between destinations. Binary merges, 2n−1 groups, each group has a **centre** (the node that minimises the largest delay to the group's members).
- Preset A: heights 5, 9, 11, 18; group centres G1 → D, G2 → Z, root → C.
- This is the only heuristic grouping. Reason to keep it: destinations that are close in delay should share a path as long as possible.

### Step 1: Skeleton

- **Trunk:** shortest path from s to the root centre.
- **Branches:** from each group centre to its two child centres (and from a leaf group centre to its destination). Splits happen **only at centres**.
- Each group g has a **split depth k_g** = how many layers are executed before the split that creates g. **Initially k_g = L** for all groups: the whole chain runs on the trunk, so every VNF is placed once and shared by all destinations (cheapest bandwidth and setup).
- The skeleton has no delay problem of its own beyond the path delays; processing time comes in after placement.

### Step 2: Candidate hosts for every VNF f

For each VNF f, the candidates are:
1. **Path nodes:** every node on the skeleton path where f may run (the trunk, or the branch if k_g says f runs below a split).
2. **h = 1 nodes:** nodes one hop away from a path node. Reason: lets the VNFs of one layer sit on neighbouring nodes so they can truly run in parallel (a full parallel block of m VNFs needs up to m hosts close together). h = 1 is a deliberate limit; larger h grows the candidate list fast for little gain.
3. **Existing instances of f** anywhere in the network, reached by a **detour**: leave the path at p_i, go to v, rejoin at p_j (p_i before p_j in path order). Use the cheapest valid pair (p_i, p_j). **Extra delay** = d(p_i, v) + d(v, p_j) − d(p_i, p_j). **Extra bandwidth** = bw(p_i, v) + bw(v, p_j) − bw(p_i, p_j).
- Capacity: a new instance is a candidate only if cap(v) ≥ dem_f, counting instances already placed in this run.
- A detour is a stream (one extra node on the way), not a branch. A far existing instance can still be the right choice when building new is too costly to stay within cost or time.

### Step 3: Pass A, cheapest placement (ignores the deadline)

- Walk the layers in order; inside a layer, walk the VNFs **serially in path order**. A VNF's host must not be before the previous VNF's host along the path.
- For each VNF choose the candidate with the lowest extra J: reuse of an existing instance (setup 0, maybe a detour bandwidth) versus a new instance (setup γ/S0 weight, no detour).
- Result: a valid serial chain that is the cheapest we can find, with exact arrival times at all destinations. It may be late.

### Step 4: Pass B, repair loop

Repeat while some destination is late:
1. List the possible **moves** (below). For each, recompute all arrival times and the cost.
2. Score = **lateness removed ÷ extra J** (extra J > 0; a move with extra J ≤ 0 and positive gain is taken first).
3. Apply the best-scoring move. Stop if all are on time (feasible), or no move removes any lateness (infeasible).

Moves:
- **M1, parallelise a layer.** Run the layer's VNFs on copies of the packet. Cost: extra copy time t_rep, t_int and extra bandwidth for the branches. **Two-branch rule for large layers:** sort the VNFs of the layer by processing time, and put each in the currently shorter of two branches; inside a branch they stay serial. (This keeps the shape count at 1 instead of 19, 195, …; it is a load-balancing rule, not an exact search.)
- **M2, push a layer below a split.** Decrease k_g for a group: that layer is executed per branch, near the destinations. Costs more instances and bandwidth, but can cut a detour or let a layer run on a closer host.
- **M3, replace a detour by a new instance on the path.** Removes the detour delay, costs setup.
- **M4 (optional), slide a new instance along the path** to a candidate that shortens a route. Only if time allows.

The first version should implement M1, M2, M3. M4 is an extension.

### Output

A multicast service tree: where each instance runs (existing or new), which layers are parallel, where flows split, routes, arrival time per destination, J. It is checked by the **same verifier** the HSPT tests use (arrival ≤ T_max, capacity, dependency order).

---

## 7. Known gaps and risks (be honest about these in the talk)

1. **Greedy can get stuck:** two moves that only help together are never found by one-move-at-a-time. Mitigation: try pairs of moves when stuck.
2. **Splits only at group centres:** a better split node may exist. HSPT also limits splits to layer exit nodes, but over more candidates.
3. **No optimality statement:** unlike HSPT (exact for the given grouping, candidates and buckets). Claim only a measured gap.
4. **Capacity** must be checked at every placement and every move, including new instances shared by several branches (HSPT does not see that case; SPR can, because it evaluates the whole tree).
5. **Tie handling:** equal scores and equal costs need a fixed rule (smaller node id) so runs are reproducible.
6. **h = 1** might exclude a good parallel host two hops away. Test h = 2 as an ablation.
7. **Two-branch rule** is a heuristic for big layers; for layers of 2 or 3 VNFs it should be compared with the exact 3-VNF shapes (19 shapes).
   Shape counts for a layer of n independent VNFs (from the HSPT study notes, kept here):

   | n | 1 | 2 | 3 | 4 | 5 | 6 |
   |---|---|---|---|---|---|---|
   | All series-parallel shapes | 1 | 3 | 19 | 195 | 2,791 | 51,303 |
   | Stage lists (old LOA model) | 1 | 3 | 13 | 75 | 541 | 4,683 |
   | Serial only | 1 | 2 | 6 | 24 | 120 | 720 |

   For n = 3 the 19 shapes are 6 serial orders, 6 "pair in parallel with a single before or after", 6 "single beside a serial pair" (for example IDS ∥ (MON → WM)), and 1 fully parallel. The stage-list model cannot express "single beside a serial pair". Paper 2 never states the number 13 (see `notes/02`).
8. **Deadline tightness:** near the smallest feasible T_max SPR may report infeasible when HSPT finds a plan. This is the most likely place for a visible gap, and the professor may ask for it.
9. The unresolved HSPT deviations (t_cp rule, link merging, rare cases worse than serial-only) apply to the evaluator both methods use.

---

## 8. Implementation and measurement plan

Status: SPR is implemented in `CODE/SPR` (section 14). The measurement is still open.

**Problem (2026-12-07):** the plan was to measure SPR against HSPT as the exact checker. The HSPT prototype and its design note were deleted, so there is no exact method to run. Options: (a) an ILP on small cases (PalmettoNet or small random networks), (b) a brute-force checker on tiny instances (|D| ≤ 2), which the old HSPT tests used. (Rebuilding HSPT would need the design note from the cleanup backup tar.) Decide before any accuracy number is claimed.

Steps:
1. Pick the exact reference (a, b or c above).
2. Verify every SPR result with an independent checker (arrival, capacity, dependency order, J recomputed independently). `node SPR/tools/test.js` does this on the story, preset A and 300 random networks.
3. Run SPR and the reference on presets and on many small random instances. Record: feasible count versus the reference, J gap on commonly feasible cases, new instances, smallest feasible T_max, runtime per instance.
4. Only then write a claim ("SPR matches the reference in X of Y cases, average gap Z%, N times faster").
5. Ablations if time allows: h = 0 / 1 / 2, with and without M1, M2, M3, pair moves.

If the numbers are bad, the honest framing is still available: "SPR is the fast practical heuristic; the exact method shows what is lost."

---

## 13. Decisions and open choices

Decided:
- Present **SPR**.
- Candidate rule h = 1. Initial split depth k_g = L.
- Pair moves are in (section 14.2 rule 4). SPR lives in its own folder `CODE/SPR`.
- Paper 3's SFT (TSA) is implemented as the traditional baseline (section 14.3).
- No slides for the Monday talk: live prototype plus `SPR_script.md`.

Open:
1. M4 (slide a new instance along the path): in or out.
2. t_cp rule and link merging (both methods use the same evaluator, still undecided).
3. The exact reference for measuring SPR (section 8).
4. Fix for the metro-preset gap (look-ahead, better merge choice, pair moves) and an h = 2 ablation.

---

## 14. Implementation (session 11, 2026-12-06)

### 14.1 Files (CODE/SPR, open index.html, no install)
- `index.html` story walkthrough: 7 acts (Problem, Skeleton, Candidates, Place, Repair, Packets, Compare), mini-steps, packet animation, what-if toggles (parallel / pushing on-off), deadline sweep. Keys: arrows, P = play packets, 1–7 = act. HSPT is never mentioned.
- `custom.html` enter your own network: nodes (role, free capacity), links (delay, bw), VNFs (layer, processing, capacity need, setup), already-running grid, parameters, presets, JSON import/export; short walkthrough with minimal text and a comparison table (tightest deadline per method).
- `data/network.js` story example, `data/presets.js` presets for custom.html, `js/engine.js` (shared evaluator, hierarchy, SPR, TSA), `js/story.js`, `js/render.js`, `js/app.js`, `js/custom.js`, `tools/` (Node: `test.js` checks, `dump.js` numbers, `design*.js`/`search.js` how examples were chosen).

### 14.2 Rules fixed while implementing (Ankit agreed)
1. Pass A per layer: (a) each VNF takes its cheapest candidate (extra J = wBw·extra bw + wSet·setup; ties smaller extra delay, nearer, smaller id); (b) visit the chosen hosts in the cheapest route order (ties quicker). Known side effect: (a) ignores where the other VNFs of the layer went, so Pass A can zig-zag (story v2: TC@BPL then new ENC@BLR). Accepted.
2. The tree splits where the last shared VNF finishes; if the shared part runs no VNF it splits at the group centre (fixes "trunk ends at C but the VNF is at D").
3. Detour cost of a candidate v from a towards b: d(a,v)+d(v,b)−d(a,b) (delay), same with bw. Candidate kinds: on the route, one hop away (h = 1), existing instance anywhere (detour).
4. Repair score = lateness removed ÷ extra J (lateness = Σ max(0, arrival − T_max)); a move that removes lateness at no extra J is taken first. Pair moves: if no single move removes lateness, try every move followed by every move and score the pair as a whole.
5. Ties: lower J, then lower worst arrival, then the smaller change (M1, then M3, then M2).
6. M1 two-branch rule (longest processing first into the less loaded branch, serial inside a branch); replication at the last node shared by the branch routes; merge node chosen among the block's hosts (each is a separate move).
7. M2 places the pushed layer in each child with the Pass A rule. M3 replaces a running instance reached by a detour with a new one with a smaller detour; since 2026-12-06 also inside parallel blocks.
8. t_cp once per fan-out node; bandwidth = sum of all transfers (no link merging), same evaluator for SPR and TSA.

### 14.3 Traditional baseline = TSA (Ren et al., IEEE JSAC 2019, "paper 3")
Stage 1: for every node of the last VNF, cheapest serial chain in the fixed listed order (layered overlay shortest path, setup on nodes, path cost on edges) + KMB Steiner tree from that node to all destinations (cost metric), capacity fix; keep cheapest. Stage 2: branches of the Steiner tree that share no chain link get their own last-VNF instance if c(conn,E)+c(E,prev host)+γ < c(conn,current), repeated backwards. Uses our J units (link cost = wBw·bw, setup = wSet·γ). Arrival times from the same evaluator.

### 14.4 Story example
- v1 (built first, now a preset "Story: Hyderabad → 6 cities" in custom.html): 11 nodes, 6 cities, chain FW → {IDS, MON, WM} → TC, T 40. SPR: A → M1 → (pair) M2 → M3, J 0.408, one new TC@BLR. Tightest: SPR 38, no parallel 43, no pushing 46, TSA 70.
- **v2 (agreed 2026-12-06, replaces v1 in index.html):** Studio, HYD (FW, MON, free 5), NAG (IDS), BPL (TC, free 10), JBP, BLR (free 20), CHN; dest1–dest4 North (via BPL/JBP), dest5–dest8 South (via BLR/CHN); links Studio-HYD 1, HYD-NAG 3, NAG-BPL 3, BPL-JBP 3, BPL-dest1 5, BPL-dest2 4, JBP-dest3 3, JBP-dest4 4, HYD-BLR 4, BLR-CHN 3, BLR-dest5 4, BLR-dest6 4, CHN-dest7 3, CHN-dest8 3, NAG-JBP 9, BPL-CHN 20 (cheap but slow), all bw 1. Chain FW → {IDS 12, MON 4, WM 3} → {TC 4, ENC 2}; WM and ENC run nowhere. T_max 42.
  Engine result: Pass A J 0.451, all late (67/66/69/70 | 55/55/58/58); M1 IDS ∥ (MON → WM) merge NAG, J 0.435 (cheaper); M2 push {TC, ENC} into regions (North TC@BPL old + new ENC@BPL; South TC@BPL by +6 ms detour + ENC@BLR), J 0.474; M3 new TC@BLR, J 0.548, arrivals 36/35/38/39 | 39/39/42/42, 4 new (WM@HYD, ENC@BPL, ENC@BLR, TC@BLR). Tightest: SPR 42, no parallel 47, no pushing 59, TSA 70 (TSA at 42: J 0.373, South 65–70 ms).

### 14.5 Findings to be honest about
- Metro preset (20 nodes, 8 destinations): at T 40 SPR is infeasible (tightest 44) while the exact method finds a plan at 40; SPR with M1 off reaches 43, so the greedy repair is not monotonic. Use as the "limits" example; pair/look-ahead or better merge choice are candidate fixes.
- No large-scale accuracy measurement yet (section 8 plan still open).
