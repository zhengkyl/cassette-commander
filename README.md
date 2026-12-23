# Cassette Commander

A real-time space war drawn in glowing vector lines on black. You command fleets, shown as labelled dots, and zoom without a break from a whole star cluster to single ships around a planet. In the game itself the title is still "Fleet command".

![The cluster: stars on three axes, with each side's influence](docs/cluster.png)

| A star system | A planet |
|---|---|
| ![Orbits over the gravity mesh](docs/system.png) | ![A fleet's ring around a planet](docs/planet.png) |

## Run it

You need Node 20 or newer. The build has no dependencies.

```sh
npm run build        # writes dist/index.html, then open that file in a browser
```

To run the tests:

```sh
npm install
npx playwright install chromium
npm test             # everything
npm run test:war     # only the war, no browser needed
```

## Play

Drag a dot onto a star, a planet or empty space to send it there. You command whatever the dot stands for, so the zoom level decides whether that is a fleet, a squadron or one ship. The first side to hold two thirds of the worlds wins, as does whoever destroys the other side.

| Input | Does |
|---|---|
| Drag | Turn the view |
| Double-click | Attach the view to a star, planet or fleet |
| Right-drag or Shift-drag | Move the view, which detaches it |
| Wheel | Zoom: on the target when attached, at the pointer when detached |
| Drag your ships | Give an order. Shift raises or lowers a point in empty space |
| Right-click a star or planet | Send what is selected there |
| Space, 1 to 5 | Pause, speed |
| Tab | Next fleet |
| F / Backspace | Attach to the selection / back out one level |
| H, Q / E | Switch the horizon, roll |
| L / C | Layers / colors |

## What is where

| Path | Holds |
|---|---|
| `src/` | The game, in small files. `scripts/build.mjs` lists them in order with a note on each |
| `test/war.test.mjs` | The war without a browser: orders, orbits, battles, winning |
| `test/page.test.mjs` | The page in Chromium: camera rules, dragging orders, saved settings |
| `DESIGN.md` | The look, the rules that came out of trying things, and open ideas |
| `design/canvas/` | The "Vector phosphor UI" design boards. See the note there |

The source files share one scope instead of using modules. The build only joins them.
`dist/index.html` can be published as a Claude artifact unchanged. The `window.claude` lines at the end of `src/loop.js` carry the war across updates there and do nothing elsewhere.
