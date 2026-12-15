import test from 'node:test'
import assert from 'node:assert/strict'
import '../src/world.js'
import '../src/sim.js'
import '../src/river.js'
test('beacon and first victory open trade, one protected shipment per day even after reloading', () => {
  let s = Sim.create(Valley.create())
  assert.ok(River.deliver(s, 0))
  s.endless = true
  assert.ok(River.deliver(s, 0))
  s.world.cells[22].obj = 'beacon'
  assert.ok(River.deliver(s, 2))
  assert.equal(River.deliver(s, 0), null)
  assert.deepEqual(s.resources, { wood: 2, stone: 28, food: 10, herbs: 3 })
  s = JSON.parse(JSON.stringify(s))
  Object.assign(s.resources, { wood: 100, food: 75, herbs: 9 })
  assert.ok(River.deliver(s, 1))
  s.day++
  assert.equal(River.deliver(s, 1), null)
  assert.equal(s.resources.food, 47)
  assert.equal(s.resources.herbs, 6)
  assert.equal(River.count(s), 2)
  s.day++
  assert.equal(River.deliver(s, 2), null)
  assert.equal(River.count(s), 3)
  assert.equal(s.resources.stone, 10)
})
