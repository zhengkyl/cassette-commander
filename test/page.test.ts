// The page in a real browser: the camera rules, orders by mouse, panels, saved settings and the built site
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { type Browser, type BrowserContext, chromium, type Page } from 'playwright';
import { build, createServer, preview, type PreviewServer, type ViteDevServer } from 'vite';

// the dev server hands out each module once, so a test can import the very ones the game is running on
type Game = typeof import('../src/view/camera.ts') &
  typeof import('../src/view/flight.ts') &
  typeof import('../src/view/marks.ts') &
  typeof import('../src/view/stage.ts') &
  typeof import('../src/war/galaxy.ts') &
  typeof import('../src/war/milkyway.ts') &
  typeof import('../src/settings.ts') &
  typeof import('../src/ui/clock.ts') &
  typeof import('../src/ui/drag.ts') &
  typeof import('../src/ui/music.ts') &
  typeof import('../src/ui/menus.ts') &
  typeof import('../src/ui/orders.ts') &
  typeof import('../src/ui/preview.ts') &
  typeof import('../src/ui/selection.ts') &
  typeof import('../src/war/time.ts') &
  typeof import('../src/war/war.ts');
declare const game: Game;
const MODULES = [
  'view/camera',
  'view/flight',
  'view/marks',
  'view/stage',
  'ui/drag',
  'ui/music',
  'ui/menus',
  'ui/orders',
  'ui/preview',
  'war/galaxy',
  'war/milkyway',
  'war/war',
  'settings',
  'ui/clock',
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
    game.pause(true);
  }, MODULES);
  await frames();
  return { page, errors, frames, context };
};
const near = (a: number[], b: number[], by: number, what: string) =>
  assert.ok(Math.hypot(...a.slice(0, b.length).map((x, i) => x - b[i])) <= by, `${what}: ${a} is not ${b}`);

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
const spotAt = (page: Page, id: string) => page.evaluate((b) => game.see(game.place(b)!)!.slice(0, 2), id);
const empty = (page: Page) =>
  page.evaluate(() => {
    for (let x = 200; x < 1080; x += 40) for (let y = 150; y < 600; y += 40) if (!game.under(x, y, 60)) return [x, y];
    throw new Error('nowhere is empty');
  });

test('following a planet, turning and coming closer never move it on screen', async () => {
  const { page, frames } = await open();
  await page.evaluate(() => game.goTo({ b: 'p0-1', p: [0, 0, 0] }, 1));
  await frames();
  const start = await spotAt(page, 'p0-1');
  await page.mouse.move(start[0], start[1]);
  for (let i = 0; i < 3; i++) {
    await page.mouse.wheel(0, -300);
    await frames();
    near(await spotAt(page, 'p0-1'), start, 0.01, 'after zooming');
  }
  await page.evaluate(() => game.turn(140, 60));
  await frames();
  near(await spotAt(page, 'p0-1'), start, 0.01, 'after turning');
  assert.equal(await page.evaluate(() => game.along()), 'p0-1');
});

test('going out ends with all of the system in view, then the cluster, then the galaxy, each in the middle', async () => {
  const { page, frames } = await open();
  await page.evaluate(() => game.goTo({ b: 'p0-3', p: [0, 0, 0] }, 0.3));
  await frames();
  await page.mouse.move(300, 300);
  for (let i = 0; i < 12 && (await page.evaluate(() => game.cam.d < game.WHOLE)); i++) {
    await page.mouse.wheel(0, 240);
    await frames();
  }
  near(await spotAt(page, 's0'), await page.evaluate(() => [game.cx, game.cy]), 1, 'the star');
  assert.equal(await page.evaluate(() => game.along()), null);
  // and then the cluster, and the galaxy
  for (const [whole, middle] of [[62, 'g0'], [36000, null]] as const) {
    for (let i = 0; i < 40 && (await page.evaluate((d) => game.cam.d < d, whole)); i++) {
      await page.mouse.wheel(0, 240);
      await frames();
    }
    near(await page.evaluate((b) => game.see(b ? game.place(b)! : game.MIDDLE)!.slice(0, 2), middle), await page.evaluate(() => [game.cx, game.cy]), 1, String(middle));
  }
});

test('in a system a drag turns around the selection too, and the grid is there', async () => {
  const { page, frames } = await open();
  const turn = async (id: string) => {
    await frames();
    assert.equal(await page.evaluate(() => game.origin().b), id);
    const start = await spotAt(page, id);
    await page.evaluate(() => game.turn(70, 40));
    await frames();
    near(await spotAt(page, id), start, 0.5, `${id} after turning`);
  };
  await page.evaluate(() => game.goTo({ b: 's0', p: [0, 0, 0] }, game.WHOLE, true));
  await frames();
  for (const id of await page.evaluate(() => ['p0-0', 'p0-2', game.bodies.find((q) => q.b[0] === 'j')!.b, 's0'])) {
    await page.evaluate((id) => game.look(id), id);
    await turn(id);
  }
  // up close a fleet is apart from its planet
  await page.evaluate(() => {
    const f = game.living('us').find((f) => f.in.world)!;
    game.goTo({ b: f.in.world!.id, p: [0, 0, 0] }, 0.012, true);
    game.pick(f);
  });
  await turn(await page.evaluate(() => 'f' + game.G.sel.at(-1)));
});

