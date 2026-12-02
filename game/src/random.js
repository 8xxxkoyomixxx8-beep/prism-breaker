// A tiny seeded random generator (mulberry32). The game seeds it per run, so a
// staged scene or a replayed run unfolds exactly the same way every time.

export function makeRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + next() * (max - min),
    int: (min, max) => Math.floor(min + next() * (max - min + 1)),
    pick: (items) => items[Math.floor(next() * items.length)],
    chance: (p) => next() < p,
  };
}

// Weighted pick from a { kind: { weight } } table, used for power-up drops.
export function pickWeighted(random, table) {
  let total = 0;
  for (const key of Object.keys(table)) total += table[key].weight;
  let roll = random.next() * total;
  for (const key of Object.keys(table)) {
    roll -= table[key].weight;
    if (roll <= 0) return key;
  }
  return Object.keys(table)[0];
}
