# Base paper (DPG / LOA / ROA): meeting revision note

Date: 2026-11-17

## The pitch (say this first)

The paper jointly optimises **VNF parallelization** and **VNF deployment** on a Mobile Edge Computing (MEC) network. It uses a **Dependency-Deployment Graph (DPG)** so that one path encodes both decisions, and runs two algorithms on it: **LOA** minimises end-to-end latency and **ROA** minimises resource consumption.

## Problem and motivation

- **NFV, VNF, SFC:** network functions run as software (VNFs) and are chained into a **service function chain (SFC)**. A purely sequential chain adds up processing and transmission delay, which hurts delay-sensitive apps such as VR and autonomous driving.
- **Parallelization** runs independent VNFs at the same time and shortens the critical path. It costs **replication delay** (copying the packet to each branch) and **integration delay** (merging branch outputs), so more parallel is not always faster.
- **Coupling:** the best parallel structure depends on where VNFs are placed, and placement is limited by node CPU and link bandwidth. The two decisions cannot be made one after the other, which is the weakness of two-stage baselines such as VDA.
- **Search space:** parallel structures x candidate nodes x routes x reusable VNF instances. Latency-minimising deployment is **NP-hard**, so the paper relies on pruning heuristics rather than exact search.

## System model and objectives

- **Network:** G = (U, V ∪ AP, E), with users U, MEC nodes V (CPU capacity C_v), access points AP, and links E (bandwidth B_e).
- **Request:** r_u = (s_u, d_u, F_u, D_u, l_u, T_u^max, q_u^cpu, b_u), meaning source, destination, required VNFs, dependency relation, packet size, latency deadline, CPU demand and bandwidth demand.
- **Delay** has four parts, counted along the **critical branch**, the parallel branch with the largest total completion time (not simply the largest transmission delay). The paper's Fig. 3 example gives 53 + 83 + 6 + 9 = 151 ms.

      D_u = D_u^tr + D_u^proc + D_u^rep + D_u^int

- **Binary variables:** alpha (VNF n of request u is placed on node v), beta (it reuses existing instance j), gamma (it needs a new instance).
- **P1** minimises total latency over all requests. **P2** minimises normalised bandwidth plus CPU cost with weights omega + theta = 1, where **VNF reuse** costs zero deployment resource.
- **Constraints:** single-node deployment, one shared instance, node CPU capacity, instance capacity, link bandwidth, and the latency deadline T_u^max.

## The Dependency-Deployment Graph (Algorithm 1)

- Each VNF gets a **partition** holding its candidate MEC nodes. VNFs at the same dependency level form a **layer**, meaning they can run in parallel.
- Every physical node appears as a **logical replica** in each partition it can serve, for example A(VNF1) and A(VNF2).
- **Inter-layer edges** connect replicas in adjacent layers (dependency order). **Intra-layer edges** connect replicas of parallelizable VNFs in the same layer. A source s_u and destination d_u close the graph.
- One DPG path gives the execution order and the placement together. Algorithm 1 only builds the search space and optimises nothing.
- **Weighting:** the **delay-weighted DPG (DPG_dw)** feeds LOA. The **resource-weighted DPG (DPG_rw)** feeds ROA, where a reusable instance weighs 0 and a new instance weighs its CPU cost c_n.

## Algorithms 2 to 5

**LOA (Algorithm 3)** is the outer search and **Algorithm 2** is its inner scheme search. **ROA (Algorithm 5)** and **Algorithm 4** are the resource versions. The outputs are the **LM-PDS** (latency-minimising parallelization and deployment scheme) and the **RM-PDS** (resource-minimising one).

1. **k shortest paths** on DPG_dw, starting at k = |V| + 1.
2. **Feasibility filtering:** drop paths that break CPU or bandwidth limits.
3. **Partition stability:** if two paths order the same partitions oppositely, drop the costlier one.
4. **Coverage check:** if the surviving paths do not cover every VNF, set k = 2k and repeat from step 1.
5. **Minimum covering prefix:** take the shortest prefix of the cost-sorted paths that covers all VNFs. Its highest-cost path is the **anchor path**, the latency bottleneck.
6. **Scheme construction (S_parallel):** with **partial group reuse**, the anchor VNFs keep their relationships and the missing VNFs are inserted without modifying the anchor structure. With **full construction**, a dependency group absent from the anchor gets all feasible serial and parallel structures. This is the step our research gap attaches to.
7. **Update and prune:** compute latency, replace the LM-PDS if better, and add the next path to the candidate pool only if it can still improve the result. Stop once the cost-sorted remaining paths cannot beat the best cost found.