test('time runs in one step for each zoom level, and does not flicker between two', async () => {
  const { page } = await open();
  const seen = await page.evaluate(() => {
    const at = (d: number) => {
      game.goTo({ b: 'p0-1', p: [0, 0, 0] }, d, true);
      return game.pace();
    };
    const all: number[] = [];
    for (let d = 0.006; d < 60; d *= 1.05) all.push(at(d));
    for (let d = 60; d > 0.006; d /= 1.05) all.push(at(d));
    at(30);
    return { steps: all.filter((n, i) => n !== all[i - 1]), edge: [at(8.7), at(9.3), at(8.7), at(5), at(8.7), at(9.3)] };
  });
  assert.deepEqual(seen.steps, [1000, 10_000, 30_000, 100_000, 30_000, 10_000, 1000]);
  assert.deepEqual(seen.edge, [100_000, 100_000, 100_000, 30_000, 30_000, 30_000]);
});

test('time runs at 1 while you choose where fleets go, and stops only when paused', async () => {
  const { page, frames } = await open();
  await page.evaluate(() => {
    game.visit('s1');
    game.pick(game.living('us')[0]);
  });
  await frames();
  const [moved, paused] = await page.evaluate(() => {
    const over = (seconds: number) => {
      let hours = 0;
      for (let t = 0; t < seconds; t += 0.1) hours += game.passing(0.1);
      return hours;
    };
    const stopped = over(100);
    game.G.paused = false;
    over(1);
    const moved = over(3600);
    game.G.paused = true;
    return [moved, stopped];
  });
  assert.equal(paused, 0);
  assert.ok(Math.abs(moved - 1) < 0.03, `${moved} hours in an hour`);
  await page.evaluate(() => game.pause(false));
  await page.waitForFunction(() => document.getElementById('speed')!.textContent === '1×');
});

test('only windows with an outline have a background, never text on its own', async () => {
  const { page, frames } = await open();
  for (const button of ['layers', 'colors', 'keys', 'order']) {
    await page.evaluate((id) => {
      if (id !== 'order') return game.show(id);
      game.closed();
      game.visit('s1');
      game.pick(game.living('us')[0]);
    }, button);
    await frames();
    const boxes = await page.evaluate(() =>
      [...document.querySelectorAll('body *')].flatMap((e) => {
        const { backgroundColor, borderTopWidth } = getComputedStyle(e);
        return backgroundColor === 'rgb(0, 0, 0)' && borderTopWidth === '0px' ? [`${e.tagName} ${e.id}`] : [];
      }),
    );
    assert.deepEqual(boxes, []);
  }
});

test('coming closer to a planet ends up at it, whoever holds it', async () => {
  const { page, frames } = await open();
  await page.evaluate(() => game.step(200));
  for (const [star, planet] of [['s1', 'p1-4'], ['s5', 'p5-0'], ['s6', 'p6-2'], ['s12', 'p12-2']]) {
    await page.evaluate((id) => game.goTo({ b: id, p: [0, 0, 0] }, game.WHOLE, true), star);
    await frames();
    const [x, y] = await spotAt(page, planet);
    await page.mouse.move(x, y);
    for (let i = 0; i < 24; i++) {
      await page.mouse.wheel(0, -100);
      await frames();
    }
    near(await spotAt(page, planet), [x, y], 5, planet);
    assert.ok(await page.evaluate(() => game.close() > 0.5), `${planet} up close`);
  }
});

test('coming closer in a system never leaves it, whatever is behind the pointer', async () => {
  const { page, frames } = await open();
  for (const id of ['s1', 's7', 's12']) {
    const start = () => page.evaluate((id) => game.goTo({ b: id, p: [0, 0, 0] }, game.WHOLE, true), id);
    await start();
    await frames();
    const behind = await page.evaluate(
      (id) => game.bodies.filter((q) => q.b[0] === 's' && q.b !== id && q.x > 20 && q.x < 1260 && q.y > 60 && q.y < 700).map(({ x, y }) => [x, y]),
      id,
    );
    for (const [x, y] of [...behind.slice(0, 3), [30, 120], [1250, 90], [40, 700], [1250, 650]]) {
      await start();
      await page.mouse.move(x, y);
      for (let i = 0; i < 14; i++) {
        await page.mouse.wheel(0, -240);
        await frames();
        const at = await page.evaluate(() => game.home().s?.id);
        assert.equal(at, id, `with the pointer at ${Math.round(x)}, ${Math.round(y)}, after ${i + 1} steps`);
      }
    }
  }
});

