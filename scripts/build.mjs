// Joins the files in src/ into one page, dist/index.html, that needs no server and no bundler.
// The scripts share one scope, so the order below matters: a file may only use what earlier files
// define while it loads. Inside functions, anything goes.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const SCRIPTS = [
  'core', // colors and page helpers
  'maths',
  'galaxy', // stars, planets, where they are
  'fleets', // ships, formations, giving orders
  'names',
  'time', // the war: battles, capturing, winning, the enemy
  'camera', // attach, detach, horizon, zoom
  'flight', // flying from place to place
  'draw', // line and globe helpers
  'mesh',
  'influence',
  'scene',
  'ships',
  'labels',
  'horizon', // the small ball
  'pointer', // mouse and touch
  'panels',
  'keys',
  'loop', // runs everything, so it stays last
];

const read = (name) => readFile(new URL('../src/' + name, import.meta.url), 'utf8');

export const scripts = async (names = SCRIPTS) => (await Promise.all(names.map((n) => read(n + '.js')))).join('\n');

// `extra` is code placed at the end of the shared scope. The tests use it to reach inside the game
export const build = async (extra = '') => {
  const [page, style, script] = await Promise.all([read('page.html'), read('style.css'), scripts()]);
  return page.replace('%STYLE%\n', () => style).replace('%SCRIPT%\n', () => '{\n' + script + extra + '}\n');
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = new URL('../dist/', import.meta.url);
  await mkdir(out, { recursive: true });
  await writeFile(new URL('index.html', out), await build());
  console.log('Built dist/index.html');
}
