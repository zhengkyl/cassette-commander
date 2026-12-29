// The page in a real browser: the camera rules, orders by mouse, panels, saved settings and the built site
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { type Browser, type BrowserContext, chromium, type Page } from 'playwright';
import { build, createServer, preview, type PreviewServer, type ViteDevServer } from 'vite';

// the dev server hands out each module once, so a test can import the very ones the game is running on
type Game = typeof import('../src/view/camera.ts') &
  typeof import('../src/view/flight.ts') &
  typeof import('../src/view/marks.ts') &
  typeof import('../src/view/mesh.ts') &
  typeof import('../src/view/stage.ts') &
  typeof import('../src/war/fleets.ts') &
  typeof import('../src/war/galaxy.ts') &
  typeof import('../src/war/milkyway.ts') &
  typeof import('../src/settings.ts') &
  typeof import('../src/ui/clock.ts') &
  typeof import('../src/ui/drag.ts');
declare const game: Game;
const MODULES = [
  'view/camera',
  'view/flight',
  'view/marks',
  'view/mesh',
  'view/stage',
  'ui/drag',
  'war/fleets',
  'war/galaxy',
  'war/milkyway',
  'settings',
  'ui/clock',
].map((m) => `/src/${m}.ts`);

let browser: Browser, server: ViteDevServer, site: PreviewServer;
before(async () => {
  await build({ logLevel: 'error' });
  [browser, server, site] = await Promise.all([
    chromium.launch(),
    createServer({ logLevel: 'error', server: { port: 0 } }).then((s) => s.listen()),
    preview({ logLevel: 'error', base: '/cassette-commander/', preview: { port: 0 } }),
  ]);
});
after(() => Promise.all([browser?.close(), server?.close(), site?.close()]));

const open = async (context?: BrowserContext, url = server.resolvedUrls!.local[0]) => {
  context ??= await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const page = await context.newPage(),
    errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/googleapis|gstatic/, (r) => r.abort());
  await page.goto(url);
  const frames = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  if (url.includes('cassette-commander')) return { page, errors, frames, context };
  await page.evaluate(async (names) => {
    // a view onto every module at once, always showing current values
    const all = await Promise.all(names.map((n) => import(n)));
    (globalThis as any).game = new Proxy({}, { get: (_, k) => all.find((m) => k in m)?.[k] });
    game.speed(0);
  }, MODULES);
  await frames();
  return { page, errors, frames, context };
};
const near = (a: number[], b: number[], by: number, what: string) =>
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) <= by, `${what}: ${a} is not ${b}`);

test('it starts, draws and logs no errors at every zoom level', async () => {
  const { page, errors, frames } = await open();
  for (const at of [null, 'g0', 's0', 'p0-1']) {
    await page.evaluate((id) => (id ? game.visit(id) : game.flyOut()), at);
    await frames();
    const lit = await page.evaluate(() => {
      const c = document.getElementById('map') as HTMLCanvasElement,
        px = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] > 60) n++;
      return n;
    });
    // the stars of the galaxy are on a canvas of their own, and only the name of your sector is on this one
    assert.ok(lit > (at ? 2000 : 500), `${at}: only ${lit} pixels drawn`);
  }
  assert.deepEqual(errors, []);
});

// where a body is on screen, and a point on screen with nothing near it
const spotAt = (page: Page, id: string) => page.evaluate((b) => game.see(game.where(b, game.G.t))!.slice(0, 2), id);
const empty = (page: Page) =>
  page.evaluate(() => {
    for (let x = 200; x < 1080; x += 40) for (let y = 150; y < 600; y += 40) if (!game.under(x, y, 60)) return [x, y];
    throw new Error('nowhere is empty');
  });

test('following a planet, turning and zooming never move it on screen, whatever the pointer is over', async () => {
  const { page, frames } = await open();
  await page.evaluate(() => game.goTo(game.onBody('p0-1'), 1));
  await frames();
  const start = await spotAt(page, 'p0-1');
  for (const wheel of [-300, -300, 500]) {
    const [x, y] = await empty(page);
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, wheel);
    await frames();
    near(await spotAt(page, 'p0-1'), start, 0.01, 'after zooming');
  }
  const other = await spotAt(page, 'p0-3');
  await page.mouse.move(other[0], other[1]);
  await page.mouse.wheel(0, -300);
  await frames();
  near(await spotAt(page, 'p0-1'), start, 0.01, 'after zooming over another planet');
  await page.evaluate(() => game.turn(140, 60));
  await frames();
  near(await spotAt(page, 'p0-1'), start, 0.01, 'after turning');
  assert.ok(await page.evaluate(() => game.cam.at.fix));
});

