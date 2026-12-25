// ---------- the war for a sector. Stars are [across, away, up, whose, more]
const FLOWS = { near: 'The nearest lead', even: 'Share out evenly', fight: 'Where the fight is' };

const SECTOR = {
  id: 'sector',
  ease: 0.85, // how fast the enemy builds, next to you
  name: 'The whole sector',
  idea: 'Your leads fly straight to any system they like. Links are only for supply: small ships travel along them to reach your leads, and a system cut off from home wastes away.',
  try: 'Take the enemy home, H1. Fly a lead past their front to a system behind it, and what it cuts off stops getting ships. Yours will too if you go where no link follows.',
  stars: {
    T2: [-18, 3, 9, 'us', { home: 'us' }],
    T1: [-13, 0, 4, 'us'],
    T3: [-19, 4, 16, 'us'],
    T5: [-7, 5, 17],
    T4: [-12, 2, 19],
    L1: [2, 8, -7],
    L4: [-11, -9, -7],
    B1: [1, -2, 1],
    B2: [-6, -1, 1],
    L3: [-11, 7, -7],
    L2: [1, -11, -7],
    C1: [12, 7, 3, 'them'],
    H1: [8, -3, -1, 'them', { home: 'them' }],
    C2: [16, -8, 0, 'them'],
  },
  links: 'C1-H1 C2-H1 H1-B1 B1-B2 B2-T1 T1-T2 T2-T3 T3-T4 T4-T5 L1-B1 L1-B2 L2-B1 L2-B2 L3-B2 L3-T1 L4-B2 L4-T1',
  leads: [
    ['us', 'First', 'T2', 7],
    ['us', 'Second', 'T1', 7],
    ['us', 'Third', 'T3', 4],
    ['them', 'Hammer', 'C1', 6],
    ['them', 'Anvil', 'H1', 6],
    ['them', 'Tongs', 'C2', 6],
  ],
};
