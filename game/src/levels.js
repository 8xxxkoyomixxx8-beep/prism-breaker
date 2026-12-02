// Wave layouts for Prism Breaker. Each pattern is a string map, one character
// per brick slot: '.' empty, 'N' normal (1 hit), 'T' tough (2 hits),
// 'S' steel (unbreakable, blocks the ball), 'X' explosive (blasts its
// neighbours when it breaks). Maps are 12 columns wide, matching config.

const PATTERNS = [
  // Wave 1 — the Rainbow Wall: six full rows, an easy read of every colour.
  [
    'NNNNNNNNNNNN',
    'NNNNNNNNNNNN',
    'NNNNNNNNNNNN',
    'NNNNNNNNNNNN',
    'NNNNNNNNNNNN',
    'NNNNNNNNNNNN',
  ],
  // Wave 2 — Checker Drift: a checkerboard with a tough spine down the middle.
  [
    'N.N.NTTN.N.N',
    '.N.N.NTN.N..',
    'N.N.NTTN.N.N',
    '.N.N.NTN.N..',
    'N.N.NTTN.N.N',
    '.N.N.NTN.N..',
    'N.N.NTTN.N.N',
  ],
  // Wave 3 — the Diamond Vault: a diamond of normals around a tough core,
  // steel studs at the corners and two explosives buried in the shoulders.
  [
    'S....NN....S',
    '....NNNN....',
    '...NNXXNN...',
    '..NNNTTNNN..',
    '...NNTTNN...',
    '....NNNN....',
    'S....NN....S',
  ],
  // Wave 4 — Twin Towers: two columns to besiege, explosives at their feet,
  // and a tough bridge joining them that is worth fighting over.
  [
    'NNN......NNN',
    'NTN......NTN',
    'NTN..TT..NTN',
    'NTN..TT..NTN',
    'NXT......TXN',
    'NNN......NNN',
    '.N........N.',
  ],
  // Wave 5 — the Pyramid: a stepped pyramid, tough spine, explosive heart.
  [
    '.....TT.....',
    '....NTTN....',
    '...NNTTNN...',
    '..NNNXXNNN..',
    '.NNNNTTNNNN.',
    'NNNNNNNNNNNN',
    'N.N.N..N.N.N',
  ],
  // Wave 6 — the Fortress Ring: a steel-studded ring with a guarded core;
  // the only way in is through the explosives on the ring's lower arc.
  [
    '..SSSSSSSS..',
    '.SNNNNNNNNS.',
    'SN..TTTT..NS',
    'SN..TXXT..NS',
    'SN..TTTT..NS',
    '.SNNNXXNNNS.',
    '..SSSSSSSS..',
  ],
];

export const BRICK_TYPES = {
  N: { hp: 1, steel: false, explosive: false },
  T: { hp: 2, steel: false, explosive: false },
  S: { hp: Infinity, steel: true, explosive: false },
  X: { hp: 1, steel: false, explosive: true },
};

// Build the brick list for a wave (1-based). Past the last pattern the maps
// cycle, mirrored on alternate laps so a long run keeps changing shape.
export function buildWave(wave) {
  const index = (wave - 1) % PATTERNS.length;
  const lap = Math.floor((wave - 1) / PATTERNS.length);
  const rows = PATTERNS[index].map((row) => (lap % 2 === 1 ? [...row].reverse().join('') : row));
  const bricks = [];
  rows.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      if (ch === '.') return;
      const type = BRICK_TYPES[ch];
      bricks.push({
        col: c,
        row: r,
        kind: ch,
        hp: type.hp,
        maxHp: type.hp,
        steel: type.steel,
        explosive: type.explosive,
        alive: true,
        flash: 0,
      });
    });
  });
  return bricks;
}

// Bricks that can be destroyed; a wave is clear when none of these remain.
export function breakableCount(bricks) {
  return bricks.filter((b) => b.alive && !b.steel).length;
}
