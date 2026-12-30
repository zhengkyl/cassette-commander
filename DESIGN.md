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
| White | `#FFFFFF` | Stars, names, guide lines, jump gates |
| Blue | `#2443FF` | The grid at the level of a star, and the system's ring on the horizon ball |
| Teal | `#00B39B` | The second grid, at the level of what you look at |
| Pale blue | `#6EC8FF` | Your fleets, planets and crews |
| Pink | `#E758C0` | The enemy's |
| Yellow | `#FFD92E` | Orders |
| Red, dark blue | `#FF1230`, `#1C38E8` | Spare |

The two sides can be told apart by anyone who is color-blind, since yours are light and filled and the enemy's are darker and hollow.

The defaults live in `ROLES` in `src/settings.ts`. Players can change them in the Colors panel.

## The screen

The whole game happens inside the 3D view, so the interface stays minimal: the date, how fast time runs and Pause at the top middle, a breadcrumb at the top left, a line about the planet or system you are at, details and the order only while something is selected, and the horizon ball. The busy panels on the design boards are for separate screens inside the game's world.

- **Every kind of thing has a mark of its own**, in one weight of line: an arrow is a fleet, a small arrow a ship, a plus a crew, a diamond a gate, and a cross a fight in the open. They are in `src/view/draw.ts`.
- More important things get more lines, never thicker ones. Solid color is only for small marks, for stars, which are solid white at every zoom level, and for the button or word that is on.
- Text has no background, except in a window with an outline and in the names you can click.
- What you can't pick is greyed out, and says why.
- A name is shown for planets, gates, and what you point at or select. The fleets on their way have a ghost where they will arrive, which says when.
- A phone is not a target.

## Each zoom level has its own shape

- **Galaxy:** a flat disc of sectors joined by jump gates. The cluster you play in is one of its 170 sectors, and the only one with a war in it.
- **Cluster:** a creature made of stars, in 3D, around three axes that run both ways.
- **System:** a disc of slightly tilted orbits over a flat grid, with gates above, below and beside it. Fleets are marks.
- **Planet:** a battlefield round it, with every ship in it. There is another around each fight in the open.

## Rules learned by trying

- **A click selects and never moves the view.** With a fleet of yours selected it is an order. A double-click goes to what you clicked, always, so you can look at a target up close while you plan: the first click makes it the target, and the order stays as it is while you look around.
- **F only goes in, and Shift+F only goes back out.** F brings the selection to the middle, as far off as you are, and once it is there F goes up to it. So F twice always ends up close, wherever you were, and once more does nothing. Shift+F goes back to the view you had before that, also after a double-click, and going from one thing to the next up close does not change what that is. When F went back out as well, the same presses did different things depending on where you were. With nothing selected F goes to the planet, system, cluster or galaxy you are in.
- **Auto-center is a setting**, on Y or the button by its name, and it is remembered. While it is on, whatever you select also comes to the middle, as far off as you are, the one time a click moves the view. It changes nothing else: the wheel, turning and following work the same with it. It also held the selection in the middle once, which made it a mode that following does not need.
- **The selection is what you turn around**, at every zoom level. If it is off screen, or more than three times as deep as the view, it is what the view goes along with, then the middle of the system, cluster or galaxy you are in, and only then the middle of the screen. So moving does not change it while that is on screen. When it did, a step forward or back put everything on one side of it, and the same arrow then sent all of it left or all of it right. The origin never jumps: changing it does not move the view.
- **In a system the origin is always on a grid.** The middle of the screen, when it comes to that, is the spot there on the level of the selection, of what the view goes along with, or of the star. Turning around empty space beside the grid was confusing.
- **Two marks.** Brackets are the selection and a ball is the origin, shown while turning, by mouse or arrows, or while the button is held, but not for a click, which may be about to change it. The ball is always the same small size, enough to find the origin from far out without covering what is there up close, and its bright point is what you hold: the side facing you, wherever the pointer is. An arrow near the edge of the screen points to a selection that is out of sight.
- **The pointer is where you zoom in**, at every zoom level, whatever is selected. You go to the thing nearest to it, since there is only empty space between things, and it comes to the pointer on the way, so you end up at it. Up close it is the exact spot, so that you can look around a battle. In a system it never goes on to a star behind it, and a star stops growing when it is almost half as high as the screen. The keys have no pointer, so they zoom on the origin.
- **The right button is for the camera, never for orders:** a drag moves the view and a click deselects.
- **The keys move you, and the mouse moves what it holds.** So D takes you right and a drag to the right takes the stars right. W A S D go forward, back and sideways, level with the horizon at every zoom level, and E goes up and Q down, as in 3D editors and Homeworld 3. The arrows take you round what you turn around: left to the left, and up to look from higher. W going up, Q and E rotating as in strategy games on a flat map, and arrows that turn the disk like a drag did not feel right.
- **Zooming out goes back to the whole place you are in**, with its middle in the middle: the system, then the cluster, then the galaxy. The pointer does not matter.
- **Following is not a mode.** The view goes along with whatever moves that you went to or zoomed in on, as if it stood still, until you pan, zoom out to the whole system or go elsewhere. Nothing marks it, because there is nothing to do about it. Right beside a planet the view always goes along with it, or it would race away.
- **What there is to say about where you are goes under the breadcrumb.** It comes with zooming in and leaves with zooming out, and is not a selection: it changes neither turning nor orders.
- **The horizon moves only when you do.** Auto leans to each system as you fly in. It can also be locked to the cluster or left free.
- **The grids belong to the system.** They are flat and fixed in space, and only the round window onto them follows the view. Finer lines fade in halfway between existing ones, so nothing slides. The one at the star is blue. The teal one is at the level of what you look at, and only shows once the two are apart.
- **Labels stay put.** A label keeps its side of its dot, and only changes sides while it is hidden.
- **Influence is worked out in 2D.** A ball's outline is a circle from any angle. Neighbouring stars on one side join, and everything else overlaps without melting together. The fill is a faint grid.

