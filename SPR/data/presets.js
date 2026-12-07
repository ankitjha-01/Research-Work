/* =============================================================
   SPR walkthrough — presets (pick one in Setup, then edit anything)

   cfg fields
     nodes : { name, short, cap, x, y }  cap = FREE capacity for NEW instances
                                          x, y = position in the editor (0..700)
     links : { a, b, delay, bw, note? }   delay in ms, bw = cost of one crossing
     src, dsts : node indices
     vnfs  : { name, full?, level, proc, dem, setup }  same level = independent
     pre   : [vnfIndex, nodeIndex] already running (setup 0)
     trep, tint, tcp : overheads (ms) · tmax : deadline (ms) · omega, theta : weights of J
     groupNames (optional) : { centreNodeIndex: 'North' } friendly names of groups
   ============================================================= */
const clonePreset = (x) => JSON.parse(JSON.stringify(x));

const INDIA = {
  nodes: [
    { name: 'Studio (Hyderabad)', short: 'Studio', cap: 0, x: 170, y: 400 },
    { name: 'Hyderabad DC', short: 'HYD', cap: 0, x: 350, y: 400 },
    { name: 'Nagpur DC', short: 'NAG', cap: 0, x: 350, y: 290 },
    { name: 'Bhopal DC', short: 'BPL', cap: 0, x: 320, y: 185 },
    { name: 'Bengaluru DC', short: 'BLR', cap: 20, x: 320, y: 515 },
    { name: 'Delhi', short: 'Delhi', cap: 0, x: 320, y: 55 },
    { name: 'Jaipur', short: 'Jaipur', cap: 0, x: 170, y: 100 },
    { name: 'Lucknow', short: 'Lucknow', cap: 0, x: 475, y: 100 },
    { name: 'Chennai', short: 'Chennai', cap: 0, x: 480, y: 580 },
    { name: 'Kochi', short: 'Kochi', cap: 0, x: 170, y: 615 },
    { name: 'Madurai', short: 'Madurai', cap: 0, x: 325, y: 640 },
  ],
  links: [
    { a: 0, b: 1, delay: 1, bw: 1 }, { a: 1, b: 2, delay: 3, bw: 1 }, { a: 2, b: 3, delay: 4, bw: 1 },
    { a: 3, b: 5, delay: 6, bw: 1 }, { a: 3, b: 6, delay: 5, bw: 1 }, { a: 3, b: 7, delay: 5, bw: 1 },
    { a: 1, b: 4, delay: 5, bw: 1 }, { a: 4, b: 8, delay: 3, bw: 1 }, { a: 4, b: 9, delay: 4, bw: 1 },
    { a: 4, b: 10, delay: 4, bw: 1 },
    { a: 3, b: 8, delay: 22, bw: 1, note: 'cheap but slow transit link' },
  ],
  src: 0, dsts: [5, 6, 7, 8, 9, 10],
  vnfs: [
    { name: 'FW', full: 'Firewall', level: 1, proc: 2, dem: 5, setup: 10 },
    { name: 'IDS', full: 'Intrusion detection', level: 2, proc: 12, dem: 10, setup: 15 },
    { name: 'MON', full: 'Traffic monitor', level: 2, proc: 4, dem: 5, setup: 6 },
    { name: 'WM', full: 'Watermarking', level: 2, proc: 3, dem: 5, setup: 6 },
    { name: 'TC', full: 'Transcoder', level: 3, proc: 4, dem: 10, setup: 12 },
  ],
  pre: [[0, 1], [1, 2], [2, 1], [3, 1], [4, 3]],
  trep: 1, tint: 1, tcp: 1, tmax: 40, omega: 0.5, theta: 0.5,
  groupNames: { 3: 'North', 4: 'South' },
};

const SMALL = {
  nodes: [
    { short: 's', cap: 0, x: 60, y: 330 }, { short: 'A', cap: 0, x: 180, y: 330 }, { short: 'B', cap: 0, x: 290, y: 200 },
    { short: 'C', cap: 0, x: 360, y: 350 }, { short: 'D', cap: 0, x: 520, y: 240 }, { short: 'Z', cap: 20, x: 520, y: 480 },
    { short: 'd1', cap: 0, x: 660, y: 90 }, { short: 'd2', cap: 0, x: 680, y: 200 }, { short: 'd3', cap: 0, x: 660, y: 310 },
    { short: 'd4', cap: 0, x: 670, y: 440 }, { short: 'd5', cap: 0, x: 640, y: 570 },
  ],
  links: [[0, 1, 3], [1, 2, 4], [1, 3, 5], [2, 3, 3], [3, 4, 3], [3, 5, 6], [4, 6, 4], [4, 7, 5], [4, 8, 6], [4, 9, 15], [4, 10, 16], [5, 9, 2], [5, 10, 3]]
    .map(([a, b, delay]) => ({ a, b, delay, bw: 1 })),
  src: 0, dsts: [6, 7, 8, 9, 10],
  vnfs: [
    { name: 'FW', full: 'Firewall', level: 1, proc: 2, dem: 5, setup: 10 },
    { name: 'IDS', full: 'Intrusion detection', level: 2, proc: 12, dem: 10, setup: 15 },
    { name: 'MON', full: 'Monitor', level: 2, proc: 4, dem: 5, setup: 6 },
    { name: 'LB', full: 'Load balancer', level: 2, proc: 3, dem: 5, setup: 6 },
    { name: 'NAT', full: 'Address translation', level: 3, proc: 2, dem: 5, setup: 8 },
  ],
  pre: [[0, 1], [1, 2], [2, 3], [3, 3], [4, 4]],
  trep: 1, tint: 1, tcp: 1, tmax: 40, omega: 0.5, theta: 0.5,
};

