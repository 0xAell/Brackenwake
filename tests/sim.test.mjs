import { test } from 'node:test'
import assert from 'node:assert/strict'
import '../src/sim.js'
import '../src/world.js'

const sim = globalThis.Sim
const makeWorld = () => ({
  w: 76,
  h: 56,
  seed: 'tide',
  cells: Array.from({ length: 76 * 56 }, () => ({ ground: 'grass', obj: null, variant: 0 })),
})
const at = (w, x, y) => w.cells[x + y * w.w]
function mark(w, obj, x, y) {
  for (const t of sim.tiles(obj, x, y)) {
    const c = at(w, t.x, t.y)
    if (t.x === x && t.y === y) c.obj = obj
    else {
      c.obj = 'footprint'
      c.anchor = x + y * w.w
    }
  }
}
function village() {
  const w = makeWorld()
  mark(w, 'tent', 34, 24)
  mark(w, 'cabin', 40, 24)
  mark(w, 'stock', 40, 32)
  mark(w, 'fire', 36, 30)
  for (let x = 32; x < 38; x++) {
    mark(w, 'farm', x, 32)
    at(w, x, 32).growth = 0.35
  }
  return sim.create(w)
}
function order(s, kind, x, y, id) {
  const message = sim.order(s, kind, x, y, id)
  assert.equal(message, null, kind + ' (' + x + ', ' + y + ') ' + message)
}
function run(s, seconds) {
  for (let i = 0; i < seconds && !s.outcome; i++) {
    sim.step(s, 1)
    if (s.event) sim.choose(s, 1)
  }
}
function validReservations(s) {
  const workers = s.jobs.filter((j) => j.worker != null).map((j) => j.worker)
  assert.equal(workers.length, new Set(workers).size)
  for (const j of s.jobs) {
    if (j.worker != null) assert.ok(s.people.some((p) => p.id === j.worker && p.job === j.id))
    assert.ok(j.progress >= 0 && j.progress <= 1)
  }
  for (const p of s.people) {
    if (p.job != null) assert.ok(s.jobs.some((j) => j.id === p.job && j.worker === p.id))
    for (const k of ['food', 'rest', 'health', 'mood']) assert.ok(p[k] >= 0 && p[k] <= 100)
  }
  for (const n of Object.values(s.resources)) assert.ok(n >= 0)
}

