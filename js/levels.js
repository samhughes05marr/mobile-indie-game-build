// LEVEL DATA ONLY. Every level fits on one screen. To add one, append an entry to a landscape's `levels`, then run
//   node tools/solve.mjs <id>      (e.g. 2-6) to prove it can be finished and to record its hint.
//
// Units: y is UP from the sea floor. The boat rides at about the water's height; a wall blocks it unless the sea lifts it over.
//   w        width shown (390 normal, up to 520 for busier levels)     tip: one short line of guidance
//   sea      starting water level.   pools: [[x0,x1,level]] stretches that start at another level
//   ground   [[x,height], ...] left to right.   boat: [x]   goal: [x, dock height]
//   star     [x,y] one optional star
//   arches   [[x0,x1,bottom,top]]    urchins: [[x,y]] or [[x,y,bob height,seconds,phase]]
//   bells    [{x,y,latch}] ring while the water stands at y (latch: stays rung)
//   gates    [{x,top,bell,invert}]   stone gates worked by a bell
//   leaks    [{x,to,rate,w}]         cracks that move water from x to `to`
//   frost    true: tap to freeze     lava: [{x:[a,b],swell,remelt}]
//   moon2    {x:[a,b],period,phase,lift}  the wanderer: it heaves the sea, but the boat ignores it
//   watch    [x, ...] water levels the solver should pay attention to