test('a drag turns around the selection, wherever it is on screen, and so does the wheel over nothing', async () => {
  const { page, frames } = await open();
  const star = await page.evaluate(
    () =>
      game.bodies.find(
        (q) =>
          q.b[0] === 's' &&
          q.x > 250 &&
          q.x < 1000 &&
          q.y > 200 &&
          q.y < 600 &&
          Math.hypot(q.x - 640, q.y - 416) > 150 &&
          'b' in game.under(q.x, q.y, 1)!,
      )!,
  );
  await page.mouse.click(star.x, star.y);
  await frames();
  assert.equal(await page.evaluate(() => game.G.look), star.b);
  const start = await spotAt(page, star.b);
  near(start, [star.x, star.y], 0.01, 'after a click');
  const [x, y] = await empty(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 90, y + 50, { steps: 6 });
  await page.mouse.up();
  await frames();
  near(await spotAt(page, star.b), start, 0.5, 'after a drag');
  await page.mouse.move(...((await empty(page)) as [number, number]));
  await page.mouse.wheel(0, -300);
  await frames();
  near(await spotAt(page, star.b), start, 0.5, 'after the wheel');
});

test('with nothing selected the origin is the middle of where you are, or of the screen', async () => {
  const { page, frames } = await open();
  const origin = () => page.evaluate(() => game.origin());
  assert.deepEqual((await origin()).p, [0, 0, 0]);
  await page.evaluate(() => game.visit('s0'));
  await frames();
  assert.equal((await origin()).b, 's0');
  // something selected out of sight counts as nothing selected
  await page.evaluate(() => (game.G.look = 's9'));
  assert.ok(!(await page.evaluate(() => game.onScreen(game.see(game.STARS[9].at)))));
  assert.equal((await origin()).b, 's0');
  await page.evaluate(() => {
    game.G.look = null;
    game.visit('p0-1');
  });
  await frames();
  assert.equal((await origin()).b, 'p0-1');
  // far from the star it belongs to, a view of empty space turns around its own middle
  await page.evaluate(() => {
    game.goTo({ b: null, p: [0, 0, 0] }, 1);
    game.pan(3000, 0);
  });
  await frames();
  near((await origin()).p, await page.evaluate(() => game.eye), 1e-9, 'the origin');
});

test('the wheel keeps what is under the pointer there', async () => {
  const { page, frames } = await open();
  await page.evaluate(() => game.pan(30, 10));
  await frames();
  // the nearest star that is well inside the window
  const star = await page.evaluate(() => {
    const all = game.STARS.map((s) => ({ id: s.id, q: game.see(s.at)! })).filter(
      ({ q }) => q && q[0] > 200 && q[0] < 1080 && q[1] > 150 && q[1] < 650,
    );
    return all.sort((a, b) => a.q[3] - b.q[3])[0];
  });
  await page.mouse.move(star.q[0], star.q[1]);
  for (const wheel of [-200, -200, -200, 300, 300]) {
    await page.mouse.wheel(0, wheel);
    await frames();
    const now = await page.evaluate((id) => game.see((game.BODY[id] as import('../src/war/galaxy.ts').Star).at)!.slice(0, 2), star.id);
    near(now, star.q, 1, 'the star under the pointer');
  }
});

test('the ball shows for a drag or a hold, but not for a click', async () => {
  const { page } = await open();
  const [x, y] = await empty(page);
  const shown = () => page.evaluate(() => !!game.turning());
  await page.evaluate(() => {
    (globalThis as any).atPress = undefined;
    addEventListener('pointerdown', () => ((globalThis as any).atPress = !!game.turning()));
  });
  await page.mouse.move(x, y);
  await page.mouse.down();
  assert.equal(await page.evaluate(() => (globalThis as any).atPress), false, 'on pressing');
  await page.waitForTimeout(300);
  assert.ok(await shown(), 'after a hold');
  await page.mouse.up();
  assert.ok(!(await shown()), 'after letting go');
  await page.mouse.down();
  await page.mouse.move(x + 20, y);
  assert.ok(await shown(), 'on a drag');
  await page.mouse.up();
});

