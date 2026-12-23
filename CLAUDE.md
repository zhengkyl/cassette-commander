Read `DESIGN.md` before changing how anything looks or how the camera behaves. Its rules came from the owner's feedback.

- `npm run dev` serves the game, `npm run build` checks types and builds, `npm test` runs everything, and `npm run test:war` needs no browser.
- `src/war/` must not import from `src/view/`, `src/ui/` or `src/page.ts`, so it can run and be tested without a page.
- Only the file that declares a shared `let` can change it. Others call its setter, such as `setWar` or `lookAt`. After changing anything visible, call `redraw()`.
- Every push to `main` deploys to GitHub Pages.
- Keep the code clean and simple. Replace old approaches instead of layering fixes on them.
- After a visual change, look at a screenshot at all three zoom levels: cluster, system and planet.
- `design/canvas/` is reference only.
