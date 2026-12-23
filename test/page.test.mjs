// The page in a real browser: the camera rules, orders by mouse, panels and saved settings
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { chromium } from 'playwright';
import { build } from '../scripts/build.mjs';

const URL = 'http://fleet.test/';
let browser, html;
before(async () => {
  html = await build(`window.game = {
  cam, see, spotOf, where, posOf, turn, pan, zoom, goTo, onBody, onShips, home, press, BODY, STARS, LAY, C, speed, setLevel, flyOut, run: step,
  get G() { return G; }, get eye() { return eye; }, get fly() { return fly; }, get groups() { return groups; }, get pushed() { return pushed; },
};
`);
  browser = await chromium.launch();
});
after(() => browser?.close());

const open = async (context) => {
  context ??= await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const page = await context.newPage(),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (r) => (r.request().url() === URL ? r.fulfill({ contentType: 'text/html', body: html }) : r.abort()));
  await page.goto(URL);
  await page.evaluate(() => game.speed(0));
  const frames = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  await frames();
  return { page, errors, frames, context };
};
const near = (a, b, by, what) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) <= by, `${what}: ${a} is not ${b}`);

test('it starts, draws and logs no errors at every zoom level', async () => {
  const { page, errors, frames } = await open();
  for (const at of [null, 's0', 'p0-1']) {
    await page.evaluate((id) => (id ? game.goTo(game.onBody(id), id[0] === 's' ? 4.3 : 0.2) : game.flyOut()), at);
    await frames();
    const lit = await page.evaluate(() => {
      const c = document.getElementById('map'),
        px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] > 60) n++;
      return n;
    });
    assert.ok(lit > 2000, `${at}: only ${lit} pixels drawn`);
  }
  assert.deepEqual(errors, []);
});

test('attached, turning and zooming never move the target', async () => {
  const { page, frames } = await open();
  for (const id of ['s0', 'p0-1']) {
    await page.evaluate((b) => game.goTo(game.onBody(b), 1), id);
    await frames();
    const spot = () => page.evaluate((b) => game.see(game.where(b, game.G.t)).slice(0, 2), id),
      start = await spot();
    for (const [x, y, wheel] of [
      [200, 150, -300],
      [1100, 700, -300],
      [640, 400, 500],
    ]) {
      await page.mouse.move(x, y);
      await page.mouse.wheel(0, wheel);
      await frames();
      near(await spot(), start, 0.01, id + ' after zooming');
    }
    await page.evaluate(() => game.turn(140, 60));
    await frames();
    near(await spot(), start, 0.01, id + ' after turning');
  }
});

test('detached, the wheel keeps what is under the pointer there', async () => {
  const { page, frames } = await open();
  await page.evaluate(() => game.pan(30, 10));
  await frames();
  // the nearest star that is well inside the window
  const star = await page.evaluate(() => {
    const all = game.STARS.map((s) => ({ id: s.id, q: game.see(s.at) })).filter(({ q }) => q && q[0] > 200 && q[0] < 1080 && q[1] > 150 && q[1] < 650);
    return all.sort((a, b) => a.q[3] - b.q[3])[0];
  });
  await page.mouse.move(star.q[0], star.q[1]);
  for (const wheel of [-200, -200, -200, 300, 300]) {
    await page.mouse.wheel(0, wheel);
    await frames();
    const now = await page.evaluate((id) => game.see(game.BODY[id].at).slice(0, 2), star.id);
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
    const from = game.groups.find((g) => g.side === 'us' && g.ids.length === 12 && !game.G.ships[g.ids[0]].mv),
      clear = (q) => q && q[0] > 60 && q[0] < 1220 && q[1] > 80 && q[1] < 680;
    const to = game.STARS.map((s) => ({ star: s.star, q: game.see(s.at) })).filter(
      ({ star, q }) => clear(q) && game.G.ships[from.ids[0]].loc.b.split('-')[0] !== 'p' + star && Math.hypot(q[0] - from.x, q[1] - from.y) > 80,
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
    assert.ok(s.to.startsWith('p' + plan.to.star + '-'), s.to);
  }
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