test('with nothing selected, the wheel over nothing zooms on the spot the pointer is on', async () => {
  const { page, frames } = await open();
  const [x, y] = await empty(page);
  const spot = () =>
    page.evaluate(([x, y]) => {
      const { cx, cy, F } = game,
        m = game.cam.d / F;
      return [0, 1, 2].map((i) => game.eye[i] + game.R[i] * (x - cx) * m + game.U[i] * (cy - y) * m);
    }, [x, y]);
  const start = await spot(),
    d = await page.evaluate(() => game.cam.d);
  await page.mouse.move(x, y);
  for (const wheel of [-240, 240]) {
    await page.mouse.wheel(0, wheel);
    await frames();
    const at = await page.evaluate((p) => game.see(p as [number, number, number])!, start);
    near(at, [x, y], 0.5, 'the spot under the pointer');
  }
  assert.ok(Math.abs((await page.evaluate(() => game.cam.d)) - d) < 1e-6);
});

test('the horizon levels to a system, or stays with the cluster', async () => {
  const { page, frames } = await open();
  const up = () => page.evaluate(() => game.cam.n);
  await page.evaluate(() => game.goTo(game.onBody('s0'), 2));
  await frames();
  const star = await page.evaluate(() => game.STARS[0].n);
  (await up()).forEach((x, i) => assert.ok(Math.abs(x - star[i]) < 1e-3));
  await page.evaluate(() => game.setLevel('Cluster'));
  await frames();
  (await up()).forEach((x, i) => assert.ok(Math.abs(x - [0, 0, 1][i]) < 1e-3));
});

test('zooming never changes the shape of the gravity mesh', async () => {
  const { page, frames } = await open();
  const depths = () =>
    page.evaluate(() => {
      const h = game.press(game.STARS[0], game.G.t);
      return [h(0, 0), h(0.3, 0.1), h(1, 1)];
    });
  await page.evaluate(() => game.goTo(game.onBody('s0'), 5));
  await frames();
  const far = await depths();
  await page.evaluate(() => game.goTo(game.onBody('p0-1'), 0.1));
  await frames();
  assert.deepEqual(await depths(), far);
});

test('dragging a fleet onto a star sends it there', async () => {
  const { page, frames } = await open();
  const plan = await page.evaluate(() => {
    const from = game.groups.find((g) => g.side === 'us' && g.ids.length === 12 && !game.G.ships[g.ids[0]].mv)!,
      clear = (q: number[] | null) => q && q[0] > 60 && q[0] < 1220 && q[1] > 80 && q[1] < 680;
    const to = game.STARS.map((s) => ({ star: s.star, q: game.see(s.at)! })).filter(
      ({ star, q }) =>
        clear(q) && game.G.ships[from.ids[0]].loc.b!.split('-')[0] !== 'p' + star && Math.hypot(q[0] - from.x, q[1] - from.y) > 80,
    )[0];
    return { ids: from.ids, x: from.x, y: from.y, to };
  });
  await page.mouse.move(plan.x, plan.y);
  await page.mouse.down();
  await page.mouse.move(plan.to.q[0], plan.to.q[1], { steps: 8 });
  await page.mouse.up();
  await frames();
  const ships = await page.evaluate((ids) => ids.map((i) => ({ moving: !!game.G.ships[i].mv, to: game.G.ships[i].loc.b })), plan.ids);
  for (const s of ships) {
    assert.ok(s.moving);
    assert.ok(s.to?.startsWith('p' + plan.to.star + '-'), String(s.to));
  }
});

test('F with nothing selected centers the planet, system, cluster or galaxy you are in', async () => {
  const { page, frames } = await open();
  const far: Record<string, number> = { g0: 62, s0: 4.3, 'p0-1': 0.2 };
  for (const id of [null, 'g0', 's0', 'p0-1']) {
    await page.evaluate((b) => (b ? game.visit(b) : game.flyOut()), id);
    await frames();
    await page.evaluate(() => game.pan(200, 90));
    await page.keyboard.press('f');
    await frames();
    const [middle, eye, d] = await page.evaluate((b) => [b ? game.where(b, game.G.t) : game.MIDDLE, game.eye, game.cam.d] as const, id);
    near(eye, middle, 1e-9, String(id));
    assert.equal(d, id ? far[id] : 36000);
  }
});

test('a click never moves the view, but selecting something else ends following', async () => {
  const { page, frames } = await open();
  await page.evaluate(() => game.flyBody('p0-1'));
  await frames();
  await page.evaluate(() => (game.G.look = 'p0-1'));
  const look = () => page.evaluate(() => ({ eye: game.eye, d: game.cam.d, fix: !!game.cam.at.fix, look: game.G.look, orders: game.G.oid })),
    before = await look();
  assert.ok(before.fix);
  for (const button of ['left', 'right'] as const) {
    const at = button === 'right' ? await spotAt(page, 'p0-1') : await page.evaluate(() => game.groups.map((q) => [q.x, q.y])[0]);
    await page.mouse.click(at[0], at[1], { button });
    await frames();
    const now = await look();
    assert.deepEqual([now.fix, now.look, now.d, now.orders], [false, null, before.d, before.orders]);
    near(now.eye, before.eye, 1e-9, 'the view');
    assert.equal(await page.evaluate(() => game.G.sel.length > 0), button === 'left');
  }
});

