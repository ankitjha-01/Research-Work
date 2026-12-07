**UPDATE RULE: only update this file in two cases: (1) Ankit says "this is my last prompt of this session" (then add the Session log entry + Next steps), or (2) Ankit explicitly asks to update it. Otherwise read it, never write it.**

# Research Handover (read this first at the start of every session)

Location: /home/ankit/Downloads/RP/CODE/HANDOVER.md
This is the ONE handover. On 2026-12-07 it replaced the old main handover, the HSPT study notes, the presentation-session notes, the unicast carry-over, the old Approach 2 design note and the LOA handover (useful parts were merged into `SPR_algo.md` and `notes/01`).

## Rules
- Claude reads this file first in every new session. Claude edits it ONLY when Ankit says so (see the first line).
- Never run git commit or push. Ankit does git. Editing files is fine.
- WRITE SAFETY: a commit reported as "written" is not proof. Re-stage, compare md5 (or size+mtime) before saying "verified"; otherwise say "written, not verified". Re-stage right before editing, commit with expectedMtimeMs, change only the lines you mean to. If the file changed meanwhile, re-read and merge.
- The user is Ankit. Solo research, guided by his professor.
- Working style (from the presentation-prep sessions): short replies, one part at a time, drawn tables and step-by-step numbers rather than prose, do not volunteer extra option lists, and do not build anything until he has seen and approved it.
- How Ankit wants things taught (full list in `SPR_algo.md` section 1): explain every symbol and formula; worked example with real numbers, then the general version; short parts, one at a time; say at once if a step is wrong or a simpler rule exists; he pushes back on shallow or example-only answers and wants to know where each number comes from.

## Goal (professor meeting, 2026-11-18)
Efficient algorithm for **multicast with parallelized SFC**: 1 source, many destinations, every destination gets the flow processed by the full service (dependency order respected). Wanted: (1) few new VNF instances (reuse, share across destinations), (2) parallelize independent VNFs where it pays, (3) every destination in time. Practical and scalable counts; target is a real research paper.
Position: Papers 1-2 = parallel but unicast, latency-driven. Papers 3-4 = multicast, cost-driven, but serial and blind to time. Our gap = parallel + multicast + few instances + deadline.

## Current method: SPR (Skeleton, Place, Repair)
Chosen 2026-12-05 as the method to present (HSPT, the exact method, was judged too complex to explain). Full design: `SPR_algo.md` (sections 1 to 13 original design, with the finished or stale sections removed; **section 14 wins where it differs**). App and rules: `SPR/README.md`.
- Skeleton: destination hierarchy (complete linkage on delay), group centres, trunk and branches.
- Candidates per VNF: nodes on the route, one hop away (h = 1), existing instances anywhere (detour rule).
- Pass A: per layer, each VNF takes its cheapest candidate (deadline ignored), hosts visited in cheapest route order, split where the last shared VNF finishes.
- Pass B repair: moves M1 parallelise (two-branch rule), M2 push a layer below the split, M3 replace a detoured instance with a new one; score = lateness removed / extra J; pair moves when no single move helps; ties: lower J, lower worst arrival, smaller change.
- Cost J = omega x bandwidth/BW0 + theta x setup of NEW instances/S0 (reused = 0), omega = theta = 0.5. Delay is only a constraint. t_cp charged once per fan-out node; bandwidth = sum of all transfers (no link merging).
- Baseline "traditional SFT" = TSA from Ren et al. JSAC 2019 (paper 3), implemented in the same engine with the same evaluator.

## App: CODE/SPR (open index.html, no install)
- `index.html` story walkthrough, 7 acts, 39 steps, packet animation, what-if toggles, deadline sweep. Keys: arrows, P = play packets, 1-7 = act, `#N` opens step N. HSPT is never mentioned.
- `custom.html` your own network (editor, presets, JSON import/export, short walkthrough, comparison table).
- `js/engine.js` (shared evaluator, hierarchy, SPR, TSA), `js/story.js`, `js/render.js`, `js/app.js`, `js/custom.js`, `data/`, `tools/` (`node tools/test.js`: 1,505 checks pass).
- Story example v2 (15 nodes, dest1-dest8, chain FW -> {IDS, MON, WM} -> {TC, ENC}, WM and ENC run nowhere, T_max 42): Pass A J 0.451 (all late) -> M1 0.435 -> M2 0.474 -> M3 0.548, all on time (slowest 42), 4 new instances (WM@HYD, ENC@BPL, ENC@BLR, TC@BLR), TC@BPL reused for the North.
- Tightest deadline: SPR 42, no parallel 47, no pushing 59, traditional SFT 70 (at 42: J 0.373, South 65-70 ms). Both trees use the same 16 link crossings; the extra cost 0.175 is two extra instances in Bengaluru.

