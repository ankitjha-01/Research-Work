# Project handover: multicast SFC with parallel VNFs (SPR)

Read this first when starting a new working session. It describes the problem, the current method, the code, the known limits and the open work.

## Notes for AI assistants
- Do not run `git commit` or `git push`; the owner does all git operations.
- After writing a file to disk, re-read it and compare size or checksum before reporting it as verified; otherwise report it as "written, not verified".
- Edit this file only when the owner asks, or when they say a session is ending (then add a short log entry and update the next steps).

## Problem
Efficient embedding of a service function chain (SFC) for **multicast**: one source, many destinations, every destination receives the flow processed by the full service in dependency order, within a common deadline T_max.

Goals:
1. Few new VNF instances (reuse running instances, share instances across destinations).
2. Parallelise independent VNFs where it pays off.
3. Every destination meets the deadline.
4. Practical, scalable running time.

Position relative to the literature: parallel-VNF papers (notes 01, 02) are unicast and latency-driven; multicast papers (notes 03, 04) are cost-driven, serial and ignore delay. This work combines parallel VNFs, multicast, instance reuse and a hard deadline.

## Current method: SPR (Skeleton, Place, Repair)
Full design and implementation record: `SPR_algo.md` (section 14 overrides earlier sections where they differ). App and rules: `SPR/README.md`.

- **Skeleton:** complete-linkage hierarchy of destinations on delay, a centre per group, a trunk from the source and branches to group centres. Splits happen only at centres.
- **Candidates per VNF:** nodes on the route, nodes one hop away (h = 1), and existing instances anywhere (reached by a detour).
- **Pass A (place):** per layer, each VNF takes its cheapest candidate (deadline ignored); hosts are visited in the cheapest route order; the tree splits where the last shared VNF ends.
- **Pass B (repair):** moves M1 (parallelise a layer, two-branch rule, can re-split a serial branch), M2 (push a layer below a split), M3 (replace a detoured instance by a new one). Score = lateness removed / extra J. If no single move helps, pairs of moves are tried. Ties: lower J, lower worst arrival, smaller change.
- **Cost:** J = ω · BW/BW0 + θ · (setup of NEW instances)/S0, with ω = θ = 0.5; reused instances have zero setup. Delay is a constraint only.
- **Evaluator rules:** t_cp is charged once per fan-out node; bandwidth is the sum of all transfers (no link merging).
- **Baseline:** the traditional service function tree, the two-stage algorithm (TSA) of Ren et al., IEEE JSAC 2019, implemented in the same engine with the same evaluator.

## Code (`SPR/`, open `index.html`, no install)
- `index.html`: story walkthrough, 7 acts, 39 steps, packet animation, what-if toggles, deadline sweep. Keys: arrows, P = play packets, 1-7 = act, `#N` opens step N.
- `custom.html`: your own network (editor, presets, JSON import/export, short walkthrough, comparison table).
- `js/engine.js` (shared evaluator, hierarchy, SPR, TSA), `js/story.js`, `js/render.js`, `js/app.js`, `js/custom.js`, `data/`, `tools/` (`node tools/test.js` runs 1,505 checks).

## Reference example (story v2)
15 nodes, 8 destinations (dest1-dest8) in two regions, chain FW -> {IDS, MON, WM} -> {TC, ENC}, WM and ENC running nowhere, T_max = 42 ms.

| Step | J | Total lateness (ms) |
|---|---|---|
| Pass A | 0.451 | 162 |
| M1 (layer 2 parallel) | 0.435 | 74 |
| M2 (layer 3 pushed into regions) | 0.474 | 18 |
| M3 (new TC in the South) | 0.548 | 0 |

Final: all destinations on time (slowest 42 ms), 4 new instances (WM@HYD, ENC@BPL, ENC@BLR, TC@BLR), TC@BPL reused for the North.

Tightest deadline met: SPR 42, no parallel 47, no pushing 59, traditional SFT 70 (at 42 ms the traditional tree costs J 0.373 and the South arrives at 65-70 ms). Both trees use the same 16 link crossings; the extra cost of 0.175 is two extra instances in Bengaluru.

## Known limits
- Only single examples and presets so far. **No accuracy measurement against an exact method over many instances.**
- The greedy repair is not monotonic: on the 20-node metro preset at T = 40 SPR is infeasible (tightest 44) while an exact method finds 40; with M1 off SPR reaches 43.
- Not the cheapest at loose deadlines (at 70 ms the traditional tree costs 0.373 vs SPR's starting tree 0.451).
- Splits only at group centres; h = 1 may miss a host two hops away; the two-branch rule is a heuristic for big layers.
- Open in the shared evaluator: the t_cp rule, no link merging, rare cases where parallel is worse than serial-only (1 of 1,403 random cases in the earlier exact method).

## Literature notes (`notes/`)
| # | Paper | Setting | Note |
|---|---|---|---|
| 1 (base) | Latency-Sensitive and Resource-Efficient Parallel VNF Placement in MEC (DPG / LOA / ROA) | unicast, parallel | `notes/01_base_paper_DPG_LOA_ROA.md` |
| 2 | Tian et al., IEEE TWC 2023, Joint VNF Parallelization and Deployment (I-SFG / SCA / VDA) | unicast, parallel | `notes/02_joint_vnf_ISFG_2023_and_link_to_base.md` |
| 3 | Ren et al., IEEE JSAC 2019, Service Function Tree (TSA) | multicast, serial, cost | `notes/03_SFT_multicast_Ren_JSAC2019.md` |
| 4 | Asgarian et al., IEEE CL 2021, Multicast SFC (MPSUM-R) | multicast, serial, cost | `notes/04_multicast_SFC_Asgarian_CL2021.md` |

## Repository layout
- `SPR/`: app and engine.
- `SPR_algo.md`: SPR design and implementation record.
- `notes/`: literature notes 01-04.
- `loa-walkthrough/`: interactive walkthrough of the base paper's LOA algorithm (unicast, latency only, own git history); not part of the SPR work. It has two modes, "Paper Strict" and "Full Exploration".

## History in short
- Early stage: unicast direction retired; formulation changed to cost + deadline; a first design ("Approach 2") was superseded.
- Exact method (HSPT/HPST): destination hierarchy with bottom-up tables. Preset A result: J 0.364, 1 new instance, minimum feasible T_max 38 vs 43 for serial-only. Judged too complex to explain and use; its code and design note were removed.
- SPR designed as the simpler, explainable heuristic; SPR and TSA implemented in one engine, with the story walkthrough and the custom-network page.
- M1 extended so it can re-split a serial branch inside an already parallel layer (test: `tools/test_three_branch_m1.js`).

## Open work
1. Measure SPR against an exact reference on many small instances (ILP or brute force, since the exact method's code is gone; see `SPR_algo.md` section 8): feasible count, J gap, tightest T_max, runtime.
2. Scale tests on random networks (about 45 / 1,000 / 10,000 nodes).
3. Decide the t_cp rule and link merging; consider M4 (slide a new instance along the route), look-ahead or a better merge choice to fix the metro-preset gap; test h = 2.
4. Later: gap to an ILP on PalmettoNet (the topology used by Ren et al.).
5. Resolve the citation of paper 1 (older notes and project notes name different authors).
