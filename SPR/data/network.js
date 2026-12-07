/* =============================================================
   SPR walkthrough — the story network (v2, agreed 2026-12-06)
   A live video stream from a studio to eight destinations in two regions.
   Every number on screen is computed from this file by js/engine.js.

   nodes : name (full), short (label), kind ('src'|'dc'|'city'), cap = FREE
           capacity for NEW instances, x/y = position on the map
   links : a, b (node index), delay (ms), bw (bandwidth cost of one crossing),
           curve / note (optional, only for drawing)
   vnfs  : level = layer of the chain (same level = independent),
           proc = processing time (ms), dem = capacity one instance needs,
           setup = cost of creating a NEW instance
   pre   : [vnf, node] pairs already running (setup 0)
   ============================================================= */
const STORY = {
  title: 'Live stream: studio → 8 destinations',
  nodes: [
    { name: 'Studio (source)', short: 'Studio', kind: 'src',  cap: 0,  x: 70,  y: 345 },   // 0
    { name: 'Hyderabad DC',    short: 'HYD',    kind: 'dc',   cap: 5,  x: 200, y: 345 },   // 1
    { name: 'Nagpur DC',       short: 'NAG',    kind: 'dc',   cap: 0,  x: 320, y: 255 },   // 2
    { name: 'Bhopal DC',       short: 'BPL',    kind: 'dc',   cap: 10, x: 320, y: 155 },   // 3
    { name: 'Jabalpur DC',     short: 'JBP',    kind: 'dc',   cap: 0,  x: 470, y: 155 },   // 4
    { name: 'Bengaluru DC',    short: 'BLR',    kind: 'dc',   cap: 20, x: 320, y: 475 },   // 5
    { name: 'Chennai DC',      short: 'CHN',    kind: 'dc',   cap: 0,  x: 470, y: 495 },   // 6
    { name: 'dest1', short: 'dest1', kind: 'city', cap: 0, x: 200, y: 60 },               // 7
    { name: 'dest2', short: 'dest2', kind: 'city', cap: 0, x: 330, y: 45 },               // 8
    { name: 'dest3', short: 'dest3', kind: 'city', cap: 0, x: 465, y: 55 },               // 9
    { name: 'dest4', short: 'dest4', kind: 'city', cap: 0, x: 570, y: 105 },              // 10
    { name: 'dest5', short: 'dest5', kind: 'city', cap: 0, x: 200, y: 590 },              // 11
    { name: 'dest6', short: 'dest6', kind: 'city', cap: 0, x: 320, y: 615 },              // 12
    { name: 'dest7', short: 'dest7', kind: 'city', cap: 0, x: 455, y: 620 },              // 13
    { name: 'dest8', short: 'dest8', kind: 'city', cap: 0, x: 570, y: 555 },              // 14
  ],
  links: [
    { a: 0, b: 1, delay: 1, bw: 1 },    // Studio - HYD
    { a: 1, b: 2, delay: 3, bw: 1 },    // HYD - NAG
    { a: 2, b: 3, delay: 3, bw: 1 },    // NAG - BPL
    { a: 3, b: 4, delay: 3, bw: 1 },    // BPL - JBP
    { a: 3, b: 7, delay: 5, bw: 1 },    // BPL - dest1
    { a: 3, b: 8, delay: 4, bw: 1 },    // BPL - dest2
    { a: 4, b: 9, delay: 3, bw: 1 },    // JBP - dest3
    { a: 4, b: 10, delay: 4, bw: 1 },   // JBP - dest4
    { a: 1, b: 5, delay: 4, bw: 1 },    // HYD - BLR
    { a: 5, b: 6, delay: 3, bw: 1 },    // BLR - CHN
    { a: 5, b: 11, delay: 4, bw: 1 },   // BLR - dest5
    { a: 5, b: 12, delay: 4, bw: 1 },   // BLR - dest6
    { a: 6, b: 13, delay: 3, bw: 1 },   // CHN - dest7
    { a: 6, b: 14, delay: 3, bw: 1 },   // CHN - dest8
    { a: 2, b: 4, delay: 9, bw: 1 },    // NAG - JBP
    { a: 3, b: 6, delay: 20, bw: 1, curve: 1, curveOff: 115, note: 'cheap but slow transit link' },  // BPL - CHN
  ],
  src: 0,
  dsts: [7, 8, 9, 10, 11, 12, 13, 14],
  vnfs: [
    { name: 'FW',  full: 'Firewall',            level: 1, proc: 2,  dem: 5,  setup: 10 },
    { name: 'IDS', full: 'Intrusion detection', level: 2, proc: 12, dem: 10, setup: 15 },
    { name: 'MON', full: 'Traffic monitor',     level: 2, proc: 4,  dem: 5,  setup: 6 },
    { name: 'WM',  full: 'Watermarking',        level: 2, proc: 3,  dem: 5,  setup: 6 },
    { name: 'TC',  full: 'Transcoder',          level: 3, proc: 4,  dem: 10, setup: 12 },
    { name: 'ENC', full: 'Encryption',          level: 3, proc: 2,  dem: 5,  setup: 8 },
  ],
  pre: [[0, 1], [1, 2], [2, 1], [4, 3]],   // FW@HYD, IDS@NAG, MON@HYD, TC@BPL · WM and ENC run nowhere
  trep: 1, tint: 1, tcp: 1,
  tmax: 42,
  omega: 0.5, theta: 0.5,
  groupNames: { 3: 'North', 5: 'South' },
};
