import test from 'node:test'
import assert from 'node:assert/strict'
import '../src/world.js'
import '../src/sim.js'
import '../src/river.js'
import '../src/river-motion.js'

test('the loaded boat follows the wet channel before passing under the northern bridge', () => {
  const first = RiverMotion.boat(0)
  assert.equal(first.x, 27.65)
  assert.equal(first.y, 25.9)
  let last = first
  for (let i = 1; i < 900; i++) {
    const b = RiverMotion.boat(i / 120)
    assert.ok(b && b.y <= last.y)
    assert.ok(Math.hypot(last.x - b.x, last.y - b.y) < 0.06, 'no teleports')
    assert.ok(Math.abs(b.heading - last.heading) < 0.12, 'no snapping')
    for (const offset of [-0.8, 0, 0.8]) {
      const x = b.x + Math.sin(b.heading) * offset
      const y = b.y - Math.cos(b.heading) * offset
      assert.ok(Valley.bank(x, y) < -0.18, 'hull centreline clears land at ' + i)
    }
    // Check both edges of every timber plank in the painter's rotated hull.
    for (let j = 0; j < 37; j++) {
      const half = Math.round(8 * Math.sin(((j + 1) * Math.PI) / 38) ** 0.48)
      for (const edge of [-half, half + 2]) {
        const u = edge / 20,
          v = (j - 19) / 20
        const x = b.x + Math.cos(b.heading) * u - Math.sin(b.heading) * v
        const y = b.y + Math.cos(b.heading) * v + Math.sin(b.heading) * u
        if (y >= 10.5) assert.ok(Valley.bank(x, y) < -0.1, 'hull reaches dry land')
      }
    }
    const wake = RiverMotion.wake(i / 120)
    assert.ok(wake.length <= 24)
    for (const [x, y] of wake) {
      assert.ok(Valley.bank(x, y) < -0.05)
      assert.ok(!Valley.bridge(Math.round(x), Math.round(y)))
    }
    last = b
  }
  assert.ok(last.y < 10 && last.y > 8)
  assert.equal(RiverMotion.boat(7.5), null)
  assert.equal(RiverMotion.boat(0, true), null)
  assert.deepEqual(RiverMotion.wake(1, true), [])
})

test('logging and mining break into bounded parent and child pieces and leave nothing in a save', () => {
  const state = Sim.create(Valley.create(171))
  const snapshot = JSON.stringify(state)
  for (const material of ['tree', 'rock']) {
    const sample = (age, side = 1) => RiverMotion.fragments(material, age, side, 711)
    assert.equal(sample(0).length, 3)
    const split = sample(0.21)
    assert.equal(split.length, 9)
    for (let k = 0; k < 3; k++) {
      const group = split.filter((v) => v.parent === k)
      assert.equal(group.length, 3)
      assert.equal(new Set(group.map((p) => p.grain)).size, 1)
      assert.ok(Math.abs(group.reduce((a, p) => a + p.mass, 0) - 1) < 0.00001)
    }
    for (let i = 0; i < 120; i++) {
      const a = sample(i / 120)
      assert.deepEqual(a, sample(i / 120))
      const other = sample(i / 120, -1)
      assert.equal(a.length, other.length)
      for (const [j, p] of a.entries()) {
        assert.ok(p.z >= 0 && p.z < 2 && Math.abs(p.x) < 2)
        assert.equal(p.x + other[j].x, 0)
      }
    }
    assert.deepEqual(sample(1.3), [])
    assert.deepEqual(sample(-1), [])
  }
  assert.deepEqual(RiverMotion.fragments('farm', 0.1, 1, 711), [])
  assert.equal(JSON.stringify(state), snapshot)
})

test('foliage reacts locally to a passing settler, with weather strength and a still mode', () => {
  const p = { x: 4, y: 9, path: [100] }
  const a = RiverMotion.brush(4.2, 9, [p], 3, 'Clear')
  assert.ok(a.press > 0)
  assert.equal(RiverMotion.brush(6, 9, [p], 3, 'Clear').press, 0)
  assert.equal(RiverMotion.brush(4.2, 9, [{ ...p, path: [] }], 3, 'Clear').press, 0)
  assert.ok(Math.abs(RiverMotion.brush(4.2, 9, [], 3, 'Storm').wind) > Math.abs(a.wind))
  assert.deepEqual(RiverMotion.brush(4.2, 9, [p], 3, 'Storm', true), { wind: 0, press: 0 })
})
