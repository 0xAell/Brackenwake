# Settlement orders and refunds

Compare eight building orders on the same twelve tiles in the starting settlement. The guest uses a 14 by 12 window from seed 171. The full native map must agree on every accepted tile, resource cost, queue length and cancellation refund.

Each branch restores the same opening and cancels the order twice from separate copies of the post-order state. This covers planning before work starts. Travel and construction time are outside this comparison.

## Run the check

Use Node 24 from the repository root.

```sh
node tools/jillclimb/engine.mjs --setup
npm run replay:jillclimb
```

Setup verifies the JavaScript wrapper and Wasm from [OpenAI’s Jillclimb demo](https://jillclimb.openai.chatgpt.site/) by SHA-256. Replays use the verified cache offline. Set `JILLCLIMB_DIR` to use a directory containing the exact pinned pair. If either hash changes, stop and review both artifacts. Never commit the binaries or session snapshots.

## Try another decision

Each input has a minimum wood `reserve` and a list of `choices` with a building name, accepted count and remaining wood and stone. Return one offered `name` or `wait`. The report flags orders that break the reserve or cannot place any tiles.

Save one JavaScript function expression in a separate file such as `../trial.js`.

```js
({choices,reserve}) => choices.find(c => c.count && c.wood >= reserve && c.stone >= 6)?.name ?? 'wait'
```

Run `npm run replay:jillclimb -- --candidate ../trial.js`. Keep the policy hash and plan hash with the tested Git revision. Changed decisions are reported as differences. A bad action, a mismatched reference result or a resource failure exits nonzero.

Each decision starts from a fresh [Jillclimb](https://github.com/openai/jillclimb) checkpoint. The policy has no host callbacks. Only the trusted adapter and rule sources run in Node. The child process has a 20-second timeout per job and bounded output. The demo reports fuel on return, so the fuel check cannot interrupt a running instruction. Use reviewed local experiments only.

## Follow the river

After setup, `npm run test:jillclimb` runs the original settlement comparison and a second study of the river. The guest runs the shipping channel, wake, delivery and debris functions. The host compares each route and load with a native town on seed 171. The guest sees one beacon, the stock ledger and the town clock. No canvas or local storage is exposed.

Each of three partners gets a normal and a reduced-motion run. Restoring the point after a delivery and trying another town that day must leave the cargo and benefits unchanged. Eight other branches compare stone and wood from opposite sides with two seeds. The three parent fragments separate into nine children. We compare coordinates to a thousandth of a tile. Counterfactual motion never advances gameplay.

- `npm test` samples hull edges and the wake at 120 Hz, checks fragment mass and verifies that plant contact stays local.
- `npm run build && npm run test:river` exercises a post-victory save in isolated Chromium and WebKit profiles. It checks the actual trade button, reload, the cap of eight active bursts and hitboxes in both motion modes. With the packaged file built, `node tests/river-browser.mjs chromium test-results` also captures four staging views.
- `npm run browser` plays through a new town without a fixture. The two browser checks use the Playwright versions installed with this project.

The ship is part of the presentation. A reload restores the delivered cargo and routes, then waits for the next day’s boat. Particles and the departure clock are never written into the save.
