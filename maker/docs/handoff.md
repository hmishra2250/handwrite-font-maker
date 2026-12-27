# Launch handoff

Continue [PR #1](https://github.com/hmishra2250/handwrite-font-maker/pull/1). The PR description carries the current revision, preview URL, test results and remaining manual checks. The [product scope](card-library.md) is the acceptance contract. The [README](../../README.md) explains the supported outputs, limitations and release switches.

The launch promise is to make a handwriting font once and reuse it for cards, labels and other apps. Preserve saved fonts through later visits and make backup and restore easy to find. Cloud accounts and cross-device sync are outside the current implementation.

## Where to work

`maker/` contains the browser application and builds to static files in `maker/out/`. The folders outside it contain an earlier application with a backend and logins. Run commands from `maker/` and check the deployment root before interpreting build failures.

Keep the app and engine in this repository for this release. Their boundaries already allow separate review and testing. Consider extracting a package when a second consumer needs the engine and its public interface can be supported independently.

| Area | Entry points and responsibility |
|---|---|
| Capture and engine | `lib/photo`, `lib/glyphs`, `lib/suggest`, `lib/font` handle image processing, glyphs and portable font files. Trained models ship in `public/`. |
| Background execution | `lib/studio/client.ts`, `ask.ts` and `worker.ts` define requests and run computation away from the UI. |
| Saved fonts | `lib/studio/store.ts` tracks open work. `shelf.ts` stores it in IndexedDB. `components/make/save.ts` exports and restores project backups. |
| Navigation and reuse | `components/make/Studio.tsx`, `Start.tsx` and `Desk.tsx` handle capture, saved-font selection and the work area. |
| Cards | `lib/cards` owns catalog, fitting, composition, crops and exports. `components/make/CardComposer.tsx` and related components own the editor. |
| Other outputs | `components/make/Destinations.tsx`, `Labels.tsx` and the use-your-handwriting guide cover portable fonts, transparent words and cut-apart labels. |
| Automated validation | `tests/`, `tools/card-examples.mjs` and the repository's `.github/workflows/verify.yml` cover engine, browser journeys and sample composition fits. |

## Font ownership and recovery

Fonts save in the current browser and site origin. A different browser profile, device or deployment origin has its own storage. Clearing site data can remove local work. Storage-denied cases must say that the font has not been saved and offer a backup.

- A `.handwriting` backup preserves editable work, including source scans, glyph data and paper text. Treat the file as private. Open it through the backup import to continue in this app on another device or after losing browser storage.
- A TTF or another font format lets someone type their handwriting in compatible destination apps. It does not carry the editable source project back into the maker.
- PNG and PDF outputs carry the rendered content. Card exports must exclude source scans, hidden photos and project data. Experimental layered PDFs contain bitmap handwriting and may import differently across apps.
- Opening an older backup must preserve a newer local font. The existing import compares the stored project and creates another project when needed.

The app has no automatic cloud sync or connected Canva account. The Canva flow downloads a file and gives manual import instructions. Destination account eligibility and import fidelity require checks in that destination. Keep the guide honest about which outputs remain editable.

## Decision on accounts

Keep the first font and every local reuse available without signing in. During the pilot distinguish a discovery problem from a sync problem. Ask people to find their handwriting again unaided. Then check whether they needed it in another browser and whether a backup worked for them. Record failures and lost work separately.

If automatic recovery across devices becomes a priority, offer **Sync this font** after someone has created it. An account should earn its place by recovering real work. The acceptance criteria for that separate change are as follows.

- Sign-in alone uploads nothing. Let the owner choose individual fonts, show exactly which data will leave the device and keep original scans and paper text out by default. A font without scans should make clear which source-editing features are unavailable. Exclude card drafts.
- Keep local editing available offline. Distinguish local save, queued changes, synced and sync failure. Never replace divergent work silently. Offer both versions and fail safely if the connection drops.
- Test recovery on a second device, separation between two accounts on a shared device, sign-out with unsynced edits, revoked access, deletion across devices and independent backup downloads. Document retention and update all local-only privacy claims before enabling any uploads.

## Run and validate

Use Node 22 or newer. Install dependencies and produce a fresh static build before browser tests.

```sh
cd maker
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm run e2e
```

The browser suite uses installed Google Chrome by default. Use `PW_CHANNEL="" npm run e2e` after installing Playwright Chromium with `npx playwright install chromium` when Chrome is unavailable. Set `E2E_PORT` to an unused port if a development server is already running. Keep the feature environment identical between the build and its tests.

```sh
node tools/serve.mjs out 3160
```

Open `http://localhost:3160/#card-examples` to inspect the library. Capture the supplied `public/example.jpg`, name the font, save a backup and make a card. Return through the saved-font list and compose another card without scanning. Restore the backup in a fresh browser context. Check that corrupt backups produce useful feedback and leave current work intact.

Run `node tools/card-examples.mjs` when changing designs, geometry or example art. It regenerates sample assets and checks the supported sample font, shape and credit combinations. Review the generated changes before including them in the PR.

## Release checks

Use the PR's fresh check results for the actual revision being released. A successful local build does not establish the preview configuration or physical device behavior.

1. Confirm the preview builds `maker/` and serves `out/` as static output. Verify the home page, `/make/`, the destination guide and model files. Shared hosting settings affect future deployments and require deliberate review.
2. Check first-time capture and returning saved fonts at phone and desktop sizes. Download a backup, restore it in another browser context and verify that the restored font can make a new card.
3. Check all layouts, photo replacement and reordering, crop preservation, long and unsupported text, exact saved PNG, credit defaults, Back navigation and discard confirmation. Verify offline capture and export after loading the app.
4. On physical phones, test a real handwriting photo, download and supported native sharing. Browser emulation does not establish camera quality or native share behavior.
5. Print labels on A4 and US Letter at 100% scale. Measure a cut label and check overflow. Test destination font and image imports with synthetic assets. Record which device, app and account tier were observed.
6. Record any remaining gaps in the PR. Resolve data loss, private-data exposure or wrong-font output before release. Keep experimental PDF claims consistent with observed behavior.

## Recovery during release

Rebuild with the switches documented in the README when isolating a failing feature. `NEXT_PUBLIC_CARDS=launch` reduces the library, `core` keeps the core card flow and `off` produces the font maker alone. Individual feature switches can disable optional photo, print, story, credit, layers or remembered-design behavior. Verify the selected build before deploying it.

If a deployed revision causes a core regression, restore the previous verified deployment through the hosting provider's rollback process. Confirm the revision and site origin before promotion. Redeploying static files does not restore deleted browser data. Preserve the existing IndexedDB schema and backup format during emergency fixes.

## Learn whether people keep using it

The scoped pilot follows ten consenting people doing a real task. Record unaided font creation, an output they actually keep, destination import success and a distinct later use by day 30. The decision rule is at least eight unaided completions and three later uses. Record using the font in another app separately from returning to Cards. Missing replies remain unknown.

Capture task category and friction without collecting private handwriting, recipients or card text. Improve capture and reuse failures before expanding the library. Arrange pilot participation explicitly. The current app has no usage telemetry or automatic outreach.