test('a drag turns around the selection, wherever it is on screen', async () => {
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
          game.under(q.x, q.y, 1)!.b === q.b,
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
});

test('the wheel goes to the star nearest to the pointer, whatever is selected', async () => {
  const { page, frames } = await open();
  for (const look of ['s1', null]) {
    await page.evaluate((id) => {
      game.look(id);
      game.goTo({ b: 'g0', p: [0, 0, 0] }, game.FAR, true);
    }, look);
    await frames();
    const [x, y] = await spotAt(page, 's5');
    await page.mouse.move(x - 30, y + 25);
    for (let i = 0; i < 12; i++) {
      await page.mouse.wheel(0, -100);
      await frames();
    }
    assert.equal(await page.evaluate(() => game.home().s?.id), 's5');
    near(await spotAt(page, 's5'), [x - 30, y + 25], 4, 's5');
    // all the way in, the star does not fill the screen
    for (let i = 0; i < 30; i++) {
      await page.mouse.wheel(0, -100);
      await frames();
    }
    const r = await page.evaluate(() => game.bodies.find((q) => q.b === 's5')!.r);
    assert.ok(r > 100 && r < 170, `${r} pixels`);
  }
});

test('zooming in on a planet goes along with it, and panning away or going out ends that', async () => {
  const { page, frames } = await open();
  const start = async () => {
    await page.evaluate(() => game.goTo({ b: 's4', p: [0, 0, 0] }, game.WHOLE, true));
    await frames();
    assert.equal(await page.evaluate(() => game.along()), null);
    const [x, y] = await spotAt(page, 'p4-7');
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, -240);
    await frames();
    assert.equal(await page.evaluate(() => game.along()), 'p4-7');
  };
  await start();
  await page.evaluate(() => game.look('p4-1'));
  assert.equal(await page.evaluate(() => game.along()), 'p4-7');
  await page.evaluate(() => game.pan(50, 0));
  assert.equal(await page.evaluate(() => game.along()), null);
  await start();
  for (let i = 0; i < 3; i++) {
    await page.mouse.wheel(0, 240);
    await frames();
  }
  assert.equal(await page.evaluate(() => game.along()), null);
});

test('with auto-center on, selecting something brings it to the middle, and nothing else changes', async () => {
  const { page, frames } = await open();
  const off = async (id: string) => {
      const [x, y] = await spotAt(page, id);
      return Math.hypot(x - (await page.evaluate(() => game.cx)), y - (await page.evaluate(() => game.cy)));
    },
    start = async (id: string) => {
      await page.evaluate(() => game.goTo({ b: 's4', p: [0, 0, 0] }, game.WHOLE, true));
      await frames();
      await page.evaluate((id) => game.look(id), id);
      await frames();
    };
  await start('p4-7');
  assert.ok((await off('p4-7')) > 20);
  await page.keyboard.press('y');
  assert.equal(await page.getAttribute('#acts button', 'aria-pressed'), 'true');
  await start('p4-2');
  assert.ok((await off('p4-2')) < 1);
  assert.equal(await page.evaluate(() => game.cam.d), await page.evaluate(() => game.WHOLE)); // and it is no closer
  // the wheel still zooms where you point
  const [x, y] = await spotAt(page, 'p4-7');
  await page.mouse.move(x, y);
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, -240);
    await frames();
  }
  assert.equal(await page.evaluate(() => game.along()), 'p4-7');
  // moving or deselecting does not switch it off
  await page.evaluate(() => {
    game.pan(50, 0);
    game.look(null);
  });
  await start('p4-7');
  assert.ok((await off('p4-7')) < 1);
  await page.click('#acts button');
  await start('p4-2');
  assert.ok((await off('p4-2')) > 20);
});

test('the top of the horizon ball goes the way you drag it', async () => {
  const { page, frames } = await open();
  await page.evaluate(() => game.goTo({ b: 's1', p: [0, 0, 0] }, game.WHOLE, true));
  await frames();
  const up = await page.evaluate(() => game.cam.n),
    [x, y] = await page.evaluate(() => [game.cx, document.getElementById('ball')!.getBoundingClientRect().top + 30]);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 50, y, { steps: 5 });
  await page.mouse.up();
  await frames();
  // what was up points to the right now
  const [a, b] = await page.evaluate((up) => {
    const at = game.place('s1')!;
    return [game.see(at)!, game.see(at.map((v, i) => v + up[i] * 0.3) as [number, number, number])!];
  }, up);
  assert.ok(b[0] - a[0] > 20, `${b[0] - a[0]}`);
});

