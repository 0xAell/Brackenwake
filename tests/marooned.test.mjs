import test from 'node:test'
import assert from 'node:assert/strict'
import '../src/world.js'
import '../src/sim.js'
import '../src/orders.js'
import '../src/river.js'

test('Marooned can reach the beacon and all three towns without granting resources', () => {
  let s = Sim.create(Valley.create(171, 'marooned'))
  assert.deepEqual(s.resources, { wood: 0, stone: 0, food: 6, herbs: 0 })
  assert.equal(
    s.world.cells.filter((c) => ['cabin', 'stock', 'tent', 'farm', 'footprint'].includes(c.obj)).length,
    0,
  )
  function mark(kind, x, y, u = x, v = y) {
    const result = Orders.plan(s, kind, { x, y }, { x: u, y: v }, null, true)
    assert.ok(result.marks.length > 0, result.issue || kind)
  }
  function run(seconds) {
    for (let i = 0; i < seconds && !s.outcome; i++) {
      Sim.step(s, 1)
      if (s.event) Sim.choose(s, 0)
    }
  }
  mark('gather', 32, 22, 46, 34)
  run(120)
  mark('cabin', 35, 26)
  mark('cabin', 38, 31)
  mark('tent', 34, 31)
  mark('stock', 40, 24)
  mark('farm', 41, 27, 44, 28)
  mark('beacon', 40, 28)
  run(130)
  mark('gather', 42, 20, 50, 27)
  run(300)
  mark('gather', 32, 22, 46, 34)
  run(180)
  assert.equal(s.outcome, 'won')
  assert.equal(s.day, 3)
  Sim.continue(s)
  for (const [partner, seconds] of [
    [0, 180],
    [2, 240],
    [1, 480],
  ]) {
    assert.equal(River.deliver(s, partner), null)
    s = JSON.parse(JSON.stringify(s))
    run(seconds)
  }
  assert.equal(s.day, 7)
  assert.equal(s.people.length, 4)
  assert.ok(s.people.every((p) => p.health > 0))
  assert.equal(River.count(s), 3)
  assert.ok(Object.values(s.resources).every((n) => n >= 0))
})