test('building reserves the entire footprint and cancellation refunds exactly once', () => {
  const s = village(),
    original = { ...s.resources },
    snapshot = JSON.stringify(s)
  assert.equal(sim.check(s, 'cabin', 32, 27), null)
  assert.equal(JSON.stringify(s), snapshot)
  order(s, 'cabin', 32, 27)
  assert.equal(s.resources.wood, original.wood - sim.costs.cabin.wood)
  assert.ok(sim.order(s, 'farm', 31, 26))
  assert.ok(sim.order(s, 'wall', 32, 28))
  assert.ok(sim.order(s, 'wall', 36, 31))
  assert.ok(sim.order(s, 'cabin', 0, 0))
  sim.step(s, 5)
  validReservations(s)
  assert.ok(s.jobs[0].progress > 0)
  order(s, 'cancel', 31, 26)
  assert.ok(sim.order(s, 'cancel', 31, 26))
  assert.deepEqual(s.resources, original)
  validReservations(s)
})
test('cancelling by ID only affects the selected order on a shared tile', () => {
  const s = sim.create(globalThis.Valley.create())
  const original = { ...s.resources }
  order(s, 'farm', 41, 27)
  order(s, 'move', 41, 27, 1)
  order(s, 'move', 41, 27, 2)
  const [farm, first, second] = s.jobs
  assert.equal(sim.cancel(s, second.id), null)
  assert.deepEqual(s.jobs, [farm, first])
  assert.equal(s.people[1].job, null)
  assert.equal(s.resources.wood, original.wood - sim.costs.farm.wood)
  assert.equal(sim.cancel(s, farm.id), null)
  assert.ok(sim.cancel(s, farm.id))
  assert.deepEqual(s.resources, original)
  assert.deepEqual(s.jobs, [first])
  validReservations(s)
})
test('footprints are built and completely removed by clicking a side tile', () => {
  const s = village()
  order(s, 'cabin', 32, 27)
  sim.step(s, 25)
  assert.equal(at(s.world, 32, 27).obj, 'cabin')
  assert.equal(at(s.world, 31, 26).anchor, 32 + 27 * s.world.w)
  assert.ok(sim.goals(s)[0].done)
  order(s, 'remove', 31, 26)
  sim.step(s, 15)
  assert.equal(at(s.world, 32, 27).obj, null)
  assert.equal(at(s.world, 31, 26).obj, null)
  assert.equal(s.resources.wood, 16)
  assert.ok(!sim.goals(s)[0].done)
})
test('routes cannot cross water, can use bridges and reroute around new plans', () => {
  const w = makeWorld()
  for (let y = 0; y < w.h; y++) at(w, 32, y).ground = 'water'
  mark(w, 'tree', 30, 28)
  const s = sim.create(w)
  assert.ok(sim.order(s, 'gather', 30, 28))
  assert.ok(sim.order(s, 'move', 29, 28, 1))
  at(w, 32, 20).ground = 'bridge'
  order(s, 'move', 29, 28, 1)
  const p = s.people[0],
    bridge = 32 + 20 * w.w
  assert.ok(p.path.includes(bridge))
  const k = p.path[1]
  order(s, 'wall', k % w.w, Math.floor(k / w.w))
  assert.ok(!p.path.includes(k))
  let crossed = false
  for (let n = 0; n < 200 && p.job != null; n++) {
    sim.step(s, 0.125)
    const ground = at(w, Math.round(p.x), Math.round(p.y)).ground
    if (ground === 'bridge') crossed = true
    assert.notEqual(ground, 'water')
    validReservations(s)
  }
  assert.ok(crossed)
  assert.deepEqual([p.x, p.y], [29, 28])
})
test('priority, preferences and manual movement respect existing reservations', () => {
  const w = makeWorld()
  ;[29, 30, 31, 32].forEach((x) => mark(w, 'tree', x, 28))
  const s = sim.create(w)
  ;[29, 30, 31, 32].forEach((x) => order(s, 'gather', x, 28))
  sim.prioritize(s, s.jobs[0].id)
  sim.preference(s, 1, 'gather')
  sim.step(s, 5)
  assert.equal(s.jobs[0].worker, 1)
  const progress = s.jobs[0].progress
  assert.ok(progress > 0)
  order(s, 'move', 35, 29, 1)
  assert.equal(s.jobs[0].worker, null)
  assert.equal(s.jobs[0].progress, progress)
  validReservations(s)
  sim.step(s, 40)
  assert.equal(s.resources.wood, 48)
  assert.equal(s.jobs.length, 0)
})
test('food, beds and farming are automatic, and events pause and serialize', () => {
  const s = village()
  for (const p of s.people) p.food = 40
  sim.step(s, 8)
  assert.equal(s.resources.food, 15)
  sim.step(s, 152)
  assert.equal(s.day, 2)
  assert.ok(s.people.every((p) => p.action === 'sleep'))
  assert.deepEqual(s.people.map((p) => p.bed).sort(), [34 + 24 * 76, 40 + 24 * 76, 40 + 24 * 76])
  sim.step(s, 90)
  assert.equal(s.event.kind, 'arrival')
  const snapshot = JSON.stringify(s)
  sim.step(s, 500)
  assert.equal(JSON.stringify(s), snapshot)
  const other = JSON.parse(snapshot)
  sim.choose(s, 0)
  sim.choose(other, 1)
  assert.equal(s.people.length, 4)
  assert.equal(other.people.length, 3)
  assert.equal(other.resources.wood, s.resources.wood + 12)
  const before = s.resources.food
  sim.step(s, 170)
  assert.ok(s.resources.food > before)
  for (let x = 32; x < 38; x++) {
    const c = at(s.world, x, 32)
    assert.ok(c.planted && c.growth > 0 && c.growth < 0.75)
  }
})
test('save in flight and replay with a different frame rate gives identical state', () => {
  const s = village()
  order(s, 'farm', 38, 32)
  order(s, 'tent', 32, 27)
  sim.step(s, 2.5)
  const restored = JSON.parse(JSON.stringify(s))
  sim.step(s, 219.5)
  for (let i = 0; i < 219.5 * 60; i++) sim.step(restored, 1 / 60)
  assert.deepEqual(restored, s)
  validReservations(restored)
})
test('a complete run can win from starting stock and continue in endless mode', () => {
  const s = village(),
    w = s.world
  order(s, 'farm', 38, 32)
  order(s, 'farm', 39, 34)
  order(s, 'cabin', 32, 27)
  for (const [obj, count, y] of [
    ['tree', 7, 21],
    ['rock', 4, 35],
    ['berry', 5, 37],
  ]) {
    for (let x = 32; x < 32 + count; x++) {
      mark(w, obj, x, y)
      order(s, 'gather', x, y)
    }
  }
  for (let t = 0; t < 400; t++) {
    run(s, 1)
    validReservations(s)
    if (sim.check(s, 'beacon', 43, 28) == null) break
  }
  order(s, 'beacon', 43, 28)
  run(s, 400)
  assert.ok(
    sim.goals(s).every((g) => g.done),
    JSON.stringify(sim.goals(s)),
  )
  assert.equal(s.outcome, 'won')
  const time = s.ticks
  sim.continue(s)
  run(s, 300)
  assert.ok(s.ticks > time + 2000)
  assert.equal(s.outcome, null)
  assert.equal(s.endless, true)
  validReservations(s)
})
test('starvation has consequences and a lost settlement cannot resume', () => {
  const s = sim.create(makeWorld())
  s.resources.food = 0
  run(s, 600)
  assert.equal(s.outcome, 'lost')
  assert.equal(s.people.length, 0)
  sim.continue(s)
  assert.equal(s.outcome, 'lost')
})

