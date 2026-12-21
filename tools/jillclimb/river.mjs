// Run the same river physics and delivery rules on both sides of a
// checkpoint. The guest holds a small stock ledger and one real beacon.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { call, replay } from './engine.mjs'
import '../../src/world.js'
import '../../src/sim.js'
import '../../src/river.js'
import '../../src/river-motion.js'

const setup = ['world', 'river', 'river-motion'].map((part) =>
  readFileSync(new URL('../../src/' + part + '.js', import.meta.url), 'utf8'),
)
const original = Sim.create(Valley.create(171))
original.world.cells[22].obj = 'beacon'
original.endless = true
Object.assign(original.resources, { wood: 40, food: 42, stone: 39, herbs: 6 })
const local = { ...original, world: { cells: [{ obj: 'beacon' }] } }
setup.push('const pier = ' + JSON.stringify(local))
function send(town, quiet, state = pier) {
  const issue = River.deliver(state, town)
  if (issue) throw Error(issue)
  const poses = []
  for (const age of [0, 0.25, 0.5, 1, 1.5, 2.5, 3, 4.75, 5.3, 6, 6.5, 7.49, 7.5, 9]) {
    const b = RiverMotion.boat(age, quiet)
    const wake = RiverMotion.wake(age, quiet)
    if (b && Valley.bank(b.x, b.y) >= 0) throw Error('Boat ran ashore')
    if (wake.some(([x, y]) => Valley.bank(x, y) >= 0 || Valley.bridge(Math.round(x), Math.round(y))))
      throw Error('Dry wake')
    poses.push([age, b ? [b.x, b.y, b.heading].map((n) => Math.round(n * 1000)) : null, wake.length])
  }
  return { stock: state.resources, route: state.river, poses }
}
function again(town, state = pier) {
  return { blocked: River.deliver(state, town), stock: state.resources, route: state.river }
}
function hit(target, side, seed) {
  // JSON carries a single zero. Normalize signed zero after rounding, never nonfinite coordinates.
  const mm = (v) => {
    if (!Number.isFinite(v)) throw Error('Invalid trajectory')
    return Math.round(v * 1000) + 0
  }
  const values = []
  for (const age of [0, 0.1, 0.2, 0.4, 0.7, 0.81, 1, 1.25]) {
    const parts = RiverMotion.fragments(target, age, side, seed)
    values.push(parts.map(({ parent, grain, x, y, z }) => [parent, grain, mm(x), mm(y), mm(z)]))
  }
  return values
}
const branches = [],
  expected = []
for (let i = 0; i < 3; i++)
  for (const quiet of [false, true]) {
    const town = structuredClone(original)
    const before = structuredClone(send(i, quiet, town))
    const next = again((i + 1) % 3, town)
    assert.equal(next.blocked, 'The boat returns tomorrow.')
    assert.deepEqual(next.stock, before.stock)
    assert.deepEqual(next.route, before.route)
    branches.push({
      name: River.partners[i].town + (quiet ? '/still' : '/voyage'),
      expr: call(send, i, quiet),
      then: call(again, (i + 1) % 3),
    })
    expected.push([before, next])
  }
for (const kind of ['tree', 'rock'])
  for (const side of [-1, 1])
    for (const seed of [711, 982]) {
      const a = [kind, side, seed],
        b = [kind, -side, seed]
      branches.push({ name: a.join('/'), expr: call(hit, ...a), then: call(hit, ...b) })
      expected.push([hit(...a), hit(...b)])
    }
const result = replay({ setup, branches })
assert.deepEqual(result, replay({ setup, branches }))
result.rows.forEach(({ value, next }, i) => assert.deepEqual([value, next], expected[i], branches[i].name))
console.log(
  JSON.stringify({
    branches: branches.length,
    towns: 3,
    retries: 6,
    plan: result.planHash,
    engine: result.engineHash,
    fuel: result.totalFuel,
  }),
)
