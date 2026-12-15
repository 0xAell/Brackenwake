import test from 'node:test'
import assert from 'node:assert/strict'
import '../src/world.js'
import '../src/sim.js'
import '../src/orders.js'

test('drag preview crosses newly opened forest rows and precisely predicts the queue', () => {
  const s = Sim.create(Valley.create(171)),
    before = JSON.stringify(s)
  const args = [s, 'gather', { x: 51, y: 26 }, { x: 46, y: 17 }, null]
  const preview = Orders.plan(...args)
  assert.equal(JSON.stringify(s), before)
  assert.ok(preview.marks.length >= 17)
  assert.deepEqual(Orders.plan(...args, true), preview)
  assert.equal(s.jobs.length, preview.marks.length)
  assert.ok(s.jobs.every((j) => s.world.cells[j.area[0]].obj))
})
test('a mixed area spends materials on accepted tiles only and cancellation refunds them', () => {
  const s = Sim.create(Valley.create())
  const a = { x: 40, y: 26 },
    b = { x: 43, y: 28 }
  const preview = Orders.plan(s, 'farm', a, b)
  assert.ok(preview.marks.length > 0 && preview.marks.length < 12)
  assert.equal(preview.cost.wood, preview.marks.length * 2)
  assert.deepEqual(Orders.plan(s, 'farm', a, b, null, true), preview)
  assert.equal(s.resources.wood, 24 - preview.cost.wood)
  Orders.plan(s, 'cancel', a, b, null, true)
  assert.equal(s.resources.wood, 24)
  assert.equal(s.jobs.length, 0)
})
