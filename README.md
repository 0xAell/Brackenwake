# Brackenwake

Three people have landed on a riverbank. At night, boats pass the bend without stopping. Give the settlers a home, feed them and raise a beacon bright enough to turn the first boat.

[**Download the game and source**](https://github.com/0xAell/Brackenwake/archive/refs/heads/main.zip) · [Read the simulation](src/sim.js) · [Follow a week in camp](tests/marooned.test.mjs) · [Design study](docs/STUDY.md)

![River Camp, with Mara, Finn and Ivy near the fire](docs/valley.png)

## Play

Unzip the download and open **index.html** in a current desktop browser. The map is live immediately. Press **Space** to pause and plan. No install, server, network access or API key is needed to play. With Node 22 or newer, `npm run build` packs the same game into **dist/Brackenwake.html** for carrying to another computer.

**River Camp** opens with three beds, a small field and some supplies. Choose **Menu → New colony → Marooned** for a harder start with only a fire and six meals. The map seed changes vegetation and deposits while keeping the crossings and clearing recognizable.

### Your first evening

1. Start with **Gather**. Drag over trees, stone outcrops, berries or lavender. The preview counts valid orders. Settlers choose work based on skills, distance and your priorities.
2. Place a **Cabin** on a clear 3 × 2 patch. Leave the middle tile below its entrance open. Add two **Farm** plots. Ivy and the others sow and harvest crops automatically.
3. Gather enough supplies for a **Beacon**. It costs 44 wood, 22 stone and 2 herbs. Buildings reserve supplies when you place the plan. Cancel outstanding work in **Orders** for a refund.
4. Keep at least five beds, eight planted plots, 24 food and a completed beacon between 19:00 and 06:00. The boat arrives automatically. Choose **Continue with river trade** for daily shipments with three towns. Each town shares a technique after the first exchange.
5. Open **Journal** for the colony record. A visitor can join at dawn on the second day. Settlers who work near each other, share meals and sit by a fire develop friendships.

A day takes four minutes at normal speed. Rain helps crops, storms slow work and surplus food can spoil at dawn. A storehouse protects 24 food until you learn preserving. Hunger can cost a settler their life. The river carries story events each morning that wait for a decision.

### Controls

| Action | Control |
| --- | --- |
| Select a settler, object or patch of ground | Inspect, then click or tap |
| Move the view | Drag in Inspect, right-drag, WASD, arrows or the minimap |
| Zoom | Wheel, pinch or + and − |
| Return to camp | Home or the tree emblem |
| Pause or resume | Space |
| Choose Inspect through Journal | Number keys 1 through 7 |
| Mark an area | Drag with Gather, Farm, Remove, Wall, Path or Cancel by area |
| Give a manual destination | Select a settler, then right-click or use Move to |
| Change a routine | Select a portrait, then choose a work preference and sleep hours |
| Watch the settlement | Follow a settler and press H to hide the interface. Press H or tap to return |
| Enable the synthesized river, weather, wildlife and work sounds | M or the speaker button |
| Dismiss a command or open the menu | Escape |
| Open the field guide | ? or Journal |

**Saves** stay in the current browser. The game autosaves every 15 seconds, at major events and when the page is hidden. Save checkpoint in the menu creates a separate restore point. Keep using the same file location and browser profile. Clearing site data, moving the file or using private browsing may make saves unavailable. Time stops in hidden tabs.

### Scope

This first playable version focuses on peaceful settlement management. A valley has 76 × 56 tiles, up to four residents, eight types of construction and three trading partners. Buildings occupy map footprints and provide services. The interiors are abstract. The game does not simulate combat, separate rooms, a technology tree or a wider world map. Character motion uses individual pixel sprites with procedural movement. Desktop has the most room for the controls. On narrow screens the roster collapses to portraits and the minimap is hidden.

## Development

The [Marooned test](tests/marooned.test.mjs) plays a week from a fixed seed. Starting with six meals and no cabins, it reaches the beacon on day three, trades with three towns and saves and reloads between deliveries. On day seven it checks that all four residents are alive and that no resource balance is negative.

The core build and tests use only Node. The two browser tests also need Playwright and its browser binaries.

```sh
npm test
npm run build
npm run study
npm ci
npx playwright install chromium webkit
npm run browser
```

The browser run drives the offline file through its visible controls. It tests scheduling, bulk orders, refunds, saving and restoring work, the beacon, a visitor, a mobile viewport and starting over. Run `node tests/browser.mjs chromium dist/Brackenwake.html test-results` to capture screenshots.

| Code | Purpose |
| --- | --- |
| [world.js](src/world.js) and [terrain.js](src/terrain.js) | Seeded terrain, tile masks, shorelines and pixel textures |
| [sim.js](src/sim.js) | Serializable fixed-step simulation, pathfinding, needs, social life and events |
| [orders.js](src/orders.js) and [river.js](src/river.js) | Area previews and reservations, river trade and upgrades |
| [game.js](src/game.js) | Input, camera control, menus, saves and the game loop |
| [render.js](src/render.js) and [audio.js](src/audio.js) | Depth sorting, lighting, visual feedback and synthesized ambience |

## Reference and art

Read the [timecoded study](docs/STUDY.md) of [Mrsirrr’s recording](https://youtu.be/a-erI3bZ_P0) and open **dist/Field-Notes.html** after running `npm run study` for the interactive measurements. The repository includes numeric analysis and original game art. It contains no source video, extracted frames, music or third-party game assets.

[PixelLab](https://www.pixellab.ai/pixellab-api) generated the pixel sprites, portraits and item icons from original text prompts. The rest of the landscape, interface, simulation, lighting and sound are generated or drawn in code. No account credentials are required to rebuild the game.

### Verify the reference measurements

The interactive notes open offline. Only the links to the selected timestamps require a connection. To test the chart at desktop and phone widths, run `node tests/study.mjs` after building the notes and installing the browser test dependencies.

The project does not download video. To repeat the numerical pass, supply a local copy of the exact rendition listed in the relevant scan JSON. The scanner was tested with Python 3.12, NumPy 2.5.5 and FFmpeg/FFprobe 9.1. It checks the source hash, presentation times, frame count and trace digests. It writes only numbers.

```sh
python3 docs/frame_scan.py recording-30.webm results-30.csv --verify docs/scan.json
python3 docs/frame_scan.py recording-60.mp4 results-60.csv --verify docs/scan_60.json
```
