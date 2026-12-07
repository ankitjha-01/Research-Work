# SPR talk script (no slides, live prototype)

Zoom · one browser window: the SPR walkthrough (`CODE/SPR/index.html`), plus `custom.html` once (optional). Cue **X.Y** = Act X, step Y: press the key X (1–7) to jump to Act X, then press → (Y − 1) times. Example: 7.4 = press 7, then → three times.
All numbers were recomputed from your engine on 6 Dec 2026.

---

## The script

**SAY** = word for word. **Key lines** = your own words, but keep these numbers. `[CLICK]` and `[PAUSE]` are stage directions.

### A. Punchline: two streams

`[Open 7.2 before you start.]`

**SAY:**
"Thank you for your time. Before I explain anything, watch two streams. Same network, same service, same deadline: 42 milliseconds.

A live video leaves a studio in Hyderabad and must reach eight destinations, four in the North and four in the South, passing six network functions on the way. First stream: the traditional minimum-cost service function tree, from Ren and colleagues. Watch the South."

`[CLICK ▶ Play packets (P). Say nothing while it plays.]`

**SAY:**
"Every destination is late. The North arrives at 45 to 49 milliseconds, the South at 65 to 70. It is the cheapest tree, cost 0.373, but nothing in this method knows about a deadline. Now the same network with SPR."

`[CLICK to 6.1, press P. Say nothing while it plays.]`

**SAY:**
"All eight arrive between 35 and 42. Everyone is on time, and the slowest is 28 milliseconds faster. The cost is 0.548 instead of 0.373. And here is what I find most interesting: both trees use exactly the same 16 link crossings. The whole difference is two extra instances in Bengaluru, a transcoder and an encryption. Two instances, 28 milliseconds.

How does SPR choose exactly those two? Three simple steps: Skeleton, Place, Repair. Let me show you, on this one example."

### P. Problem

`[CLICK 1.2]` **SAY:**
"Think of it as a live broadcast. One studio, eight destinations, each link with its delay in milliseconds. Before the video reaches anyone it passes through crews, our network functions, on these datacenters.

The deadline is a hard rule: 42 milliseconds for every destination. Among all trees that meet it, I want the cheapest. Cost means link crossings plus the setup of new instances.

One detail to remember: this link, Bhopal to Chennai. Twenty milliseconds, but cheap."

`[CLICK 1.3]` Key lines:
- "Three layers: firewall; then detector, monitor, watermark; then transcoder and encryption. Inside a layer the functions are independent, so they can run on copies at the same time. A layer starts only when the previous one is done."
- Parallel is not free: serial 12 + 4 + 3 = **19 ms**, parallel 1 + 12 + 1 = **14 ms**, plus extra copies on the links.

`[CLICK 1.4]` Key lines:
- "Some crews already sit in cities, so reuse is free. **Watermark and encryption run nowhere**, so they must be hired: setup cost, and free room (Hyderabad 5, Bhopal 10, Bengaluru 20)."
- "One link crossing costs 0.016 in my cost J; a new detector is about eight crossings. Reuse is valuable, but not at any price."

### S. Skeleton

`[CLICK 2.2]` **SAY:**
"Step one, the skeleton. SPR starts from the destinations, not the source. It repeatedly merges the two closest groups, where the distance between groups is their **farthest** pair. First merge: dest7 and dest8, 6 milliseconds. Why the farthest pair? Then a group's height is the worst delay inside it, so one shared branch can serve everyone in time."

`[CLICK 2.8]` **SAY:**
"After seven merges the last one happens at **23 milliseconds**: North and South are far apart in delay. That is the natural place to split."
`[PAUSE]`

`[CLICK 2.10]` Key lines:
- "Each group gets a centre: whole tree Hyderabad, North Bhopal, South Bengaluru."
- "Skeleton: a trunk from the studio to Hyderabad, 1 ms, shared by all eight, then a branch to each region."
- "At the start every layer runs once on the trunk: the cheapest possible start. Repair may change that."

### C. Candidates

`[CLICK 3.1]` **SAY:**
"Where can a function run? SPR looks at a short list, never the whole network: nodes on the route, nodes one hop off it, so functions of one layer can sit side by side and run in parallel, and any node where the function already runs, reached by a detour."

`[CLICK 3.2]` **SAY:**
"A detour costs extra delay: the way to the host plus the way on, minus the direct way. Take the transcoder. The running one in Bhopal costs a **12-millisecond** detour and 4 crossings, setup zero: extra cost 0.063. A new one in Bengaluru costs 8 milliseconds and 2 crossings plus setup 12: extra cost 0.137. Reuse wins on cost, even though it is slower. Remember that 12-millisecond detour. It comes back."

### Pl. Place, Pass A

**SAY (lead-in):** "Step two, place. I put every function at its cheapest spot and ignore the clock, one layer at a time."

`[CLICK 4.3]` **SAY:**
"Layer 2. The detector already runs in Nagpur, one hop away: 0.031. The monitor runs in Hyderabad, on the route: zero. The watermark runs nowhere, so a new one in Hyderabad: 0.053. Each took its own cheapest spot. And look at the route: Hyderabad to Nagpur and back to Hyderabad. A zig-zag. Remember it."

