# For developers

`maker/` is the website: a Next.js app that builds to plain files in `maker/out/`. There is no server. The folders outside `maker/` are an [earlier version](../../docs/ALPHA-HANDOFF.md) that nobody maintains.

| Area | Where |
|---|---|
| Reading a photo | `lib/photo`, and `lib/sheet` for the printed sheet |
| Letters, spacing, accents, made-up letters | `lib/glyphs`, `lib/suggest` |
| Font files | `lib/font` |
| Work off the main thread | `lib/studio/client.ts`, `ask.ts`, `worker.ts` |
| The open font, undo, saving | `lib/studio/store.ts`, `shelf.ts` (IndexedDB), `components/make/save.ts` (backup files) |
| Screens of the app | `components/make`: `Studio.tsx` decides which one is open |
| Cards and labels | `lib/cards`, `lib/labels.ts`, `components/make/Card*.tsx`, [the designs](card-library.md) |
| Tests | `tests` (units), `tests/e2e` (browser) |

## Things to keep

- Nothing a visitor writes, types or photographs leaves the browser. The browser tests fail when a page asks another address for anything.
- When a font could not be saved, the page says so and offers a backup.
- A backup that is older than the font in the browser never replaces it. Both stay.
- Never change the format of the storage or of `.handwriting` files without reading the old one. A newer file says so with a higher number in `handwriting`, and older builds then ask the visitor to reload.
- The numbers on `/accuracy/` are counted from the files in `public/tests`. `tests/results.test.ts` holds them against each other.

## Test

```sh
cd maker
npm ci
npm run typecheck && npm run lint && npm test
npm run build && npm run e2e
```

The browser tests run on the finished site and use Google Chrome. Without it, run `npx playwright install chromium` and then `PW_CHANNEL="" npm run e2e`. They start a server of their own. If the port is taken, set `E2E_PORT` to another one. To test a site that is already running, set `E2E_BASE_URL`. Build and test with the same `NEXT_PUBLIC_` switches.

## Before a release

1. Set `NEXT_PUBLIC_SITE` to the final address. The build warns when it is missing. Links for search engines, the sitemap and share pictures use it.
2. Look up in the hosting settings which folder is built (it must be `maker/`), which branch is the live one, and whether it is published by itself. If it is, **merging to that branch is the launch.**
3. Write down which deployment to go back to. Undoing the merge in git does not bring the old site back, because before it there was no `maker/` on `main`.
4. Settle the address before anybody gets a link. Fonts are kept for one web address. If the app was ever live at another one, keep `/make/` open there, with a note to save a backup and open it at the new address, and redirect only the other pages.
5. If the site takes over the address of the earlier version, redirect `/help/install-fonts` to `/guides/`, `/mobile` to `/make/` and `/pricing` to `/` in the hosting settings. A static export cannot do that itself.
6. After publishing, open the home page, `/make/`, `/accuracy/` and a wrong address. Check that the canonical address of the home page is the live one, and that the source links on `/how-it-works/` open. They point to `main`.
7. Not covered by any test here: real phones and their cameras, sharing from a phone, Word, Windows, Goodnotes, and sheets and labels on real paper. Say what was tried.

If something important breaks, go back to the earlier deployment. Saved fonts stay in the visitors' browsers. `NEXT_PUBLIC_CARDS=launch`, `core` or `off` builds the site with fewer cards or none (see the [README](../../README.md)).
