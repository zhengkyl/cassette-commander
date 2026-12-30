Read `DESIGN.md` before changing how anything looks or how the camera behaves. Its rules came from the owner's feedback.

- `pnpm dev` serves the game, `pnpm build` checks types and builds, `pnpm test` runs everything, and `pnpm test:war` needs no browser.
- Everything the player reads is in `text.json`, in the owner's words. Look it up through `TEXT` in `src/text.ts`, fill the slots in a sentence with `fill`, and never write text in the code. `index.html` takes its text with `{{end.again}}`.
- `src/war/` must not import from `src/view/`, `src/ui/` or `src/page.ts`, so it can run and be tested without a page.
- Only the file that declares a shared `let` can change it. Others call its setter, such as `setWar` or `lookAt`. After changing anything visible, call `redraw()`.
- Every push to `main` deploys to GitHub Pages.
- Keep the code clean and simple. Replace old approaches instead of layering fixes on them.
- After a visual change, look at a screenshot at all four zoom levels: galaxy, cluster, system and planet.
- `design/canvas/` is reference only.
- Never write user-facing prose, such as text in the game or the readme. The owner writes it. Where text is needed, put an obvious placeholder in `text.json`, like `[PLACEHOLDER: battle won]`, and tell them where it is.
