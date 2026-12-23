Read `DESIGN.md` before changing how anything looks or how the camera behaves. Its rules came from the owner's feedback.

- `npm run build` joins `src/` into `dist/index.html`. `npm test` runs everything, and `npm run test:war` needs no browser.
- The files in `src/` share one scope, in the order listed in `scripts/build.mjs`. Add new files to that list.
- Keep the code clean and simple. Replace old approaches instead of layering fixes on them.
- After a visual change, look at a screenshot at all three zoom levels: cluster, system and planet.
- `design/canvas/` is reference only.
