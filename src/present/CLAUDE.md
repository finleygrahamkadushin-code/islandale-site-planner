# Present section

Showing the plan (Phase 4D): Present mode, the talk tour, the sun animation, the slow orbit, the compass and scale bar, the loading splash, the PNG snapshot and the WebGL check. **Work from this map.** Open only the files the task names.

## Start here, by task

| To change… | Open |
|---|---|
| Entering and leaving Present, what it hides and puts back | `present.ts` (`usePresent`); what's hidden is the "Present (4D)" block in `../app/styles.css` (`.app.presenting`) |
| Present's control bar: the tour steps, views, sun, orbit, picture, Leave; full screen | `PresentBar.tsx` (`TourSteps`, `useSunPlayer`, `useFullScreen`) |
| The talk tour: its stops, captions, where each looks, which keys step it | `talkTour.ts` (`TALK_TOUR`, `tourPose`, `tourKey`); stepping is `tourGo` / `tourNext` / `tourBack` in `present.ts`; the flight is `usePoseRequest` in `../scene/cameraFocus.ts`, flown by `../scene/CameraRig.tsx` |
| The sun animation's times and speed, the sky's half-hour steps, reduced motion | `sunTimeline.ts` |
| The hour the sun is drawn at | `present.ts` (`useSunHour`), read by `../site/environment/SceneEnvironment.tsx` |
| The compass and scale bar | `CompassScale.tsx` (draws them), `viewMaths.ts` (heading, metres per pixel, round lengths, facing north) |
| What the 3D view reports and does on request (camera readings, face north, snapshot, splash ready) | `ViewProbe.tsx` (inside the Canvas), `viewState.ts` (`useViewHud`, `useSplash`) |
| The snapshot's file name and download | `snapshot.ts` |
| The loading splash | `Splash.tsx` |
| No WebGL 2 | `webgl.ts` (`hasWebGL2`), `NoWebGL.tsx`; the check is in `../scene/Scene.tsx` |
| The slow orbit | `../scene/Scene.tsx` (`autoRotate` on `OrbitControls`; a drag turns it off) |

## How it fits together

- **View state only:** `usePresent`, `useViewHud` and `useSplash` are never saved and never undo steps.
- **No editing while presenting:** objects get no-op handlers (`../scene/useObjectInteraction.ts`), the ground ignores presses and clicks (`../site/TerrainMesh.tsx`), gizmos aren't drawn, and the keyboard only takes Escape and the tour keys (`../ui/useKeyboardShortcuts.ts`).
- **The talk tour (Nov 29):** thirteen stops in the order of Finley's design talk, one or two per section. Right arrow or Page Down goes on, left arrow or Page Up goes back (a presentation clicker sends the Page keys); the bar's chevrons do the same. A stop flies the camera to a saved view or to Scheme C objects (ids `C-0` to `C-4`) seen from a compass bearing, and sets Roofs off and the slow orbit. A stop on objects also fades everything outside its `focus` (through `useIsolate`, the one isolation Present keeps: see `../tools/IsolateChip.tsx`) and shows name labels on what is in focus (the app gets a `touring` class, which un-hides `.labels`); a whole-site stop does neither. `TourTitle` shows the stop's caption and its `note` (what to look at) large at the top, and the bar drops its saved-views row while a stop is up. A stop whose objects are gone or hidden shows the Overview. Leaving Present ends the tour and puts Roofs off, the labels and the isolation back as they were.
- **The sun is a preview:** the animation writes `previewHour` in `usePresent`, never the plan's `environment.hour`. The sky reflection is keyed on `skyHour`, so it rebuilds every half hour, not every frame.
- **After a frame:** the snapshot and the splash use R3F's `addAfterEffect`, so they read the canvas after post-processing has drawn it.

## Talks to

- **Uses:** `../store/planStore` (labels, tool, view requests, environment, roofs off), `../scene/views` (`SAVED_VIEWS`, `viewPose`, `buildingsCentre`), `../scene/cameraFocus` (`usePoseRequest`), `../tools/isolate` (`useIsolate`, the tour's fade), `../site/environment/sun` (`SEASONS`), `../guide/Tip`.
- **Used by:** `../app/App.tsx` (`PresentBar`, the `presenting` class), `../scene/Scene.tsx`, `../site/environment/SceneEnvironment.tsx`, `../layout/TabPanels.tsx` (Start presenting), `../layout/commands.ts` (Present, Save a picture), `../ui/useKeyboardShortcuts.ts`.

## Checks for this section

- **Unit tests:** `npx vitest run src/present`. Then `npx tsc -p tsconfig.app.json --noEmit` from the repo root.
- **Browser tests:** `e2e/present.spec.ts` (the 4D done-when, about 4 minutes). It saves Present pictures of all five views in Realistic and White model to `test-results/present-views/`.
- **Close previews when done:** a browser tab left on the 3D view keeps rendering and can slow the whole machine.