## Fighting

- **A fleet is one lead ship and its small ships.** It moves as one, and ends with its lead. Small ships that are left join another fleet that is there. No fleets are added during a war.
- **Fleets fly anywhere in a system, but only leave it through jump gates.** A gate hangs in the exact direction of the star it leads to. An order to another star goes through all the gates on the way.
- **Timing is the only cost.** There is no fuel. Fleets that are sent together arrive together, and one can wait for another, or for an enemy on its way.
- **Planets have low, middle or high defences**, a belt around their middle. So it is best to come in over the poles. The shapes of fleets have weak ends too, and two fleets on either side of an enemy catch it in a crossfire.
- **Crews** fly between two planets of one side while those are near each other. They mend defences and replace small ships, and a planet that gets them can hold out. A fleet stops them by sitting halfway, or by a siege from their side.
- **You win by holding two thirds of the planets**, or once no enemy fleet is left.

## Orders

- **An order is a sentence**: who does what, to what, and with whom. Clicks on the map fill in the same words as the list does. It takes two steps, the target and who goes along, and nothing leaves until you press Send.
- **Pointing shows what would happen**: chevrons straight to it, that bend into the real path. Each orbit shows for how long its planet can send crews there.
- **Up close an order goes at once**, since battles do not wait.
- **Time runs in a few big steps, one for each zoom level**, as a multiple of real time: 1,000× where you see ships, 10,000× in part of a system, 30,000× with all of it in view and 100,000× in the cluster. So a battle takes about a minute and a half to watch, and a trip across a system about half a minute. You choose the speed by zooming, so a step comes where the view changes anyway, and the number lights up. A speed that slid along with the zoom, with decimals, felt out of your control. A battle of yours makes it one step slower, which can be 3,000×, but never less than 1,000×. While you choose where fleets go it runs at 1×, where nothing moves that you could see.
- **How fast you watch never changes what happens.** The war goes on in the same small ticks at every speed, and every battle rolls dice of its own that are saved with it. When the ticks were longer from further out, zooming in or out could decide a battle, and one siege took twice as long up close.

## Music

