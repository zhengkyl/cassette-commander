# Design notes

## The look

Cassette futurism, by way of old vector displays: bright flat lines on black.

- Flat colors. No gradients and no shading. Volume comes from lines: hatching, contours, denser grids.
- The text font is Lekton, which is industrial and almost monospaced.
- Boxes, buttons and toggles are plain rectangles, without cut corners.
- Keep each 3D view mostly to one color on plain black. White text has no outline.
- Keep motion simple and rare. Lag is worse than stillness.

| Color | Hex | In the game |
|---|---|---|
| Orange | `#FF5A00` | Axes, planets, orbits, background stars, controls |
| White | `#FFFFFF` | Stars, names, guide lines |
| Blue | `#2443FF` | Gravity mesh and the system's ring on the horizon ball |
| Teal | `#00F5A0` | Your ships |
| Red | `#FF1230` | Enemy ships |
| Yellow | `#FFD92E` | Orders and selected courses |
| Pale blue | `#8CD2FF` | Spare |
| Dark blue | `#1C38E8` | Spare |

The defaults live in `ROLES` in `src/settings.ts`. Players can change them in the Colors panel.

## The screen

The whole game happens inside the 3D view, so the interface stays minimal: a small clock and speeds at the top middle, a breadcrumb at the top left, details only while something is selected, and the horizon ball. The busy panels on the design boards are for separate screens inside the game's world.

Ships and fleets are always dots with labels.

## Each zoom level has its own shape

- **Cluster:** a 3D blob of stars around three axes that run both ways.
- **System:** a flat disc of orbits over the gravity mesh.
- **Planet:** the same mesh close up, with fleets on rings tilted in any direction.

## Rules learned by trying

- **Zooming never slides the view.** Attached, the target stays on its pixel. Detached, whatever is under the pointer stays there.
- **The camera never guesses.** It turns around what the player attached it to, and does not pick a new target by itself.
- **The right button is for the camera, never for orders.** A click detaches, a drag detaches and moves. Orders are given by dragging ships.
- **The horizon moves only when you do.** Auto leans to each system as you fly in. It can also be locked to the cluster or left free.
- **The gravity mesh belongs to the system.** Its grid, depths and widths are fixed in space. Only the round window follows the view. Finer lines fade in halfway between existing ones, so nothing slides.
- **Labels stay put.** A label keeps its side of its dot, and only changes sides while it is hidden. In the cluster only the nearest are named.
- **Courses are straight lines** until slingshots exist.
- **Influence is worked out in 2D.** A ball's outline is a circle from any angle. Neighbouring stars on one side join, and everything else overlaps without melting together. The fill is a faint grid.

## Tried and dropped

3D influence surfaces, contour, band and gas fills, arcs for orders, a mesh per zoom level, zoom-dependent well depths, and the camera that picked its own pivot.

## Known gaps and ideas

1. **No save game.** Closing the page loses the war. Only colors and layers are remembered.
2. **Not proven fun.** Play a full war and note where it gets dull before adding much.
3. **Slingshots:** drag a course through a planet to save time. Wells are only drawn so far, and do not pull on ships.
4. **Supply:** fleets weaken far from worlds they hold, so routes and choke points matter.
5. The enemy only takes the nearest world where it is not outnumbered.
6. The goal of two thirds of the worlds is not shown until the war ends.