export const LANDS = [
  { id: 'shallows', name: 'The Shallows', levels: [
    { id: '1-1', name: 'Follow Me', tip: 'Drag the moon. The boat follows.', sea: 150, ground: [[0, 70], [390, 74]], boat: [80], goal: [318, 146] },
    { id: '1-2', name: 'Up', tip: 'Lift the moon to lift the sea.', sea: 140, ground: [[0, 60], [160, 60], [180, 190], [212, 190], [232, 60], [390, 60]], boat: [75], goal: [330, 136] },
    { id: '1-3', name: 'Down', tip: 'Lower it to slip underneath.', sea: 165, ground: [[0, 60], [390, 60]], boat: [75], goal: [335, 150], arches: [[165, 235, 158, 330]] },
    { id: '1-4', name: 'Under and Over', tip: 'The star is a bonus. Take it or leave it.', w: 430, sea: 155, ground: [[0, 60], [250, 60], [268, 176], [296, 176], [314, 60], [430, 60]], boat: [55], goal: [378, 142], arches: [[125, 185, 160, 320]], star: [282, 262] },
    { id: '1-5', name: 'High Harbour', tip: 'Bring the sea with you.', w: 430, sea: 150, ground: [[0, 60], [140, 60], [156, 130], [230, 130], [246, 200], [430, 204]], boat: [60], goal: [372, 222], star: [70, 84] },
  ] },
  { id: 'undercroft', name: 'The Undercroft', levels: [
    { id: '2-1', name: 'Prickly', tip: 'Urchins sink you. Go around.', w: 400, sea: 150, ground: [[0, 60], [150, 60], [180, 116], [220, 116], [250, 60], [400, 60]], boat: [65], goal: [345, 142], urchins: [[200, 130]], star: [200, 236] },
    { id: '2-2', name: 'Low Ceiling', w: 400, sea: 160, ground: [[0, 60], [400, 60]], boat: [60], goal: [348, 146], arches: [[170, 230, 196, 340]], urchins: [[185, 188], [215, 188]], star: [290, 236] },
    { id: '2-3', name: 'Over, Under', w: 460, sea: 155, ground: [[0, 60], [130, 60], [150, 130], [180, 130], [200, 60], [460, 60]], boat: [55], goal: [408, 142], urchins: [[165, 153], [300, 178], [300, 204], [300, 230]], star: [232, 92] },
    { id: '2-4', name: 'Bobbers', tip: 'Watch, then go.', w: 440, sea: 150, ground: [[0, 60], [440, 60]], boat: [50], goal: [388, 142], urchins: [[160, 150, 62, 4.2, 0], [275, 150, 62, 4.2, 0.5]], star: [218, 250] },
    { id: '2-5', name: 'The Needle', w: 470, sea: 150, ground: [[0, 60], [175, 60], [190, 172], [262, 172], [277, 60], [470, 60]], boat: [60], goal: [418, 140], arches: [[190, 262, 246, 372]], urchins: [[350, 150, 50, 4, 0]], star: [120, 84] },
  ] },
  { id: 'stairs', name: 'The Stairs', levels: [
    { id: '3-1', name: 'Ring the Bell', tip: 'Lift the sea to the bell.', w: 420, sea: 140, ground: [[0, 60], [420, 60]], boat: [150], goal: [365, 138], bells: [{ x: 65, y: 202, latch: true }], gates: [{ x: 260, top: 380, bell: 0 }], star: [190, 92] },
    { id: '3-2', name: 'Dry Dock', tip: 'No water, no boat. Pour some over the wall.', w: 440, sea: 150, ground: [[0, 60], [130, 60], [142, 176], [160, 176], [172, 90], [262, 90], [274, 176], [292, 176], [304, 60], [440, 60]], boat: [60], goal: [386, 142], pools: [[151, 283, 90]], star: [217, 112], watch: [217] },
    { id: '3-3', name: 'The Bowl', tip: 'A bowl keeps what you pour in it.', w: 440, sea: 145, ground: [[0, 190], [12, 190], [20, 110], [92, 110], [100, 190], [118, 190], [134, 60], [440, 60]], boat: [190], goal: [390, 140], pools: [[0, 109, 112]], bells: [{ x: 56, y: 154 }], gates: [{ x: 285, top: 380, bell: 0 }], star: [56, 230], watch: [56] },
    { id: '3-4', name: 'Locks', w: 460, sea: 140, ground: [[0, 60], [120, 60], [134, 182], [150, 182], [162, 116], [262, 116], [276, 232], [292, 232], [304, 180], [460, 180]], boat: [55], goal: [405, 206], pools: [[142, 284, 118], [284, 460, 182]], star: [212, 214], watch: [212, 380] },
    { id: '3-5', name: 'The Sieve', tip: 'This bowl leaks.', w: 460, sea: 150, ground: [[0, 196], [12, 196], [20, 110], [92, 110], [100, 190], [118, 190], [134, 60], [460, 60]], boat: [200], goal: [410, 140], pools: [[0, 109, 112]], bells: [{ x: 56, y: 140 }], gates: [{ x: 300, top: 380, bell: 0 }], leaks: [{ x: 74, to: 170, rate: 48 }], star: [230, 86], watch: [56] },
  ] },
  { id: 'white', name: 'The White', levels: [
    { id: '4-1', name: 'Hold Still', tip: 'Tap to freeze the sea. The boat can still move. Tap to thaw.', w: 480, sea: 145, frost: true, ground: [[0, 60], [480, 60]], boat: [130], goal: [430, 140], bells: [{ x: 65, y: 212 }], gates: [{ x: 320, top: 380, bell: 0 }], star: [170, 226] },
    { id: '4-2', name: 'Stopped Leak', w: 460, sea: 150, frost: true, ground: [[0, 196], [12, 196], [20, 110], [92, 110], [100, 186], [118, 186], [134, 60], [460, 60]], boat: [190], goal: [410, 140], pools: [[0, 109, 112]], bells: [{ x: 56, y: 150 }], gates: [{ x: 340, top: 380, bell: 0 }], leaks: [{ x: 68, w: 14, to: 170, rate: 240 }], star: [56, 232], watch: [56] },
    { id: '4-3', name: 'Caught Mid-Bob', tip: 'Ice holds everything.', w: 460, sea: 150, frost: true, ground: [[0, 60], [460, 60]], boat: [50], goal: [410, 140], urchins: [[150, 146, 60, 1.9, 0], [235, 146, 60, 1.9, 0.33], [320, 146, 60, 1.9, 0.66]], star: [278, 86] },
    { id: '4-4', name: 'The Right Moment', w: 500, sea: 145, frost: true, ground: [[0, 60], [500, 60]], boat: [140], goal: [450, 140], bells: [{ x: 60, y: 204 }], gates: [{ x: 262, top: 380, bell: 0 }], urchins: [[345, 140, 58, 3.4, 0]], star: [215, 86] },
    { id: '4-5', name: 'Frozen Fall', w: 500, sea: 150, frost: true, ground: [[0, 60], [120, 60], [134, 186], [152, 186], [164, 100], [300, 100], [314, 186], [332, 186], [346, 60], [500, 60]], boat: [55], goal: [450, 140], pools: [[143, 323, 100]], leaks: [{ x: 180, w: 104, to: 30, rate: 130 }], urchins: [[210, 104], [255, 104]], star: [232, 236], watch: [232] },
  ] },
  { id: 'embers', name: 'The Embers', levels: [
    { id: '5-1', name: 'Quench', tip: 'Water turns lava to stone.', w: 430, sea: 150, ground: [[0, 60], [130, 60], [146, 162], [270, 162], [286, 60], [430, 60]], boat: [60], goal: [380, 140], lava: [{ x: [152, 264] }], pools: [[146, 270, 162]], star: [208, 240] },
    { id: '5-2', name: 'Send the Sea First', w: 450, sea: 160, ground: [[0, 60], [120, 60], [134, 186], [152, 186], [164, 100], [270, 100], [284, 186], [302, 186], [316, 60], [450, 60]], boat: [60], goal: [398, 146], lava: [{ x: [166, 268] }], pools: [[143, 293, 100]], star: [217, 124], watch: [217] },
    { id: '5-3', name: 'New Ground', tip: 'Some stone swells as it cools.', w: 460, sea: 150, ground: [[0, 190], [12, 190], [20, 104], [100, 104], [106, 116], [140, 116], [150, 60], [460, 60]], boat: [262], goal: [410, 140], lava: [{ x: [106, 140], swell: 62, boil: 6 }], pools: [[0, 140, 106]], bells: [{ x: 56, y: 148 }], gates: [{ x: 310, top: 380, bell: 0 }], star: [56, 222], watch: [56] },
    { id: '5-4', name: 'Embers Wake', tip: 'This stone will not stay cool.', w: 470, sea: 150, ground: [[0, 60], [110, 60], [126, 166], [216, 166], [232, 60], [286, 60], [302, 166], [376, 166], [390, 60], [470, 60]], boat: [50], goal: [430, 140], lava: [{ x: [132, 210], remelt: 3 }, { x: [308, 370], remelt: 3 }], pools: [[126, 216, 166], [302, 376, 166]], star: [260, 84] },
    { id: '5-5', name: 'The Kiln', w: 500, sea: 155, ground: [[0, 190], [12, 190], [20, 110], [92, 110], [100, 178], [116, 178], [132, 60], [330, 60], [344, 172], [360, 172], [370, 112], [428, 112], [440, 60], [500, 60]], boat: [190], goal: [466, 146], lava: [{ x: [372, 426] }], pools: [[0, 108, 112], [352, 436, 112], [436, 500, 150]], bells: [{ x: 56, y: 146 }], gates: [{ x: 262, top: 380, bell: 0 }], star: [56, 226], watch: [56, 400] },
  ] },
  { id: 'eclipse', name: 'The Eclipse', levels: [
    { id: '6-1', name: 'The Wanderer', tip: 'The red moon lifts the sea too, but the boat only follows you.', w: 430, sea: 145, ground: [[0, 60], [200, 60], [216, 236], [240, 236], [256, 60], [430, 60]], boat: [70], goal: [380, 138], moon2: { x: [60, 370], period: 14, phase: 0.75, lift: 95 }, star: [330, 84] },
    { id: '6-2', name: 'Syzygy', tip: 'Two moons lift higher than one.', w: 450, sea: 140, ground: [[0, 60], [215, 60], [230, 318], [250, 318], [265, 60], [450, 60]], boat: [80], goal: [400, 134], moon2: { x: [70, 380], period: 14, phase: 0.75, lift: 200 }, star: [60, 84] },
    { id: '6-3', name: 'Bell-Ringer', tip: 'Let it do your ringing.', w: 480, sea: 145, ground: [[0, 60], [480, 60]], boat: [190], goal: [432, 138], moon2: { x: [50, 430], period: 16, phase: 0, lift: 130 }, bells: [{ x: 60, y: 186 }], gates: [{ x: 300, top: 380, bell: 0 }], star: [380, 246] },
    { id: '6-4', name: 'Stolen Tide', w: 480, sea: 145, frost: true, ground: [[0, 60], [215, 60], [230, 326], [250, 326], [265, 60], [480, 60]], boat: [80], goal: [432, 136], moon2: { x: [50, 430], period: 12, phase: 0.75, lift: 215 }, urchins: [[350, 150, 50, 3.6, 0]], star: [300, 84] },
    { id: '6-5', name: 'First Light', tip: 'Everything you know.', w: 520, sea: 150, frost: true, ground: [[0, 60], [270, 60], [286, 166], [346, 166], [362, 60], [520, 60]], boat: [150], goal: [472, 140], moon2: { x: [50, 470], period: 18, phase: 0.4, lift: 90 }, lava: [{ x: [290, 342], boil: 12 }], pools: [[278, 354, 166]], bells: [{ x: 60, y: 192 }], gates: [{ x: 240, top: 380, bell: 0 }], urchins: [[415, 150, 50, 4, 0]], star: [316, 240] },
  ] },
];
export const LEVELS = LANDS.flatMap((l, i) => l.levels.map((lv, j) => Object.assign(lv, { land: l.id, landIndex: i, index: i * 5 + j, stars: lv.star ? [lv.star] : [] })));
