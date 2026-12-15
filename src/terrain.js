/* Bake the slow-changing parts of the landscape to a pixel grid. */
;(() => {
  const { hash, noise, bank, river, road, mix } = Valley,
    P = 20
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
  function paint(world) {
    const { w, h, cells, seed } = world
    const land = document.createElement('canvas')
    const width = (land.width = w * P),
      height = (land.height = h * P)
    const ctx = land.getContext('2d', { alpha: false }),
      img = ctx.createImageData(width, height)
    const out = new Uint32Array(img.data.buffer)
    const colors = (s) =>
      s.split(' ').map((a) => 0xff000000 | parseInt(a.substring(4) + a.substring(2, 4) + a.slice(0, 2), 16))
    const meadow = colors('476c45 527746 5f8348 6b8e49 75984b 80a34e 89a94e 93ae53 9fb658 aabd5c b4c562')
    const water = colors('277581 2d8287 339494 3b9f9a 46b2a1 5ec2ab 86ccad b2dfb7')
    const dirt = colors('956442 ab794b be8c56 ca9a5b d2a765 deb571 eabf79')
    const coast = colors('695038 805b3c a37748 c29557 d7ae67 e6c87e')
    const z = 5,
      cols = width / z + 2,
      rows = height / z + 2
    const map = (fn) => {
      const a = new Float32Array(cols * rows)
      for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++) a[y * cols + x] = fn((x * z) / P - 0.5, (y * z) / P - 0.5)
      return (x, y) => {
        let i = Math.floor(y / z) * cols + Math.floor(x / z),
          u = (x % z) / z,
          v = (y % z) / z
        return mix(mix(a[i], a[i + 1], u), mix(a[i + cols], a[i + cols + 1], u), v)
      }
    }
    const shore = map(bank),
      paths = map(road)
    const patches = map(
      (x, y) =>
        noise(x * 0.27, y * 0.27, seed + 17) * 3.7 +
        noise(x * 0.78, y * 0.78, 15) * 2.4 +
        noise(x * 1.9, y * 1.9) * 1.6,
    )
    const brightness = map((x, y) => clamp(1.8 - Math.hypot((x - 38) * 0.135, (y - 27) * 0.17), 0, 1.35))
    const dapple = map(
      (x, y) => noise(x * 2.9, y * 2.9, 1) * 0.21 + noise(x * 0.92, y * 0.92, 2) * 0.34 - 0.275,
    )
    const tufts = [],
      bits = [],
      ripples = []
    for (let y = 0, i = 0; y < height; y++)
      for (let x = 0; x < width; x++, i++) {
        const grain = hash(x, y, seed),
          f = hash(x >> 1, y >> 1, 8)
        const edge = shore(x, y) + grain * 0.059 + f * 0.056 - 0.058
        const patch = patches(x, y) + f * 0.54 + grain * 0.74
        const path = paths(x, y) + dapple(x, y) + grain * 0.2 - 0.125
        let color = 0
        if (edge < 0) {
          const d = edge * 3.65 + (patch - 4) * 0.51
          color = water[clamp(Math.floor(5.35 + d + hash(x >> 2, y) * 0.58), 0, 6)]
          if (edge > -0.086 && grain > 0.13) color = water[grain > 0.56 ? 7 : 6]
          if (edge < -0.16 && grain < 0.0038) ripples.push([x / P - 0.5, y / P - 0.5, f, patch])
        } else if (edge < 0.155) {
          color = coast[clamp(Math.floor((0.17 - edge) * 16 + f * 1.25), 0, 4)]
        } else if (edge < 0.35 + dapple(x, y) * 0.73) {
          color = coast[clamp(Math.floor(2.8 + grain * 2 + f), 3, 5)]
        } else if (path < 0) {
          color =
            dirt[
              clamp(
                Math.floor(patch * 0.78 - 0.62 + grain * 0.52 + Math.max(-0.72, -path * 0.9 - 0.76)),
                0,
                6,
              )
            ]
          if (grain < 0.007) bits.push([x, y, f])
        } else {
          let val = patch + brightness(x, y) + 0.36 + noise(x * 0.31, y * 0.37, 22) * 1.05
          if (path < 0.15) val += 1.45
          if (edge < 0.52) val += 0.38
          if (grain < 0.025) val -= 1.1
          color = meadow[clamp(Math.floor(val), 0, 10)]
          if (f > 0.16 && grain < 0.009) tufts.push([x, y, val, hash(x, y, 15)])
        }
        out[i] = color
      }
    ctx.putImageData(img, 0, 0)
    const rect = (x, y, w, h, col) => {
      ctx.fillStyle = col
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
    }
    for (const [x, y, a] of bits) {
      rect(x, y, 1 + 2 * a, 1, '#87573677')
      rect(x, y - 1, 1 + a, 1, '#f4d28eaa')
    }
    for (const [x, y, v, a] of tufts) {
      const dark = v < 5.4 ? '#315e3a92' : '#527139a8',
        light = v < 5.4 ? '#9fb758b2' : '#c8d764bd'
      rect(x - 1, y, 3, 1, dark)
      if (a > 0.4) {
        rect(x - 1, y - 1, 1, 1, dark)
        rect(x + 1, y - 2, 1, 2, dark)
        rect(x, y - 1, 1, 1, light)
        rect(x + 2, y - 3, 1, 1, light)
      } else rect(x + 1, y - 1, 2, 1, light)
      if (a < 0.07) rect(x, y - 2, 1, 1, a < 0.028 ? '#fff8c6' : '#fbd35b')
    }
    const decor = []
    for (let i = 0; i < cells.length; i++) {
      const x = i % w,
        y = (i / w) | 0,
        c = cells[i],
        r = (k) => hash(x, y, k + seed)
      if (c.ground === 'bridge') continue
      if (c.ground === 'water') {
        if (r(44) < 0.052 && bank(x, y) < -0.58) decor.push({ x, y, name: 'lily', size: 0.48 + r(77) * 0.4 })
        continue
      }
      for (let j = 0; j < 3; j++) {
        const u = x + r(111 + j) - 0.5,
          v = y + r(331 + j) - 0.5,
          d = bank(u, v)
        if (d > -0.22 && d < 0.29 && r(18 + j) < 0.42)
          decor.push({ x: u, y: v, name: 'reeds', size: 0.48 + r(45 + j) * 0.35 })
        else if (d > 0.4 && road(u, v) > 0.1 && r(22 + j) < 0.14 && (!c.obj || c.obj === 'tree')) {
          const n = r(80 + j)
          decor.push({
            x: u,
            y: v,
            name: n < 0.5 ? 'fern' : n < 0.61 ? 'mushroom' : 'flowers',
            size: (n < 0.5 ? 0.38 : 0.23) + r(301 + j) * 0.35,
          })
        }
      }
    }
    // Thin planks, rope rails and square piles across each ford.
    for (const [a, b, y, span] of [
      [25, 32, 28, 2],
      ...[10, 41].map((y) => [Math.ceil(river(y) - 3.5), Math.floor(river(y) + 3.5), y, 1]),
    ]) {
      const left = a * P,
        right = (b + 1) * P,
        top = y * P + 1,
        bot = (y + span) * P - 2
      rect(left - 2, top + 3, right - left + 6, bot - top + 6, '#16352e77')
      rect(left, top, right - left, bot - top + 2, '#4a322d')
      for (let x = left + 1; x < right - 1; x += 7) {
        let k = hash(x, y),
          dy = Math.round(k * 2)
        rect(x, top + dy, 6, bot - top - 1, ['#b5794a', '#c28a54', '#d39559'][Math.floor(k * 3)])
        rect(x + 1, top + dy, 1, bot - top - 1, '#e6b06a')
        rect(x + 4, top + dy + 5, 1, k * 23, '#905634')
        for (let i of [top + 3, bot - 4]) rect(x + 2, i, 1, 1, '#563827')
      }
      for (const i of [top - 1, bot - 1]) {
        rect(left, i, right - left, 3, '#503831')
        rect(left, i, right - left, 1, '#e8b571')
        for (let x = left; x <= right; x += P) {
          rect(x - 3, i - 6, 6, 10, '#55352c')
          rect(x - 2, i - 5, 3, 8, '#915632')
          rect(x - 2, i - 6, 4, 3, '#deb575')
          rect(x - 2, i - 2, 4, 1, '#e8c887')
        }
      }
    }
    return { land, decor, ripples }
  }
  globalThis.Terrain = { paint }
})()
