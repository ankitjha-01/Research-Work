# Paper 2 (I-SFG / SCA / VDA, TWC 2023): meeting revision note, linked to the base paper

Tian, Liang, Liu. "Joint VNF Parallelization and Deployment in Mobile Edge Networks", IEEE Trans. Wireless Communications, vol. 22, no. 11, Nov 2023.
Date: 2026-11-17. Written from the extracted PDF text; figures were not inspected.

## 1. The pitch

First paper (by its own claim) to jointly treat **VNF parallelization** and **VNF deployment** in MEC for minimum latency. A request is modelled as an **Improved Service Function Graph (I-SFG)**, a directed graph whose structure says which VNFs run in parallel. The system builds candidate I-SFGs from the VNF dependency relations, picks the lowest-delay one, and maps it onto edge nodes.

## 2. Problem and what it criticises

- Same difficulties as the base paper: **coupling**, **replication and consolidation delay**, **NP-hardness**.
- Critique of prior work: parallel VNFs were **prespecified** (by the user or a fixed order), so the dependency relations among VNFs were ignored. An SFG in earlier work (Wang et al.) aggregated SFCs of many users, while each single user was still served serially. The I-SFG instead gives each single user a parallel structure.
- NP-hardness proofs: I-SFG construction reduces from **weighted mutually exclusive set covering**; VNF deployment reduces from the **generalized assignment problem**.
- Also adds a **reliability** requirement (fault probability grows with VNF sharing). The main objective stays latency.

## 3. System model

