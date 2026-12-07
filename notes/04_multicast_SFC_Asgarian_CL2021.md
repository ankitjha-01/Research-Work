# Paper 4 (Multicast SFC / MPSUM-R / 2-stage LP heuristic, IEEE CL 2021): note, linked to our multicast goal

Asgarian, Mirjalily, Luo. "Embedding Multicast Service Function Chains in NFV-Enabled Networks", IEEE Communications Letters, vol. 25, no. 4, Apr 2021.
Date: 2026-11-18. Written from the extracted PDF text; plots not inspected (numbers below are from the text).

Reading key: **-> Goal** = link to our goal (fewest instances, parallel where it pays, every destination in time). **Think:** = stop and consider.

## 1. The pitch

A short letter. Multicast SFC embedding as a **mixed binary linear program** whose objective is literally **total link traffic + number of VNF instances**, with node AND link capacities. Two ways to solve it fast: **MPSUM-R** (penalty + successive upper-bound minimisation + rounding, an LP-relaxation method) and a cheaper **two-stage LP heuristic** (place VNFs one function at a time, then route). Heuristic: ~3% above optimum, 99.8% faster than branch and bound.

**-> Goal:** of the four papers, this one has an objective closest to our goal 1: it **counts instances directly**. It is also where Paper 3 (TSA) shows up as a baseline, so 3 and 4 form a small lineage.

## 2. The motivating example (Palmetto, Fig. 1): the trade-off in one picture

Source 36, destinations 15 and 25, SFC vnf1 -> vnf2, no node can host both.
- Option 1: paths 36-35-34-15 and 36-35-26-25, vnf1@35, vnf2@34 **and** @26 -> **3 instances, 5 links**.
- Option 2: 36-35-34-15 and continue 15-16-24-25, vnf2@34 reused for both -> **2 instances, 6 links**.

Their objective = traffic (5 or 6 links x lambda) + instances. With their simulation value lambda = 0.1: option 1 = 0.5 + 3 = 3.5, option 2 = 0.6 + 2 = **2.6**. So with this objective, **one instance is worth 10 link-hops**: the unweighted sum is secretly a very strong weight on instance count.

**-> Goal:** this is formulation A in miniature, and a warning: "sum of time + cost + bandwidth" without explicit weights still has weights, set by units. If we pick A, we choose and justify the weights (and show a sensitivity sweep).
**-> Goal (TTL):** option 2 sends 25's flow via 15-16-24: longer path. Under formulation B, a tight TTL for 25 would reject option 2 and force the 3-instance tree. So in B, the TTL is exactly what decides "reuse or replicate".

## 3. Model

- Directed G = (V, E, V_F), V_F = NFV-capable nodes; node compute mu_i, link capacity C_ij. Processing one unit of rate of f costs omega_f compute.
- Session T = {s, D, lambda, F}, F = (f1 -> ... -> fm), k destinations.
- **Virtual flows (d, f_n)**: the flow meant for destination d after it has received f_n ((d, f0) leaves the source). Same trick as Paper 3's per-destination segments.
- Variables: x_if (node i hosts f = an instance), x_idf (node i serves f **for destination d**), y_ij (rate on link), y_ij(d, f) (rate of virtual flow).
- Constraints: (1) each (d, f) served by exactly one node; (2) node compute; (3) link capacity; (4)-(6) flow conservation per virtual flow (a node that serves f_n for d turns flow (d, f_{n-1}) into (d, f_n)); (7) x_idf <= x_if; (8) **y_ij(f) >= y_ij(d, f) for all d**: per function stage a link carries one shared copy (max over destinations, not sum).
- Objective (9): min sum y_ij + sum x_if. Strongly NP-hard.

Observation: because x_idf is per destination, two destinations can be served by **different instances** of f. So despite the title ("multicast SFC"), the model allows a **service function tree**, same as Paper 3. The difference to Paper 3 is the objective (instance **count** vs setup **cost**) and real capacities on links.

**-> Goal:** x_idf, y_ij(d, f) is a clean ILP skeleton we can extend, and it gives us an exact optimum on small cases (ground truth, like Paper 2's ILPA).

**Think (TTL in this model):** the time to destination d along a serial chain is sum over links of delay_ij x y_ij(d, f_n)/lambda + processing of the nodes with x_idf = 1. That is **linear**. A per-destination TTL is therefore one linear constraint per d. With parallel VNFs, d's delay is the **slowest branch**, but "max of branches <= TTL" is just "every branch <= TTL": still linear, no big-M, as long as the parallel structure is fixed. Choosing the structure is what brings products (that is why Paper 2's ILPA needed big-M). So **formulation B is friendlier to an ILP than A** if A puts latency inside a weighted sum.

## 4. MPSUM-R (approximate)

1. **Penalty relaxation:** relax x to [0, 1] and add rho x T(X), T = sum of (x_idf + eps)^p - q with p in (0, 1). T is concave, so it is minimised at 0/1 points: the penalty pushes x toward binary.
2. **Successive upper-bound minimisation (SUM):** replace the concave penalty by its tangent (a linear upper bound) -> each iteration is an **LP**; eps shrinks (x0.5), rho grows (x2.5); 5 iterations (rho0 = 0.5, p = 0.75, eps0 = 0.25).
3. **Rounding:** x_idf >= 1/(number of nonzeros for that (d, f)) -> 1. Then per function, per destination, choose the node whose row has **the most ones** (the node that can serve the most destinations), ties broken by **psi_i = hops(s, i) + sum over d of hops(i, d)**, then by free compute, then random. Update capacity after each pick.
4. **Routing:** fix x, solve the LP again for y (the multicast topology).

