# Paper 3 (SFT / MOD network / TSA, JSAC 2019): note, linked to our multicast goal

Ren, Guo, Shen, Tang, Lin. "Embedding Service Function Tree With Minimum Cost for NFV-Enabled Multicast", IEEE JSAC, vol. 37, no. 5, May 2019 (journal version of ICDCS 2018).
Date: 2026-11-18. Written from the extracted PDF text; figures not inspected.

Reading key: **-> Goal** = how this touches our goal (fewest instances, parallel where it pays, every destination in time). **Think:** = a question worth stopping on before reading further.

## 1. The pitch

For multicast (1 source, many destinations), deploying the SFC once as a chain and then fanning out is not the cheapest option. The cheapest embedding is a **Service Function Tree (SFT)**: the chain itself branches, and some VNFs get extra instances closer to groups of destinations. They formulate an ILP, prove NP-hardness, and give a two-stage algorithm (TSA) with approximation ratio **1 + rho** (rho = best Steiner-tree ratio, 1.39) when nodes have enough capacity.

**-> Goal:** this is the paper that turns "SFC for one destination" into "a tree of VNFs for many destinations". Our job is to do the same with a **parallel** SFC (Paper 1's DPG) instead of a serial one, and with **time** in the picture.

## 2. The motivating example (Fig. 1, worth redoing by hand)

SFC f1 -> f2 -> f3, destinations d1, d2, f2 and f3 already deployed on B and D, setup cost of a new instance = 1.
- (b) new f1, f2, f3 on A, C, E (one chain, then out): **26**.
- (c) reuse f2@B, f3@D, one chain: **22** (reuse saves setup, but the flow must cross expensive links to reach both destinations).
- (d) **tree**: reuse the A-B-D branch for one destination and add a second branch A-C-E with new instances for the other: **19**.

Note what happened in (d): **more instances, lower total cost**, because two expensive links disappear.

**-> Goal:** our goal 1 says "fewest instances". Fig. 1 shows that "fewest instances" and "cheapest" are not the same thing once links have a price. So in formulation A (weighted) the weight on instances vs bandwidth decides between (c) and (d). In formulation B (cost + TTL) the TTL may be what *forces* (d): if d2 is too far from the single chain, a second branch is the only way to meet its deadline.

**Think:** in (d), the A-C-E branch duplicates f2 and f3. If f2 and f3 were independent (parallel-able), would the extra branch even need both, or could one branch run f2 || f3 and finish sooner?

## 3. Model in short

- Network G = (V_M servers + V_S switches, E). Capacity cap(v) (how many VNFs fit, CPU as bottleneck), link cost c_uv (can be scaled by flow size).
- Setup cost gamma of f_j on u; **already deployed instance = cost 0** (reuse). One instance serves any flow size (vertical scaling), so one VNF type is never duplicated on the same node.
- Task delta = (s, D, Phi), Phi = (f1 -> ... -> fn). Treat s as f0 and each destination as f(n+1).
- **Per destination:** the flow arriving at d must have passed every VNF once, in order (phi^{fj}_{du} = 1 for exactly one node u per (d, f_j)). Different destinations may use **different instances** of the same VNF -> that is what makes it a tree.
- Links: tau_{d,fj,u,v} = 1 if edge uv carries d's flow between f_j and f_{j+1}. Multicast sharing: psi_{fj,u,v} >= tau_{d,fj,u,v} for every d, i.e. a link is paid **once per processing stage**, not once per destination.
- Subtle and important: the **same link can be paid twice** if it carries the flow at two different stages (after f1 and after f2), because the content differs.
- Objective (6): sum of setup costs of new instances + sum of link costs over (stage, link). Capacity (3). **No delay anywhere.**
- NP-hard by reduction from Steiner tree (even with VNF order ignored the problem is NP-hard, citing Xu et al.).

**-> Goal:** per-destination "which instance serves me" (phi) + per-stage link sharing (psi) is exactly the bookkeeping we need. What is missing for us: (1) a delay per destination, (2) a parallel structure (here every walk is a chain f0 -> f1 -> ... -> fn+1).

## 4. MOD network (Algorithm 1): this is almost our DPG

Multilevel Overlay Directed network: replicate all |V| nodes k times (k = SFC length) as a matrix, **rows = physical nodes, columns = VNFs in chain order**. Every node of column i connects to every node of column i+1, edge weight = shortest-path link cost in G. Node weight = setup cost of that VNF on that node (0 if already deployed). For the search, each node is split in two with a virtual edge carrying the setup cost.

Compare with Paper 1's DPG (Algorithm 1 there):
| | MOD (Paper 3) | DPG (Paper 1) |
|---|---|---|
| Column / partition | one per VNF, chain order | one per VNF, grouped in layers |
| Row / replica | every node | candidate MEC nodes |
| Edges | column i -> i+1 only | inter-layer AND intra-layer (parallel VNFs) |
| Weight | link cost + setup cost (deployed = 0) | DPG_dw: delay; DPG_rw: reuse = 0, new = c_n |

So Paper 1's **DPG_rw is MOD with reuse = 0 already built in**, plus intra-layer edges for parallelism. Our app already builds DPG_dw.

**-> Goal:** we do not need a new graph to start. A DPG with a **combined weight** (formulation A) or with resource weight plus a delay label (formulation B) is a "parallel MOD". This is the cleanest bridge between Paper 1 and Paper 3.

**Think:** a DPG path visits each layer, possibly several VNFs of one layer in a row. In MOD a path is a plain chain. What does a *tree* inside a DPG look like? Can it branch inside a layer, or only between layers?

## 5. TSA, Stage 1 (Algorithm 2): chain + Steiner tree

For **every** candidate node v in the last column (host of f_n):
1. Shortest path s -> v in the expanded MOD = optimal SFC embedding ending at v (Theorem 2, if capacity is enough; the MOD is layered, so Dijkstra is exact here).
2. Steiner tree connecting v to all destinations.
3. If some node on the path is overloaded, move that VNF to the node (same column) minimising setup + link to its predecessor and successor.
Keep the cheapest (path + tree). Result = 1 chain + 1 tree, **exactly one instance per VNF**.

**-> Goal:** Stage 1 is already the **minimum-instance** answer (one per VNF, reused where they exist). For us it is a natural starting point: "fewest VNFs" = this solution. Everything after it adds instances only if it buys something (cost in Paper 3; for us, time or a met TTL).

**Think:** Stage 1 tries every node as the "end of the chain" (the branch point). With a parallel group at the end of the SFC (say f4 || f5), the branch point is the **integration** node after the group. Does the loop over v still make sense, or should it loop over where the integration happens?

## 6. TSA, Stage 2 (Algorithm 3): turn the chain into a tree

- Look at the Steiner tree from the last VNF. Paths that share edges with the chain are **dependent paths**; those that do not are **independent paths**. On each independent path, the destination closest to the source is its **connection node**.
- **Theorem 4:** in an SFT, a predecessor VNF has fewer instances than its successors (every instance must have children; leaves are last-VNF instances). So instance counts only **grow toward the destinations**, and new instances are added from the last VNF backwards.
- Rule: add f4 on node E for connection node d1 if c(d1,E) + c(E,C) + gamma(f4,E) < c(d1,D), where C hosts f3 and D the current f4. In words: branch **one VNF earlier** and run a new f4 near that group of destinations, if detour + setup is cheaper than hauling processed traffic from D.
- Repeat for f3, f2, ... ; **stop at the first VNF that cannot get a new instance** (greedy, one direction).

**-> Goal:** Stage 2 is really a decision about **where the multicast branches inside the chain**: late branching = few instances, long links; early branching = more instances, shorter paths (and, for us, lower delay to far destinations). This "branch point" knob is the single most useful idea in this paper for our algorithm.

**Think (parallel):** In Paper 1, replication copies the packet to parallel branches and integration merges them back. A multicast branch also copies the packet but **never merges**. So:
- Can a multicast split happen in the middle of a parallel group (between replication and integration)? Each side would then need its own integration, probably its own copies of the group.
- After the split, each subtree could choose its **own** parallel structure (serial near a busy node, parallel near an idle one). That freedom does not exist in unicast. Is it worth it, or does it explode the search?
- Is a multicast split right after a replication point "cheaper" in t_rep terms (one copy operation feeding both)? Probably a modelling choice we have to make.

**Think (TTL):** Stage 2 adds instances only to cut cost. Under formulation B the trigger would be "destination d violates its TTL", and the greedy backward rule ("move the branch one VNF earlier") becomes a repair move. Is backward order still right when the slow part is a heavy VNF in the middle?

## 7. Analysis

- Complexity (Theorem 5): O((k^2 + |D|) |V|^3) (Floyd all-pairs, |V| candidate end nodes x (shortest path + Steiner tree)).
- Approximation (Theorem 6): cost <= (1 + rho) x OPT, with enough capacity: optimal chain part (<= OPT) + Steiner part (<= rho x OPT).
- Catch: the experiments use the fast KMB Steiner algorithm (ratio 2), not the 1.39 one, and the measured average ratio on Palmetto is **1.51** vs CPLEX. The bound is about the best Steiner algorithm, not what they ran.

**-> Goal:** this is the shape of claim we can aim for: "polynomial, with a bound when capacity is ample, and a measured gap to the ILP on a small real topology". Note the bound breaks once capacity binds: same honesty needed for us.

## 8. Evaluation

- ER random graphs (50-250 nodes) and PalmettoNet (45 nodes, real, US backbone) for CPLEX optimum. 50 runs per point.
- Node capacity 1-5 VNFs, link cost = Euclidean distance, setup cost ~ Normal(mu x average shortest path cost, ...), mu in {1, 3}; |D|/|V| = 0.1 or 0.3; SFC length 5-25 (deliberately long).
- Baselines: **STB** (Cheng: Steiner tree over destinations, cheapest path from source to the tree, SFC along that path = an SFC, not an SFT), **SCA** (min set cover: as few nodes as possible; name clash with Paper 2's SCA, different thing), **RSA** (random). All three share TSA's Stage 2; only Stage 1 differs.
- Results: vs STB 11.01% (ratio 0.1) and 16.62% (ratio 0.3) lower cost; 16.37% / 17.49% under the two setup costs, **up to 22.05%**; gap grows with SFC length (up to 12.91%) because longer chains give more reuse and more room for a tree. Palmetto: 5.41% below STB, 12.86% below RSA; CPLEX > 30x slower. TSA runs ~7% slower than STB.

**-> Goal:** two reusable things: PalmettoNet (45 nodes) as our small real topology with an ILP optimum, and STB as the "chain then tree" baseline. Also: more destinations -> bigger gain from a tree, which is the regime where our parallel idea should matter most.

## 9. What Paper 3 does not do (our openings)

1. **No time at all**: no processing, propagation, replication or integration delay; no deadline. A cost-min Steiner tree can leave one destination very far from the source. (Search term for later: delay-constrained / constrained Steiner tree, constrained multicast routing.)
2. **Serial chain only**: the SFT branches toward destinations, but each root-to-leaf walk is still f1 -> f2 -> ... -> fn.
3. **Greedy, one-way Stage 2**: backward only, stops at the first failure; capacity handled by a local node swap.
4. **One multicast task**, no reuse across many requests over time (they only reuse what was pre-deployed).

## 10. Questions to carry into the design

- Is our "least number of VNFs" literally instance count (Paper 4 style), or setup cost (Paper 3 style)? They differ when setup costs vary by node.
- What is the delay of a destination in a parallel tree? Proposal to test: Paper 1/2 branch model (slowest branch) along the root-to-destination walk, with multicast copies adding no merge.
- Do we keep TSA's two-stage skeleton (minimum-instance tree first, then add instances only where needed) and plug in DPG paths with parallel groups?