test('F centers the selection and then goes up to it, and Shift+F goes back to the view before that', async () => {
  const { page, frames } = await open();
  const view = () => page.evaluate(() => [game.cam.at.b, game.cam.d, ...game.cam.V] as const),
    press = async (...keys: string[]) => {
      for (const k of keys) await page.keyboard.press(k);
      await frames();
    },
    from = async (at: string, look: string) => {
      await page.evaluate(([at, look]) => {
        game.goTo({ b: at, p: [0, 0, 0] }, game.WHOLE, true);
        game.look(look);
      }, [at, look]);
      await frames();
      return view();
    },
    at = async (id: string, d: number) => {
      near(await spotAt(page, id), await page.evaluate(() => [game.cx, game.cy]), 1, 'in the middle');
      assert.equal(await page.evaluate(() => game.cam.d), d);
    },
    [beside, whole] = await page.evaluate(() => [game.besideIt(), game.WHOLE]);
  const was = await from('s4', 'p4-7');
  await press('f');
  await at('p4-7', whole);
  await press('f');
  await at('p4-7', beside);
  await press('f');
  await at('p4-7', beside);
  await page.evaluate(() => game.turn(60, 20));
  // twice ends up there from anywhere, also with something else right after, and back is still the view from the start
  await page.evaluate(() => game.look('p4-2'));
  assert.equal(await page.evaluate(() => game.cam.at.b), 'p4-7');
  await press('f', 'f');
  await at('p4-2', beside);
  await press('Shift+F');
  assert.deepEqual(await view(), was);
  await press('Shift+F');
  assert.deepEqual(await view(), was);
  // once only centers, and that is undone as well
  await press('f');
  await press('Shift+F');
  assert.deepEqual(await view(), was);
  // after a double-click too
  await page.evaluate(() => game.visit('p4-7'));
  await press('Shift+F');
  assert.deepEqual(await view(), was);
  // with nothing to go back to it is the system
  await from('s1', 'p1-2');
  await page.evaluate(() => game.goTo({ b: 'p1-2', p: [0, 0, 0] }, game.besideIt(), true));
  await press('Shift+F');
  assert.deepEqual((await view()).slice(0, 2), ['s1', whole]);
});

test('what there is to say about where you are shows without selecting it', async () => {
  const { page } = await open();
  const here = async (id: string | null, look: string | null = null) => {
    await page.evaluate(([id, look]) => {
      if (id) game.visit(id);
      else game.flyOut();
      game.look(look);
    }, [id, look]);
    await page.waitForTimeout(250);
    return page.textContent('#here');
  };
  assert.match((await here('s0'))!, /9/);
  assert.equal(await here('p5-0'), 'Unclaimed');
  assert.equal(await here('p5-0', 'p5-0'), '');
  assert.equal(await here('g0'), '');
  assert.equal(await here(null), '');
});

test('with a fleet selected a click gives an order and a double-click also goes to the target, and the order stays', async () => {
  const { page, frames } = await open();
  await page.evaluate(() => {
    game.goTo({ b: 's0', p: [0, 0, 0] }, game.WHOLE, true);
    game.pick(game.living('us').find((f) => f.in.world?.id.startsWith('p0'))!);
  });
  await frames();
  const order = () => page.evaluate(() => ({ making: game.making(), goal: (game.trip?.goal as { id?: string })?.id, sel: game.G.sel, shown: !document.getElementById('order')!.hidden }));
  const [x, y] = await spotAt(page, 'p0-8');
  await page.mouse.dblclick(x, y);
  await frames();
  assert.equal(await page.evaluate(() => game.along()), 'p0-8');
  assert.ok(await page.evaluate(() => game.close() > 0.5));
  const made = await order();
  assert.ok(made.making && made.goal === 'p0-8' && made.sel.length && made.shown, JSON.stringify(made));
  // anything else can be looked at too, without changing the order
  await page.evaluate(() => game.goTo({ b: 's0', p: [0, 0, 0] }, game.WHOLE, true));
  await frames();
  for (const id of ['p0-5', await page.evaluate(() => game.bodies.find((q) => q.f?.side === 'us')!.b)]) {
    const [x, y] = await page.evaluate((id) => {
      const q = game.bodies.find((q) => q.b === id)!;
      return [q.x, q.y];
    }, id);
    await page.mouse.dblclick(x, y);
    await frames();
    assert.equal(await page.evaluate(() => game.along()), id);
    assert.deepEqual(await order(), made);
    await page.evaluate(() => game.goTo({ b: 's0', p: [0, 0, 0] }, game.WHOLE, true));
    await frames();
  }
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await frames();
  const [id, fx, fy] = await page.evaluate(() => {
    const q = game.bodies.find((q) => q.f?.side === 'us')!;
    return [q.b, q.x, q.y] as const;
  });
  await page.mouse.dblclick(fx, fy);
  await frames();
  assert.equal(await page.evaluate(() => game.along()), id);
  assert.ok(await page.evaluate((id) => game.G.sel.includes(Number(id.slice(1))), id));
  // a gate is still there once you are at it
  await page.evaluate(() => game.visit('j0-' + game.systemAt(0).gates[0].to));
  await frames();
  assert.ok(await page.evaluate(() => game.bodies.some((q) => q.b[0] === 'j' && Math.hypot(q.x - game.cx, q.y - game.cy) < 5)));
});