**-> Goal:** two small, stealable pieces:
- "Most ones in the row" = **maximise sharing of one instance across destinations** = our "fewest VNFs / reuse" rule, stated as a greedy tie-break.
- psi_i is a ready-made **multicast-aware node score** (close to source and to all destinations). Useful for a candidate-node shortlist per VNF.

## 5. Two-stage heuristic (the one that wins)

- **Stage 1, placement, one function at a time** (f1 to fm): solve a small LP for f_n with cost sum tau_idf x_idf + sum x_if, where tau_idf = hops(node of f_{n-1} for d, i) + hops(i, d). So each destination pulls f_n toward "after my previous VNF and toward me", while the x_if term pushes toward few instances. Round as above, subtract used compute, move to f_{n+1}.
- **Stage 2, routing:** with placement fixed, LP min sum y_ij subject to link capacity and flow conservation.

**-> Goal:** this is a **cascade** again (place first with hop counts, route after), the same weakness Paper 1 criticises in Paper 2's SCA + VDA, and it is **function-by-function myopic** (f_n is fixed before f_{n+1} is seen). Hops are a stand-in for delay, there is no real time.

**Think:** with a parallel group {f2, f3, f4}, "one function at a time" no longer has a natural order: who goes first, and what is "the previous node" for a VNF whose predecessor is a whole group (the integration point)? Paper 2's idea (heaviest VNF of a group first) is one answer.

## 6. Evaluation

- MATLAB, PalmettoNet; 12 NFV-enabled nodes picked among max-degree nodes; random source and destinations. lambda = 0.1, C_ij = 5, mu_i = 20, omega_f = 1. Sweeps: destinations (with m = 10 functions), functions (with k = 10 destinations). Use case: video conferencing.
- vs branch and bound (exact): heuristic cost **~3% above optimum**, running time **99.8% lower** than B&B and **99.3% lower** than MPSUM-R.
- vs TSA (Paper 3) and HA (Zhang et al.): TSA has **17%** and HA **87%** more cost than the heuristic, **but** TSA is ~73% and HA ~93% faster than the heuristic.
- Fair-reading note: costs are measured with **this paper's** objective (traffic + instance count). TSA optimises setup cost + link cost, so "17% worse" partly means "optimised something else".

**-> Goal:** small topology + exact solver + "x% above optimum, y% faster" is exactly the evaluation story we want. And the TSA comparison shows the trap: when we compare with Papers 3/4, all methods must be scored by the **same** cost/time model.

## 7. What Paper 4 does not do (our openings)

1. **No delay, no deadline** (hop counts only).
2. **Serial SFC only**, no parallel groups, no replication/integration.
3. Objective mixes units with no weights (see section 2).
4. One session, static network; small evaluation (12 NFV nodes, one topology).
5. LP-based: needs an LP solver inside the loop; heavier than TSA.

## 8. The four papers side by side

| | Paper 1 (DPG/LOA/ROA) | Paper 2 (I-SFG/SCA/VDA) | Paper 3 (SFT/TSA) | Paper 4 (MPSUM-R/2-stage LP) |
|---|---|---|---|---|
| Destinations | 1 | 1 | many | many |
| VNF structure | parallel (layers) | parallel (I-SFG) | serial chain, tree toward destinations | serial chain, per-destination instances (tree allowed) |
| Objective | latency (P1) / resources (P2) | latency | setup cost + link cost | link traffic + instance count |
| Reuse | yes, 0 cost in DPG_rw | one instance per type per node, shared | pre-deployed = 0 cost | one instance serves many destinations |
| Time / deadline | latency + T_max | latency (+ reliability) | none | none (hops) |
| Joint or cascade | joint (DPG path) | cascade | chain+tree, then greedy branching | cascade (place, then route) |
| Exact reference | none | ILPA (CPLEX) | CPLEX on Palmetto | branch and bound on Palmetto |
| Guarantee | none | worst-case ratio | 1 + rho (ample capacity) | none |

Our target cell: many destinations + parallel structure + few instances + every destination within time.

## 9. Threads to pull when designing (questions, not decisions)

1. **Start point:** Paper 3 Stage 1 on a DPG (one instance per VNF, reused where possible) = fewest instances. Then add instances / move the branch point only when a destination misses its TTL (B) or the weighted cost drops (A).
2. **Branch point x parallel structure:** where the multicast splits (Paper 3) and how each group is parallelised (Papers 1/2) interact. Can each subtree choose its own structure?
3. **Sharing rule:** Paper 4's "node serving most destinations" as the reuse greedy; psi_i as the node score.
4. **Delay per destination** in a parallel tree: slowest branch along the root-to-d walk; multicast copies never merge.
5. **Exact baseline:** extend Paper 4's ILP with parallel structure (Paper 2 style) for small Palmetto cases.
6. **Baselines to beat:** STB and TSA (Paper 3), the 2-stage LP (Paper 4), plus "Paper 1 LOA run per destination" (unicast repeated: no sharing) and a fully serial / fully parallel tree.
