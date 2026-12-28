# Design notes

## The look

Cassette futurism, by way of old vector displays: bright flat lines on black.

- Flat colors. No gradients and no shading. Volume comes from lines: hatching, contours, denser grids.
- Lines stay thin, whatever they mean. Something that matters more gets more lines, never a thicker one. Solid color is for small marks and for a button or word that is on.
- The text font is Lekton, which is industrial and almost monospaced.
- Boxes, buttons and toggles are plain rectangles, without cut corners.
- Keep each 3D view mostly to one color on plain black. White text has no outline.
- Text has no background, except inside a window with an outline.
- Keep motion simple and rare. Lag is worse than stillness.

| Color     | Hex       | In the game                                            |
| --------- | --------- | ------------------------------------------------------ |
| Orange    | `#FF5A00` | Axes, planets, orbits, background stars, controls      |
| White     | `#FFFFFF` | Stars, names, guide lines                              |
| Blue      | `#2443FF` | Gravity mesh and the system's ring on the horizon ball |
| Teal      | `#00F5A0` | Your ships                                             |
| Red       | `#FF1230` | Enemy ships                                            |
| Yellow    | `#FFD92E` | Orders and selected courses                            |
| Pale blue | `#8CD2FF` | Spare                                                  |
| Dark blue | `#1C38E8` | Spare                                                  |

The defaults live in `ROLES` in `src/settings.ts`. Players can change them in the Colors panel.

## The screen

The whole game happens inside the 3D view, and nothing is open unless you ask for it. What is always there is one line at the top, the date and speed, a breadcrumb at the top left, and one button for the menu. The speeds appear when you point at the clock or press it, and the horizon ball while you turn the view, for a moment after the horizon changes, and when you point at its place. The busy panels on the design boards are for separate screens inside the game's world.

Ships and fleets are always dots with labels.

What shows depends on how far out you are, then on what is selected. Anything the pointer is on is named.

| Level                 | At rest                                                               | Once selected                                                                            |
| --------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Galaxy, furthest out  | Only its stars and the home sector                                    | A sector: its fleets and who holds it. A gate: how it is, and destroying or repairing it |
| Galaxy, from the side | Its stars, and faintly what the map shows                             | The same                                                                                 |
| Galaxy, as a map      | The whole network, who holds each sector, battles, the arms           | The same                                                                                 |
| Galaxy, closer        | Also fleets, and the names of your battles                            | The same                                                                                 |
| Sector                | Stars and their links, influence, fleets, gates. Stars go by a letter | A fleet: where it is, and its commander. A gate: as above                                |
| System                | Orbits, mesh, fleets, planets by number                               | Also hulls and actions                                                                   |
| Planet                | Also single ships on their rings                                      | The same                                                                                 |

## Each zoom level has its own shape

- **Galaxy:** a flat disc seen from above, its stars in one color, with jump gates joining the sectors.
- **Sector:** a 3D blob of stars around three axes that run both ways.
- **System:** a flat disc of orbits over the gravity mesh.
- **Planet:** the same mesh close up, with fleets on rings tilted in any direction.

## Rules learned by trying

- **A click selects and never moves the view.** A double-click goes there, and follows anything that moves. Following ends when something else is selected, or the view is panned away. The wheel never ends it, except while aiming an order, so that an order can zoom in on somewhere else. F does the same as a double-click, and with nothing selected it centers the planet, system, cluster or galaxy you are in.
- **The view turns around the origin.** That is what you follow, or else the first of these that is on screen and no more than three times as deep as the view: the selection, the middle of the planet, system, cluster or galaxy you are in, and the middle of the screen. The origin never jumps: changing it does not move the view.
- **Three marks.** Brackets are the selection, a broken circle is what you follow, and a ball is the origin, shown while turning. The ball is always the same size, about as big as one that would roll under the pointer at the speed the view turns, and its bright point is what you hold: the side facing you, wherever the pointer is. An arrow near the edge of the screen points to a selection that is out of sight.
- **Zooming never slides the view.** What you follow keeps its place on screen. Otherwise what is under the pointer does, or over nothing, the origin. Zooming in and out follow the same rule, so one undoes the other.
- **The middle button always turns the view**, even from your own ships, where the left button gives an order. **The right button is for the camera, never for orders:** a drag moves the view and a click deselects.
- **The horizon moves only when you do.** Auto leans to each system as you fly in. It can also be locked to the cluster or left free. Auto is level with the system whenever the gravity mesh shows, so the orbits lie flat on it.
- **The gravity mesh lies level with the horizon**, so it tilts against the orbits when the horizon does. It goes through the plane of the orbits right where you look. Its grid, depths and widths are fixed in space, and only the round window follows the view. Finer lines fade in halfway between existing ones, so nothing slides.
- **The horizon ball follows the pointer.** Dragging across it turns the view, dragging it by its edge rolls it, and a click switches the horizon.
- **Labels stay put.** A label keeps its side of its dot, and only changes sides while it is hidden.
- **One viewing distance for names, clicks and zooming.** In the sector everything is within it, and inside a system whatever is near where you look. Past it, the backdrop of a system cannot be picked, except by an order. Of two things that overlap, a ship is picked before a world and otherwise the nearer one. Whatever the pointer is on is named, so you can see what a click would pick.
- **What cannot be clicked must not look clickable.** Inside a system, other stars shrink to faint points like the rest of the sky, and fleets at other stars are not drawn, because on a flat screen they look as if they were here. A fleet on its way here still shows its course. All of it comes back while an order or a target is being aimed, since those can reach it, and a selected fleet always shows.
- **Courses are straight lines** until slingshots exist.
- **Influence is worked out in 2D.** A ball's outline is a circle from any angle. Neighbouring stars on one side join, and everything else overlaps without melting together. The fill is a faint grid.