test('the middle button turns the view even from your own ships', async () => {
  const { page, frames } = await open();
  await page.keyboard.press('Tab');
  await frames();
  const own = await page.evaluate(() => game.groups.find((q) => q.side === 'us' && q.x > 100 && q.x < 1180 && q.y > 100 && q.y < 700)!),
    [V, orders] = await page.evaluate(() => [game.cam.V, game.G.oid]);
  await page.mouse.move(own.x, own.y);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(own.x + 80, own.y, { steps: 4 });
  await page.mouse.up({ button: 'middle' });
  await frames();
  assert.notDeepEqual(await page.evaluate(() => game.cam.V), V);
  assert.equal(await page.evaluate(() => game.G.oid), orders);
});

test('an order can reach a world that was off screen, by zooming while dragging', async () => {
  const { page, frames } = await open();
  await page.keyboard.press('Tab');
  await frames();
  const from = await page.evaluate(() => {
    const g = game.groups.find((g) => g.side === 'us' && g.x > 100 && g.x < 1100 && g.y > 100 && g.y < 700)!;
    return { x: g.x, y: g.y, ids: g.ids };
  });
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 40, { steps: 4 });
  const wheel = async (by: number, until: () => Promise<boolean>) => {
    for (let i = 0; i < 40 && !(await until()); i++) {
      await page.mouse.wheel(0, by);
      await frames();
    }
  };
  // but not out of the cluster, where there is nowhere to send it
  await wheel(240, () => Promise.resolve(false));
  assert.ok((await page.evaluate(() => game.cam.d)) < 81);
  // a star in plain sight, which was off screen before
  const star = await page.evaluate((from) => {
    const home = game.G.ships[from.ids[0]].loc.b!.split('-')[0].slice(1);
    return game.STARS.map((s) => ({ s, q: game.see(s.at) })).find(({ s, q }) => {
      const h = q && q[0] > 200 && q[0] < 1080 && q[1] > 150 && q[1] < 650 && game.under(q[0], q[1], 5);
      return h && 'b' in h && h.b === s.id && String(s.star) !== home;
    })!;
  }, from);
  const goal = `p${star.s.star}-1`;
  await page.mouse.move(star.q![0], star.q![1], { steps: 4 });
  await wheel(-240, () => page.evaluate(() => game.cam.d < 3));
  const world = await spotAt(page, goal);
  await page.mouse.move(world[0], world[1], { steps: 4 });
  await page.mouse.up();
  const bound = await page.evaluate((ids) => ids.map((i) => game.G.ships[i].loc.b), from.ids);
  assert.ok(
    bound.every((b) => b === goal),
    String(bound),
  );
});

test('from furthest out only the stars show, and the network comes up faintly as you zoom in', async () => {
  const { page, errors, frames } = await open();
  await page.mouse.move(5, 400);
  // how many pixels are of the network's color, however faint
  const lines = (d: number) =>
    page
      .evaluate((d) => {
        game.goTo({ b: null, p: game.MIDDLE }, d, true, [0, 0.66, -0.75]);
      }, d)
      .then(frames)
      .then(() =>
        page.evaluate(() => {
          const c = document.getElementById('map') as HTMLCanvasElement,
            px = c.getContext('2d')!.getImageData(0, 100, c.width, c.height - 200).data;
          let [n, most] = [0, 0];
          for (let i = 0; i < px.length; i += 4)
            if (px[i + 2] - px[i] > 30 && px[i + 3] > 30) {
              n++;
              most = Math.max(most, px[i + 3]);
            }
          return { n, most };
        }),
      );
  assert.equal((await lines(36000)).n, 0);
  const near = await lines(22000);
  assert.ok(near.n > 1000 && near.most < 200, JSON.stringify(near));
  assert.deepEqual(errors, []);
});