const METRO = (() => {
  const N = (short, cap, x, y) => ({ short, cap, x: x, y: y * 1.5 + 20 });
  const nodes = [
    N('S', 0, 40, 200), N('K1', 0, 135, 115), N('K2', 0, 135, 290),
    N('DC1', 0, 255, 60), N('DC2', 0, 255, 200), N('DC3', 0, 255, 345),
    N('A1', 0, 385, 60), N('A2', 10, 385, 165), N('A3', 0, 385, 255), N('A4', 0, 385, 350),
    N('E1', 15, 505, 105), N('E2', 15, 505, 290),
    N('u1', 0, 630, 30), N('u2', 0, 650, 95), N('u3', 0, 635, 160), N('u4', 0, 560, 200),
    N('u5', 0, 640, 250), N('u6', 0, 650, 320), N('u7', 0, 610, 385), N('u8', 0, 470, 20),
  ];
  const ix = Object.fromEntries(nodes.map((n, i) => [n.short, i]));
  const L = (a, b, delay) => ({ a: ix[a], b: ix[b], delay, bw: 1 });
  const links = [
    L('S', 'K1', 2), L('S', 'K2', 3), L('K1', 'DC1', 3), L('K1', 'DC2', 4), L('K2', 'DC2', 3), L('K2', 'DC3', 3),
    L('DC1', 'DC2', 4), L('DC2', 'DC3', 4), L('DC1', 'A1', 4), L('DC2', 'A2', 3), L('DC2', 'A3', 4), L('DC3', 'A4', 3),
    L('A1', 'A2', 3), L('A2', 'A3', 3), L('A3', 'A4', 3), L('A1', 'E1', 3), L('A2', 'E1', 2), L('A3', 'E2', 2), L('A4', 'E2', 3),
    L('E1', 'u1', 3), L('E1', 'u2', 2), L('E1', 'u3', 3), L('A2', 'u4', 4), L('E2', 'u5', 2), L('E2', 'u6', 3),
    L('A4', 'u7', 3), L('A1', 'u8', 3),
  ];
  const vnfs = [
    { name: 'FW', level: 1, proc: 2, dem: 5, setup: 10 }, { name: 'IDS', level: 2, proc: 10, dem: 10, setup: 15 },
    { name: 'MON', level: 2, proc: 4, dem: 5, setup: 6 }, { name: 'LB', level: 2, proc: 3, dem: 5, setup: 6 },
    { name: 'NAT', level: 3, proc: 2, dem: 5, setup: 8 },
  ];
  const pre = [[0, ix.DC1], [1, ix.DC1], [0, ix.DC2], [2, ix.DC2], [3, ix.DC2], [1, ix.DC3], [4, ix.DC3]];
  return { nodes, links, src: 0, dsts: ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8'].map((n) => ix[n]), vnfs, pre,
    trep: 1, tint: 1, tcp: 1, tmax: 45, omega: 0.5, theta: 0.5 };
})();

const PRESETS = [
  { label: 'Old story: Hyderabad → 6 cities', blurb: 'The first story example (v1). Deadline 40 ms: the cheapest tree is late in the South; SPR needs a parallel layer and a regional transcoder.',
    cfg: Object.assign(clonePreset(INDIA), { tmax: 40 }) },
  { label: 'Old story, loose deadline (55 ms)', blurb: 'Same network. The cheapest tree is already on time, so no repair move is made: SPR only pays when it must.',
    cfg: Object.assign(clonePreset(INDIA), { tmax: 55 }) },
  { label: 'Old story, too tight (34 ms)', blurb: 'Same network. No combination of moves is on time: SPR reports infeasible instead of returning a late tree.',
    cfg: Object.assign(clonePreset(INDIA), { tmax: 34 }) },
  { label: 'Small 11-node network', blurb: 'Letters s, A…Z, d1–d5. Deadline 40 ms. The far pair d4, d5 needs its own NAT at Z.',
    cfg: clonePreset(SMALL) },
  { label: 'Metro, 20 nodes, 8 destinations', blurb: 'Larger test. Deadline 45 ms. Try 40 ms: SPR gets stuck (its tightest deadline here is 44).',
    cfg: clonePreset(METRO) },
];

// The current story (data/network.js, v2) goes first when that file is loaded.
if (typeof STORY !== 'undefined') {
  PRESETS.unshift(
    { label: 'Story: studio → 8 destinations (42 ms)', blurb: 'The presentation example (v2).', cfg: Object.assign(clonePreset(STORY), { tmax: 42 }) },
    { label: 'Story, loose deadline (70 ms)', blurb: 'The cheapest tree is already on time: no repair.', cfg: Object.assign(clonePreset(STORY), { tmax: 70 }) },
    { label: 'Story, too tight (41 ms)', blurb: 'No combination of moves is on time: infeasible.', cfg: Object.assign(clonePreset(STORY), { tmax: 41 }) },
  );
}
