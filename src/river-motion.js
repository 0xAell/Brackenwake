/* Sample in world tiles. These never advance the colony clock or touch its RNG. */
;(() => {
  const { river, bank, hash, bridge } = Valley
  const clamp = (v) => Math.min(1, Math.max(0, v))
  const start = 25.9,
    berth = 27.65,
    voyage = 7.5,
    end = 9.25
  function channel(y) {
    // Smooth the bend by half a hull, and ease away from the mooring.
    const center = (v) => (river(v - 0.55) + river(v) * 2 + river(v + 0.55)) / 4
    const moored = clamp(1 - (start - y) / 2.2)
    return center(y) + (berth - center(start)) * moored * moored
  }
  function boat(age, still = false) {
    if (still || age < 0 || age >= voyage) return null
    const u = age / voyage
    const y = start - (start - end) * u * u * (3 - 2 * u)
    const heading = Math.atan2(channel(y - 0.36) - channel(y + 0.36), 0.72) * clamp(age / 0.95)
    return { x: channel(y), y, heading }
  }
  function wake(age, still = false) {
    if (still || age <= 0 || age > voyage + 1.5) return []
    const points = []
    // Each side is sampled from the track the stern actually followed.
    for (let k = 0; k < 12; k++) {
      const t = age - 0.125 * k
      const b = boat(t)
      if (!b) continue
      const width = (0.29 + 0.039 * k) * clamp(t / 0.4)
      const x = b.x - 0.6 * Math.sin(b.heading),
        y = b.y + 0.6 * Math.cos(b.heading)
      for (const side of [-1, 1]) {
        const a = x + side * width * Math.cos(b.heading),
          c = y + side * width * Math.sin(b.heading)
        if (!bridge(Math.round(a), Math.round(c)) && bank(a, c) < -0.08) points.push([a, c, k])
      }
    }
    return points
  }

  // The base of a plant stays rooted. Wind travels across the valley.
  // A passing settler pushes nearby stems apart as they brush through.
  function brush(x, y, people, t, weather, still = false) {
    if (still) return { wind: 0, press: 0 }
    const gust =
      Math.sin(0.64 * x + 0.26 * y - t * 2.1) * 0.65 + Math.sin(0.83 * y + 0.17 * x - t * 3.2) * 0.35
    const wind = gust * (weather === 'Storm' ? 0.17 : weather === 'Rain' ? 0.11 : 0.058)
    let press = 0
    for (const p of people) {
      const dx = x - p.x,
        dy = y - p.y
      if (!p.path.length || Math.abs(dx) > 0.94 || Math.abs(dy) > 0.94) continue
      const reach = clamp(1 - (dx * dx + dy * dy) / 0.88)
      press += (dx >= 0 ? 1 : -1) * reach * reach * 0.22
    }
    return { wind, press: Math.max(-0.24, Math.min(0.24, press)) }
  }

  // A falling chunk splits in its local frame. The three child masses
  // sum to one, inherit their parent's colour and share its momentum.
  function fragments(material, age, side, seed) {
    if (age < 0 || age >= 1.25 || (material !== 'tree' && material !== 'rock')) return []
    const wood = material === 'tree',
      out = [],
      split = 0.2,
      gravity = 8.4
    for (let k = 0; k < 3; k++) {
      const grain = Math.floor(hash(seed, k, 32) * 3)
      const vx = (k - 1) * 0.72 + 0.22,
        vy = hash(seed, k, 33) * 0.54 - 0.18,
        speed = (wood ? 1.96 : 1.62) + hash(seed, k, 34) * 0.9
      const radius = wood ? 0.195 : 0.15
      const parts = age < split ? [0] : [-1, 0, 1]
      for (const n of parts) {
        const after = Math.max(0, age - split)
        const x = side * (vx * age + n * (radius * 0.64 + after * 0.39))
        const y = vy * age + n * after * 0.09
        const h0 = 0.18 + speed * split - 0.5 * gravity * split ** 2
        const vz = speed - gravity * split + n * 0.52
        const land = (vz + Math.sqrt(vz * vz + 2 * gravity * h0)) / gravity
        const bounce = after - land
        const up = (gravity * land - vz) * (wood ? 0.19 : 0.32)
        const z =
          age < split
            ? 0.18 + speed * age - 0.5 * gravity * age * age
            : bounce < 0
              ? h0 + vz * after - 0.5 * gravity * after ** 2
              : Math.max(0, up * bounce - 0.5 * gravity * bounce ** 2)
        // A short skid instead of rolling forever.
        const drag = Math.max(0, bounce - 0.09)
        out.push({
          parent: k,
          grain,
          mass: 1 / parts.length,
          x: x - side * (vx + n * 0.39) * drag,
          y: y - (vy + n * 0.09) * drag,
          z,
          spin: side * (k - 1 + n * 0.6) * (age - drag) * 6,
          alpha: clamp((1.25 - age) * 4),
          size: radius * (age < split ? 1 : 0.58),
        })
      }
    }
    return out
  }
  globalThis.RiverMotion = { boat, wake, brush, fragments, voyage }
})()