- **Network:** undirected G = (U, S, E): users, edge nodes (each with an AP), links. Node CPU C_k, link bandwidth B(e_kk'), link propagation delay l_kk'. Adjacent nodes share storage and VNFs.
- **VNFs:** type set F, deployment cost c_g, initial fault probability eta_g, sharing-induced fault increase delta·S_k^g. Reliability of f_g on s_k: r = 1 - (Delta + eta).
- **Request:** ⟨AP_i, xi_i, z_i, Q_i, R_i^g⟩: ingress AP, processing capability, packet size, requested VNFs, reliability requirement.
- **Dependency matrix d_i:** entry 1 means ">" (serial), 0 means "=" (may run in parallel). VNFs linked by "=" form a **group** (Θ_i). Example: f1 > {f2, f3, f4} > f5 has groups {f1}, {f2,f3,f4}, {f5}.
- **I-SFG adjacency matrix a:** 1 marks a directed edge. A plain SFC is a special I-SFG. A_i is the set of I-SFGs a request can take.
- **Variables:** alpha (VNF placed on node and requested), gamma (type deployed on node, at most one instance per type per node, shared across requests), lambda (I-SFG chosen).
- **Delays:**
  - Upload T^u = z_i / r_i, with a Shannon-rate uplink.
  - Execution T^e = z_i t_g^e.
  - Propagation T^t, summed over links between consecutive VNFs.
  - Replication T^r = z_i t^r (n^r - 1), where n^r is the number of parallel VNFs after a VNF.
  - Consolidation T^c = z_i t^c (n^c - 1), where n^c is the number of parallel VNFs before it.
- **Proposition 1:** total latency equals the delay of the longest branch (eq. 11).
- **Fig. 1 numbers:** serial SFC 116 ms, fully parallel I-SFG 94 ms, a mixed one (f2 then f3, both parallel to f4) 89 ms. Fig. 2: parallel deployment 89 ms vs SFC 101 ms.
- **Problem (12):** minimise the sum of T_i subject to one I-SFG per user, node capacity, link bandwidth, single placement, all VNFs deployed, instance capacity, reliability, and binaries.

## 4. Algorithms

**ILPA (Algorithm 1).** Linearises the max and nonlinear product terms (eq. 13, 14, big-M with Psi) and solves with CPLEX. Optimal, used only for small cases.

**Two-stage approximation.** The joint problem is split into two subproblems.

*Stage 1, SCA (Algorithm 2).* The I-SFG is chosen using the **average historical link delay** l-hat, because real propagation delay is unknown before deployment.
1. Group VNFs by d_i into Θ_i.
2. Take the highest-execution-delay VNF of each group and combine them into the first partial graph (**P-SFG**).
3. Repeatedly take the next-highest-delay VNF of each non-empty group. For every existing P-SFG, add one new P-SFG for each way it can be **serial** with the other VNFs of its group, plus the **parallel** case.
4. When all groups are empty, evaluate every I-SFG's delay and pick the minimum.
- Two construction rules: the dependency order must hold strictly, and VNFs in one group may be serial or parallel.
- Complexity (Prop. 2): O(|A_i|(|Q_i|+1)), where |A_i| is the number of I-SFGs and can itself grow fast.

*Stage 2, VDA (Algorithm 3).*
1. Dijkstra all-pairs shortest paths between edge nodes, O(|S|^3).
2. For each VNF, rank candidate nodes by summed shortest-path distance from its predecessor VNFs (or the AP).
3. Reuse an existing instance if capacity allows, otherwise deploy a new one if the node has room. Track the lowest resulting delay and check reliability.
- Complexity (Prop. 3): O(|S|^3 + |Q_i||S|).
- **Theorem 1 (worst case):** T/T* <= epsilon · |Q_i|/|Θ_i|, with epsilon = l_max / l_min.

## 5. Evaluation

- **Data:** NSFNet (14 nodes, 21 links) for optimum comparison, plus a real 125-edge-node dataset. Propagation delay 10-15 ms, 10 VNF types, 50-70 CPU units each, 50-100 packets/s, 10 MHz links, 3GPP path-loss model.
- **Varied:** number of users, max node resources, number of requested VNFs.
- **Baselines:** FS-SFC (fully serial), FP-SFG (fully parallel); BDA (branch-wise deployment), PGA (path-based greedy, maximal sharing), GBA (greedy, prefers new VNFs).
- **Findings:**
  - SCA beats FS-SFC and FP-SFG in all three sweeps. For few VNFs SCA often returns FP-SFG.
  - With large node resources FP-SFG becomes worse than FS-SFC because replication and consolidation dominate.
  - VDA is closest to ILPA on NSFNet and orders of magnitude faster; ILPA runtime is exponential.
  - Replication and consolidation delay sweep: at 0 ms about 80% pick parallelism 3; at 4-16 ms parallelism 2 wins; beyond that the serial SFC takes over.
  - PGA deploys the fewest VNFs but with higher delay; GBA deploys the most.
  - Higher reliability requirement (0.78 to 0.86) forces more instances and raises delay.
- No percentage gains are stated in the text.

## 6. Link to the base paper (DPG / LOA / ROA)

| Aspect | Base paper (DPG) | 2023 paper (I-SFG) |
|---|---|---|
| Parallel structure | Built inside Algorithm 2 around an anchor path | Chosen first by SCA as a whole I-SFG |
| Placement | Part of the same DPG path | Second stage (VDA), on a fixed I-SFG |
| Coupling | Truly joint search | Cascade; stage 1 uses average link delay |
| Search | k shortest paths, filtering, anchor, pruning | Constructive enumeration, then minimum; ILP for optimum |
| Dependency unit | Layer (dependency level) | Group Θ_i |
| Objectives | P1 latency, P2 resources | Latency only (plus reliability constraint) |
| Reuse | Instance-level with capacity, zero-cost reuse | One instance per type per node, shared |
| Delay terms | Transmission, processing, replication, integration | Upload, execution, propagation, replication, consolidation |
| Constraint | Latency deadline | Reliability |
| Optimality reference | None | ILPA on small networks |

**Facts that tie them together**
- The base paper uses this paper's **VDA** as a baseline and calls it two-stage. That is the cascade above.
- Terminology maps: layer = group, replication = replication, integration = consolidation, LM-PDS = the chosen I-SFG plus placement.

**Where the two papers disagree, and why it is our gap**
- The base paper restricts partially covered layers to the anchor's structure and fully explores only absent layers. SCA inserts VNFs in delay order and tries serial and parallel placements against every existing partial graph, so it does not lock a layer to an anchor.
- But SCA chooses structure before placement and with average delays, and its enumeration cost grows with |A_i|. The base paper searches placement and structure together but may prune structures.
- **Caution:** the handover and code assume the 2023 paper evaluates 13 ordered partitions for a 3-VNF group. This paper never states that number, and Fig. 1 shows 8 structures (panels b to i) for such a group. Count what SCA really generates before claiming "paper 2 explores everything".

**Candidate directions to propose (hypotheses, not verified)**
1. Replace the base paper's strict partial-group insertion with an SCA-style enumeration, keeping the anchor and pruning, and measure latency against runtime.
2. Use ILPA on small topologies such as NSFNet (14 nodes) as ground truth for how far strict LOA is from optimal.
3. Align the delay models first (upload delay, one instance per node, consolidation vs integration formulas) so comparisons are fair.
4. Reuse both papers' baselines: FS-SFC and FP-SFG correspond to Serial and Parallel.

## 7. Questions to ask the professor

- Is "the missing combinations" about partial groups in the base paper, or about SCA's search?
- Should the new method stay joint (DPG-style) or reuse the cascade (I-SFG then VDA)?
- Which delay model and which baselines do we adopt for the comparison?
- What does "PFC" in the meeting notes stand for?
