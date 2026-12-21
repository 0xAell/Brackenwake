// Exercise a real save, area planner and cancellation without stepping a live town.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import '../../src/world.js'
import '../../src/sim.js'
import '../../src/orders.js'
import { call, comparePolicy, replay } from './engine.mjs'

const original = Sim.create(Valley.create(171))
const save = JSON.stringify(original)
const read = (name) => readFileSync(new URL('../../src/' + name + '.js', import.meta.url), 'utf8')
// Keep pathfinding inside the budget. Compare every accepted mark and
// refund to the complete 76 by 56 native world, not just the local window.
const local = JSON.parse(save)
const left = 33,
  top = 22,
  w = 14,
  h = 12
const cells = Array.from({ length: w * h }, (_, i) => {
  const c = local.world.cells[(Math.floor(i / w) + top) * local.world.w + left + (i % w)]
  if (c.anchor !== undefined)
    c.anchor = (Math.floor(c.anchor / local.world.w) - top) * w + (c.anchor % local.world.w) - left
  return c
})
for (const person of local.people) {
  person.x -= left
  person.y -= top
}
local.world = { ...local.world, w, h, cells }
const setup = [read('sim'), read('orders'), 'const town=' + JSON.stringify(local)]
const types = ['farm', 'fire', 'tent', 'stock', 'wall', 'path', 'cabin', 'beacon']
const a = { x: 40, y: 26 },
  b = { x: 43, y: 28 }
function build(type, a, b, s = town) {
  const plan = Orders.plan(s, type, a, b, null, true)
  return { count: s.jobs.length, plan, stock: { ...s.resources } }
}
function undo(s = town) {
  for (const job of [...s.jobs]) if (Sim.cancel(s, job.id)) throw Error('Cannot cancel job')
  return { waiting: s.jobs.length, stock: s.resources }
}
const branches = types.map((type) => ({
  name: type,
  expr: call(build, type, { x: a.x - left, y: a.y - top }, { x: b.x - left, y: b.y - top }),
  then: call(undo),
}))
const { rows, ...evidence } = replay({ setup, branches })
const choices = rows.map(({ name, value, next }) => {
  const native = JSON.parse(save)
  const forecast = Orders.plan(native, name, a, b, null)
  assert.equal(JSON.stringify(native), save)
  for (const mark of value.plan.marks) {
    mark.x += left
    mark.y += top
  }
  assert.deepEqual(value, build(name, a, b, native))
  assert.deepEqual(forecast, value.plan)
  assert.equal(value.count, forecast.marks.length)
  assert.deepEqual(next, undo(native))
  assert.deepEqual(next, { waiting: 0, stock: original.resources })
  for (const [key, cost] of Object.entries(forecast.cost))
    assert.equal(value.stock[key], original.resources[key] - cost)
  return { name, count: value.count, wood: value.stock.wood, stone: value.stock.stone }
})
assert.equal(choices[0].count, 8)
assert.equal(choices.at(-1).count, 0)
const inputs = [0, 8, 16, 24].map((reserve) => ({ reserve, choices }))
function baseline({ reserve, choices }) {
  const valid = choices.filter((c) => c.count > 0 && c.wood >= reserve)
  return valid.sort((a, b) => b.count - a.count)[0]?.name ?? 'wait'
}
const policy = comparePolicy(inputs, [...types, 'wait'], baseline)
const results = inputs.map(({ reserve }, i) => {
  const name = policy.actions[i],
    result = choices.find((c) => c.name === name)
  return { reserve, name, accepted: name === 'wait' || (result.count > 0 && result.wood >= reserve) }
})
if (!policy.candidate) assert.ok(results.every((r) => r.accepted))
console.log(
  JSON.stringify({ ...evidence, project: 'Brackenwake', seed: 171, choices, policy, results }, null, 2),
)