test('with nothing selected the origin is the middle of where you are, or of the screen', async () => {
  const { page, frames } = await open();
  const origin = () => page.evaluate(() => game.origin());
  assert.deepEqual((await origin()).p, [0, 0, 0]);
  await page.evaluate(() => game.visit('s0'));
  await frames();
  const middle = await page.evaluate(() => [game.cx, game.cy]),
    seen = () => page.evaluate(() => game.see(game.spotOf(game.origin()))!);
  near(await seen(), middle, 1, 'the origin at a star');
  // something selected out of sight counts as nothing selected
  await page.evaluate(() => (game.G.look = 's9'));
  assert.ok(!(await page.evaluate(() => game.onScreen(game.see(game.STARS[9].at)))));
  near(await seen(), middle, 1, 'the origin with the selection out of sight');
  await page.evaluate(() => {
    game.G.look = null;
    game.visit('p0-1');
  });
  await frames();
  assert.equal((await origin()).b, 'p0-1');
  // away from the star, it is the spot on its level in the middle of the screen, and a drag keeps that there
  await page.evaluate(() => {
    game.goTo({ b: 's0', p: [0, 0, 0] }, 1);
    game.pan(900, 300);
  });
  await frames();
  const at = () =>
    page.evaluate((p) => {
      const { at, n } = game.STARS[0];
      return { q: game.see(p)!, high: p.reduce((sum, x, i) => sum + (x - at[i]) * n[i], 0) };
    }, spot);
  const spot = await page.evaluate(() => game.spotOf(game.origin()));
  near((await at()).q, middle, 1, 'the origin');
  assert.ok(Math.abs((await at()).high) < 1e-6, 'it is off the grid');
  await page.evaluate(() => game.turn(80, 30));
  await frames();
  near((await at()).q, middle, 1, 'the origin after turning');
});

