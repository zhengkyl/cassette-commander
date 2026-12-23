# Cassette Commander

A real-time space war drawn in glowing vector lines on black. You command fleets, shown as labelled dots, and zoom without a break from a whole star cluster to single ships around a planet. In the game itself the title is still "Fleet command".

![The cluster: stars on three axes, with each side's influence](docs/cluster.png)

| A star system | A planet |
|---|---|
| ![Orbits over the gravity mesh](docs/system.png) | ![A fleet's ring around a planet](docs/planet.png) |

**Play it:** https://zhengkyl.github.io/cassette-commander/

## Work on it

You need Node 22.18 or newer, and [pnpm](https://pnpm.io/installation).

```sh
pnpm install
pnpm dev              # play while you edit
pnpm build            # check types and write the site to dist/
pnpm preview          # serve dist/
```

To run the tests:

```sh
pnpm exec playwright install chromium   # once
pnpm test                               # everything
pnpm test:war                           # only the war, no browser needed
```

Every push to `main` is built and tested, and goes live on GitHub Pages if the tests pass. This needs **Source** set to **GitHub Actions** in the repo's Pages settings.

## Play

Drag a dot onto a star, a planet or empty space to send it there. You command whatever the dot stands for, so the zoom level decides whether that is a fleet, a squadron or one ship. The first side to hold two thirds of the worlds wins, as does whoever destroys the other side.

| Input | Does |
|---|---|
| Drag | Turn the view |
| Click | [PLACEHOLDER: click selects] |
| Double-click | [PLACEHOLDER: double-click selects, goes there and follows] |
| Right-drag or Shift-drag | [PLACEHOLDER: moves the view, which stops following] |
| Middle-drag | [PLACEHOLDER: turns the view, even from your own ships] |
| Wheel | [PLACEHOLDER: zooms on what you follow, or else on what is under the pointer, or else on what you turn around] |
| Drag your ships | Give an order. Shift raises or lowers a point in empty space |
| Right-click | [PLACEHOLDER: right-click deselects and stops following] |
| Space, 1 to 5 | Pause, speed |
| Tab | Next fleet |
| F / Backspace | [PLACEHOLDER: go to the selection and follow it, or center where you are / back out one level] |
| H, Q / E | Switch the horizon, roll |
| L / C | Layers / colors |

## What is where

| Path | Holds |
|---|---|
| `src/war/` | The war: stars, fleets, orders, battles, the enemy. It knows nothing about the page |
| `src/view/` | The camera and everything drawn on the canvas |
| `src/ui/` | Mouse, touch, keys and the panels around the canvas |
| `src/main.ts` | Starts the game and runs the loop |
| `src/settings.ts` | Colors and layers |
| `test/war.test.ts` | The war without a browser: orders, orbits, battles, winning |
| `test/page.test.ts` | The page in Chromium: camera rules, dragging orders, saved settings, the built site |
| `DESIGN.md` | The look, the rules that came out of trying things, and open ideas |
| `design/canvas/` | The "Vector phosphor UI" design boards. See the note there |
