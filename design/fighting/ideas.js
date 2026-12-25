// ---------- one small war for each idea. `rules` are the ones that are on, and the first is the idea itself
const RULES = {
  meet: 'Fight on the road',
  cross: 'Crossfire',
  run: 'Run-ups',
  missiles: 'Missiles',
  sizes: 'Ship sizes',
  lead: 'Lead ships',
  nerve: 'Nerve',
  tired: 'Tired crews',
  salvage: 'Salvage',
  grow: 'Worlds build ships',
  spend: 'Spend ore',
  convoys: 'Supply ships',
  siege: 'Sieges',
  parts: 'Body parts',
  fog: 'Fog',
};
const FIELD = {
  stars: {
    Home: [-17, 0, 3, 'us', { home: 'us' }],
    Ash: [-9, 7, 8],
    Birch: [-10, -6, -3],
    Cedar: [-1, 9, 2],
    Dune: [0, -3, 9],
    Ember: [-1, -8, -7],
    Fern: [9, 6, -4],
    Gale: [9, -6, 5],
    Den: [17, 0, -1, 'them', { home: 'them' }],
  },
  links: 'Home-Ash Home-Birch Ash-Cedar Ash-Dune Birch-Dune Birch-Ember Cedar-Fern Dune-Gale Dune-Cedar Ember-Gale Ember-Fern Fern-Den Gale-Den',
  goal: 7,
  take: 6,
};
const SCORPION = {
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
  goal: 10,
};

