// A tiny seeded random source, so the Reach is the same every visit and the
// screenshot scenes replay exactly. Mulberry32: small, fast, good enough for
// scattering stars and asteroids. Nothing in the game rolls Math.random().
export function createRandom(seed) {
  let a = seed >>> 0;
  function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    range(lo, hi) { return lo + (hi - lo) * next(); },
    int(lo, hi) { return Math.floor(lo + (hi - lo + 1) * next()); },
    pick(list) { return list[Math.floor(next() * list.length)]; },
    angle() { return next() * Math.PI * 2; },
  };
}