test('coming closer keeps what is under the pointer there', async () => {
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
  for (const wheel of [-200, -200, -200]) {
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

test('the horizon levels to a system, or stays with the cluster', async () => {
  const { page, frames } = await open();
  const up = () => page.evaluate(() => game.cam.n);
  await page.evaluate(() => game.goTo({ b: 's0', p: [0, 0, 0] }, 2));
  await frames();
  const star = await page.evaluate(() => game.STARS[0].n);
  (await up()).forEach((x, i) => assert.ok(Math.abs(x - star[i]) < 1e-3));
  await page.evaluate(() => game.setLevel('Cluster'));
  await frames();
  (await up()).forEach((x, i) => assert.ok(Math.abs(x - [0, 0, 1][i]) < 1e-3));
});

// the marks of your fleets that nothing covers
const own = (page: Page) =>
  page.evaluate(() => game.bodies.filter((q) => q.f?.side === 'us' && game.under(q.x, q.y, 2)?.b === q.b).map(({ x, y, b }) => ({ x, y, b })));

test('a click on a fleet and then on a star sends it there through the gates, once you say so', async () => {
  const { page, errors, frames } = await open();
  await page.evaluate(() => game.pause(false));
  const [from] = (await own(page)).filter((q) => q.b === 'f0');
  await page.mouse.click(from.x, from.y);
  assert.deepEqual(await page.evaluate(() => game.G.sel), [0]);
  await page.waitForSelector('#words .ask');
  const [x, y] = await spotAt(page, 's4');
  await page.mouse.click(x, y);
  await page.waitForSelector('#sends', { state: 'visible' });
  // time stands still while you choose
  const t = await page.evaluate(() => game.G.t);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => game.G.t), t);
  assert.equal(await page.evaluate(() => game.G.fleets[0].trip), null);
  await page.click('#send');
  await frames();
  assert.deepEqual(...(await page.evaluate(() => [game.G.fleets[0].trip!.stars, game.wayTo(1, 4)] as const)));
  assert.ok(await page.isHidden('#order'));
  await page.waitForFunction((t) => game.G.t > t, t);
  assert.deepEqual(errors, []);
});

test('in a system an order is a sentence that you can step back in, and clicks and the list do the same', async () => {
  const { page, errors, frames } = await open();
  await page.evaluate(() => game.visit('s1'));
  await frames();
  const goal = () => page.evaluate(() => (game.trip?.goal as { id?: string } | undefined)?.id),
    [from] = (await own(page)).filter((q) => q.b === 'f0');
  await page.mouse.click(from.x, from.y);
  const [x, y] = await spotAt(page, 'p1-4');
  await page.mouse.move(x, y);
  await page.waitForFunction(() => game.thought.aim && game.ideas.some((i) => i.c));
  await page.mouse.click(x, y);
  await page.waitForSelector('#sends', { state: 'visible' });
  assert.equal(await goal(), 'p1-4');
  // another fleet comes along
  await page.click('#rows button:enabled');
  assert.equal(await page.evaluate(() => game.G.sel.length), 2);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#sends', { state: 'hidden' });
  assert.equal(await goal(), undefined);
  assert.equal(await page.evaluate(() => game.G.sel.length), 2);
  // the words lead to the same thing. It takes a moment to know how far everything is
  await page.mouse.move(640, 790);
  await page.waitForFunction(() => document.querySelector('#rows button:enabled'));
  await page.click('#rows button:enabled');
  await page.waitForFunction(() => document.querySelectorAll('#words .ask').length === 1 && document.querySelectorAll('#words button').length === 1);
  await page.click('#rows button:enabled');
  await page.waitForSelector('#sends', { state: 'visible' });
  await page.keyboard.press('Enter');
  await frames();
  const to = await page.evaluate(() => [0, 1].map((i) => !!game.G.fleets[i].plan));
  assert.ok(to.some((x) => x), 'nobody left');
  assert.deepEqual(await page.evaluate(() => game.G.sel), []);
  assert.deepEqual(errors, []);
});

test('a number selects a fleet and goes there the second time, Shift adds one, and Escape does one thing at a time', async () => {
  const { page, frames } = await open();
  const sel = () => page.evaluate(() => game.G.sel.length),
    d = () => page.evaluate(() => game.cam.d),
    was = await d();
  await page.keyboard.press('1');
  await frames();
  assert.equal(await d(), was);
  const one = await sel();
  assert.ok(one);
  await page.keyboard.press('1');
  await frames();
  assert.equal(await sel(), one);
  assert.equal(await d(), await page.evaluate(() => game.besideIt()));
  await page.keyboard.press('Shift+Digit2');
  const two = await sel();
  assert.ok(two > one);
  await page.keyboard.press('l');
  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#layers'));
  assert.equal(await sel(), two);
  await page.keyboard.press('Shift+Digit2');
  assert.equal(await sel(), one);
  await page.keyboard.press('Escape');
  assert.equal(await sel(), 0);
});

test('F with nothing selected centers the planet, system, cluster or galaxy you are in', async () => {
  const { page, frames } = await open();
  const far: Record<string, number> = await page.evaluate(() => ({ g0: game.FAR, s0: game.WHOLE, 'p0-1': game.besideIt() }));
  for (const id of [null, 'g0', 's0', 'p0-1']) {
    await page.evaluate((b) => (b ? game.visit(b) : game.flyOut()), id);
    await frames();
    await page.evaluate(() => game.pan(60, 30));
    await page.keyboard.press('f');
    await frames();
    const [middle, eye, d] = await page.evaluate((b) => [b ? game.place(b)! : game.MIDDLE, game.eye, game.cam.d] as const, id);
    near(eye, middle, 1e-9, String(id));
    assert.equal(d, id ? far[id] : 36000);
  }
  // and Shift+F goes back out
  await page.evaluate(() => game.visit('s0'));
  await frames();
  await page.evaluate(() => game.visit('p0-1'));
  await frames();
  await page.keyboard.press('Shift+F');
  await frames();
  assert.equal(await page.evaluate(() => game.cam.at.b), 's0');
});

test('a click never moves the view, and deselecting leaves it going along', async () => {
  const { page, frames } = await open();
  for (const button of ['left', 'right'] as const) {
    await page.evaluate(() => {
      game.goTo({ b: 'p1-3', p: [0, 0, 0] }, 0.05);
      [game.G.look, game.G.sel] = ['p1-3', []];
    });
    await frames();
    const look = () => page.evaluate(() => ({ eye: game.eye, d: game.cam.d, b: game.along(), look: game.G.look })),
      before = await look();
    assert.equal(before.b, 'p1-3');
    const at = button === 'right' ? await spotAt(page, 'p1-3') : await empty(page);
    await page.mouse.click(at[0], at[1], { button });
    await frames();
    const now = await look();
    assert.deepEqual([now.b, now.look, now.d], ['p1-3', null, before.d]);
    near(now.eye, before.eye, 1e-9, 'the view');
  }
});

test('a drag from your own fleet turns the view, and orders nothing', async () => {
  const { page, frames } = await open();
  await page.keyboard.press('Tab');
  await frames();
  const { x, y } = (await page.evaluate(() => {
      const { x, y } = game.bodies.find((q) => q.f?.side === 'us')!;
      return { x, y };
    }))!,
    was = await page.evaluate(() => game.cam.V);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 80, y, { steps: 4 });
  await page.mouse.up();
  await frames();
  assert.notDeepEqual(await page.evaluate(() => game.cam.V), was);
  assert.ok(await page.evaluate(() => game.G.fleets.every((f) => f.side !== 'us' || f.in.world)));
});