const IDEAS = [
  {
    id: 'road',
    group: 'Where fights happen',
    name: 'Fight on the road',
    rules: ['meet'],
    idea: 'Fleets that meet between stars fight there, so a road can be held or ambushed.',
    try: 'Hammer and Anvil are coming for Home by different roads, Hammer first. Click the middle of a line to wait there, and gang up on one before the other arrives.',
    catch: 'Fights could happen anywhere, so the map needs to make them easy to find.',
    stars: {
      Home: [-16, 0, 1, 'us', { home: 'us' }],
      High: [-3, 6, 10],
      Low: [-3, -6, -8],
      Fork: [8, 0, 1],
      Den: [17, 0, 1, 'them', { home: 'them' }],
    },
    links: 'Home-High Home-Low High-Fork Low-Fork Fork-Den',
    fleets: [
      ['us', 'First Fleet', 'Home', { line: 10 }],
      ['us', 'Second Fleet', 'Home', { line: 8 }],
      ['them', 'Hammer', 'Den', { line: 12 }],
      ['them', 'Anvil', 'Den', { line: 12 }],
    ],
    ai: () => {
      for (const f of W.fleets.filter((f) => f.side === 'them' && !f.sent && W.t > (f.name === 'Hammer' ? 1.5 : 6))) {
        f.sent = true;
        f.slow = 0.7;
        const via = W.stars.findIndex((s) => s.name === (f.name === 'Hammer' ? 'High' : 'Low'));
        send(f, via);
        f.way.push(0);
      }
      for (const f of W.fleets) if (f.side === 'them' && f.at !== null && !f.way.length && f.at !== 0 && f.sent) send(f, 0);
    },
    end: () => (home('us').own === 'them' ? 'lost' : undefined),
  },
  {
    id: 'crossfire',
    group: 'Where fights happen',
    name: 'Crossfire',
    rules: ['cross'],
    idea: 'A fleet attacked from two sides at once takes almost twice the damage.',
    try: 'Anvil outnumbers each of your fleets. Attack with one and you lose. Send both so that they arrive together from opposite sides.',
    catch: 'It rewards timing, so sending fleets to arrive together should take one order.',
    stars: { West: [-13, -2, 4, 'us'], Mid: [0, 0, 0, 'them'], East: [15, 3, -3, 'us'], North: [2, 9, 11], South: [-2, -7, -9] },
    links: 'West-Mid Mid-East West-North North-East Mid-North West-South South-Mid South-East',
    fleets: [
      ['us', 'First Fleet', 'West', { line: 10 }],
      ['us', 'Second Fleet', 'East', { line: 10 }],
      ['them', 'Anvil', 'Mid', { line: 18 }],
    ],
    ai: false,
  },
  {
    id: 'run-up',
    group: 'Where fights happen',
    name: 'Run-ups',
    rules: ['run'],
    idea: 'The further a fleet has flown without stopping, the harder it hits in the first few seconds.',
    try: 'Anvil is next door and stronger. Attack straight from Near and you lose. Go round to Far first, then charge the whole way in one order.',
    catch: 'Long detours could become the answer to everything. A fleet at full speed may need to be unable to stop.',
    stars: { Near: [5, -3, 3, 'us'], Den: [13, 2, -2, 'them'], One: [-3, 6, 9], Two: [-12, 4, 5], Far: [-18, -2, -3], Three: [-9, -5, -8] },
    links: 'Near-Den Near-One One-Two Two-Far Far-Three Three-Near',
    fleets: [
      ['us', 'First Fleet', 'Near', { line: 12 }],
      ['them', 'Anvil', 'Den', { line: 15 }],
    ],
    ai: false,
  },
  {
    id: 'missiles',
    group: 'Where fights happen',
    name: 'Missiles',
    rules: ['missiles', 'sizes'],
    idea: 'Fleets carry a few missile salvos that hit the next star over. Small ships shoot missiles down.',
    try: 'Press Missiles and then a neighbouring star. Soften Anvil up before you go in. Tongs has small ships as cover, so go and fight it instead.',
    catch: 'Shooting without risk gets dull, so salvos have to be few and slow to refill.',
    stars: { Home: [-15, 0, 2, 'us', { home: 'us' }], Gap: [-5, 3, 6, 'us'], Anvil: [6, 5, 9, 'them'], Tongs: [4, -5, -6, 'them'], Den: [15, 0, 1, 'them', { home: 'them' }] },
    links: 'Home-Gap Gap-Anvil Gap-Tongs Anvil-Den Tongs-Den Home-Tongs',
    fleets: [
      ['us', 'First Fleet', 'Gap', { line: 12 }],
      ['us', 'Second Fleet', 'Home', { line: 8 }],
      ['them', 'Anvil', 'Anvil', { line: 16 }],
      ['them', 'Tongs', 'Tongs', { line: 5, small: 8 }],
    ],
    ai: () => {
      for (const f of W.fleets.filter((f) => f.side === 'them' && f.at !== null && f.salvos >= 1 && W.t > 8)) {
        const to = next(f.at).find((i) => W.fleets.some((g) => g.side === 'us' && g.at === i));
        if (to !== undefined && Math.random() < 0.12) launch(f, to);
      }
    },
  },
  {
    id: 'sizes',
    group: 'What ships are',
    name: 'Ship sizes',
    rules: ['sizes'],
    idea: 'Small ships are fast and get under the guns of big ones. Big ships break lines. Line ships shoot down small ones.',
    try: 'You have one fleet of each size, and so do they. Pick who attacks whom.',
    catch: 'Rock, paper, scissors is solved the moment you see what the enemy has. It needs mixed fleets, or fog.',
    stars: { Swift: [-13, 5, 11, 'us'], Line: [-15, 0, 1, 'us'], Heavy: [-12, -5, -9, 'us'], Hub: [0, 0, 1], Top: [12, 5, 11, 'them'], Mid: [15, 0, 1, 'them'], Low: [12, -5, -9, 'them'] },
    links: 'Swift-Hub Line-Hub Heavy-Hub Hub-Top Hub-Mid Hub-Low Swift-Line Line-Heavy Top-Mid Mid-Low',
    fleets: [
      ['us', 'Small', 'Swift', { small: 20 }],
      ['us', 'Line', 'Line', { line: 10 }],
      ['us', 'Big', 'Heavy', { big: 3 }],
      ['them', 'Small', 'Top', { small: 20 }],
      ['them', 'Line', 'Mid', { line: 10 }],
      ['them', 'Big', 'Low', { big: 3 }],
    ],
    ai: false,
  },
  {
    id: 'lead-ship',
    group: 'What ships are',
    name: 'Lead ships',
    rules: ['lead', 'cross'],
    idea: 'Each fleet has a lead ship at the back, with a ring round it. Kill it and half the fleet scatters for good, while the rest runs for home.',
    try: 'Anvil is far bigger than you. Select both fleets, turn on Aim at the lead, and come from both sides, where nothing screens it.',
    catch: 'One lucky shot can decide a fight. Aiming for the lead costs damage here, so that it is a choice.',
    stars: { West: [-13, 3, 5, 'us'], Mid: [0, 0, 0, 'them'], East: [12, -3, -5], South: [-4, -8, -9, 'us'], Den: [8, 6, 12, 'them', { home: 'them' }] },
    links: 'West-Mid Mid-East West-South South-East South-Mid Mid-Den East-Den',
    fleets: [
      ['us', 'First Fleet', 'West', { line: 11 }],
      ['us', 'Second Fleet', 'South', { line: 8 }],
      ['them', 'Anvil', 'Mid', { line: 24 }],
    ],
    ai: false,
  },
  {
    id: 'nerve',
    group: 'What ships are',
    name: 'Nerve',
    rules: ['nerve', 'cross'],
    idea: 'Fleets break and run before they are destroyed. Losses and crossfire wear nerve down, and one fleet running shakes the others near it.',
    try: 'The line under each fleet is its nerve. Gang up on the end of their line and watch the rest go.',
    catch: 'Beaten fleets come back, so wars last longer unless you chase them down.',
    stars: { Left: [-10, 5, 10, 'us'], Centre: [-12, 0, 0, 'us'], Right: [-9, -5, -10, 'us'], Hammer: [2, 5, 9, 'them'], Anvil: [3, 0, 0, 'them'], Tongs: [2, -5, -9, 'them'], Den: [15, 0, 1, 'them', { home: 'them' }] },
    links: 'Left-Centre Centre-Right Hammer-Anvil Anvil-Tongs Left-Hammer Centre-Anvil Right-Tongs Hammer-Den Anvil-Den Tongs-Den',
    fleets: [
      ['us', 'First Fleet', 'Left', { line: 9 }],
      ['us', 'Second Fleet', 'Centre', { line: 9 }],
      ['us', 'Third Fleet', 'Right', { line: 9 }],
      ['them', 'Hammer', 'Hammer', { line: 10 }],
      ['them', 'Anvil', 'Anvil', { line: 10 }],
      ['them', 'Tongs', 'Tongs', { line: 10 }],
    ],
    ai: () => {
      for (const f of W.fleets.filter((f) => f.side === 'them' && !f.rout && f.at !== null && !f.way.length && !foes(f).length && W.t > 10))
        if (Math.random() < 0.08) send(f, pick(next(f.at)));
    },
  },
  {
    id: 'tired',
    group: 'What ships are',
    name: 'Tired crews',
    rules: ['tired'],
    idea: 'Fresh ships hit hard, and tire as they fight. Pull a fleet out to rest it, and send the next one in.',
    try: 'Everyone fights over Mid. The line under a fleet is how fresh it is. Swap your fleets in and out so that a fresh one is always there.',
    catch: 'It keeps you busy in every fight, which may be too much with several at once.',
    stars: { Rest: [-13, 0, 3, 'us', { home: 'us' }], Up: [-9, 6, 11, 'us'], Down: [-9, -6, -8, 'us'], Mid: [0, 0, 1], Den: [13, 0, 1, 'them', { home: 'them' }], Over: [9, 6, 10, 'them'], Under: [9, -6, -9, 'them'] },
    links: 'Rest-Mid Up-Mid Down-Mid Mid-Den Mid-Over Mid-Under Rest-Up Rest-Down Den-Over Den-Under',
    fleets: [
      ['us', 'First Fleet', 'Up', { line: 9 }],
      ['us', 'Second Fleet', 'Rest', { line: 9 }],
      ['us', 'Third Fleet', 'Down', { line: 9 }],
      ['them', 'Hammer', 'Over', { line: 8 }],
      ['them', 'Anvil', 'Den', { line: 8 }],
      ['them', 'Tongs', 'Under', { line: 8 }],
    ],
    ai: () => {
      const theirs = W.fleets.filter((f) => f.side === 'them'),
        mid = W.stars.findIndex((s) => s.name === 'Mid');
      for (const f of theirs) if (f.at === mid && f.tired > 0.8 && !f.way.length) send(f, pick(next(mid).filter((i) => W.stars[i].own === 'them')));
      const going = theirs.some((f) => (f.at === mid && !f.leave) || f.way.at(-1) === mid);
      if (!going) {
        const f = theirs.filter((f) => f.at !== null && !f.way.length).sort((a, b) => a.tired - b.tired || might(b) - might(a))[0];
        if (f && f.tired < 0.35) send(f, mid);
      }
    },
  },
  {
    id: 'salvage',
    group: 'What ships are',
    name: 'Salvage',
    rules: ['salvage'],
    idea: 'More than half of the ships that go down are left drifting. Whoever holds the field afterwards tows them in as their own.',
    try: 'Win a fight and stay for the wrecks. Three enemy fleets are smaller than yours, so take them one at a time.',
    catch: 'Winners get stronger, so an early win can decide the war. It does make every battlefield worth holding.',
    ...FIELD,
    fleets: [
      ['us', 'First Fleet', 'Home', { line: 12 }],
      ['us', 'Second Fleet', 'Home', { line: 8 }],
      ['them', 'Hammer', 'Dune', { line: 8 }],
      ['them', 'Anvil', 'Fern', { line: 9 }],
      ['them', 'Tongs', 'Den', { line: 11 }],
    ],
    goal: 0,
    ai: () => {
      if (W.t > 25) for (const f of W.fleets.filter((f) => f.side === 'them' && f.at !== null && !f.way.length && !foes(f).length)) if (Math.random() < 0.1) send(f, pick(next(f.at)));
    },
  },
  {
    id: 'growth',
    group: 'What worlds are for',
    name: 'Worlds build ships',
    rules: ['grow'],
    idea: 'Every world builds ships, and faster the nearer it is to your home. The dashes round a star fill up as the next ship nears.',
    try: 'Spread out and take empty worlds before they do. New ships join whatever fleet is there, or wait for you.',
    catch: 'Whoever is ahead gets further ahead. Building faster near home pulls the other way.',
    ...FIELD,
    fleets: [
      ['us', 'First Fleet', 'Home', { line: 7 }],
      ['us', 'Second Fleet', 'Home', { line: 5 }],
      ['them', 'Hammer', 'Den', { line: 7 }],
      ['them', 'Anvil', 'Den', { line: 5 }],
    ],
  },
  {
    id: 'spend',
    group: 'What worlds are for',
    name: 'Spend ore',
    rules: ['spend', 'sizes'],
    idea: 'Worlds bring in ore, and you choose what it becomes: small, line or big ships, or guns, mines or a shield for a star.',
    try: 'Click a star you hold, with no fleet selected, and pick what to build there. Look at what they have before you choose.',
    catch: 'It is a second game to look after. A commander could suggest what to build, the way they pitch plans.',
    ...FIELD,
    fleets: [
      ['us', 'First Fleet', 'Home', { line: 6 }],
      ['us', 'Second Fleet', 'Home', { small: 6 }],
      ['them', 'Hammer', 'Den', { line: 6 }],
      ['them', 'Anvil', 'Den', { small: 6 }],
    ],
  },
  {
    id: 'defences',
    group: 'What worlds are for',
    name: 'Defences',
    rules: ['forts', 'sizes'],
    idea: 'Guns tear up big ships but miss small ones. Mines catch small and big ones, but line ships sweep them. Only big ships break a shield.',
    try: 'Three worlds have one defence each and no fleet. Send the right fleet to the right world.',
    catch: 'Like ship sizes, there is one right answer. A world with two defences would be more of a puzzle.',
    stars: { Swift: [-13, 5, 10, 'us'], Line: [-15, 0, 1, 'us'], Heavy: [-12, -5, -8, 'us'], Hub: [0, 0, 1], Mines: [12, 5, 11, 'them', { fort: 'mines' }], Shield: [15, 0, 1, 'them', { fort: 'shield' }], Guns: [12, -5, -9, 'them', { fort: 'guns' }] },
    links: 'Swift-Hub Line-Hub Heavy-Hub Hub-Mines Hub-Shield Hub-Guns Swift-Line Line-Heavy',
    fleets: [
      ['us', 'Small', 'Swift', { small: 16 }],
      ['us', 'Line', 'Line', { line: 10 }],
      ['us', 'Big', 'Heavy', { big: 3 }],
      ['them', 'Tongs', 'Shield', { line: 6 }],
    ],
    ai: false,
  },
  {
    id: 'supply-ships',
    group: 'What worlds are for',
    name: 'Supply ships',
    rules: ['convoys', 'meet'],
    idea: 'Worlds send ore home on slow ships along the links. Ore that gets home becomes warships, and ore you catch is yours.',
    try: 'Click the middle of a red link to sit on it and rob whatever comes past. Keep something near your own roads.',
    catch: 'Raiding is fun, but guarding is a chore. Escorts may need to be automatic.',
    stars: { ...FIELD.stars, Ash: [-9, 7, 8, 'us'], Birch: [-10, -6, -3, 'us'], Fern: [9, 6, -4, 'them'], Gale: [9, -6, 5, 'them'], Dune: [0, -3, 9, 'them'], Ember: [-1, -8, -7, 'us'] },
    links: FIELD.links,
    goal: 7,
    take: 6,
    fleets: [
      ['us', 'First Fleet', 'Home', { line: 9 }],
      ['us', 'Raiders', 'Ember', { small: 8 }],
      ['them', 'Hammer', 'Den', { line: 9 }],
      ['them', 'Anvil', 'Dune', { small: 8 }],
    ],
  },
  {
    id: 'siege',
    group: 'What worlds are for',
    name: 'Sieges',
    rules: ['siege'],
    idea: 'A fortress repairs itself for as long as it is linked to its home. Cut the links and it wastes away.',
    try: 'The Rock is too strong to storm. Take the stars behind it, on both roads, and wait for its ring to run down.',
    catch: 'It is the connected groups you liked, with a clear reward. Waiting has to be short or tense.',
    stars: { Home: [-16, 0, 1, 'us', { home: 'us' }], Rock: [0, 0, 1, 'them', { fort: 'guns', strong: 400 }], Upper: [2, 7, 11], Lower: [1, -7, -9], Hook: [9, 4, 6, 'them'], Notch: [9, -4, -4, 'them'], Den: [17, 0, 1, 'them', { home: 'them' }] },
    links: 'Home-Rock Home-Upper Home-Lower Upper-Hook Lower-Notch Rock-Hook Rock-Notch Hook-Den Notch-Den',
    fleets: [
      ['us', 'First Fleet', 'Home', { line: 10 }],
      ['us', 'Second Fleet', 'Home', { line: 10 }],
      ['us', 'Third Fleet', 'Home', { line: 8 }],
      ['them', 'Hammer', 'Hook', { line: 5 }],
      ['them', 'Tongs', 'Notch', { line: 5 }],
      ['them', 'Anvil', 'Den', { line: 9 }],
    ],
    ai: () => {
      const anvil = W.fleets.find((f) => f.name === 'Anvil' && !f.sent);
      if (anvil && W.t > 45) {
        anvil.sent = true;
        send(anvil, pick(next(anvil.at)));
      }
    },
    end: () => (W.stars.find((s) => s.name === 'Rock').own === 'us' ? 'won' : undefined),
  },
  {
    id: 'body-parts',
    group: 'What worlds are for',
    name: 'Body parts',
    rules: ['parts', 'grow'],
    idea: 'Hold every star of a part and you get what it does. Claws hit harder, legs fly faster, the back repairs, the head builds, and the tail stings.',
    try: 'You start with three of the five tail stars. Take T4 and T5, press Sting, and then a star with an enemy on it.',
    catch: 'It gives every creature its own war, and a reason to want a whole part. The powers have to be easy to remember.',
    ...SCORPION,
    fleets: [
      ['us', 'First Fleet', 'T2', { line: 9 }],
      ['us', 'Second Fleet', 'T1', { line: 9 }],
      ['us', 'Third Fleet', 'T3', { line: 6 }],
      ['them', 'Hammer', 'C1', { line: 8 }],
      ['them', 'Anvil', 'H1', { line: 9 }],
      ['them', 'Tongs', 'C2', { line: 8 }],
    ],
  },
  {
    id: 'decoys',
    group: 'What you know',
    name: 'Fog and decoys',
    rules: ['fog'],
    idea: 'You only see what a fleet is made of when it is close. Either side can send a decoy that looks real until it is touched.',
    try: 'Three fleets are coming, one for each of your outer stars, and only one is real. Send the scouts to look, then meet it with everything. Lose any star and you lose.',
    catch: 'Fog makes bluffing possible, but it hides the war you came to watch.',
    stars: { Home: [-15, 0, 1, 'us', { home: 'us' }], High: [-3, 5, 11, 'us'], Mid: [-2, 0, 1, 'us'], Low: [-3, -5, -9, 'us'], Up: [10, 5, 11, 'them'], Den: [15, 0, 1, 'them', { home: 'them' }], Down: [10, -5, -9, 'them'] },
    links: 'Home-High Home-Mid Home-Low High-Up Mid-Den Low-Down Up-Den Den-Down High-Mid Mid-Low',
    fleets: [
      ['us', 'First Fleet', 'Home', { line: 12 }],
      ['us', 'Scouts', 'Mid', { small: 4 }],
      ['them', '?', 'Up', { line: 11 }],
      ['them', '?', 'Den', { line: 11 }],
      ['them', '?', 'Down', { line: 11 }],
    ],
    start: () => {
      const l = W.fleets.filter((f) => f.side === 'them'),
        real = pick(l);
      for (const f of l) {
        f.slow = 0.32;
        if (f !== real) Object.assign(f, { fake: true, ships: f.ships.map((s) => ({ ...s, fake: true })) });
      }
    },
    ai: () => {
      if (W.t > 2) for (const f of W.fleets.filter((f) => f.side === 'them' && f.at !== null && !f.way.length && !foes(f).length && W.stars[f.at].own === 'them')) send(f, next(f.at).find((i) => W.stars[i].own === 'us') ?? f.at);
    },
    end: () => (W.stars.filter((s) => s.own === 'us').length < 4 ? 'lost' : !W.fleets.some((f) => f.side === 'them' && !f.fake) ? 'won' : undefined),
  },
  {
    id: 'mix',
    group: 'All together',
    name: 'Mix your own',
    rules: ['grow', 'meet', 'lead', 'cross'],
    idea: 'The scorpion, with whichever rules you want. Tick them below, and the war starts again.',
    try: 'Start with two or three. Rules that only change numbers will feel weaker than ones that change what you do.',
    catch: 'Nothing here is balanced for combinations.',
    mix: true,
    ...SCORPION,
    fleets: [
      ['us', 'First Fleet', 'T2', { line: 9 }],
      ['us', 'Second Fleet', 'T1', { line: 5, small: 6 }],
      ['us', 'Third Fleet', 'T3', { line: 4, big: 1 }],
      ['them', 'Hammer', 'C1', { line: 5, small: 5 }],
      ['them', 'Anvil', 'H1', { line: 9 }],
      ['them', 'Tongs', 'C2', { line: 4, big: 1 }],
    ],
  },
];