test('a line of marked trees opens a route in dependency order', () => {
  const w = makeWorld()
  for (let y = 0; y < w.h; y++) at(w, 32, y).ground = 'water'
  at(w, 32, 28).ground = 'grass'
  mark(w, 'tree', 32, 28)
  mark(w, 'tree', 31, 28)
  const s = sim.create(w)
  assert.ok(sim.check(s, 'gather', 31, 28))
  order(s, 'gather', 32, 28)
  order(s, 'gather', 31, 28)
  sim.prioritize(s, s.jobs[1].id)
  sim.step(s, 2)
  assert.equal(s.jobs[1].worker, null)
  sim.step(s, 24)
  assert.equal(s.resources.wood, 36)
  assert.equal(s.jobs.length, 0)
})
test('the playable valley supports a complete run across several seeds', () => {
  for (const seed of [171, 1, 55, 99, 12567]) {
    const s = sim.create(globalThis.Valley.create(seed))
    order(s, 'cabin', 38, 31)
    order(s, 'farm', 45, 27)
    order(s, 'farm', 41, 27)
    const wood = [
      [45, 25],
      [46, 26],
      [46, 29],
      [45, 32],
      [43, 33],
      [41, 34],
      [42, 34],
    ]
    const stone = [
      [32, 27],
      [43, 24],
      [43, 31],
      [44, 31],
    ]
    const berries = [
      [33, 26],
      [42, 25],
      [45, 28],
      [41, 31],
    ]
    for (const [x, y] of [...wood, ...stone, ...berries]) order(s, 'gather', x, y)
    run(s, 60)
    order(s, 'beacon', 40, 28)
    run(s, 49)
    assert.equal(s.outcome, null)
    assert.equal(at(s.world, 40, 28).obj, 'beacon')
    assert.match(sim.goals(s).at(-1).text, /Signal at night/)
    run(s, 1)
    assert.equal(s.hour, 19)
    assert.equal(s.outcome, 'won', 'seed ' + seed)
    validReservations(s)
  }
})
test('automation remains healthy and deterministic through a week of changes', () => {
  const s = sim.create(globalThis.Valley.create())
  run(s, 230)
  const other = JSON.parse(JSON.stringify(s))
  const weather = new Set()
  for (let n = 0; n < 6; n++) {
    run(s, 240)
    run(other, 240)
    weather.add(s.weather)
    validReservations(s)
    assert.equal(s.people.length, 3)
  }
  assert.ok(weather.size > 1)
  assert.equal(s.day, 8)
  assert.deepEqual(s, other)
})
test('the starting settlement can feed Rowan without manual orders', () => {
  const s = sim.create(globalThis.Valley.create())
  for (let i = 0; i < 120; i++) {
    sim.step(s, 10)
    if (s.event) sim.choose(s, 0)
    assert.ok(s.resources.food > 0)
    assert.ok(s.people.every((p) => p.health === 100))
  }
  assert.equal(s.day, 6)
  assert.equal(s.people.length, 4)
  const ties = sim.friends(s, 4)
  assert.equal(ties.length, 3)
  assert.ok(ties.every((f) => f.bond > 0 && f.bond <= 100))
  assert.ok(ties[0].bond >= ties[1].bond && ties[1].bond >= ties[2].bond)
  validReservations(s)
})