- **Calm is the normal state, and half of it is rests.** It is orchestral, slow and grand, like an old empire in space, in short phrases, so that the ears can relax. A rest is never complete silence, since the return from that is abrupt.
- **Danger is a loud quiet, and only fights between fleets are danger.** The orchestra fades and leaves a deep hum.
- **As a fight nears, a clock ticks faster and faster.** It goes round four notes on plucked strings, and speeds up the most at the end. If there is no fight after all, it slows down and comes to rest on a chord.
- **The fight cuts in, dark and slow.** It is a steady heartbeat, 66 times a minute, and one low note on a piano, twice per heartbeat. Only the clock speeds up.
- **The climax is the last 12 seconds of a fight.** Your ears ring, louder and louder, until it is over. Then the ringing falls in about a second, and a little of it stays for a while. `src/war/ahead.ts` plays the fight ahead on a copy of the war to know when that is.
- **A siege is not that interesting.** Fleets against only a planet keep the calm music, further away, with a faint heartbeat.
- Out in the cluster a fight is over in a moment, so it stays calm there.
- Everything in a fight is wet, with the echo of a large hall, and nothing is muffled.
- Calm comes back at the start of a rest, and grows from there.
- It keeps its own time, since game time slows down and speeds up.
- The sounds are stand-ins, written in `music/score.py` and played by sampled instruments.
- Tried and dropped: drums, fast strings and brass that pile up in a battle, a fight whose beat is uneven or speeds up, two low notes like a shark's, strings all through a fight, a hard cut at its end, a horn for the tunes, and tunes in many short sections for the clock and the piano.

## Sectors are creatures

- **The stars of a sector make a creature, and give it its name.** Everyone knows where a tail is. Bodies curve, no two parts lie on one plane, and the pose is never symmetrical. A sector doesn't have to be fair, and the first should be easy. Yours is a scorpion, and the four sectors closest to it are a whale, a bear, a stag and a dragon. The rest are still scattered stars. They are in `src/war/creatures.ts`.
- The links between stars are the creature's bones. The jump gates follow them.
- **A star's code says where it is, by the same rules in every sector.** So `L2` is always the front right leg, even in a sector you have never seen. `test/war.test.ts` checks each creature.
  - One letter for one part, everywhere. A creature's limbs go by their own names, not one word for all. A name whose letter is taken gives way, so a stag has legs, not hooves.
  - Numbers count from the head.
  - Of a pair, the odd one is on the creature's left and the even one on its right.
  - You start at the tail and the enemy at the head, and the view opens with the head to the right.
- A star or planet shows its code, and its full name while the pointer is on it.

## The galaxy

- `src/war/milkyway.ts` lays out the disc and its sectors. The arms and the bar follow the real Milky Way, and the cluster sits where the Sun does. The arms are only names, not a level.
- **Arms and spokes.** `src/war/links.ts` joins everything in the middle, runs a road along each arm, and crosses from arm to arm with spokes. Hubs, inner and outer zones, an even web, spokes alone and arms alone were tried and dropped.
- **Seen from the side, it is there to admire.** From furthest out there are only stars. Closer in, the network shows faintly behind them, and then fully. Pointing at a sector brings up its name and what is up to three jumps from it.
- **From straight above, it is a map**, and the reverse of the view from the side: a bright network over faint stars. It is the only level flat enough for that. M, or the button at the bottom right, goes there and back. A drag tilts it out of the map, one fading into the other, and going into a sector does too.
- **It has to feel vast.** From far out a sector is a point, and finer stars fade in as you come closer. The stars keep one color. The graphics card draws them (`src/view/dust.ts`), on a canvas behind the map, at one pixel each.
- **Orders stay in the cluster.** The view does not leave it while you choose where fleets go.
- Not settled, so not here: the war between sectors, sending fleets to other sectors, and attacking gates.

## Tried and dropped

Other shapes for a sector: a scatter of stars, where near and far look alike; a flat map; stalks over a floor, which add clutter; and designed shapes such as a hoop, a spindle or a cube, which look built rather than grown.

Zooming on the origin with the pointer over nothing, since a near miss sent you elsewhere. A ball big enough to roll under the pointer at the speed the view turns, which got in the way. Other ways to turn the view: holding whatever is under the pointer, on a ball or on the disc, since then the same drag goes different ways and you cannot tell which before you press; turning less from straight above; tipping over freely there and levelling out afterwards; and an arcball, which never comes level. 3D influence surfaces, contour, band and gas fills, a gravity mesh with wells, a mesh per zoom level, zoom-dependent well depths, the camera that picked its own pivot, and attaching as a state separate from the selection.

In the fighting: dragging fleets to give an order, five speeds to pick from, squadrons, taking a planet by waiting 12 hours, ships that repair themselves, fuel, roads between planets, gravity assists, and picking the side to attack from by hand.

## Known gaps and ideas

1. **No save game.** Closing the page loses the war. Only colors and layers are remembered.
2. **Not proven fun.** Play a full war and note where it gets dull before adding much.
3. The enemy goes for what it can take, and does not plan further ahead than that.
4. The goal of two thirds of the planets is not shown until the war ends.