## Actions

Ships, squadrons and fleets can do more than go somewhere: stop, withdraw when badly hit, gather, fire on one target and, for squadrons and ships, burn. The rules are in `src/war/actions.ts`. They are listed under the hulls of what is selected, each with a key. An action that cannot be used now stays in its place, dimmed.

## Being tried: connected stars, and plans that commanders pitch

These replace the four strategies. The rules are in `src/war/groups.ts` and `src/war/pitches.ts`.

- **Everything is about links.** Every link between stars is drawn, faintly, since connections are what the owner finds easy to read. Two stars are linked unless a third is clearly nearer to both, so there are few enough to be worth breaking.
- **A side's stars make a group around its home.** Links inside it are hollow lines in its color. A side holds a star while it has more of its worlds than the other, and can only take worlds at a star linked to its group.
- **A star that is cut off from home is lost after 20 days**, unless it is joined up again. An enemy fleet at a star with none of yours cuts it off at once. Its links break into dashes, its ground loses the grid, and a ring around it runs down. That is the whole rule: fleets need no supply.
- Around each star there is a stroke for each of its worlds, in the color of whoever holds it. One being taken fills up. Home has a second ring, and its worlds take four times as long to take.
- **Commanders pitch plans for the map as it is.** Take, cut off, strike, reconnect, defend, repair or stay, each at a named star. A pitch says how long it takes, how many enemy ships are there, which stars it cuts off or joins up again, and which it leaves open. It can bring a second fleet, timed so that both arrive together.
- Pitches are numbered, and the stars on the map carry the same numbers. Pointing at one shows all of it: the courses, the enemy's group breaking up, and a dotted ring on each star left open.
- **The sector stays 3D, and its stars make a creature.** Everyone knows where a tail is. Bodies curve, no two parts lie on one plane, and the pose is never symmetrical. A sector doesn't have to be fair, and the first should be easy. The first is a scorpion: the enemy's only way out is `B1`, and its legs give you ways round. A whale, a bear, a stag and a dragon are for later sectors. All are in `src/war/shapes.ts`, with the `[MOCK: shape]` button.
- **A star's code says where it is, by the same rules in every sector.** So `L2` is always the front right leg, even in a sector you have never seen. `test/war.test.ts` checks each creature.
  - One letter for one part, everywhere: head, antler, back, ribs, tail, wing, claw, leg, paw and fin. The key is `parts` in `text.json`. A creature's limbs go by their own names, not one word for all. A name whose letter is taken gives way, so a stag has legs, not hooves.
  - Numbers count from the head.
  - Of a pair, the odd one is on the creature's left and the even one on its right.
  - You start at the tail and the enemy at the head, and the view opens with the head to the right.
  - The full name shows when the pointer is on a star, when it is selected, and when a pitch is about it.
- Nearer rings are bigger, and nearer links thicker and brighter, as a cue for depth.
- A fleet gets up to three pitches for different stars and of different kinds where it can, and one its commander won't risk yet, dimmed, with the reason and the morale it takes. Bold ones take worse odds than careful ones, and morale moves that. They hold for half a day, so that they do not change while you read.
- The enemy's commanders choose among the same pitches, not always the best. Selecting an enemy fleet shows its plan.
- An order given on the map to a whole fleet ends its plan.
- A fleet calls in when its plan is done, once when it is badly losing a battle, and, without a plan, when it takes a world with all its ships. Two fleets call when a war begins.
- Leaving a battle costs each ship 25% of its hull, which can be the end of it. Without that nobody lost ships.
- In simulated wars on the hoop, always taking new ground wins 1 in 5, picking at random 1 in 4, and always the first pitch half. On the spindle all of them do worse, since the enemy has the better start.
- Commanders do not disobey. Each has a nature, set in `text.json`: bold, careful or loyal.
- During a call time slows to the turtle's speed, unless turtle mode is off. Picking a speed overrides it for that call, as in a battle.
- Nothing opens by itself. A fleet that calls gets one line at the top right, with waves beside its name, and pressing it opens the window below. The commander of a selected fleet can also be opened from its panel, or with Enter. One window is open at a time. Closing it does not answer the call.
- An open window shows the commander, black lines on orange, then morale, ships and pitches. A click on the picture goes to the fleet. The view never moves by itself.
- A commander is three drawings in `faces/`: `NAME-base.svg`, `NAME-blink.svg` and `NAME-open.svg`. `face` in `text.json` says who uses which. They are 320 wide with the same top left corner, and only the eyes or the mouth change. Above 240 down only the eyes may differ, and below it only the mouth and jaw, so that both can move at once.
- They talk for the first few seconds of a call, nod a few pixels on some words, and blink now and then. All of it moves about six times a second.
- The `[MOCK: fleet calls]` button makes a fleet call at once. Remove it when this is settled.