test('M shows the galaxy as a flat map, and a drag or M again tilts it back', async () => {
  const { page, errors, frames } = await open();
  await page.keyboard.press('m');
  await frames();
  assert.equal(await page.evaluate(() => game.mapped()), 1);
  // the first sector is below the middle
  const [x, y] = await spotAt(page, 'g0');
  assert.ok(Math.abs(x - 640) < 1 && y > 500, String([x, y]));
  const at = await empty(page);
  await page.mouse.move(at[0], at[1]);
  await page.mouse.down();
  await page.mouse.move(at[0], at[1] - 120, { steps: 6 });
  await page.mouse.up();
  await frames();
  assert.equal(await page.evaluate(() => game.mapped()), 0);
  await page.keyboard.press('m');
  await frames();
  await page.click('#flat');
  assert.equal(await page.evaluate(() => game.mapped()), 0);
  // going into a sector from the map tilts the view as well
  await page.keyboard.press('m');
  await page.evaluate(() => game.visit('g0'));
  assert.ok((await page.evaluate(() => game.cam.V[2])) > -0.6);
  await page.waitForSelector('#flat', { state: 'hidden' });
  assert.deepEqual(errors, []);
});

test('a sector is named and lights up its surroundings while you point at it, a click selects it and a double-click goes there', async () => {
  const { page, errors, frames } = await open();
  await page.evaluate(() => game.goTo({ b: null, p: game.where('g0', 0) }, 9000, true));
  await frames();
  const at = await page.evaluate(() => game.bodies.find((q) => q.b !== 'g0' && q.x > 200 && q.x < 1080 && q.y > 150 && q.y < 600)!),
    names = () => page.evaluate(() => game.tags.map((l) => l.text)),
    name = await page.evaluate((id) => game.sectorOf(id)!.name, at.b);
  assert.deepEqual(await names(), ['Scorpion']);
  await page.mouse.move(at.x, at.y);
  await frames();
  assert.deepEqual((await names()).sort(), ['Scorpion', name].sort());
  await page.mouse.click(at.x, at.y);
  assert.equal(await page.textContent('#sname'), name);
  await page.waitForTimeout(500);
  await page.mouse.dblclick(at.x, at.y);
  await page.waitForFunction((n) => document.getElementById('c0')!.textContent === '/ ' + n, name);
  assert.equal(await page.evaluate(() => game.cam.d), 62);
  assert.equal(await page.evaluate(() => game.groups.length), 0); // the war is only in the cluster
  const white = await page.evaluate((id) => {
    const map = document.getElementById('map') as HTMLCanvasElement,
      { at, stars } = game.sectorOf(id)!;
    return stars.filter((s) => {
      const q = game.see([at[0] + s[0], at[1] + s[1], at[2] + s[2]])!;
      return map.getContext('2d')!.getImageData(q[0], q[1], 1, 1).data[2] > 200;
    }).length;
  }, at.b);
  assert.ok(white > 7, `only ${white} of its stars show`);
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => document.getElementById('c0')!.textContent === '/ Scorpion');
  assert.deepEqual(errors, []);
});

test('layers and colors are remembered', async () => {
  const { page, frames, context } = await open();
  await page.keyboard.press('l');
  await page.click('[data-l="mesh"]');
  await page.keyboard.press('c');
  await page.click('[data-k="us"][data-c="#8CD2FF"]');
  await frames();
  const again = await open(context);
  assert.equal(await again.page.evaluate(() => game.LAY.mesh), false);
  assert.equal(await again.page.evaluate(() => game.C.us), '#8CD2FF');
});

test('the built site runs from the folder GitHub Pages serves it in', async () => {
  const { page, errors, frames } = await open(undefined, new URL('/cassette-commander/', site.resolvedUrls!.local[0]).href);
  await frames();
  await page.keyboard.press(' ');
  assert.match((await page.textContent('#time'))!, /^Day \d+, \d\d:\d\d$/);
  assert.deepEqual(errors, []);
});

test('as a Claude artifact it starts fresh, and carries the war over to a new version', async () => {
  const visit = async (saved: object) => {
    const context = await browser.newContext();
    await context.addInitScript((data) => {
      const hot = {
        snapshot: (take: unknown) => Object.assign(globalThis, { take }),
        ready: (start: (s: object) => void) => setTimeout(start, 0, data),
      };
      Object.assign(globalThis, { claude: { hot } });
    }, saved);
    const { page, errors, frames } = await open(context, new URL('/cassette-commander/', site.resolvedUrls!.local[0]).href);
    await page.waitForFunction(() => document.getElementById('time')!.textContent);
    await frames();
    assert.deepEqual(errors, []);
    return page;
  };
  const first = await visit({}),
    state = await first.evaluate(() => JSON.parse(JSON.stringify((globalThis as any).take())));
  state.G.t = 24 * 99;
  const next = await visit(state);
  assert.match((await next.textContent('#time'))!, /^Day 100,/);
});