test('an order can go to a planet in another system, by flying there first', async () => {
  const { page, frames } = await open();
  await page.keyboard.press('1');
  await page.evaluate(() => game.visit('s4'));
  await frames();
  const [x, y] = await spotAt(page, 'p4-1');
  await page.mouse.click(x, y);
  await page.waitForSelector('#sends', { state: 'visible' });
  // the view stays in the cluster until it is sent
  await page.evaluate(() => {
    for (let i = 0; i < 40; i++) game.zoom(1.5);
  });
  assert.ok((await page.evaluate(() => game.cam.d)) < 81);
  await page.keyboard.press('Enter');
  const trip = await page.evaluate(() => {
    const { stars, to } = game.G.fleets[0].trip!;
    return [stars.at(-1), (to as { id?: string } | null)?.id];
  });
  assert.deepEqual(trip, [4, 'p4-1']);
});

test('from furthest out only the stars show, and the network comes up faintly as you zoom in', async () => {
  const { page, errors, frames } = await open();
  await page.mouse.move(5, 400);
  await page.evaluate(() => (game.C.gates = '#8CD2FF')); // to tell it from the stars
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
  // from somewhere closer it is a look at the map and back, and the view still goes along with the same thing
  await page.evaluate(() => {
    game.look('p4-7');
    game.visit('p4-7');
  });
  await frames();
  const was = await page.evaluate(() => [game.cam.d, ...game.cam.V]);
  await page.keyboard.press('m');
  await frames();
  assert.equal(await page.evaluate(() => game.mapped()), 1);
  await page.keyboard.press('m');
  await frames();
  near(await page.evaluate(() => [game.cam.d, ...game.cam.V]), was, 1e-6, 'back');
  assert.equal(await page.evaluate(() => game.cam.at.b), 'p4-7');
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
  assert.equal(await page.evaluate(() => game.bodies.filter((q) => q.f).length), 0); // the war is only in the cluster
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

test('moving does not change what you turn around, so an arrow turns the view the same way wherever you are', async () => {
  const { page, frames } = await open();
  for (const id of [null, 'g0', 's4']) {
    for (const far of [0, 150, -300]) {
      await page.evaluate((id) => (id ? game.visit(id) : game.flyOut()), id);
      await page.evaluate((far) => game.go(0, far, 0), far);
      await frames();
      const at = await page.evaluate(() => game.origin());
      assert.deepEqual(at, id ? { b: id, p: [0, 0, 0] } : { b: null, p: await page.evaluate(() => game.MIDDLE) }, `${id} ${far}`);
      if (id !== 'g0') continue;
      // what is in front of it goes one way and what is behind it the other
      const ways = await page.evaluate(() => {
        const x = () => game.STARS.map((s) => game.see(s.at)![0]),
          was = x();
        game.turn(-20, 0);
        return x().map((to, i) => Math.sign(to - was[i]));
      });
      assert.ok(ways.filter((w) => w < 0).length > 2 && ways.filter((w) => w > 0).length > 2, `${far}: ${ways}`);
    }
  }
  await page.keyboard.down('ArrowLeft');
  assert.ok(await page.evaluate(() => !!game.turning()));
  await page.keyboard.up('ArrowLeft');
  assert.ok(await page.evaluate(() => !game.turning()));
});

test('the keys move you for as long as they are held, and the menu lists the shortcuts', async () => {
  const { page, frames } = await open();
  await page.evaluate(() => game.goTo({ b: 's4', p: [0, 0, 0] }, game.WHOLE, true));
  await frames();
  const spot = () => spotAt(page, 's4'),
    [x, y] = await spot();
  await page.keyboard.down('d');
  await page.waitForTimeout(300);
  await page.keyboard.up('d');
  await frames();
  const [x2, y2] = await spot();
  assert.ok(x2 < x - 60 && Math.abs(y2 - y) < 5, String([x, y, x2, y2]));
  await page.waitForTimeout(100);
  assert.deepEqual(await spot(), [x2, y2]);
  await page.keyboard.press('w');
  await frames();
  assert.ok((await spot())[1] > y2 + 3);
  // every key moves you, level with the horizon or straight up and down, also where there is no grid. The arrows go round the middle
  for (const at of [null, 'g0', 's4', 'p4-7']) {
    const [w, d, e] = await page.evaluate((id) => {
      const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
        // where the camera is, seen from what it looks at to begin with: to the right, forward and up
        by = (act: () => void) => {
          if (id) game.goTo({ b: id, p: [0, 0, 0] }, id[0] === 'p' ? game.besideIt() : game.cam.d, true);
          else game.flyOut();
          game.lookAt(game.spotOf(game.cam.at));
          const { n, V, d } = game.cam,
            R = game.R,
            F = [n[1] * R[2] - n[2] * R[1], n[2] * R[0] - n[0] * R[2], n[0] * R[1] - n[1] * R[0]],
            was = game.eye.map((x, i) => x - V[i] * d);
          act();
          const to = game.eye.map((x, i) => (x - game.cam.V[i] * game.cam.d - was[i]) / d);
          return [R, F, n].map((o) => dot(to, o));
        };
      return [
        by(() => game.go(0, 50, 0)),
        by(() => game.go(50, 0, 0)),
        by(() => game.go(0, 0, 50)),
      ];
    }, at);
    const most = (v: number[], k: number, way: number) =>
      assert.ok(v[k] * way > 0.01 && v.every((x, i) => i === k || Math.abs(x) < 1e-6), `${at}: ${v}`);
    most(w, 1, 1);
    most(d, 0, 1);
    most(e, 2, 1);
  }
  // and the arrows take you round what you look at, so they go against a drag
  const look = () => page.evaluate(() => game.cam.V);
  for (const [key, dx, dy] of [
    ['ArrowLeft', -1, 0],
    ['ArrowRight', 1, 0],
    ['ArrowUp', 0, -1],
    ['ArrowDown', 0, 1],
  ] as const) {
    await page.evaluate(() => game.goTo({ b: 's4', p: [0, 0, 0] }, game.WHOLE, true, [0.6, 0.6, -0.53]));
    await frames();
    const was = await look();
    await page.evaluate(([dx, dy]) => game.turn(dx * 10, dy * 10), [dx, dy]);
    const dragged = await look();
    await page.evaluate(() => game.goTo({ b: 's4', p: [0, 0, 0] }, game.WHOLE, true, [0.6, 0.6, -0.53]));
    await frames();
    await page.keyboard.press(key);
    const pressed = await look(),
      same = pressed.reduce((sum, x, i) => sum + (x - was[i]) * (dragged[i] - was[i]), 0);
    assert.ok(same < 0, key);
  }
  await page.keyboard.press('Shift+?');
  assert.ok(await page.isVisible('#keys'));
  await page.keyboard.press('/');
  assert.ok(await page.isHidden('#keys'));
  await page.keyboard.press('/');
  assert.ok(await page.isVisible('#keys'));
  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#keys'));
});

test('layers and colors are remembered', async () => {
  const { page, frames, context } = await open();
  await page.keyboard.press('l');
  await page.click('[data-l="mesh"]');
  await page.keyboard.press('c');
  await page.click('[data-k="us"][data-c="#FFFFFF"]');
  await frames();
  const again = await open(context);
  assert.equal(await again.page.evaluate(() => game.LAY.mesh), false);
  assert.equal(await again.page.evaluate(() => game.C.us), '#FFFFFF');
});

test('the built site runs from the folder GitHub Pages serves it in', async () => {
  const { page, errors, frames } = await open(undefined, new URL('/cassette-commander/', site.resolvedUrls!.local[0]).href);
  await frames();
  await page.keyboard.press(' ');
  assert.match((await page.textContent('#time'))!, /^Day \d+, \d\d:\d\d$/);
  assert.match((await page.textContent('#speed'))!, /^[\d,]+×$/);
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
  state.G[0].t = 24 * 99;
  const next = await visit(state);
  assert.match((await next.textContent('#time'))!, /^Day 100,/);
});

test('the music starts with the first click, follows danger, and stays off once it is turned off', async () => {
  const { page, errors, context } = await open();
  assert.equal(await page.evaluate(() => game.playing), undefined);
  await page.mouse.click(640, 120);
  await page.waitForFunction(() => game.playing?.ctx.state === 'running', undefined, { timeout: 20000 });
  const loud = () => page.evaluate(() => (['calm', 'beat', 'ring'] as const).map((k) => game.playing![k].gain.value));
  await page.waitForFunction(() => game.playing!.calm.gain.value > 0.9);
  assert.deepEqual((await loud()).slice(1), [0, 0]);
  // two fleets in one place, and one of them has few ships left
  await page.evaluate(() => {
    const [f] = game.living('us'),
      [foe] = game.living('them');
    foe.in.fleets.splice(foe.in.fleets.indexOf(foe), 1);
    foe.in = f.in;
    f.in.fleets.push(foe);
    foe.ships.length = 2;
    // near enough that it does not go by in a moment
    setInterval(() => (game.cam.d = 1.8), 50);
    game.pause(false);
  });
  await page.waitForFunction(() => game.playing!.ring.gain.value > 0.3);
  const [calm, beat] = await loud();
  assert.ok(calm < 0.05 && beat > 0.95, `calm ${calm}, beat ${beat}`);
  // it is over, and only the ringing is left
  await page.evaluate(() => (game.G.over = 'won'));
  await page.waitForFunction(() => game.playing!.beat.gain.value < 0.01);
  assert.ok((await loud())[2] > 0.05);
  await page.evaluate(() => delete game.G.over);
  await page.click('#music');
  await page.waitForFunction(() => game.playing!.ctx.state === 'suspended');
  const again = await open(context);
  assert.equal(await again.page.getAttribute('#music', 'aria-pressed'), 'false');
  await again.page.mouse.click(640, 120);
  assert.equal(await again.page.evaluate(() => game.playing), undefined);
  assert.deepEqual([...errors, ...again.errors], []);
  await context.close();
});