## Being tried: the galaxy

The levels are galaxy, sector, system and planet. What used to be the cluster is now one sector of 170. The arms are only names, not a level.

- `src/war/milkyway.ts` lays out the disc, the sectors and the gates. The arms and the bar follow the real Milky Way, and the home sector sits where the Sun does.
- **Arms and spokes.** `src/war/links.ts` joins everything in the middle, runs a road along each arm, and crosses from arm to arm with spokes. Networks around hubs, inner and outer zones, small hubs, an even web, spokes alone and arms alone were tried and dropped.
- **Seen from the side, the galaxy is there to admire.** From furthest out there are only stars. Closer in, the network shows faintly behind them, and it is fully there once you can see fleets. Pointing at a sector brings up what is up to three jumps from it, and sending a fleet brings up everything.
- **From straight above, the galaxy is a map**, and the reverse of the view from the side: a bright network over faint stars. It is the only level flat enough for that. M, or the button at the bottom right, goes there and back. A drag tilts it out of the map, one fading into the other, and going into a sector does too.
- **Jump gates make the network.** Most gates join neighbours, and long ones make main roads. There are few ways through, so some gates are worth holding. Inside a sector each gate is a pale blue ring on the side it leads to.
- A jump takes no time, but crossing a sector from one gate to the next takes three days. Fleets cannot pass through a sector the enemy wholly holds, or a gate that is destroyed.
- **Gates can be destroyed and repaired** by fleets at either end. It closes the way for both sides. One fleet destroys a gate in 6 days and repairs it in 24, and up to three work faster together. Without a fleet it is mended in 60 days, if one side holds both ends. A fleet already on its way stops at the sector before. The enemy destroys gates in front of sectors where it is about to be outnumbered.
- On the map each half of a link has the color of whoever holds that end, so the front is wherever two colors meet. Links across the front are bright and wide, and an arrowhead shows which way they moved in a month. A destroyed gate leaves two stumps and a cross. Work on one is yellow if yours and red if theirs, a cross for destroying and a plus for repairing.
- **The galaxy's stars keep one color.** Coloring them by who holds them was dropped, and so were a front line, territory and posts as ways to show the war.
- **It has to feel vast.** From far out a sector is a point, and its fleets and name only come up closer in. Finer stars fade in as you come closer (`src/view/dust.ts`). It opens on the whole disc, seen from above.
- `src/war/front.ts` is a MOCK. It only counts fleets, and is not tied to the war inside the home sector. Admirals on both sides move fleets by themselves, except yours leave the home sector to you.
- In simulated wars in one sector with strategies that lose to the enemy's, 4 fleets against 3 did about as badly as 3 against 3, and 5 against 3 won most, except on Guard, which never wins however many there are.
- **The stars are drawn by the graphics card** on a canvas behind the map, at one pixel each. When only time has changed, the galaxy is redrawn five times a second and everything closer about thirty, and at full speed only while you move or follow something.

## Tried and dropped

Other shapes for the sector: a scatter of stars, where near and far look alike; a flat map, since the sector has to be 3D; stalks over a floor, which add clutter; and a cube, a lantern, two linked rings, a spring, two decks, an arch, two twisted roads and the seam of a tennis ball, whose lines cross or bunch up from most sides. Also a hoop with a bar, a spindle, a tent, a basket and a butterfly, which read well but look built rather than grown; three loose rows, which zigzag; and an eagle seen from the front and a scorpion with a claw for each side, which are too symmetrical.

Other labels for stars: Greek or Latin letters along each road, which repeat, and initials or three letters of a star's own name, which say nothing about where it is. Also two-letter codes that each creature made up for itself, where B was the back of one and the body of another.

Standing strategies for fleets, Expand, Rush, Guard and Support, where each beat another: which was best hardly depended on the map, and expanding with all three did about as well as a random mix.

Other ways to turn the view: holding whatever is under the pointer, on a ball or on the disc, since then the same drag goes different ways and you cannot tell which before you press; turning less from straight above; tipping over freely there and levelling out afterwards; and an arcball, which never comes level. 3D influence surfaces, contour, band and gas fills, arcs for orders, a mesh per zoom level, zoom-dependent well depths, the camera that picked its own pivot, attaching as a state separate from the selection, commanders drawn by code or from a 3D head, and actions shown on a line beside the dot or a ring around it.

## Known gaps and ideas

1. **No save game.** Closing the page loses the war. Only colors and layers are remembered.
2. **Not proven fun.** Play a full war and note where it gets dull before adding much.
3. **Slingshots:** drag a course through a planet to save time. Wells are only drawn so far, and do not pull on ships.
4. The goal of two thirds of the worlds is not shown until the war ends.
