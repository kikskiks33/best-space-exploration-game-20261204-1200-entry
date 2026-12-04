// The chart: every place in the Reach worth flying to, what the survey
// pays for it, and what the pilot finds there. Positions are seeded, so the
// map never shuffles between visits — a pilot can learn it, and a screenshot
// can replay it.
export const SECTOR = { width: 6400, height: 4200 };
export const MISSION_SECONDS = 720; // twelve minutes on the clock
export const RELICS_NEEDED = 3;

const CHART = [
  {
    id: 'depot', name: 'Harborlight Station', kind: 'station', x: 820, y: 2050, radius: 64,
    color: '#ffd76a', credits: 0, scanSeconds: 1.0,
    find: 'Home berth. Dock here to refuel and patch the hull — the crew leaves the coffee on.',
    detail: 'The depot keeps the lights on for every survey skiff that limps home.',
  },
  {
    id: 'ember', name: 'Ember', kind: 'lava', x: 1560, y: 880, radius: 78,
    color: '#ff7a4d', credits: 120, scanSeconds: 1.6,
    find: 'A lava world, still cooling. Rivers of melt glow through the dark side.',
    detail: 'Geothermal readings off the scale — the first good ore claim of the survey.',
  },
  {
    id: 'tethys', name: 'Tethys', kind: 'ice', x: 2980, y: 640, radius: 66,
    color: '#bfe9ff', credits: 140, scanSeconds: 1.6,
    find: 'An ice moon, cracked like old glass. Water ice under the crust — fuel, if you scoop it.',
    detail: 'Scanning Tethys teaches the skiff to crack ice: scooping now works at the gas giant too.',
  },
  {
    id: 'vireo', name: 'Vireo', kind: 'jungle', x: 4280, y: 1180, radius: 92,
    color: '#7ddb8a', credits: 180, scanSeconds: 1.6,
    find: 'A green world under cloud. Something down there photosynthesises — and something sings back.',
    detail: 'First living world on the charts. The xenobiologists will fight over this one.',
  },
  {
    id: 'kargath', name: 'Kargath', kind: 'gas', x: 5280, y: 2460, radius: 150,
    color: '#e8b06a', credits: 160, scanSeconds: 1.8,
    find: 'A ringed giant, banded amber and rust. Skim its upper clouds and the tanks fill themselves.',
    detail: 'Hydrogen, free for the taking — fly slow through the cloud tops to scoop.',
  },
  {
    id: 'meridian', name: 'SS Meridian', kind: 'derelict', x: 3560, y: 3060, radius: 58,
    color: '#c9a7ff', credits: 220, scanSeconds: 1.8,
    find: 'A colony ship, dead forty years. Her log ends mid-sentence — but her hold is full of parts.',
    detail: 'Salvage from the Meridian patches the hull and stocks the spares locker.',
  },
  {
    id: 'monolith', name: 'The Monolith', kind: 'relic', x: 1820, y: 3320, radius: 46,
    color: '#8ff0e4', credits: 200, scanSeconds: 2.0,
    find: 'A black slab, older than the sector, humming a single low note. It is pointing somewhere.',
    detail: 'Relic signal 1 of 3 — the Monolith’s note triangulates with the others.',
  },
  {
    id: 'choir', name: 'Choir Stones', kind: 'relic', x: 5800, y: 3400, radius: 46,
    color: '#8ff0e4', credits: 200, scanSeconds: 2.0,
    find: 'Standing stones that ring when the sun hits them. They are singing in harmony with the Monolith.',
    detail: 'Relic signal 2 of 3 — two points make a line. One more and the Beacon shows itself.',
  },
  {
    id: 'spire', name: 'Drowned Spire', kind: 'relic', x: 4740, y: 3640, radius: 46,
    color: '#8ff0e4', credits: 200, scanSeconds: 2.0,
    find: 'A spire under a shallow sea, lit from inside. Its light blinks in the same rhythm as the stones.',
    detail: 'Relic signal 3 of 3 — triangulation complete. The Ancient Beacon is on the charts now.',
  },
];

export function createSector(random) {
  const bodies = CHART.map((d) => ({
    ...d,
    x: d.x + random.range(-60, 60),
    y: d.y + random.range(-60, 60),
    charted: false,
    // craters / bands / speckles, fixed per body so it draws the same every frame
    marks: Array.from({ length: d.kind === 'gas' ? 0 : 9 }, () => ({
      a: random.angle(), r: random.range(0.15, 0.8), s: random.range(0.05, 0.16),
    })),
    ringTilt: d.kind === 'gas' ? random.range(-0.35, 0.35) : 0,
  }));

  const beacon = {
    id: 'beacon', name: 'The Ancient Beacon', kind: 'beacon',
    x: 3220, y: 1820, radius: 52, color: '#ffe27a', credits: 500, scanSeconds: 2.2,
    charted: false, revealed: false,
    find: 'The Ancient Beacon — a doorway, asleep for ten thousand years, waking up as you watch.',
    detail: 'Survey complete. The Reach finally has a name on every world, and a door to somewhere else.',
  };

  // Two asteroid belts, drifting slowly inside their own patch of sky, each
  // rock a lopsided polygon. They stay in their belts — a pilot who reads
  // the map can fly around them, and a careless one learns the price.
  const rocks = [];
  const belts = [
    { cx: 2000, cy: 1900, hx: 700, hy: 260 },
    { cx: 4900, cy: 1500, hx: 700, hy: 260 },
  ];
  for (let i = 0; i < 46; i += 1) {
    const belt = belts[i < 24 ? 0 : 1];
    rocks.push({
      x: belt.cx + random.range(-belt.hx, belt.hx),
      y: belt.cy + random.range(-belt.hy, belt.hy),
      bx: belt.cx, by: belt.cy, hx: belt.hx, hy: belt.hy,
      radius: random.range(14, 42),
      vx: random.range(-6, 6), vy: random.range(-5, 5),
      spin: random.range(-0.4, 0.4), angle: random.angle(),
      verts: Array.from({ length: 8 }, (_, k) => {
        const a = (k / 8) * Math.PI * 2;
        return { a, r: random.range(0.7, 1.05) };
      }),
    });
  }

  // Parallax starfield: three depths, so the sky moves when you fly.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [260, 150, 70][layer];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: random.range(0, SECTOR.width), y: random.range(0, SECTOR.height),
        depth: 0.25 + layer * 0.25, size: random.range(0.6, 1.8 + layer * 0.7),
        twinkle: random.range(0, Math.PI * 2),
      });
    }
  }

  const nebulae = [
    { x: 1200, y: 900, r: 900, color: '88, 60, 160' },
    { x: 5200, y: 3200, r: 1000, color: '30, 90, 130' },
    { x: 3300, y: 3300, r: 750, color: '150, 60, 70' },
  ];

  return {
    bodies, beacon, rocks, stars, nebulae,
    chartedCount() {
      return bodies.filter((b) => b.charted).length + (beacon.charted ? 1 : 0);
    },
    totalSites() { return bodies.length + 1; },
    relicsFound() {
      return bodies.filter((b) => b.kind === 'relic' && b.charted).length;
    },
  };
}