`[CLICK 4.4]` **SAY:**
"Layer 3. The old transcoder in Bhopal, 0.063; a new encryption in Bengaluru, 0.101. Then the stream has to go up to Bhopal and come all the way back down to Bengaluru: 20 milliseconds of travel."

`[CLICK 4.6]` **SAY:**
"Result of Pass A: cost 0.451, two new instances, and **everyone is late**, 66 to 70 in the North, 55 to 58 in the South. Total lateness: 162 milliseconds. The tree splits where the last shared function ends, here Bengaluru. This is the cheap tree SPR starts from. Now the clock takes over."
`[PAUSE]`

### R. Repair, Pass B

`[CLICK 5.1]` **SAY:**
"Step three, repair. Lateness is how many milliseconds destinations are over the deadline, added up. SPR tries every possible move, scores each as lateness removed divided by extra cost, and applies the best. Three kinds of move: run a layer in parallel; split earlier so each region gets its own crew; replace a far-away running instance with a new one close to the route."

`[CLICK 5.3: M1]` **SAY:**
"First, parallel on layer 2. The detector, 12 ms, goes alone in branch one. The monitor and watermark, 7 ms together, go in branch two. They merge at Nagpur. The zig-zag is gone, so it is even cheaper: 0.451 to 0.435. Lateness 162 to 74."

`[CLICK 5.5: M2]` **SAY:**
"Second, push layer 3 below the split. North and South each get their own. The North keeps the old transcoder and gets a new encryption in Bhopal. The South gets a new encryption in Bengaluru but still reaches the old transcoder by a 6-millisecond detour. Lateness 74 to 18, cost 0.474."

`[CLICK 5.7: M3]` **SAY:**
"Third, the detour I told you to remember. Replace it with a new transcoder in Bengaluru, zero detour. It costs setup 12, which is 0.074, and removes the last 18 milliseconds. New beats old for the South, while the North keeps the old one."

`[CLICK 5.8]` **SAY:**
"Everyone is on time: 36 to 39 in the North, 39 to 42 in the South, slowest exactly 42. Four new instances, four reused, cost 0.548, computed in about ten milliseconds. The ladder: lateness 162, 74, 18, zero."
`[PAUSE]`

### D. Traditional vs SPR, deadline slider

**SAY (no click):**
"Remember the cheap link from Bhopal to Chennai? The traditional Steiner tree loves it because it is cheap, and reaches the South through it: 65 to 70 milliseconds. Cheap in cost, slow in time, and it has no reason to build anything for time."

`[CLICK 7.4: slider. Start at 70, drag down slowly. Pause at each stop.]` **SAY:**
"Now the deadline from 70 downward. At 70, everyone is fine and the traditional tree is cheaper. At 65 it drops out; SPR needs one move, parallel: slowest 59. At 55, the second move: 48. At 47, the third move, the new transcoder: 42. Each time I tighten the deadline, one more idea kicks in. Without parallel the tightest is 47, without the split moves 59, traditional 70, SPR 42. And at 41 SPR reports infeasible, instead of returning a late tree."
`[PAUSE]`

### E. Live: your own network (OPTIONAL, drop first if you are behind)

`[Open custom.html, preset "Story: studio → 8 destinations (42 ms)".]` **SAY:**
"The tool works for any network. Bengaluru has 20 units of free room. I make it 10."
`[Edit Bengaluru's free capacity to 10. Click Run SPR.]`
**SAY:** "Now the South has no room for both a transcoder and an encryption, 15 units. The third move disappears, and SPR does not fake it: infeasible at 42, tightest 48."

Tested in the engine: capacity 10 gives moves M1, M2, slowest 48, J 0.474, three new instances. If this takes more than 60 seconds, close the tab and move on.

### F. Limits

**SAY (calmly, as a result):**
"Now what I have not shown.

One: everything here is one example plus a few presets. I have **not** measured how far SPR is from the best plan across many networks. I am claiming a method and a prototype, not an accuracy number.

Two: repair is greedy, and greedy can miss. On the 20-node metro preset the full SPR needs 44 milliseconds, but if I switch the parallel move off, the same engine finds 43. A simpler version of my own method beat the full one.

Three: SPR is not the cheapest at loose deadlines. At 70 milliseconds the traditional tree costs 0.373 and SPR's starting tree 0.451. SPR does not try to win on cost; it exists for when time matters."

### Closing

**SAY:** "Thank you. I would be happy to take your questions."

---

## Cut list (check after these sections)

| After | If 2 min behind | If 4 min behind | If 6 min behind |
|---|---|---|---|
| Skeleton | Skip 1.3 and 1.4 clicks, say the cost in one sentence | Skip Candidates 3.2 | Skip all of Candidates |
| Repair | Drop section E | Cut Limits point 3 | Skip the slider; say 70 → 59 → 48 → 42 in words |
| Slider | Cut Limits point 2 | Cut Limits points 2 and 3 | Go straight to the closing line |

Never cut: the punchline and the "two extra instances" line.
