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
| Pale blue | `#8CD2FF` | Jump gates |
| Dark blue | `#1C38E8` | Spare |

The defaults live in `ROLES` in `src/settings.ts`. Players can change them in the Colors panel.

## The screen

The whole game happens inside the 3D view, so the interface stays minimal: a small clock and speeds at the top middle, a breadcrumb at the top left, details only while something is selected, and the horizon ball. The busy panels on the design boards are for separate screens inside the game's world.

Ships and fleets are always dots with labels.

## Each zoom level has its own shape

- **Galaxy:** a flat disc of sectors joined by jump gates. The cluster is one of its 170 sectors, and the only one with a war in it.
- **Cluster:** a 3D blob of stars around three axes that run both ways.
- **System:** a flat disc of orbits over the gravity mesh.
- **Planet:** the same mesh close up, with fleets on rings tilted in any direction.

## Rules learned by trying

- **A click selects and never moves the view.** A double-click goes there, and follows anything that moves. Following ends when something else is selected, or the view is panned away. The wheel never ends it, except while aiming an order, so that an order can zoom in on somewhere else. F does the same as a double-click, and with nothing selected it centers the planet, system, cluster or galaxy you are in.
- **The view turns around the origin.** That is what you follow, or else the first of these that is on screen and no more than three times as deep as the view: the selection, the middle of the planet, system, cluster or galaxy you are in, and the middle of the screen. The origin never jumps: changing it does not move the view.
- **Three marks.** Brackets are the selection, a broken circle is what you follow, and a ball is the origin, shown while turning or while the button is held, but not for a click, which may be about to change it. The ball is always the same small size, enough to find the origin from far out without covering what is there up close, and its bright point is what you hold: the side facing you, wherever the pointer is. An arrow near the edge of the screen points to a selection that is out of sight.
- **Zooming never slides the view.** What you follow keeps its place on screen. Otherwise what is under the pointer does, or over nothing, the selection if it is on screen, or else the spot the pointer is on. So pointing just beside something still goes there. Zooming in and out follow the same rule, so one undoes the other. The keys have no pointer, so they zoom on the origin.
- **The middle button always turns the view**, even from your own ships, where the left button gives an order. **The right button is for the camera, never for orders:** a drag moves the view and a click deselects.
- **The horizon moves only when you do.** Auto leans to each system as you fly in. It can also be locked to the cluster or left free.
- **The gravity mesh belongs to the system.** Its grid, depths and widths are fixed in space. Only the round window follows the view. Finer lines fade in halfway between existing ones, so nothing slides.
- **Labels stay put.** A label keeps its side of its dot, and only changes sides while it is hidden. In the cluster only the nearest are named.
- **Courses are straight lines** until slingshots exist.
- **Influence is worked out in 2D.** A ball's outline is a circle from any angle. Neighbouring stars on one side join, and everything else overlaps without melting together. The fill is a faint grid.

## The galaxy

- `src/war/milkyway.ts` lays out the disc and its sectors. The arms and the bar follow the real Milky Way, and the cluster sits where the Sun does. The arms are only names, not a level.
- **Arms and spokes.** `src/war/links.ts` joins everything in the middle, runs a road along each arm, and crosses from arm to arm with spokes. Hubs, inner and outer zones, an even web, spokes alone and arms alone were tried and dropped.
- **Seen from the side, it is there to admire.** From furthest out there are only stars. Closer in, the network shows faintly behind them, and then fully. Pointing at a sector brings up its name and what is up to three jumps from it.
- **From straight above, it is a map**, and the reverse of the view from the side: a bright network over faint stars. It is the only level flat enough for that. M, or the button at the bottom right, goes there and back. A drag tilts it out of the map, one fading into the other, and going into a sector does too.
- **It has to feel vast.** From far out a sector is a point, and finer stars fade in as you come closer. The stars keep one color. The graphics card draws them (`src/view/dust.ts`), on a canvas behind the map, at one pixel each.
- **Orders stay in the cluster.** The view does not leave it while one is being aimed.
- Not settled, so not here: the war between sectors, sending fleets through the gates, and attacking gates.

## Tried and dropped

Zooming on the origin with the pointer over nothing, since a near miss sent you elsewhere. A ball big enough to roll under the pointer at the speed the view turns, which got in the way. Other ways to turn the view: holding whatever is under the pointer, on a ball or on the disc, since then the same drag goes different ways and you cannot tell which before you press; turning less from straight above; tipping over freely there and levelling out afterwards; and an arcball, which never comes level. 3D influence surfaces, contour, band and gas fills, arcs for orders, a mesh per zoom level, zoom-dependent well depths, the camera that picked its own pivot, and attaching as a state separate from the selection.

## Known gaps and ideas

1. **No save game.** Closing the page loses the war. Only colors and layers are remembered.
2. **Not proven fun.** Play a full war and note where it gets dull before adding much.
3. **Slingshots:** drag a course through a planet to save time. Wells are only drawn so far, and do not pull on ships.
4. **Supply:** fleets weaken far from worlds they hold, so routes and choke points matter.
5. The enemy only takes the nearest world where it is not outnumbered.
6. The goal of two thirds of the worlds is not shown until the war ends.
