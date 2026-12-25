// The page in a real browser: the camera rules, orders by mouse, panels, saved settings and the built site
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { type Browser, type BrowserContext, chromium, type Page } from 'playwright';
import { build, createServer, preview, type PreviewServer, type ViteDevServer } from 'vite';
import { TEXT } from '../src/text.ts';

// the dev server hands out each module once, so a test can import the very ones the game is running on
type Game = typeof import('../src/view/camera.ts') &
  typeof import('../src/view/flight.ts') &
  typeof import('../src/view/marks.ts') &
  typeof import('../src/view/mesh.ts') &
  typeof import('../src/war/fleets.ts') &
  typeof import('../src/war/galaxy.ts') &
  typeof import('../src/war/milkyway.ts') &
  typeof import('../src/settings.ts') &
  typeof import('../src/ui/clock.ts') &
  typeof import('../src/ui/drag.ts') &
  typeof import('../src/ui/face.ts') &
  typeof import('../src/ui/selection.ts') &
  typeof import('../src/war/time.ts');
declare const game: Game;
const MODULES = [
  'view/camera',
  'view/flight',
  'view/marks',
  'view/mesh',
  'war/fleets',
  'war/galaxy',
  'war/milkyway',
  'settings',
  'ui/clock',
  'ui/drag',
  'ui/face',
  'ui/selection',
  'war/time',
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
    // out at the whole galaxy the stars are on a canvas of their own, and only the first sector's name is on this one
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
  // the nearest star that is well inside the window, with no fleet near it to take its place
  const star = await page.evaluate(() => {
    const all = game.STARS.map((s) => ({ id: s.id, q: game.see(s.at)! })).filter(
      ({ q }) =>
        q && q[0] > 200 && q[0] < 1080 && q[1] > 150 && q[1] < 650 && game.groups.every((o) => Math.hypot(o.x - q[0], o.y - q[1]) > 80),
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
      const h = game.press(game.STARS[0], game.floor(game.STARS[0]), game.G.t);
      return [h(0, 0), h(0.3, 0.1), h(1, 1)];
    });
  await page.evaluate(() => game.goTo(game.onBody('s0'), 5));
  await frames();
  const far = await depths();
  await page.evaluate(() => game.goTo(game.onBody('p0-1'), 0.1));
  await frames();
  (await depths()).forEach((x, i) => assert.ok(Math.abs(x - far[i]) < 1e-6));
});

test('the gravity mesh lies level with the horizon, however it is rolled', async () => {
  const { page, frames } = await open();
  await page.evaluate(() => game.goTo(game.onBody('p0-1'), 0.2));
  for (const set of [() => game.setLevel('Cluster'), () => game.roll(0.7), () => game.roll(1.4), () => game.setLevel('Auto')]) {
    await page.evaluate(set);
    await frames();
    const [n, up, gap] = await page.evaluate(() => {
      const f = game.floor(game.STARS[0]),
        o = f.at.map((x, i) => game.eye[i] - x);
      return [f.n, game.cam.n, o[0] * f.n[0] + o[1] * f.n[1] + o[2] * f.n[2]] as const;
    });
    n.forEach((x, i) => assert.ok(Math.abs(x - up[i]) < 1e-6));
    assert.ok(Math.abs(gap) < 1e-6, 'the mesh is under the planet');
  }
});

