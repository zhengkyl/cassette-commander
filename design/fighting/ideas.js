// ---------- the fights on the page. Stars are [across, away, up, whose, more]. `fixed` ones build nothing new
const FLOWS = { near: 'The nearest lead', even: 'Share out evenly', fight: 'Where the fight is' };

const FIGHTS = [
  {
    id: 'together',
    ease: 0.85, // how fast the enemy builds, next to you
    name: 'All together',
    idea: 'You command three lead ships and nothing else. Planets build small ships, which fly along your links and gather round your leads by themselves.',
    try: 'Take the enemy home, H1. Attack with two leads selected and they come in from different sides. Go past your own links and no small ships will follow.',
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
  },
  {
    id: 'road',
    name: 'Fight on the road',
    idea: 'Fleets that meet between stars fight there, so a road can be held or ambushed.',
    try: 'Hammer and Anvil are coming for Home by different roads, Hammer first. Click the middle of a line to wait there, and gang up on one before the other arrives.',
    fixed: true,
    stars: { Home: [-16, 0, 1, 'us', { home: 'us', level: 0 }], High: [-3, 6, 10], Low: [-3, -6, -8], Fork: [8, 0, 1], Den: [17, 0, 1, 'them', { home: 'them' }] },
    links: 'Home-High Home-Low High-Fork Low-Fork Fork-Den',
    leads: [
      ['us', 'First', 'Home', 10],
      ['us', 'Second', 'Home', 7],
      ['them', 'Hammer', 'Den', 14],
      ['them', 'Anvil', 'Den', 13],
    ],
    ai: () => {
      for (const f of leads('them')) {
        if (f.sent || W.t < (f.name === 'Hammer' ? 1 : 5)) continue;
        f.sent = true;
        send([f], W.stars.findIndex((s) => s.name === (f.name === 'Hammer' ? 'High' : 'Low')));
        f.way.push(0);
      }
      for (const f of leads('them')) if (f.sent && f.at && !f.way.length && !foes(f).length) send([f], 0);
    },
    end: () => (home('us').own === 'them' ? 'lost' : leads('them').length ? undefined : 'won'),
  },
  {
    id: 'crossfire',
    name: 'Crossfire',
    idea: 'A fleet attacked from two sides at once takes almost twice the damage, and its lead ship is no longer screened.',
    try: 'Anvil outnumbers each of your leads. Select both and send them with one order. They time it so that they arrive together, from different sides.',
    fixed: true,
    ai: null,
    stars: { West: [-14, 0, 3, 'us', { home: 'us', level: 0 }], North: [0, 10, 10], Mid: [0, 0, 0], South: [-2, -10, -9], East: [14, 1, -1] },
    links: 'West-Mid East-Mid West-North North-East West-South South-East North-Mid South-Mid',
    leads: [
      ['us', 'First', 'West', 9],
      ['us', 'Second', 'North', 9],
      ['them', 'Anvil', 'Mid', 18],
    ],
  },
  {
    id: 'planets',
    name: 'Planet defences',
    idea: 'A planet is low, medium or high, shown by one, two or three rings. More rings mean more health and more damage. It gets a ring for each neighbour on its side, so taking the stars round it weakens it.',
    try: 'Rock has three rings. Go straight at it and it hurts. Take Upper and Lower first and it drops to one.',
    fixed: true,
    ai: null,
    stars: { Home: [-15, 0, 1, 'us', { home: 'us' }], Upper: [-3, 5, 10, 'them'], Rock: [0, 0, 0, 'them'], Lower: [-3, -5, -9, 'them'], Den: [13, 0, 1, 'them', { home: 'them', level: 0 }] },
    links: 'Home-Upper Home-Lower Home-Rock Upper-Rock Lower-Rock Rock-Den',
    leads: [
      ['us', 'First', 'Home', 9],
      ['us', 'Second', 'Home', 8],
      ['them', 'Anvil', 'Rock', 11],
    ],
    end: () => (W.stars[2].own === 'us' ? 'won' : leads('us').length ? undefined : 'lost'),
  },
  {
    id: 'supply',
    name: 'Cut the supply',
    idea: 'A planet repairs itself while its links reach home, and small ships only fly along those links. Cut it off and it wastes away with nobody coming to help.',
    try: 'Rock is too strong to storm and its small ships keep coming. Sit on Hook, or in the middle of the road behind Rock, and wait for the rings to run down.',
    ai: () => {
      const f = leads('them').find((f) => f.name === 'Anvil');
      if (f && f.ships.length > 11 && !f.way.length && !foes(f).length && Math.random() < 0.08) send([f], W.stars.findIndex((s) => s.name === 'Hook'));
    },
    stars: { Home: [-16, 0, 1, 'us', { home: 'us' }], Rock: [-3, 0, 0, 'them', { level: 2 }], Pass: [-1, -9, 8], Hook: [7, 0, 2, 'them', { level: 0 }], Den: [16, 0, 1, 'them', { home: 'them' }] },
    links: 'Home-Rock Home-Pass Pass-Hook Rock-Hook Hook-Den',
    leads: [
      ['us', 'First', 'Home', 7],
      ['us', 'Second', 'Home', 5],
      ['them', 'Hammer', 'Rock', 8],
      ['them', 'Anvil', 'Den', 4],
    ],
    end: () => (W.stars[1].own === 'us' ? 'won' : home('us').own === 'them' ? 'lost' : undefined),
  },
];