**Complexity (Lemma 4.1):** Algorithms 2 and 4 run in O(|P| · prod|group_h|), where group_h is the set of VNFs at dependency level h. The outer loop is costlier because the problem is NP-hard, and pruning is what keeps it practical.

## Evaluation

- **Setup:** synthetic topologies, 60 MEC nodes, SFC length 7, 30 requests, VNF parallelism 0.5, omega = theta = 0.5. Implemented in Python, averaged over 10 runs with 95% confidence intervals.
- **Baselines:** Serial, Parallel, VDA, DNF, ParaDSP and PODPR.
- **Sweeps:** CPU capacity, link bandwidth, number of requests, network size, SFC length, resource weights, parallelism, heavy-tailed workloads, and requests x SFC length.
- **Metrics:** delay, normalised resource consumption, service memory, acceptance ratio, runtime, load balance (Jain's fairness index and coefficient of variation) and a relative scalability index.
- **Results:** LOA gets roughly 3-5% lower latency than the best baseline, ROA roughly 13-20% lower resource use, and acceptance ratios are comparable.
- **Trade-off:** ROA's heavy reuse and consolidation hurts load balance. Its Jain's index is 0.379, against 0.615 for LOA.

## Limitations and where our gap attaches

- **Stated limitations:** packet size is fixed through the chain (no traffic-transforming VNFs), processing delay is simply proportional to size, topologies and workloads are synthetic, and VNF resource profiles are fixed (no elastic CPU allocation).
- **Stated future work:** traffic-transforming VNFs, a richer processing model, dynamic topologies, real traces and allocation-aware node weights.
- **Our angle (a hypothesis still to be verified against the paper text):** in step 6, a partially covered layer keeps the anchor's structure, so with f2 on the anchor and layer {f2, f3, f4} only 3 combinations are tried. An absent layer gets full construction, which is all 13 ordered partitions. The strict partial-group rule may therefore miss lower-latency structures.

## Exact citations behind our angle (moved here from `loa-walkthrough/HANDOVER.md`, 2026-10-12)

Quoted from `research-paper.pdf` in that handover (Section IV-B, page 8, refinement phase). Check the wording against the PDF before putting it in a paper.

> "In iteration t, the path p(t) in A(t) with the largest c_d(p) is selected as the anchor path. Since this path determines the latency bottleneck of the current candidate solution, the algorithm preserves the execution structure of the VNFs contained in F(p(t)) and attempts to incorporate the uncovered VNFs in F_u \ F(p(t))."
>
> "For dependency groups that are partially covered by the anchor path, the existing execution relationships among anchor-path VNFs are retained, while the remaining VNFs are inserted without modifying the anchor structure."
>
> "For dependency groups that are completely absent from the anchor path, all feasible serial and parallel execution structures satisfying the dependency constraints are generated."
>
> "These group-level structures are subsequently combined according to inter-group dependencies to form the candidate scheme set S_parallel(t)."

Algorithm 2, lines 10 to 12: "Build S_parallel(t) based on: Partial group reuse for F(p(t)); Full construction for Fu \ F(p(t))."

Lemma 4.1 (page 9): Algorithms 2 and 4 run in O(|P| · prod over h of |group_h|), where group_h is a set of VNFs sharing one dependency level. This is linear in the group sizes, not the number of ordered partitions, so building every ordered partition at every step would not match this bound.

**What the 3 versus 13 combinations mean.** SFC f1 -> {f2, f3, f4} -> f5, anchor path covers only f2 of the middle layer.
- Strict reading of the paper (3 combinations): f2 stays as it is and {f3, f4} run beside it: f2 ∥ f3 ∥ f4, f2 ∥ (f3 -> f4), f2 ∥ (f4 -> f3).
- The first version of the app code (`structOK` returned true whenever the anchor held one VNF of the layer) evaluated all 13 stage-list partitions, including ones that put f3 or f4 before f2. The app now has two modes, "Paper Strict" (3) and "Full Exploration" (13).
- **Correction:** the old handover said 13 is "the exhaustive approach of Paper 2". That is not supported. Paper 2 never states 13 (see note 02); 13 is what the stage-list model gives for 3 VNFs, and the true number of series-parallel shapes is 19.
- The research gap (Paper 1 may miss lower-latency structures for partly covered layers; Paper 2 explores more but pays in complexity) is described in "Limitations and where our gap attaches" above. It belongs to the unicast direction and is not the current multicast work.

**Open item:** the Paper 1 citation. The old handover says Liu et al., IEEE TON, accepted 2026; the project notes list Xie et al. Not resolved.
