# Design notes

## The look

Cassette futurism, by way of old vector displays: bright flat lines on black.

- Flat colors. No gradients and no shading. Volume comes from lines: hatching, contours, denser grids.
- The text font is Lekton, which is industrial and almost monospaced.
- Boxes, buttons and toggles are plain rectangles, without cut corners.
- Keep each 3D view mostly to one color on plain black. White text has no outline.
- Text has no background, except inside a window with an outline.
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

- **Galaxy:** a flat disc seen from above, its stars in one color, with jump gates joining the sectors.
- **Sector:** a 3D blob of stars around three axes that run both ways.
- **System:** a flat disc of orbits over the gravity mesh.
- **Planet:** the same mesh close up, with fleets on rings tilted in any direction.

## Rules learned by trying

- **A click selects and never moves the view.** A double-click goes there, and follows anything that moves. Following ends when something else is selected, or the view is panned away. The wheel never ends it, except while aiming an order, so that an order can zoom in on somewhere else. F does the same as a double-click, and with nothing selected it centers the planet, system or cluster you are in.
- **The view turns around the origin.** That is what you follow, or else the first of these that is on screen and no more than three times as deep as the view: the selection, the middle of the planet, system or cluster you are in, and the middle of the screen. The origin never jumps: changing it does not move the view.
- **Three marks.** Brackets are the selection, a broken circle is what you follow, and a level ring on an axis is the origin, shown while turning. An arrow near the edge of the screen points to a selection that is out of sight.
- **Zooming never slides the view.** What you follow keeps its place on screen. Otherwise what is under the pointer does, or over nothing, the origin. Zooming in and out follow the same rule, so one undoes the other.
- **The middle button always turns the view**, even from your own ships, where the left button gives an order. **The right button is for the camera, never for orders:** a drag moves the view and a click deselects.
- **The horizon moves only when you do.** Auto leans to each system as you fly in. It can also be locked to the cluster or left free. Auto is level with the system whenever the gravity mesh shows, so the orbits lie flat on it.
- **The gravity mesh lies level with the horizon**, so it tilts against the orbits when the horizon does. It goes through the plane of the orbits right where you look. Its grid, depths and widths are fixed in space, and only the round window follows the view. Finer lines fade in halfway between existing ones, so nothing slides.
- **The horizon ball follows the pointer.** Dragging across it turns the view, dragging it by its edge rolls it, and a click switches the horizon.
- **Labels stay put.** A label keeps its side of its dot, and only changes sides while it is hidden. 
- **One viewing distance for names, clicks and zooming.** In the cluster the nearest seven dots or stars are within it, and inside a system whatever is near where you look. What is within it is picked before anything behind it. Past it, a lone dot in the cluster can still be picked, but the backdrop of a system cannot, except by an order. Of two things that overlap, a ship is picked before a world and otherwise the nearer one. Whatever the pointer is on is named, so you can see what a click would pick.
- **Courses are straight lines** until slingshots exist.
- **Influence is worked out in 2D.** A ball's outline is a circle from any angle. Neighbouring stars on one side join, and everything else overlaps without melting together. The fill is a faint grid.

## Actions

Ships, squadrons and fleets can do more than go somewhere: stop, withdraw when badly hit, gather, fire on one target and, for squadrons and ships, burn. The rules are in `src/war/actions.ts`. They are listed under the hulls of what is selected, each with a key. An action that cannot be used now stays in its place, dimmed.

## Being tried: strategies and fleets that call in

Every fleet, yours or the enemy's, follows a strategy by itself until it is changed. The rules are in `src/war/strategies.ts`.

