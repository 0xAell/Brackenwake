/* The settlement and its river crossings stay navigable across all seeds. */
;(() => {
  const W = 76,
    H = 56,
    sin = Math.sin,
    cos = Math.cos
  function mix(a, b, t) {
    return a + (b - a) * t
  }
  function hash(x, y, seed = 0) {
    let k = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 119954089)
    k = Math.imul(k ^ (k >>> 13), 1274126177)
    return ((k ^ (k >>> 16)) >>> 0) / 4294967296
  }
  function noise(x, y, seed = 0) {
    let i = Math.floor(x),
      j = Math.floor(y),
      u = x - i,
      v = y - j
    u = u * u * (3 - 2 * u)
    v = v * v * (3 - 2 * v)
    return mix(
      mix(hash(i, j, seed), hash(i + 1, j, seed), u),
      mix(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), u),
      v,
    )
  }
  // A signed shoreline distance is shared by the tile mask and sub-tile water shading.
  function river(y) {
    return (
      29.4 +
      1.88 * sin((y - 29) * 0.395) +
      0.97 * sin((y - 30) * 0.737) -
      Math.max(0, Math.abs(y - 27) - 8) * 0.48
    )
  }
  function bank(x, y) {
    const r = Math.abs(x - river(y)) - 1.66 - 0.38 * cos(y * 1.09)
    const pond = Math.hypot((x - 57.5) * 0.84, y - 22.4) - 5.3 + 0.61 * sin(x * 1.1 + y * 0.7)
    const bend = Math.hypot(x - 42, (y - 47) * 0.86) - 4.1 + 0.63 * sin(y + x)
    return Math.min(r, pond, bend) + (noise(x * 1.7, y * 1.7) - 0.5) * 0.42
  }
  const paths = [
    [14, 25, 22, 27.7, 0.53],
    [22, 27.7, 26, 28.5, 0.68],
    [26, 28.5, 32.6, 28.5, 0.83],
    [32.6, 28.5, 35.3, 27.3, 0.74],
    [35.3, 27.3, 38.3, 28.4, 0.96],
    [38.3, 28.4, 41.7, 29.6, 0.74],
    [41.7, 29.6, 45.2, 29.5, 0.5],
    [45.2, 29.5, 50, 32, 0.38],
    [38, 28.4, 39.9, 25.3, 0.6],
    [39.9, 25.3, 43.6, 24.3, 0.44],
    [43.6, 24.3, 47.5, 20.2, 0.35],
    [37.2, 28.7, 36.2, 31.5, 0.65],
    [36.2, 31.5, 34, 32, 0.5],
    [36.2, 31.5, 37.7, 34.8, 0.46],
    [37.7, 34.8, 36, 39, 0.4],
  ]
  function road(x, y) {
    let d = 6
    for (const [a, b, c, e, r] of paths) {
      if (
        x < Math.min(a, c) - 2 ||
        x > Math.max(a, c) + 2 ||
        y < Math.min(b, e) - 2 ||
        y > Math.max(b, e) + 2
      )
        continue
      let u = c - a,
        v = e - b,
        t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v)))
      d = Math.min(d, Math.hypot(x - a - u * t, y - b - v * t) - r)
    }
    return d
  }
  function bridge(x, y) {
    return (
      ((y === 28 || y === 29) && x >= 25 && x <= 32) || ([10, 41].includes(y) && Math.abs(x - river(y)) < 3.5)
    )
  }
  function create(seed = 171, scenario = 'camp') {
    const cells = []
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const water = bank(x, y),
          path = road(x, y),
          rng = (k) => hash(x, y, seed + k)
        let ground = bridge(x, y)
          ? 'bridge'
          : water < 0
            ? 'water'
            : water < 0.46
              ? 'sand'
              : path < 0
                ? 'dirt'
                : 'grass'
        let obj = null
        const r = Math.hypot((x - 38.1) * 0.79, y - 27.85)
        const canopy = noise(x * 0.19, y * 0.19, seed) * 0.65 + noise(x * 0.49, y * 0.49, seed + 33) * 0.35
        if (ground === 'grass' && path > 0.26 && r > 6.4) {
          if (rng(1) < Math.pow(Math.max(0, canopy - 0.26), 1.23) * 1.46) obj = 'tree'
          else if (rng(2) < 0.065 && noise(x * 0.16, y * 0.16, seed + 50) > 0.37) obj = 'rock'
          else if (rng(4) < 0.048) obj = rng(6) < 0.66 ? 'berry' : 'herb'
        }
        cells.push({ ground, obj, variant: Math.floor(1000 * rng(5)) })
      }
    const at = (x, y) => cells[x + y * W]
    function put(x, y, obj, variant) {
      const c = at(x, y)
      if (c.ground === 'water') return
      c.obj = obj
      if (variant !== undefined) c.variant = variant
      if (['cabin', 'tent', 'stock'].includes(obj)) {
        for (let yy = y - 1; yy <= y; yy++)
          for (let xx = x - 1; xx <= x + 1; xx++)
            if (xx !== x || yy !== y) Object.assign(at(xx, yy), { obj: 'footprint', anchor: y * W + x })
        at(x, y + 1).obj = null
      }
    }
    for (let y = 23; y <= 33; y++) for (let x = 32; x <= 45; x++) at(x, y).obj = null
    put(35, 26, 'cabin')
    put(40, 24, 'stock')
    put(34, 31, 'tent')
    put(38, 28, 'fire')
    for (let y = 27; y <= 28; y++)
      for (let x = 42; x <= 44; x++) {
        put(x, y, 'farm', y % 2)
        at(x, y).growth = y === 27 ? 0.85 : 0.53
      }
    for (const [x, y, n] of [
      [31, 25, 1],
      [32, 26, 0],
      [33, 24, 3],
      [35, 23, 0],
      [36, 23, 1],
      [37, 22, 2],
      [38, 23, 0],
      [31, 27, 3],
      [25, 26, 1],
      [24, 27, 0],
      [24, 31, 1],
      [25, 32, 2],
      [44, 23, 1],
      [42, 22, 0],
      [45, 25, 2],
      [46, 26, 0],
      [47, 25, 1],
      [47, 27, 1],
      [48, 28, 3],
      [46, 29, 0],
      [32, 33, 1],
      [33, 34, 2],
      [35, 35, 0],
      [41, 34, 0],
      [42, 34, 1],
      [43, 33, 3],
      [45, 32, 1],
      [46, 33, 0],
      [39, 35, 2],
      [47, 32, 2],
      [48, 33, 0],
    ])
      put(x, y, 'tree', n + 20 * Math.floor(hash(x, y) * 25))
    for (const [type, arr] of Object.entries({
      rock: [
        [32, 27],
        [33, 23],
        [37, 24],
        [38, 24],
        [43, 24],
        [44, 24],
        [46, 28],
        [43, 31],
        [44, 31],
        [45, 30],
        [32, 32],
        [36, 34],
        [40, 33],
        [24, 29],
      ],
      berry: [
        [33, 26],
        [36, 24],
        [42, 25],
        [45, 28],
        [41, 31],
        [35, 33],
        [25, 30],
        [47, 28],
      ],
      herb: [
        [37, 25],
        [42, 24],
        [33, 32],
        [39, 32],
        [45, 26],
        [47, 29],
      ],
    }))
      for (const [x, y] of arr) put(x, y, type)
    if (scenario === 'marooned') {
      // The same crossings and meadow, with only a campfire left from the landing.
      for (const c of cells)
        if (['footprint', 'cabin', 'tent', 'stock', 'farm'].includes(c.obj)) {
          c.obj = null
          delete c.anchor
          delete c.growth
        }
    }
    return { w: W, h: H, seed, scenario, cells }
  }
  globalThis.Valley = { create, river, bank, road, bridge, hash, noise, mix }
})()
