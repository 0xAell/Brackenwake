/* Brackenwake. All gameplay state, including paths, timers and random seed, lives in the save. */
;(() => {
  'use strict'
  const hz = 32,
    tick = 1 / hz,
    daySeconds = 240
  const costs = {
    farm: { wood: 2 },
    cabin: { wood: 16, stone: 6 },
    tent: { wood: 8 },
    fire: { wood: 3, stone: 4 },
    stock: { wood: 10, stone: 4 },
    wall: { stone: 2 },
    path: { stone: 1 },
    beacon: { wood: 44, stone: 22, herbs: 2 },
  }
  const sizes = new Set(['cabin', 'tent', 'stock'])
  const door = new Set([...sizes, 'fire', 'beacon'])
  const walkable = new Set([null, undefined, 'path', 'farm', 'herb', 'berry'])
  const yields = { tree: { wood: 6 }, rock: { stone: 5 }, berry: { food: 4 }, herb: { herbs: 3 } }
  const duration = {
    tree: 8,
    rock: 10,
    berry: 4,
    herb: 3,
    sow: 3,
    harvest: 4,
    farm: 5,
    cabin: 22,
    tent: 11,
    stock: 14,
    wall: 4,
    path: 2,
    fire: 7,
    remove: 5,
    beacon: 38,
  }
  const acts = {
    tree: 'Chopping wood',
    rock: 'Quarrying stone',
    berry: 'Picking berries',
    herb: 'Gathering herbs',
    sow: 'Sowing seeds',
    harvest: 'Harvesting',
    remove: 'Dismantling',
    move: 'Moving',
    path: 'Laying a path',
    farm: 'Tilling soil',
  }
  const clamp = (v) => Math.min(100, Math.max(0, v))
  const rand = (s) => (s.random = (Math.imul(s.random, 1664525) + 1013904223) >>> 0) / 4294967296
  const index = (s, x, y) => y * s.world.w + x
  const inside = (s, x, y) =>
    Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < s.world.w && y < s.world.h
  const here = (s, p) => index(s, Math.round(p.x), Math.round(p.y))
  const point = (s, i) => ({ x: i % s.world.w, y: Math.floor(i / s.world.w) })
  const cell = (s, i) => s.world.cells[i]
  const entry = (s, i) => i + s.world.w
  const type = (j) => (j.kind === 'gather' ? j.target : j.kind)
  const trade = (j) =>
    j.kind === 'sow' || j.kind === 'harvest' ? 'grow' : j.kind === 'gather' ? 'gather' : 'build'
  const count = (s, key) => s.world.cells.reduce((n, c) => n + (c.obj === key), 0)
  const add = (s, amount, sign = 1) => {
    for (const [key, n] of Object.entries(amount)) s.resources[key] += n * sign
  }
  function note(s, text) {
    s.log.unshift({ day: s.day, hour: s.hour, text })
    if (s.log.length > 60) s.log.pop()
  }
  function person(id, x, y) {
    const [name, role, trait, build, gather, grow] = [
      ['Mara', 'Builder', 'Steady hands', 5, 2, 1],
      ['Finn', 'Gatherer', 'Fleet-footed', 1, 5, 2],
      ['Ivy', 'Grower', 'Green thumb', 2, 1, 5],
      ['Rowan', 'Joiner', 'Early riser', 4, 3, 2],
    ][id - 1]
    return {
      id,
      name,
      role,
      trait,
      x,
      y,
      food: 88 - id * 3,
      rest: 94,
      mood: 82,
      health: 100,
      status: 'Settling in',
      skills: { build, gather, grow },
      preference: 'auto',
      shift: 'usual',
      path: [],
      bed: null,
      job: null,
      action: 'idle',
      wait: 0,
    }
  }
  function create(world) {
    let random = 2166136261
    for (const ch of String(world.seed)) random = Math.imul(random ^ ch.charCodeAt(0), 16777619) >>> 0
    const s = {
      world,
      people: [person(1, 36, 28), person(2, 39, 29), person(3, 41, 26)],
      resources:
        world.scenario === 'marooned'
          ? { wood: 0, stone: 0, food: 6, herbs: 0 }
          : { wood: 24, stone: 12, food: 18, herbs: 3 },
      day: 1,
      hour: 8,
      weather: 'Clear',
      jobs: [],
      log: [],
      event: null,
      outcome: null,
      endless: false,
      random,
      nextId: 1,
      ticks: 0,
      carry: 0,
      firstArrival: true,
      lit: world.cells.some((c) => c.obj === 'fire'),
      bonds: {},
    }
    for (const c of world.cells)
      if (c.obj === 'farm') {
        c.growth = c.growth ?? 0.25 + rand(s) * 0.55
        c.planted = true
      }
    note(
      s,
      world.scenario === 'marooned'
        ? 'The current took the supplies. Salvage timber, gather berries and build shelter before dark.'
        : 'The tide has gone out. Raise a beacon to guide the boats home.',
    )
    updateFarms(s, 0)
    return s
  }
  function tiles(kind, x, y) {
    const a = [{ x, y }]
    if (sizes.has(kind))
      for (let v = y - 1; v <= y; v++)
        for (let u = x - 1; u <= x + 1; u++) if (u !== x || v !== y) a.push({ x: u, y: v })
    return a
  }
  function taskAt(s, i) {
    return s.jobs.find((j) => j.kind !== 'move' && j.area.includes(i))
  }
  function neighbors(s, i) {
    const w = s.world.w,
      a = []
    if (i + w < w * s.world.h) a.push(i + w)
    if (i % w) a.push(i - 1)
    if (i % w < w - 1) a.push(i + 1)
    if (i >= w) a.push(i - w)
    return a
  }
  // Flood once per available worker, then score every reachable task against the same routes.
  function blocked(s, extra = []) {
    const cells = s.world.cells,
      a = new Uint8Array(cells.length)
    for (let i = 0; i < cells.length; i++) a[i] = cells[i].ground === 'water' || !walkable.has(cells[i].obj)
    for (const j of s.jobs) if (costs[j.kind] && !walkable.has(j.kind)) for (const i of j.area) a[i] = 1
    for (const i of extra) a[i] = 1
    return a
  }
  function routes(s, start, mask) {
    const { w, h } = s.world,
      n = w * h,
      prev = new Int32Array(n).fill(-1),
      dist = new Int32Array(n)
    const queue = new Int32Array(n)
    let front = 0,
      back = 0
    const push = (i, k) => {
      if (!mask[i] && prev[i] < 0) {
        prev[i] = k
        dist[i] = dist[k] + 1
        queue[back++] = i
      }
    }
    prev[start] = start
    queue[back++] = start
    while (front < back) {
      const i = queue[front++]
      if (i >= w) push(i - w, i)
      if (i % w > 0) push(i - 1, i)
      if (i % w < w - 1) push(i + 1, i)
      if (i < n - w) push(i + w, i)
    }
    return {
      dist,
      best(candidates) {
        let k = -1
        for (const i of candidates) if (prev[i] >= 0 && (k < 0 || dist[i] < dist[k])) k = i
        return k
      },
      path(i) {
        const path = []
        if (!(prev[i] >= 0)) return null
        while (i !== start) {
          path.push(i)
          i = prev[i]
        }
        return path.reverse()
      },
    }
  }
  function approaches(s, j) {
    const i = index(s, j.x, j.y)
    if (j.kind === 'move' || j.kind === 'sow' || j.kind === 'harvest') return [i]
    if (door.has(j.kind) || door.has(j.target)) return [entry(s, i)]
    return [...neighbors(s, i), i]
  }
  function check(s, kind, x, y, personId) {
    if (!inside(s, x, y)) return 'Outside the island'
    const i = index(s, x, y),
      c = cell(s, i),
      obj = c.obj,
      job = taskAt(s, i)
    if (kind === 'cancel') return job || s.jobs.some((j) => j.x === x && j.y === y) ? null : 'No order here'
    if (kind === 'move') {
      const mask = blocked(s)
      if (mask[i]) return 'Choose open ground'
      const people = personId == null ? s.people : s.people.filter((p) => p.id === personId)
      return people.some((p) => routes(s, here(s, p), mask).best([i]) >= 0) ? null : 'No route here'
    }
    if (job && !(job.automatic && kind === 'remove')) return 'Already marked'
    let area = []
    if (kind === 'gather') {
      if (!yields[obj]) return 'Mark a tree, rock, berry bush or herb'
    } else if (kind === 'remove') {
      if (obj === 'footprint') {
        const a = point(s, c.anchor)
        return check(s, kind, a.x, a.y)
      }
      if (!costs[obj]) return 'Choose a structure to dismantle'
    } else if (Object.hasOwn(costs, kind)) {
      for (const pos of tiles(kind, x, y)) {
        if (!inside(s, pos.x, pos.y)) return 'Not enough room'
        const k = index(s, pos.x, pos.y),
          tile = cell(s, k)
        if (tile.ground === 'water' || tile.ground === 'bridge') return 'Needs dry land'
        if (kind === 'farm' && tile.ground === 'sand') return 'Needs fertile soil'
        if (tile.obj || taskAt(s, k)) return 'Clear the site first'
        if (!walkable.has(kind)) {
          if (s.people.some((p) => here(s, p) === k)) return 'Someone is standing here'
          if (door.has(cell(s, k - s.world.w)?.obj)) return 'Keep the entrance clear'
          if (s.jobs.some((j) => door.has(j.kind) && entry(s, index(s, j.x, j.y)) === k))
            return 'Keep the entrance clear'
          area.push(k)
        }
      }
      for (const [r, n] of Object.entries(costs[kind]))
        if (s.resources[r] < n) return 'Need ' + (n - s.resources[r]) + ' more ' + r
    } else return 'Unknown order'
    const mask = blocked(s, area),
      goals = approaches(s, { kind, x, y, target: obj })
    if (door.has(kind) && (y === s.world.h - 1 || mask[entry(s, i)])) return 'Leave the south entrance open'
    // A marked tree can unlock the next tree. Only previews may assume that it is gone.
    if (kind === 'gather') for (const j of s.jobs) if (j.kind === 'gather') mask[j.area[0]] = 0
    if (!s.people.some((p) => routes(s, here(s, p), mask).best(goals) >= 0)) return 'No route here'
    return null
  }
  function idle(p) {
    p.path = []
    p.action = 'idle'
    p.job = null
    p.bed = null
    p.wait = 0
    p.status = 'Looking for work'
    delete p.camp
    delete p.seat
  }
  function callForWork(s) {
    for (const p of s.people)
      if (p.action === 'idle' || p.action === 'wander' || p.action === 'fireside') idle(p)
  }
  function drop(s, j, refund) {
    const p = s.people.find((p) => p.id === j.worker)
    if (p && p.job === j.id) idle(p)
    if (refund && costs[j.kind]) add(s, costs[j.kind])
    s.jobs.splice(s.jobs.indexOf(j), 1)
  }
  function interrupt(s, p) {
    const j = s.jobs.find((j) => j.id === p.job)
    if (j) {
      if (j.kind === 'move') drop(s, j, false)
      else {
        j.worker = null
        callForWork(s)
      }
    }
    idle(p)
  }
  function enqueue(s, kind, x, y, preferred = null, automatic = false) {
    const target = cell(s, index(s, x, y)).obj
    const area = tiles(kind === 'remove' ? target : kind, x, y)
      .filter((t) => inside(s, t.x, t.y))
      .map((t) => index(s, t.x, t.y))
    const j = {
      id: s.nextId++,
      kind,
      x,
      y,
      target,
      area,
      progress: 0,
      worker: null,
      priority: false,
      preferred,
      automatic,
    }
    s.jobs.push(j)
    callForWork(s)
    return j
  }
  function invalidate(s) {
    const mask = blocked(s)
    for (const p of s.people)
      if (p.path.some((i) => mask[i])) {
        const route = routes(s, here(s, p), mask),
          j = s.jobs.find((j) => j.id === p.job)
        const dest = route.best(j ? approaches(s, j) : [p.path.at(-1)])
        if (dest === -1) interrupt(s, p)
        else p.path = route.path(dest)
      }
  }
  function cancel(s, jobId) {
    if (s.outcome) return 'The journey is over'
    const j = s.jobs.find((j) => j.id === jobId)
    if (!j) return 'No order here'
    if (j.automatic) cell(s, index(s, j.x, j.y)).defer = s.ticks + 10 * hz
    drop(s, j, true)
    return null
  }
  function order(s, kind, x, y, personId) {
    if (s.outcome) return 'The journey is over'
    if (kind === 'move' && !s.people.some((p) => p.id === personId)) return 'Select a settler first'
    const issue = check(s, kind, x, y, personId)
    if (issue) return issue
    const i = index(s, x, y),
      c = cell(s, i),
      existing = taskAt(s, i)
    if (kind === 'cancel') {
      const j = existing || s.jobs.find((j) => j.x === x && j.y === y)
      return cancel(s, j.id)
    }
    if (kind === 'remove' && c.obj === 'footprint') {
      const a = point(s, c.anchor)
      return order(s, kind, a.x, a.y, personId)
    }
    if (existing && kind !== 'move') drop(s, existing, false)
    if (costs[kind]) add(s, costs[kind], -1)
    if (kind === 'move') {
      const p = s.people.find((p) => p.id === personId)
      interrupt(s, p)
      const j = enqueue(s, kind, x, y, personId)
      assign(p, j, routes(s, here(s, p), blocked(s)).path(i))
    } else {
      enqueue(s, kind, x, y, personId)
      if (costs[kind] && !walkable.has(kind)) invalidate(s)
    }
    return null
  }
  function prioritize(s, id) {
    const j = s.jobs.find((j) => j.id === id)
    if (!j) return
    j.priority = !j.priority
    if (j.priority && j.worker == null) callForWork(s)
  }
  function preference(s, id, pref) {
    const p = s.people.find((p) => p.id === id)
    if (p && ['auto', 'gather', 'build', 'grow'].includes(pref)) p.preference = pref
  }
  function bedtime(p, hour) {
    switch (p.shift) {
      case 'early':
        return hour >= 19 || hour < 3
      case 'late':
        return hour < 8
      case 'night':
        return hour >= 8 && hour < 16
      default:
        return hour >= 21.5 || hour < (p.id === 4 ? 5 : 6)
    }
  }
  function shift(s, id, value) {
    const p = s.people.find((p) => p.id === id)
    if (!p || !['usual', 'early', 'late', 'night'].includes(value)) return
    p.shift = value
    if (p.action === 'sleep' && !bedtime(p, s.hour) && p.rest >= 9) idle(p)
  }
  const pair = (p, q) => Math.min(p.id, q.id) + '-' + Math.max(p.id, q.id)
  const nearby = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) <= 4
  function friends(s, id) {
    const p = s.people.find((p) => p.id === id)
    if (!p) return []
    return s.people
      .filter((q) => q !== p)
      .map((q) => ({
        id: q.id,
        name: q.name,
        bond: Math.round(s.bonds?.[pair(p, q)] || 0),
      }))
      .sort((a, b) => b.bond - a.bond || a.id - b.id)
  }
  function thought(s, id) {
    const p = s.people.find((p) => p.id === id)
    if (!p) return ''
    if (p.food < 15) return s.resources.food ? 'I could eat two bowls.' : 'Where did we see those berries?'
    if (p.health < 65) return 'A little rest and some herbs would help.'
    if (p.action === 'sleep')
      return p.bed == null ? 'I miss having a roof over me.' : 'I can hear the river in my dreams.'
    if (p.rest < 18) return 'My feet are ready for bed.'
    if (p.action === 'eat') return s.lit ? 'Nothing beats a warm supper.' : 'I miss a hot meal.'
    const friend = friends(s, id).find(
      (f) => f.bond >= 5 && s.people.some((q) => q.id === f.id && nearby(p, q) && q.action !== 'sleep'),
    )
    if (p.action === 'fireside')
      return friend
        ? 'I hope ' + friend.name + ' tells another story.'
        : 'There’s room for one more by the fire.'
    if (p.action === 'job') {
      const job = s.jobs.find((j) => j.id === p.job)
      if (job?.kind === 'beacon') return 'How far downriver will they see our light?'
      if (job?.kind === 'move') return 'I know the way.'
      if (job?.kind === 'remove') return 'Some of this can be used again.'
      if (job?.kind === 'path') return 'This should save us a few steps.'
      if (job?.kind === 'farm') return 'The earth smells good when I turn it.'
      if (friend) return 'It’s easier with ' + friend.name + ' beside me.'
      if (job)
        return {
          grow: 'These rows will feed us all.',
          build: 'A good foundation will last for years.',
          gather: 'One more load for the village.',
        }[trade(job)]
    }
    if (s.weather === 'Storm') return 'I hope the roofs hold through this.'
    if (s.weather === 'Rain') return 'The garden will love this rain.'
    if (s.weather === 'Fog') return 'Even the river sounds softer in the fog.'
    if (friend) return 'I’m glad ' + friend.name + ' is here.'
    return [
      'I can still smell the cedar on my hands.',
      'I wonder where the trail leads.',
      'I’ve saved the best seeds for spring.',
      'The valley is quietest before dawn.',
    ][id - 1]
  }
  const firesideStories = {
    '1-2': 'Mara carved a tiny wren from a twig Finn found on the trail.',
    '1-3': 'Ivy tucked a sprig of lavender behind Mara’s ear.',
    '1-4': 'Mara and Rowan sketched a little ferry in the ash.',
    '2-3': 'Finn and Ivy named a cluster of stars after a berry bush.',
    '2-4': 'Finn traded a trail song for one of Rowan’s river songs.',
    '3-4': 'Rowan told Ivy about growing beans in a leaky old boat.',
  }
  function together(s, p, q, amount, kind) {
    const key = pair(p, q),
      bonds = (s.bonds ??= {}),
      old = bonds[key] || 0
    const next = (bonds[key] = Math.min(100, Math.round((old + amount) * 10) / 10))
    // Share occasional milestones, at most one journal entry per day across the settlement.
    if (s.moment?.day === s.day || ![3, 15, 35, 60, 85, 100].some((n) => old < n && next >= n)) return
    if (s.people.length > 2 && s.moment?.key === key && s.moment.day === s.day - 1) return
    const a = p.name,
      b = q.name
    const scenes = {
      meal: [a + ' saved a seat for ' + b + ' at supper.', a + ' and ' + b + ' traded recipes over a meal.'],
      work: [
        a + ' and ' + b + ' fell into step as they worked.',
        b + ' taught ' + a + ' a song to pass the working hours.',
      ],
      fire: [
        a + ' and ' + b + ' watched sparks rise over the river.',
        a + ' made ' + b + ' laugh with a tale by the fire.',
      ],
    }
    const personal = kind === 'fire' && s.weather === 'Clear' && !s.tales?.[key]
    if (personal) (s.tales ??= {})[key] = true
    note(s, personal ? firesideStories[key] : scenes[kind][(s.day + p.id + q.id) % 2])
    s.moment = { key, day: s.day }
  }
  function shareMeal(s, p) {
    for (const q of s.people)
      if (q !== p && s.ticks - q.ate <= 5 * hz && nearby(p, q) && q.action !== 'sleep') {
        together(s, p, q, 3, 'meal')
      }
    p.ate = s.ticks
  }
  function company(s) {
    for (const p of s.people) p.company = 0
    for (let a = 0; a < s.people.length; a++)
      for (let b = a + 1; b < s.people.length; b++) {
        const p = s.people[a],
          q = s.people[b]
        if (!nearby(p, q) || p.action === 'sleep' || q.action === 'sleep') continue
        if (!p.path.length && !q.path.length) {
          if (p.action === 'fireside' && q.action === 'fireside' && p.camp === q.camp)
            together(s, p, q, 1, 'fire')
          if (
            p.action === 'job' &&
            q.action === 'job' &&
            !s.jobs.some((j) => j.kind === 'move' && (j.id === p.job || j.id === q.job))
          ) {
            together(s, p, q, 0.6, 'work')
          }
        }
        const bonus = Math.min(10, (s.bonds?.[pair(p, q)] || 0) / 3)
        p.company = Math.max(p.company, bonus)
        q.company = Math.max(q.company, bonus)
      }
  }
  function sitByFire(s, p, mask) {
    const map = routes(s, here(s, p), mask),
      seats = []
    s.world.cells.forEach((c, i) => {
      if (c.obj !== 'fire') return
      for (const seat of neighbors(s, i)) {
        if (map.dist[seat] > 20 || s.people.some((q) => q.seat === seat)) continue
        seats.push({ seat, camp: i })
      }
    })
    const dest = map.best(seats.map((a) => a.seat))
    if (dest < 0) return false
    p.camp = seats.find((a) => a.seat === dest).camp
    p.seat = dest
    p.path = map.path(dest)
    p.action = 'fireside'
    p.wait = 12
    p.status = p.path.length ? 'Heading to the fire' : 'By the fire'
    return true
  }
  function assign(p, j, path) {
    j.worker = p.id
    p.job = j.id
    p.path = path
    p.action = 'job'
    p.status = acts[type(j)] || 'Building ' + j.kind
  }
  function schedule(s) {
    const available = s.people.filter((p) => p.action === 'idle' && p.wait <= 0)
    if (!available.length) return
    let mask
    const options = []
    if (s.jobs.some((j) => j.worker == null))
      for (const p of available) {
        const map = routes(s, here(s, p), (mask ??= blocked(s)))
        for (const j of s.jobs)
          if (j.worker == null) {
            const dest = map.best(approaches(s, j))
            if (dest < 0) continue
            const skill = trade(j)
            const score =
              (j.priority ? 1000 : 0) +
              (j.preferred === p.id ? 100 : 0) +
              (p.preference === skill ? 50 : 0) +
              p.skills[skill] * 3 +
              (j.automatic ? (s.resources.food < 8 ? 40 : 7) : 0) -
              map.dist[dest] * 0.7
            options.push({ score, p, j, path: map.path(dest) })
          }
      }
    options.sort((a, b) => b.score - a.score)
    for (const { p, j, path } of options) if (p.action === 'idle' && j.worker == null) assign(p, j, path)
    for (const p of available)
      if (p.action === 'idle') {
        if (s.lit && s.hour >= 18 && s.hour < 21.5 && p.campDay !== s.day && !bedtime(p, s.hour)) {
          p.campDay = s.day
          if (sitByFire(s, p, (mask ??= blocked(s)))) continue
        }
        p.status = 'At ease'
        p.wait = 2 + rand(s) * 3
        if (rand(s) < 0.63) continue
        const x = Math.round(p.x),
          y = Math.round(p.y)
        const u = x + Math.floor(rand(s) * 9) - 4,
          v = y + Math.floor(rand(s) * 9) - 4
        if (!inside(s, u, v)) continue
        const path = routes(s, here(s, p), (mask ??= blocked(s))).path(index(s, u, v))
        if (path && path.length > 0 && path.length <= 8) {
          p.path = path
          p.action = 'wander'
          p.status = 'Taking a stroll'
        }
      }
  }
  function complete(s, p, j) {
    const i = index(s, j.x, j.y),
      c = cell(s, i),
      kind = j.kind,
      skill = trade(j)
    if (kind === 'gather') {
      add(s, yields[j.target])
      c.obj = null
      if (j.target !== 'rock') {
        c.regrow = j.target
        c.until = s.ticks + Math.round(((j.target === 'tree' ? 4 : 1.6) * daySeconds) / tick)
      }
    } else if (kind === 'remove') {
      for (const [key, n] of Object.entries(costs[j.target])) s.resources[key] += Math.floor(n / 2)
      for (const tile of s.world.cells)
        if (tile.obj === 'footprint' && tile.anchor === i) {
          tile.obj = null
          delete tile.anchor
        }
      c.obj = null
      delete c.planted
      delete c.growth
      for (const worker of s.people) if (worker.bed === i || worker.camp === i) idle(worker)
      note(s, p.name + ' dismantled the ' + j.target + '.')
    } else if (kind === 'sow') {
      c.planted = true
      c.growth = 0
    } else if (kind === 'harvest') {
      const food = p.id === 3 ? 4 : 3
      s.resources.food += food
      c.planted = false
      c.growth = 0
      if (s.resources.food <= 8) note(s, p.name + ' brought in ' + food + ' food.')
    } else if (kind !== 'move') {
      for (const k of j.area) {
        const tile = cell(s, k)
        delete tile.regrow
        delete tile.until
        if (k === i) tile.obj = kind
        else {
          tile.obj = 'footprint'
          tile.anchor = i
        }
      }
      if (kind === 'farm') {
        c.growth = 0
        c.planted = false
      }
      if (kind === 'beacon') note(s, 'Beacon raised. Signal boats at night, from 19:00 to 06:00.')
      else if (door.has(kind)) note(s, p.name + ' finished the ' + kind + '.')
    }
    if (kind === 'fire' || j.target === 'fire') s.lit = count(s, 'fire') > 0
    if (kind !== 'move') {
      p.skills[skill] = Math.min(10, p.skills[skill] + 0.2)
      p.mood = clamp(p.mood + (p.preference === skill ? 4 : 2))
    }
    drop(s, j, false)
    if (kind === 'move') {
      p.x = j.x
      p.y = j.y
      p.wait = 4
      p.status = 'Standing by'
    }
  }
  function updateFarms(s, elapsed) {
    const speed = s.weather === 'Rain' ? 1.55 : s.weather === 'Storm' ? 1.2 : 1
    s.world.cells.forEach((c, i) => {
      if (c.obj === 'farm') {
        if (c.planted)
          c.growth = Math.min(1, c.growth + (elapsed * speed * (s.river?.routes[2] ? 1.25 : 1)) / 405)
        if ((!c.planted || c.growth >= 1) && !(c.defer > s.ticks) && !taskAt(s, i)) {
          const { x, y } = point(s, i)
          enqueue(s, c.planted ? 'harvest' : 'sow', x, y, null, true)
        }
      } else if (
        c.regrow &&
        c.until <= s.ticks &&
        !c.obj &&
        !taskAt(s, i) &&
        !s.people.some((p) => p.path.includes(i) || here(s, p) === i) &&
        !door.has(cell(s, i - s.world.w)?.obj) &&
        !s.jobs.some((j) => door.has(j.kind) && index(s, j.x, j.y) === i - s.world.w)
      ) {
        c.obj = c.regrow
        delete c.regrow
        delete c.until
      }
    })
  }
  function visit(s, p, meal) {
    interrupt(s, p)
    const map = routes(s, here(s, p), blocked(s)),
      candidates = []
    s.world.cells.forEach((c, i) => {
      if (meal) {
        if (c.obj === 'fire' || c.obj === 'stock') candidates.push(entry(s, i))
      } else {
        const cap = c.obj === 'cabin' ? 2 : c.obj === 'tent' ? 1 : 0
        if (cap && s.people.filter((q) => q.bed === i).length < cap) candidates.push(entry(s, i))
      }
    })
    const dest = map.best(candidates)
    if (dest >= 0) {
      p.path = map.path(dest)
      if (!meal) p.bed = dest - s.world.w
    }
    p.action = meal ? 'eat' : 'sleep'
    p.status = p.path.length ? (meal ? 'Heading to supper' : 'Heading to bed') : meal ? 'Eating' : 'Sleeping'
    p.wait = meal ? 2 : 0
  }
  function needs(s, p, fire) {
    const sleeping = p.action === 'sleep' && !p.path.length
    p.shift ??= 'usual'
    const night = bedtime(p, s.hour)
    p.food = clamp(p.food - tick * (sleeping ? 0.26 : p.action === 'job' ? 0.51 : 0.42))
    if (!sleeping) p.rest = clamp(p.rest - tick * (p.action === 'job' ? 0.43 : 0.34))
    if (!p.food) p.health = clamp(p.health - tick * 0.52)
    else if (p.food > 35 && p.rest > 30) p.health = clamp(p.health + tick * 0.08)
    if (p.health <= 0) {
      interrupt(s, p)
      note(s, p.name + ' was lost to hunger.')
      s.people.splice(s.people.indexOf(p), 1)
      return
    }
    if (p.health < 65 && s.resources.herbs && p.food > 15) {
      --s.resources.herbs
      p.health = clamp(p.health + 25)
      note(s, p.name + ' recovered with a healing herb.')
    }
    const comfort =
      20 +
      0.38 * p.food +
      0.32 * p.rest +
      (fire ? 12 : 0) -
      (s.weather === 'Storm' ? 12 : 0) -
      (sleeping && p.bed == null ? 18 : 0) +
      (p.company || 0)
    p.mood = clamp(p.mood + Math.sign(comfort - p.mood) * Math.min(0.2 * tick, Math.abs(comfort - p.mood)))
    const moving = s.jobs.some((j) => j.id === p.job && j.kind === 'move')
    if (
      !moving &&
      p.action !== 'eat' &&
      s.resources.food > 0 &&
      (p.food < 12 || (p.food < 49 && p.action !== 'sleep'))
    )
      visit(s, p, true)
    else if (
      !moving &&
      p.action !== 'sleep' &&
      p.action !== 'eat' &&
      (p.rest < 9 || (night && (p.rest < 76 || p.shift !== 'usual')))
    )
      visit(s, p, false)
    if (p.path.length) {
      const dest = point(s, p.path[0]),
        dx = dest.x - p.x,
        dy = dest.y - p.y,
        d = Math.hypot(dx, dy)
      const speed =
        (p.id === 2 ? 3.15 : 2.7) *
        (cell(s, here(s, p)).obj === 'path' ? (s.river?.routes[0] ? 2 : 1.5) : 1) *
        (s.weather === 'Storm' ? 0.68 : s.weather === 'Rain' ? 0.87 : 1) *
        (p.food < 12 ? 0.7 : 1)
      if (d <= tick * speed) {
        p.x = dest.x
        p.y = dest.y
        p.path.shift()
      } else {
        p.x += (dx * tick * speed) / d
        p.y += (dy * tick * speed) / d
      }
      return
    }
    if (p.action === 'fireside') {
      p.status = 'By the fire'
      p.wait -= tick
      if (p.wait <= 0) idle(p)
    } else if (p.action === 'eat') {
      p.status = 'Eating'
      p.wait -= tick
      if (p.wait <= 0) {
        if (s.resources.food > 0) {
          s.resources.food--
          p.food = clamp(p.food + (fire ? 49 : 38))
          shareMeal(s, p)
          if (!s.resources.food) note(s, 'The pantry is empty. Gather berries or harvest ripe crops.')
        }
        idle(p)
      }
    } else if (p.action === 'sleep') {
      p.status = p.bed == null ? 'Sleeping outside' : 'Sleeping'
      p.rest = clamp(p.rest + tick * (p.bed != null ? 1.32 : s.weather === 'Storm' ? 0.45 : 0.81))
      if (!night && p.rest >= 72) idle(p)
    } else if (p.action === 'job') {
      const j = s.jobs.find((j) => j.id === p.job)
      if (!j) {
        idle(p)
        return
      }
      if (j.kind === 'move') {
        complete(s, p, j)
        return
      }
      const skill = trade(j)
      const efficiency =
        (0.8 + p.skills[skill] * 0.09) *
        (p.mood < 35 ? 0.7 : 1) *
        (p.food < 12 ? 0.6 : 1) *
        (skill === 'build' && p.id === 1 ? 1.1 : 1) *
        (s.weather === 'Storm' ? 0.83 : 1)
      j.progress = Math.min(1, j.progress + (tick * efficiency) / duration[type(j)])
      if (j.progress >= 1) complete(s, p, j)
    } else {
      if (p.action === 'wander') idle(p)
      p.wait -= tick
    }
  }
  function dawn(s) {
    const surplus = Math.max(0, s.resources.food - count(s, 'stock') * (s.river?.routes[1] ? 40 : 24))
    if (surplus) {
      const spoiled = Math.ceil(surplus / 3)
      s.resources.food -= spoiled
      note(s, spoiled + ' food spoiled overnight. Build another storehouse to protect more food.')
    }
    if (s.day < 2) return
    if (s.firstArrival) {
      s.firstArrival = false
      s.event = {
        kind: 'arrival',
        title: 'A face in the mist',
        text: 'Rowan, a ship’s joiner, has washed ashore with a raft of timber. There’s room for another pair of hands if you can spare a bed.',
        choices: [
          { label: 'Welcome Rowan', detail: 'A fourth settler needs food and shelter.' },
          { label: 'Trade for the raft', detail: 'Rowan heads inland. Gain 12 wood.' },
        ],
      }
    } else if (s.resources.food < 6) {
      s.event = {
        kind: 'pantry',
        title: 'The last provisions',
        text: 'The pantry is nearly empty. A basket of grain has floated down the river. Should it go into the pot or into the fields?',
        choices: [
          { label: 'Make porridge', detail: 'Gain 8 food immediately.' },
          { label: 'Plant the grain', detail: 'Ripen every planted crop for an early harvest.' },
        ],
      }
    } else if (s.weather === 'Storm') {
      s.event = {
        kind: 'storm',
        title: 'A break in the storm',
        text: 'A gust has torn the roof from a disused ferry shed. In the lull, the crew can salvage timber or chart a quicker route to the forest.',
        choices: [
          { label: 'Save the planks', detail: 'Gain 14 wood.' },
          { label: 'Scout the trail', detail: 'Everyone gains one gathering skill level.' },
        ],
      }
    } else if (s.day % 5 === 0) {
      s.event = {
        kind: 'lesson',
        title: 'The ferry master’s journal',
        text: 'A salt-stained notebook holds drawings of roof joints and sketches of a hillside garden. Which pages should the settlers study?',
        choices: [
          { label: 'Study the roofs', detail: 'Everyone gains one building skill level.' },
          { label: 'Study the garden', detail: 'Everyone gains one growing skill level.' },
        ],
      }
    } else if (s.day % 2 === 1) {
      s.event = {
        kind: 'garden',
        title: 'A gift from the tide',
        text: 'A ribbon of seaweed lines the shore. It could enrich the soil or be dried for the pantry.',
        choices: [
          { label: 'Feed the soil', detail: 'Advance all growing crops by 45%.' },
          { label: 'Dry the seaweed', detail: 'Gain 5 food.' },
        ],
      }
    } else {
      s.event = {
        kind: 'cache',
        title: 'The old quarry',
        text: 'Behind a screen of brambles, the settlers find an abandoned cart. They can bring home one load before the tide turns.',
        choices: [
          { label: 'Carry dressed stone', detail: 'Gain 9 stone.' },
          { label: 'Collect wild herbs', detail: 'Gain 4 herbs.' },
        ],
      }
    }
  }
  function choose(s, i) {
    if (!s.event || ![0, 1].includes(i)) return
    const e = s.event
    if (e.kind === 'arrival') {
      if (i === 0) {
        const { x, y } = point(s, here(s, s.people[0]))
        s.people.push(person(4, x, y))
      } else s.resources.wood += 12
    } else if (e.kind === 'pantry') {
      if (i === 0) s.resources.food += 8
      else {
        for (const c of s.world.cells) if (c.obj === 'farm' && c.planted) c.growth = 1
        updateFarms(s, 0)
      }
    } else if (e.kind === 'storm' || e.kind === 'lesson') {
      if (e.kind === 'storm' && i === 0) s.resources.wood += 14
      else {
        const key = e.kind === 'storm' ? 'gather' : i === 0 ? 'build' : 'grow'
        for (const p of s.people) p.skills[key] = Math.min(10, p.skills[key] + 1)
      }
    } else if (e.kind === 'garden') {
      if (i === 0) {
        for (const c of s.world.cells)
          if (c.obj === 'farm' && c.planted) c.growth = Math.min(1, c.growth + 0.45)
        updateFarms(s, 0)
      } else s.resources.food += 5
    } else if (e.kind === 'cache') {
      if (i === 0) s.resources.stone += 9
      else s.resources.herbs += 4
    }
    note(s, e.choices[i].label + ' — ' + e.choices[i].detail)
    s.event = null
  }
  function goals(s) {
    let beds = 0,
      farms = 0,
      beacon = false
    for (const c of s.world.cells) {
      if (c.obj === 'tent') beds++
      if (c.obj === 'cabin') beds += 2
      if (c.obj === 'farm' && c.planted) farms++
      if (c.obj === 'beacon') beacon = true
    }
    const food = s.resources.food,
      night = s.hour >= 19 || s.hour < 6
    return [
      { text: 'Shelter · ' + beds + '/5 beds', done: beds >= 5 },
      { text: 'Plant crops · ' + farms + '/8', done: farms >= 8 },
      { text: 'Store food · ' + food + '/24', done: food >= 24 },
      { text: beacon ? 'Signal at night · 19–06' : 'Raise the beacon', done: beacon && night },
    ]
  }
  function step(s, seconds) {
    if (s.event || s.outcome || !Number.isFinite(seconds) || seconds <= 0) return
    s.carry += seconds
    while (s.carry + 1e-10 >= tick) {
      s.carry = Math.max(0, s.carry - tick)
      s.ticks++
      const time = s.ticks * tick + 80
      s.hour = (time % daySeconds) / 10
      s.day = Math.floor(time / daySeconds) + 1
      if (s.hour === 0) {
        const roll = rand(s)
        s.weather = roll < 0.38 ? 'Clear' : roll < 0.7 ? 'Rain' : roll < 0.89 ? 'Fog' : 'Storm'
        note(
          s,
          s.weather === 'Rain'
            ? 'Rain will help the crops grow.'
            : s.weather === 'Storm'
              ? 'A storm slows travel and outdoor work.'
              : s.weather === 'Fog'
                ? 'Fog drifts in from the sea.'
                : 'Clear skies over the settlement.',
        )
      }
      if (s.ticks % hz === 0) {
        if (s.hour === 7) dawn(s)
        updateFarms(s, 1)
      }
      for (const p of [...s.people]) needs(s, p, s.lit)
      schedule(s)
      if (s.ticks % hz === 0) company(s)
      if (!s.people.length) {
        s.outcome = 'lost'
        s.event = null
      } else if (!s.endless && s.ticks % hz === 0 && goals(s).every((g) => g.done)) {
        s.outcome = 'won'
        s.event = null
        note(s, 'A boat turns toward the light. The settlement is on the charts.')
      }
      if (s.event || s.outcome) {
        s.carry = 0
        break
      }
    }
    if (s.carry < 1e-10) s.carry = 0
  }
  function continueGame(s) {
    if (s.outcome === 'won') {
      s.endless = true
      s.outcome = null
    }
  }
  globalThis.Sim = {
    create,
    step,
    order,
    check,
    cancel,
    choose,
    goals,
    prioritize,
    preference,
    shift,
    friends,
    thought,
    costs,
    tiles,
    continue: continueGame,
  }
})()