- **Expand** takes the nearest unclaimed world, then the next. **Rush** goes for the nearest enemy ships or enemy world. **Guard** goes to a world of its side the enemy is at or making for, and otherwise waits. **Support** goes wherever the fleet it chose goes. **Stay** is no strategy.
- **Rush beats Expand, Expand beats Guard, Guard beats Rush.** Rush takes the worlds an expanding side leaves empty. Expand claims the most ground while guards wait. Guards hit 25% harder at worlds they hold. Support doubles up on another fleet, which wins battles but covers less ground. The mix of three fleets matters more than any one of them.
- **A fleet under way does not think again until it arrives**, except that a supporting fleet turns with the one it follows. Leading fleets take no notice of the ones supporting them. Without these two rules, fleets change their minds because of each other for ever.
- The enemy's commanders have natures and morale too, and choose among what is open to them, each with their own taste and a lean towards what beats your fleets' strategies now. One of them thinks again every week or two. Selecting an enemy fleet shows its strategy, so that you can answer it.
- An order given on the map comes first, and the strategy goes on afterwards.
- A fleet calls in when its strategy has nothing left to do, once when it is badly losing a battle, and, without a strategy, when it takes a world with all its ships.
- Commanders do not disobey. Each has a nature, set in `text.json`: bold, careful or loyal. With the fleet's morale it decides which strategies are open. Each nature has one that victories open and one that defeats close. A closed one stays in its place, dimmed, with the reason and the morale it takes.
- Tried in simulated wars and dropped: a combat bonus for Rush over Expand, since the two seldom meet, and faster ships on a rush, which let them slip past the guards.
- Morale starts at 50 of 100. A battle won adds 15 and a world taken 3, and each ship lost takes 3.
- During a call time slows to the turtle's speed, unless turtle mode is off. Picking a speed overrides it for that call, as in a battle.
- Each fleet has a window at the top right, stacked and always there. Closed, it is one line: the fleet and where it is or is going, with waves beside the name of one that is calling. One is open at a time. A call opens its fleet's window by itself, unless you have another open. Closing the window puts the call away without answering it.
- An open window shows the commander, black lines on orange, then morale, ships and strategies. Each strategy shows where it leads now, how long that takes and the enemy ships there. Pointing at one shows its course on the map. A click on the picture goes to the fleet. The view never moves by itself.
- A commander is three drawings in `faces/`: `NAME-base.svg`, `NAME-blink.svg` and `NAME-open.svg`. `face` in `text.json` says who uses which. They are 320 wide with the same top left corner, and only the eyes or the mouth change. Above 240 down only the eyes may differ, and below it only the mouth and jaw, so that both can move at once.
- They talk for the first few seconds of a call, nod a few pixels on some words, and blink now and then. All of it moves about six times a second.
- The `[MOCK: fleet calls]` button makes a fleet call at once. Remove it when this is settled.

## Being tried: the galaxy

The levels are galaxy, sector, system and planet. What used to be the cluster is now one sector of 170. The arms are only names, not a level.

- `src/war/milkyway.ts` lays out the disc, the sectors and the gates. The arms and the bar follow the real Milky Way, and the home sector sits where the Sun does.
- **Jump gates make the network.** Sectors form networks around hubs. Short gates join neighbours, long ones join hubs, and few others cross between networks, so there are choke points. Inside a sector each gate is a pale blue ring on the side it leads to.
- A jump takes no time, but crossing a sector from one gate to the next takes three days. Fleets cannot pass through a sector the enemy wholly holds.
- **The galaxy's stars keep one color.** Coloring them by who holds them was dropped. `src/view/fronts.ts` has four other ways to show the war, being chosen between: a front line, lit gates, territory and posts.
- **It has to feel vast.** From far out a sector is a point, and its fleets and name only come up closer in. Finer stars fade in as you come closer (`src/view/dust.ts`). Three framings are being chosen between: whole, low and measured.
- `src/war/front.ts` is a MOCK. It only counts fleets, and is not tied to the war inside the home sector. Admirals on both sides move fleets by themselves, except yours leave the home sector to you.
- In simulated wars in one sector with strategies that lose to the enemy's, 4 fleets against 3 did about as badly as 3 against 3, and 5 against 3 won most, except on Guard, which never wins however many there are.
- `MOCK` in `src/settings.ts` and `src/ui/views.ts` are the switches. Remove them once a look is chosen.

## Tried and dropped

3D influence surfaces, contour, band and gas fills, arcs for orders, a mesh per zoom level, zoom-dependent well depths, the camera that picked its own pivot, attaching as a state separate from the selection, commanders drawn by code or from a 3D head, and actions shown on a line beside the dot or a ring around it.

## Known gaps and ideas

1. **No save game.** Closing the page loses the war. Only colors and layers are remembered.
2. **Not proven fun.** Play a full war and note where it gets dull before adding much.
3. **Slingshots:** drag a course through a planet to save time. Wells are only drawn so far, and do not pull on ships.
4. **Supply:** fleets weaken far from worlds they hold, so routes and choke points matter.
5. The goal of two thirds of the worlds is not shown until the war ends.