test('each settler can follow a different sleep schedule across midnight', () => {
  const s = sim.create(globalThis.Valley.create())
  assert.ok(s.people.every((p) => p.shift === 'usual'))
  for (const [id, value] of [
    [1, 'early'],
    [2, 'late'],
    [3, 'night'],
  ])
    sim.shift(s, id, value)
  sim.shift(s, 1, 'unknown')
  assert.equal(s.people[0].shift, 'early')
  const asleep = () => s.people.filter((p) => p.action === 'sleep').map((p) => p.id)
  run(s, 1)
  assert.deepEqual(asleep(), [3])
  run(s, 79) // 16:00
  assert.deepEqual(asleep(), [])
  run(s, 30) // 19:00
  assert.deepEqual(asleep(), [1])
  run(s, 50) // midnight
  assert.deepEqual(asleep(), [1, 2])
  run(s, 30) // 03:00
  assert.deepEqual(asleep(), [2])
  run(s, 50) // 08:00
  assert.deepEqual(asleep(), [3])
  sim.shift(s, 3, 'usual')
  assert.deepEqual(asleep(), [])
  validReservations(s)
})
test('a shift change releases a partially completed job for a coworker', () => {
  const s = village()
  order(s, 'cabin', 32, 27, 1)
  sim.step(s, 5)
  const j = s.jobs[0],
    progress = j.progress
  assert.equal(j.worker, 1)
  assert.ok(progress > 0)
  sim.shift(s, 1, 'night')
  sim.step(s, 1)
  assert.equal(s.people[0].action, 'sleep')
  assert.ok(j.worker != null && j.worker !== 1)
  assert.ok(j.progress >= progress)
  validReservations(s)
  run(s, 35)
  assert.equal(at(s.world, 32, 27).obj, 'cabin')
})
test('nearby work and an evening by the fire deepen mutual friendships after a reload', () => {
  const s = sim.create(globalThis.Valley.create())
  assert.ok(sim.friends(s, 1).every((f) => f.bond === 0))
  run(s, 96)
  const afterWork = sim.friends(s, 1).find((f) => f.id === 2).bond
  assert.ok(afterWork > 0)
  run(s, 13)
  assert.ok(s.people.every((p) => p.action === 'fireside' && !p.path.length))
  assert.equal(new Set(s.people.map((p) => p.seat)).size, 3)
  const friends = sim.friends(s, 1),
    finn = friends.find((f) => f.id === 2)
  assert.ok(finn.bond > afterWork)
  assert.equal(finn.bond, sim.friends(s, 2).find((f) => f.id === 1).bond)
  assert.match(sim.thought(s, 1), /Finn|Ivy/)
  assert.equal(s.log.length, 2) // opening entry and just one shared moment
  const restored = JSON.parse(JSON.stringify(s))
  run(s, 20)
  run(restored, 20)
  assert.deepEqual(s, restored)
  assert.ok(s.people.every((p) => p.action !== 'fireside'))
})
test('a shared meal brings settlers together and a nearby friend improves mood', () => {
  const w = makeWorld()
  mark(w, 'fire', 38, 28)
  const s = sim.create(w)
  for (const p of s.people) p.food = 40
  run(s, 6)
  assert.equal(s.resources.food, 15)
  assert.ok(sim.friends(s, 1).some((f) => f.bond > 0))
  assert.match(s.log[0].text, /meal|supper/)
  const near = sim.create(makeWorld())
  for (const p of near.people) p.wait = 10
  near.bonds['1-2'] = 30
  const far = JSON.parse(JSON.stringify(near))
  far.people[1].x = 50
  run(near, 5)
  run(far, 5)
  assert.ok(near.people[0].mood > far.people[0].mood)
  assert.match(sim.thought(near, 1), /Finn/)
  assert.doesNotMatch(sim.thought(far, 1), /Finn/)
})
test('older saves adopt usual schedules and thoughts are read-only', () => {
  const s = sim.create(globalThis.Valley.create())
  delete s.bonds
  for (const p of s.people) delete p.shift
  assert.deepEqual(sim.friends(s, 999), [])
  assert.equal(sim.thought(s, 999), '')
  const before = JSON.stringify(s)
  assert.equal(new Set(s.people.map((p) => sim.thought(s, p.id))).size, 3)
  assert.equal(JSON.stringify(s), before)
  s.weather = 'Rain'
  assert.match(sim.thought(s, 1), /rain/)
  s.people[0].food = 10
  assert.match(sim.thought(s, 1), /eat/)
  run(s, 120)
  assert.ok(s.people.every((p) => p.shift === 'usual'))
  assert.ok(sim.friends(s, 1).some((f) => f.bond > 0))
})

test('check matches order when a settler is missing or the run has ended', () => {
  const s = village()
  assert.equal(sim.check(s, 'move', 35, 28, null), 'Select a settler first')
  assert.equal(sim.check(s, 'move', 35, 28, 99), 'Select a settler first')
  assert.equal(sim.check(s, 'move', 35, 28), sim.order(s, 'move', 35, 28))
  assert.equal(sim.check(s, 'move', 35, 28, 99), sim.order(s, 'move', 35, 28, 99))
  assert.equal(sim.check(s, 'move', -1, 28, 1), 'Outside the island')
  assert.equal(sim.check(s, 'move', 35, 28, 1), null)
  s.outcome = 'won'
  assert.equal(sim.check(s, 'farm', 39, 32), 'The journey is over')
  assert.equal(sim.check(s, 'move', 35, 28, 1), 'The journey is over')
  assert.equal(sim.check(s, 'farm', 39, 32), sim.order(s, 'farm', 39, 32))
})