test('the ball follows the pointer: across it turns, by its edge it rolls', async () => {
  const { page, frames } = await open();
  await page.evaluate(() => game.visit('s0'));
  await frames();
  const box = (await page.locator('#ball').boundingBox())!,
    [x, y] = [box.x + box.width / 2, box.y + 46];
  // a direction in space, as the ball shows it: right and up from its middle
  const facing = (p: number[]) => page.evaluate((p) => [game.R, game.U].map((a) => a[0] * p[0] + a[1] * p[1] + a[2] * p[2]), p),
    drag = async (x0: number, y0: number, x1: number, y1: number) => {
      await page.mouse.move(x + x0, y + y0);
      await page.mouse.down();
      await page.mouse.move(x + x1, y + y1, { steps: 8 });
      await page.mouse.up();
      await frames();
    };
  const front = await page.evaluate(() => game.V.map((v) => -v));
  await drag(0, 0, 12, 0);
  assert.ok((await facing(front))[0] > 0.2, 'the front of the ball goes right with the pointer');
  const top = await page.evaluate(() => [...game.U]);
  await drag(0, -27, 19, -19);
  near(await facing(top), [Math.SQRT1_2, Math.SQRT1_2], 0.12, 'the top of the ball');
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

test('F with nothing selected centers the planet, system, sector or galaxy you are in', async () => {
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
  await wheel(240, () => page.evaluate(() => game.cam.d > 55));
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

test('actions are listed for your own selected ships, and answer to clicks and keys', async () => {
  const { page, frames } = await open();
  const list = () => page.$$eval('#acts button', (l) => l.filter((b) => b.checkVisibility()).map((b) => (b as HTMLElement).dataset.a)),
    on = () => page.getAttribute('[data-a=withdraw]', 'aria-pressed');
  assert.deepEqual(await list(), []);
  await page.keyboard.press('Tab');
  await frames();
  assert.deepEqual(await list(), ['stop', 'withdraw', 'gather', 'target']);
  await page.keyboard.press('w');
  await frames();
  assert.equal(await on(), 'true');
  await page.click('[data-a=withdraw]');
  await frames();
  assert.equal(await on(), 'false');
  await page.evaluate(() => game.pick(game.G.ships.filter((s) => s.side === 'them').map((s) => s.id)));
  await frames();
  assert.deepEqual(await list(), []);
});

test('a target is chosen by pressing T and clicking an enemy, and Escape only cancels the choosing', async () => {
  const { page, frames } = await open();
  const plan = await page.evaluate(() => {
    const l = game.G.ships.filter((s) => s.fleet === 0);
    game.G.ai = Infinity;
    game.send(l, { b: 'p11-1' });
    for (let i = 0; i < 4000 && !game.G.fights['p11-1']; i++) game.step(0.5);
    game.pick(l.map((s) => s.id));
    game.visit('p11-1');
    return l.map((s) => s.id);
  });
  await frames();
  const foe = await page.evaluate(() => game.groups.find((q) => q.side === 'them' && game.G.ships[q.ids[0]].loc.b === 'p11-1')!),
    aims = () => page.evaluate((l) => l.map((i) => game.G.ships[i].aim), plan);
  await page.keyboard.press('t');
  await page.keyboard.press('Escape');
  await page.mouse.move(foe.x, foe.y);
  await page.keyboard.press('t');
  await page.mouse.click(foe.x, foe.y);
  await frames();
  for (const a of await aims()) assert.deepEqual(a, foe.ids);
  assert.deepEqual(await page.evaluate(() => game.G.sel), plan);
});

test('a fleet calling in slows time, shows where each choice leads, and goes where it is told', async () => {
  const { page, errors, frames } = await open();
  await page.evaluate(() => {
    game.G.calls = [];
    game.speed(4);
    game.G.calls = [0];
  });
  // it only shows a line until you press it
  await page.click('.bar.calling');
  await page.waitForSelector('#call:not([hidden])');
  assert.equal(await page.evaluate(() => game.pace()), 2);
  // the commander talks and blinks, one drawing at a time in each window, and keeps still under reduced motion
  const seen = () =>
    page.evaluate(async () => {
      const show = new Set<string>();
      for (let n = 0; n < 40; n++) {
        game.act(n, true);
        const on = [...document.querySelectorAll<HTMLImageElement>('#head img:not([hidden])')];
        await Promise.all(on.map((i) => i.decode()));
        show.add(on.map((i) => i.id).join('+'));
      }
      return [...show].sort();
    });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.deepEqual(await seen(), ['up+up2']);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  assert.deepEqual(await seen(), ['shut+up2', 'up+open', 'up+up2']);
  await page.hover('#choices button');
  await frames();
  const star = await page.evaluate(() => game.ordering()!.pitch!.star);
  await page.click('#choices button');
  assert.ok(await page.isHidden('#call'));
  assert.equal(await page.evaluate(() => game.G.plans[0].star), star);
  assert.deepEqual(await page.evaluate(() => [game.pace(), game.ordering()]), [4, null]);
  // a speed picked during a call holds until the next one
  await page.evaluate(() => (game.G.calls = [1]));
  await page.waitForSelector('.bar.calling');
  await page.evaluate(() => game.speed(4));
  assert.equal(await page.evaluate(() => game.pace()), 4);
  assert.deepEqual(errors, []);
});

test('a plan the commander will not follow is dimmed with its reason, and the one being followed is marked', async () => {
  const { page, errors } = await open();
  await page.evaluate(() => {
    game.G.calls = [];
    // two fleets next door, which a careful commander still thinks twice about
    for (const s of game.G.ships) if (s.fleet === 3 || s.fleet === 4) Object.assign(s, { mv: null, loc: { b: 'p4-0', p: [0, 0, 0] } });
    game.pick(game.G.ships.filter((s) => s.fleet === 1).map((s) => s.id));
  });
  await page.click('#meet');
  const shut = page.locator('#choices button:disabled');
  assert.equal(await shut.count(), 1);
  assert.ok(await shut.locator('i').textContent());
  const name = await page.locator('#choices button:first-child span').textContent();
  await page.click('#choices button:first-child');
  await page.waitForSelector('#choices button:first-child[aria-pressed=true]');
  assert.equal(await page.locator('#choices button:first-child span').textContent(), name);
  assert.deepEqual(errors, []);
});

test('selecting an enemy fleet shows its plan, a star its supply, and your own fleet neither', async () => {
  const { page, errors } = await open(),
    line = () => page.textContent('#splan'),
    { pitches, supply } = TEXT;
  const fleet = (f: number) => page.evaluate((f) => game.pick(game.G.ships.filter((s) => s.fleet === f).map((s) => s.id)), f);
  await fleet(4);
  assert.equal(await line(), pitches.stay);
  await page.evaluate(() => game.look('s1'));
  assert.equal(await line(), supply.fed);
  await page.evaluate(() => {
    for (const p of game.PLANETS) if (p.star === 0) game.G.own[p.id] = 'them';
    game.step(0.5);
    game.look('s1');
  });
  assert.ok((await line())!.startsWith(supply.cut.split('{')[0]));
  await fleet(1);
  assert.ok(await page.isHidden('#splan'));
  assert.deepEqual(errors, []);
});

test('of two things that overlap the nearer is picked, and inside a system what lies far behind it is not', async () => {
  const { page, errors, frames } = await open();
  const behind = await page.evaluate(() => {
    // look along the line between two stars, so that one covers the other
    const [a, b] = game.STARS,
      d = b.at.map((x, i) => x - a.at[i]),
      n = Math.hypot(...d);
    game.cam.V = d.map((x) => x / n) as [number, number, number];
    game.goTo({ b: a.id, p: [0, 0, 0] }, 30, true);
    return [a.id, b.id];
  });
  await frames();
  const at = () => page.evaluate(() => (game.under(640, 416, 20) as { b?: string } | null)?.b);
  assert.equal(await at(), behind[0]);
  await page.evaluate((id) => game.goTo({ b: id, p: [0.6, 0, 0] }, 1, true), behind[0]);
  await frames();
  assert.ok(
    await page.evaluate(() =>
      game.bodies.filter((q) => q.sight).every((q) => (game.under(q.x, q.y, 20) as { b?: string } | null)?.b !== q.b),
    ),
  );
  assert.deepEqual(errors, []);
});

test('inside a system, fleets at other stars show only while you aim an order', async () => {
  const { page, errors, frames } = await open();
  // look from the first star towards an enemy fleet at another
  await page.evaluate(() => {
    const at = game.STARS[0].at,
      foe = game.posOf(game.G.ships.find((s) => s.side === 'them')!, game.G.t),
      d = foe.map((x, i) => x - at[i]);
    game.cam.V = d.map((x) => x / Math.hypot(...d)) as [number, number, number];
    game.goTo({ b: 's0', p: [0, 0, 0] }, 4.3, true);
  });
  const sides = () => page.evaluate(() => [...new Set(game.groups.map((q) => q.side))].sort());
  await frames();
  assert.deepEqual(await sides(), ['us']);
  const fleet = await page.evaluate(() => game.groups[0]);
  await page.mouse.move(fleet.x, fleet.y);
  await page.mouse.down();
  await page.mouse.move(fleet.x + 60, fleet.y + 30, { steps: 4 });
  await frames();
  assert.deepEqual(await sides(), ['them', 'us']);
  assert.deepEqual(errors, []);
});

test('from furthest out only the stars show, and the network comes up faintly as you zoom in', async () => {
  const { page, errors, frames } = await open();
  await page.mouse.move(5, 400);
  // how many pixels are in either side's color, however faint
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
            if (Math.abs(px[i] - px[i + 1]) > 30 && px[i + 3] > 30) {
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

test('nothing opens by itself, one fleet window is open at a time, and only fleets that call are listed', async () => {
  const { page, errors } = await open();
  const now = () =>
      page.evaluate(() => [
        document.querySelector<HTMLElement>('.bar[aria-expanded=true]')?.dataset.f ?? '',
        [...document.querySelectorAll<HTMLElement>('.bar:not([hidden])')].map((b) => b.dataset.f).join(),
      ]),
    call = async (...fleets: number[]) => {
      await page.evaluate((f) => (game.G.calls = f), fleets);
      await page.waitForFunction((n) => document.querySelectorAll('.bar.calling').length === n, fleets.length);
    },
    press = (f: number) => page.click(`.bar[data-f="${f}"]`);
  await call();
  assert.deepEqual(await now(), ['', '']);
  assert.ok(await page.isHidden('#fleets'));
  await page.evaluate(() => game.pick(game.G.ships.filter((s) => s.fleet === 1).map((s) => s.id)));
  await page.keyboard.press('Enter');
  assert.deepEqual(await now(), ['1', '1']);
  assert.equal(await page.textContent('#csays'), '');
  await call(0, 2);
  assert.deepEqual(await now(), ['1', '0,1,2']);
  await press(1);
  assert.deepEqual(await now(), ['', '0,2']);
  await press(0);
  assert.deepEqual(await now(), ['0', '0,2']);
  await press(2);
  assert.deepEqual(await now(), ['2', '0,2']);
  await page.click('#choices button:last-child');
  assert.deepEqual(await now(), ['', '0']);
  // a window that is open when its own fleet calls shows the choices
  await call();
  await page.keyboard.press('Enter');
  await call(1);
  await page.waitForFunction(() => document.getElementById('csays')!.textContent);
  assert.deepEqual(errors, []);
});

test('a gate is picked in the galaxy or from inside the sector, and X starts and stops the work on it', async () => {
  const { page, errors, frames } = await open();
  const { link, to } = await page.evaluate(() => game.NEXT[0][0]),
    job = () => page.evaluate((l) => game.G.front.gates[l].job, link);
  for (const inside of [true, false]) {
    await page.evaluate(
      ([to, inside]) => {
        game.look(null);
        if (inside) game.visit('g0');
        else game.goTo({ b: null, p: game.where('l' + game.NEXT[0].find((n) => n.to === to)!.link, 0) }, 2500);
      },
      [to, inside] as const,
    );
    await frames();
    const at = await page.evaluate((id) => game.bodies.find((q) => q.b === id)!, 'l' + link);
    await page.mouse.click(at.x, at.y);
    assert.equal(await page.evaluate(() => game.G.look), 'l' + link);
    await page.keyboard.press('x');
    assert.deepEqual(await job(), { side: 'us', kind: 'wreck' });
    await page.click('#gate');
    assert.equal(await job(), undefined);
  }
  assert.deepEqual(errors, []);
});

test('the speeds, the menu and the ball stay out of the way until they are needed', async () => {
  const { page, errors, frames } = await open();
  const seen = () =>
    page.evaluate(() =>
      ['spd', 'opts', 'fleets', 'sel'].filter((i) => document.getElementById(i)!.checkVisibility({ visibilityProperty: true })),
    );
  await page.mouse.move(640, 400);
  assert.deepEqual(await seen(), ['fleets']); // the ones that call when a war begins
  await page.evaluate(() => (game.G.calls = []));
  await page.waitForSelector('#fleets', { state: 'hidden' });
  await page.hover('#clock');
  assert.deepEqual(await seen(), ['spd']);
  await page.click('#spd [data-i="1"]');
  assert.equal(await page.evaluate(() => game.pace()), 1);
  await page.click('#more');
  assert.deepEqual(await seen(), ['opts']);
  await page.keyboard.press('Escape');
  assert.deepEqual(await seen(), []);
  const ball = () => page.evaluate(() => document.getElementById('ball')!.classList.contains('on'));
  await frames();
  assert.equal(await ball(), false);
  await page.hover('#ball');
  await page.waitForSelector('#ball.on');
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