## Honest limits (say them in the talk)
- Only single examples and presets so far. **No accuracy measurement against an exact method over many instances.**
- Greedy repair is not monotonic: on the 20-node metro preset at T 40 SPR is infeasible (tightest 44) while the exact method finds 40; with M1 off SPR reaches 43.
- Not cheapest at loose deadlines (at 70 ms the traditional tree costs 0.373, SPR's start 0.451).
- Splits only at group centres; h = 1 may miss a host two hops away; two-branch rule is a heuristic for big layers.
- Unresolved (apply to the shared evaluator): t_cp rule, no link merging, rare cases where parallel is worse than serial-only (1 of 1,403 random cases in HSPT).

## Presentation (Mon 2026-12-07, Zoom, ~30 min, live prototype, no slides)
- Script: `SPR_script.md` (Ankit's final script: word-for-word lines, click cues, cut list). Do not add anything to it.
- Structure: punchline (two streams: traditional late, SPR on time) -> problem -> skeleton -> candidates -> place -> repair -> traditional vs SPR slider -> optional custom network -> limits -> close. Never cut the punchline and the "two extra instances" line.

## Papers (Project "Research work")
| # | Paper | Setting | Our note |
|---|---|---|---|
| 1 (base) | Latency-Sensitive and Resource-Efficient Parallel VNF Placement in MEC (DPG / LOA / ROA) | unicast, parallel | `notes/01_base_paper_DPG_LOA_ROA.md` |
| 2 | Tian et al., TWC 2023, Joint VNF Parallelization and Deployment (I-SFG / SCA / VDA) | unicast, parallel | `notes/02_joint_vnf_ISFG_2023_and_link_to_base.md` |
| 3 | Ren et al., JSAC 2019, Service Function Tree (TSA) | multicast, serial, cost | `notes/03_SFT_multicast_Ren_JSAC2019.md` |
| 4 | Asgarian et al., IEEE CL 2021, Multicast SFC (MPSUM-R) | multicast, serial, cost | `notes/04_multicast_SFC_Asgarian_CL2021.md` |

`CODE/loa-walkthrough` (own git repo): interactive walkthrough of Paper 1's LOA (unicast, latency only). Its inside handover (Oct 12, the 3 vs 13 combinations issue) was merged into `notes/01` and deleted; the app has the two modes "Paper Strict" and "Full Exploration". Not part of the SPR work.

## Where things are
- `SPR/` app, `SPR_algo.md` SPR design and implementation record, `SPR_script.md` talk script, `notes/` paper notes 01-04, `loa-walkthrough/` Paper 1 app (own git repo).
- **Deleted on 2026-12-07 (decision by Ankit and Claude):** the HSPT prototype folder, the old Presentation mockup notes, the HSPT study notes, the unicast carry-over, the Approach 2 design note, the old presentation.html, the HSPT design note (`notes/05`) and the 30-minute script variant. They survive only in the cleanup backup tar saved next to the CODE folder.

## History in short
- 2026-11-18/19: unicast plan retired; formulation B (cost + deadline); "Approach 2" designed (later superseded).
- 2026-11-29/30: professor found it too complex to demo; asked to simplify, show parallelization, use pre-installed VNFs. Final exact algorithm HSPT/HPST (destination hierarchy + bottom-up tables).
- 2026-12-01 to 12-04: HSPT prototype built and tested. HSPT results: preset A J 0.364, 1 new instance, min feasible T_max 38 vs serial 43.
- 2026-12-05: HSPT found too complex to explain in 30 minutes; SPR designed and chosen; HSPT meant to stay as the exact checker (its code was deleted on 2026-12-07).
- 2026-12-06: SPR + TSA implemented, story walkthrough (v2 example), custom.html, talk scripts.
- 2026-12-07: folder cleaned, handovers merged into this file. The old per-session log was dropped; the history above is the summary.

## Open items / next steps
1. After the talk: act on the professor's feedback.
2. Measure SPR against an exact reference on many random instances: feasible count, J gap, tightest T_max, runtime. **The HSPT code and its design note no longer exist**, so use an ILP or brute force on small cases (`SPR_algo.md` section 8).
3. Scale test (random networks 45 / 1,000 / 10,000 nodes).
4. Decide t_cp rule and link merging; consider M4 (slide a new instance), look-ahead or better merge choice to fix the metro-preset gap; test h = 2.
5. Later: gap to an ILP on PalmettoNet (paper experiments).
6. Paper 1 citation unresolved: older notes say Liu et al. TON 2026, project notes list Xie et al.
