/* Camera coordinates are tile centres. Objects keep their ground anchors at every zoom level. */
;(() => {
  const { hash, mix } = Valley
  const clamp = (n, a, b) => Math.max(a, Math.min(n, b))
  const tau = Math.PI * 2
  const spriteList =
    'banner beacon birch bush cabin carrot cottage crate crop deer fern finn fir fire flowers herb ivy lamp lily logs mara mushroom oak pine reeds rowan stock stone stump tent'.split(
      ' ',
    )
  const art = {}
  const ready = Promise.all(
    spriteList.map(
      (name) =>
        new Promise((ok, fail) => {
          let i = (art[name] = new Image())
          i.onload = ok
          i.onerror = () => fail(new Error('Missing sprite: ' + name))
          i.src = asset(name)
        }),
    ),
  )
  const specs = {
    cabin: ['cabin', 3.94],
    tent: ['tent', 3.5],
    stock: ['stock', 3.78],
    beacon: ['beacon', 1.8],
    berry: ['bush', 1.18],
    rock: ['stone', 1.42],
    herb: ['herb', 0.81],
    fire: ['fire', 1.14],
  }
  function appearance(c) {
    if (c.obj === 'tree') {
      const n = c.variant % 10,
        k = 0.9 + (c.variant % 27) / 124
      return n === 2 || n === 5
        ? ['oak', 2.54 * k]
        : n === 3
          ? ['birch', 1.94 * k]
          : n === 1 || n === 4 || n === 6
            ? ['fir', 2.28 * k]
            : ['pine', 1.89 * k]
    }
    return specs[c.obj]
  }
  class Scene {
    constructor(canvas, mini, world) {
      this.canvas = canvas
      this.mini = mini
      this.ctx = canvas.getContext('2d', { alpha: false })
      this.world = world
      this.terrain = Terrain.paint(world)
      this.width = 0
      this.height = 0
      this.hitboxes = []
      this.pops = []
      this.bursts = []
      this.reduced = matchMedia('(prefers-reduced-motion: reduce)')
      this.departure = null
      this.home()
    }
    resize() {
      const { clientWidth: w, clientHeight: h } = this.canvas
      if (this.width === w && this.height === h) return
      this.width = w
      this.height = h
      const d = (this.dpr = Math.min(2, devicePixelRatio || 1))
      this.canvas.width = Math.round(w * d)
      this.canvas.height = Math.round(h * d)
      this.ctx.setTransform(d, 0, 0, d, 0, 0)
      this.ctx.imageSmoothingEnabled = false
      this.base = clamp(Math.min(w / 26.8, h / 15.9), 32, 86)
      this.limit()
    }
    home() {
      this.cx = 37.7
      this.cy = 27.65
      this.zoom = 1
      this.resize()
      this.limit()
    }
    limit() {
      const { w, h } = this.world
      this.zoom = clamp(
        this.zoom,
        Math.max(0.44, this.width / this.base / w, this.height / this.base / h),
        2.5,
      )
      this.tile = this.base * this.zoom
      const a = this.width / (2 * this.tile),
        b = this.height / (2 * this.tile)
      this.cx = clamp(this.cx, a - 0.5, w - a - 0.5)
      this.cy = clamp(this.cy, b - 0.5, h - b - 0.5)
      this.left = this.cx - a
      this.top = this.cy - b
      this.right = this.cx + a
      this.bottom = this.cy + b
    }
    focus(x, y) {
      this.cx = x
      this.cy = y
      this.limit()
    }
    pan(dx, dy) {
      this.focus(this.cx + dx / this.tile, this.cy + dy / this.tile)
    }
    magnify(factor, x = this.width / 2, y = this.height / 2) {
      const [a, b] = this.point(x, y)
      this.zoom *= factor
      this.limit()
      this.focus(a - (x - this.width / 2) / this.tile, b - (y - this.height / 2) / this.tile)
    }
    point(x, y) {
      return [this.left + x / this.tile, this.top + y / this.tile]
    }
    screen(x, y) {
      return [(x - this.left) * this.tile, (y - this.top) * this.tile]
    }
    pick(px, py, mode) {
      const [x, y] = this.point(px, py).map(Math.round)
      if (['inspect', 'gather', 'remove', 'cancel'].includes(mode)) {
        for (let k = this.hitboxes.length - 1; k >= 0; k--) {
          const b = this.hitboxes[k]
          if (px < b.l || px > b.r || py < b.t || py > b.b || (b.person && mode !== 'inspect')) continue
          if (mode === 'gather' && !['tree', 'rock', 'berry', 'herb'].includes(b.obj)) continue
          if (mode === 'remove' && !Sim.costs[b.obj]) continue
          if (mode === 'cancel' && b.y !== y && b.obj !== 'tree') continue
          return { x: b.x, y: b.y, person: b.person }
        }
      }
      return { x, y }
    }
    minimap(s) {
      const c = this.mini.getContext('2d'),
        { w, h, cells } = s.world
      const k = this.mini.width / w,
        l = this.mini.height / h
      c.imageSmoothingEnabled = false
      c.drawImage(this.terrain.land, 0, 0, w * k, h * l)
      cells.forEach((o, i) => {
        if (!o.obj) return
        c.fillStyle =
          {
            tree: '#2c583d',
            rock: '#78796d',
            berry: '#586d2e',
            herb: '#78934d',
            farm: '#be8549',
            path: '#b7ac81',
            footprint: '#985631',
            wall: '#777a76',
          }[o.obj] || '#f9b466'
        c.fillRect((i % w) * k, Math.floor(i / w) * l, k, l)
      })
      for (let p of s.people) {
        c.fillStyle = '#fcf4cc'
        c.fillRect(p.x * k - 2, p.y * l - 2, 6, 6)
      }
      c.beginPath()
      c.rect(0, 0, w * k, h * l)
      c.rect(
        (this.left + 0.5) * k,
        (this.top + 0.5) * l,
        (this.right - this.left) * k,
        (this.bottom - this.top) * l,
      )
      c.fillStyle = '#0c242550'
      c.fill('evenodd')
      c.strokeStyle = '#ffeabc'
      c.lineWidth = 2.7
      c.strokeRect(
        (this.left + 0.5) * k,
        (this.top + 0.5) * l,
        (this.right - this.left) * k,
        (this.bottom - this.top) * l,
      )
    }
    castOff(t) {
      this.departure = this.reduced.matches ? null : t
    }
    complete(j, t, worker) {
      if (!this.reduced.matches && j.kind === 'gather' && ['tree', 'rock'].includes(j.target)) {
        this.bursts.push({ target: j.target, x: j.x, y: j.y, side: worker?.x < j.x ? -1 : 1, t })
        if (this.bursts.length > 8) this.bursts.shift()
      }
      let label = ''
      if (j.kind === 'gather')
        label = { tree: '+6 wood', rock: '+5 stone', berry: '+4 food', herb: '+3 herbs' }[j.target]
      else if (j.kind === 'harvest') label = j.worker === 3 ? '+4 food' : '+3 food'
      else if (['cabin', 'tent', 'beacon', 'fire', 'stock'].includes(j.kind)) label = 'Built'
      if (label) this.pops.push({ x: j.x, y: j.y, label, t })
    }
    draw(s, ui, clock) {
      const still = this.reduced.matches
      const t = still ? 0 : clock
      if (still || s.river?.lastDay !== s.day || clock - this.departure >= RiverMotion.voyage + 1.5)
        this.departure = null
      this.bursts = this.bursts.filter((e) => !still && clock - e.t < 1.25)
      this.resize()
      const {
        width: W,
        height: H,
        tile: T,
        left: L,
        top: U,
        right: R,
        bottom: B,
        ctx: g,
        world: { w, h, cells },
      } = this
      const X = (x) => Math.round((x - L) * T),
        Y = (y) => Math.round((y - U) * T)
      const area = (x, y) => x > L - 2 && x < R + 2 && y > U - 1 && y < B + 4
      const rect = (x, y, a, b, col) => {
        g.fillStyle = col
        g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(a)), Math.max(1, Math.round(b)))
      }
      const oval = (x, y, a, b, col) => {
        g.beginPath()
        g.ellipse(x, y, a, b, 0, 0, tau)
        g.fillStyle = col
        g.fill()
      }
      const glow = (x, y, r, rgb, alpha) => {
        const f = g.createRadialGradient(x, y, 0, x, y, r)
        f.addColorStop(0, 'rgba(' + rgb + ',' + alpha + ')')
        f.addColorStop(0.47, 'rgba(' + rgb + ',' + alpha * 0.39 + ')')
        f.addColorStop(1, 'rgba(' + rgb + ',0)')
        g.fillStyle = f
        g.fillRect(x - r, y - r, 2 * r, 2 * r)
      }
      const sprite = (name, x, y, size, flip = false, dx = 0, dy = 0) => {
        const img = art[name],
          sw = Math.round(size * T),
          sh = Math.round((sw * img.height) / img.width)
        const px = X(x) + dx,
          py = Y(y) + dy
        if (flip) {
          g.save()
          g.translate(px, py)
          g.scale(-1, 1)
          g.drawImage(img, -Math.floor(sw / 2), -sh, sw, sh)
          g.restore()
        } else g.drawImage(img, px - Math.floor(sw / 2), py - sh, sw, sh)
        return [sw, sh]
      }
      const line = (a, b, c, d, col, l = 1) => {
        g.strokeStyle = col
        g.lineWidth = l
        g.beginPath()
        g.moveTo(a, b)
        g.lineTo(c, d)
        g.stroke()
      }
      const square = (x, y, color, stroke) => {
        const xx = X(x - 0.5),
          yy = Y(y - 0.5),
          a = X(x + 0.5) - xx,
          b = Y(y + 0.5) - yy
        if (color) {
          g.fillStyle = color
          g.fillRect(xx, yy, a, b)
        }
        if (stroke) {
          g.strokeStyle = stroke
          g.lineWidth = 1.6
          g.strokeRect(xx + 1, yy + 1, a - 2, b - 2)
        }
      }
      const { land, ripples, decor } = this.terrain
      g.drawImage(land, X(-0.5), Y(-0.5), X(w - 0.5) - X(-0.5), Y(h - 0.5) - Y(-0.5))
      // Surface glints move with the current.
      for (const [x, y, p, k] of ripples)
        if (area(x, y)) {
          if (Valley.bridge(Math.round(x), Math.round(y))) continue
          const q = t * 0.85 + p * 42,
            a = (Math.sin(q * 1.72) + 1) * 0.5
          if (a < 0.28) continue
          const u = X(x + 0.1 * Math.sin(q)),
            v = Y(y + 0.1 * Math.sin(q * 0.8))
          rect(u, v, T * (0.05 + 0.32 * p) * a, T * 0.032, k < 4 ? '#23657775' : '#bdfae7ac')
          if (a > 0.8 && p > 0.75) rect(u + T * 0.12, v - T * 0.065, T * 0.04, T * 0.15, '#fffbd5d7')
        }
      for (const d of decor)
        if (area(d.x, d.y)) {
          const tile = cells[Math.round(d.x) + w * Math.round(d.y)]
          if (!tile?.obj || tile.obj === 'tree') {
            sprite(d.name, d.x, d.y + 0.13, d.size)
            if (!still && (d.name === 'reeds' || d.name === 'fern') && T > 18) {
              const { wind, press } = RiverMotion.brush(d.x, d.y, s.people, t, s.weather)
              // Jointed stems share one root as their tips part.
              for (const side of [-1, 1]) {
                const x = d.x + side * d.size * 0.1,
                  y = d.y + 0.1,
                  h = d.size * (side < 0 ? 0.53 : 0.71)
                const tip = x + wind + press + side * 0.08
                const mid = x + (tip - x) * 0.29
                line(X(x), Y(y), X(mid), Y(y - h * 0.58), '#436040', Math.max(1, T * 0.033))
                line(X(mid), Y(y - h * 0.58), X(tip), Y(y - h), '#98af52', Math.max(1, T * 0.031))
                rect(X(tip) - 1, Y(y - h), T * 0.06, T * 0.07, d.name === 'fern' ? '#bfd368' : '#e7b865')
              }
            }
          }
        }
      // The trader moors upstream of the bridge and departs once cargo is exchanged.
      const age = this.departure === null ? null : clock - this.departure
      const boat =
        age !== null
          ? RiverMotion.boat(age)
          : s.endless && s.river?.lastDay !== s.day
            ? { x: 27.65, y: 25.9 + 0.045 * Math.sin(t * 2.1), heading: 0 }
            : null
      if (age !== null) {
        for (const [x, y, k] of RiverMotion.wake(age)) {
          if (!area(x, y)) continue
          rect(
            X(x),
            Y(y),
            T * (0.075 + k * 0.005),
            T * 0.043,
            k < 4 ? '#dcf7db' : k < 8 ? '#a9e0cfbf' : '#a9e0cf52',
          )
        }
      }
      if (boat && area(boat.x, boat.y)) {
        const ox = X(boat.x),
          oy = Y(boat.y),
          u = T / 20
        g.save()
        // Hide the hull behind the south rail of the baked bridge.
        if (boat.y < 13) {
          g.beginPath()
          g.rect(0, Y(10.5), W, H - Y(10.5))
          g.clip()
        }
        g.translate(ox, oy)
        g.rotate(boat.heading)
        g.translate(-ox, -oy)
        const plank = (x, y, w, h, c) => rect(ox + x * u, oy + y * u, w * u, h * u, c)
        for (let i = 0; i < 37; i++) {
          const z = Math.round(8 * Math.sin(((i + 1) * Math.PI) / 38) ** 0.48)
          plank(-z, i - 19, z * 2 + 2, 2, '#224748')
          plank(-z, i - 20, z * 2, 2, '#573121')
          if (i > 3 && i < 33) plank(2 - z, i - 20, z * 2 - 4, 2, i % 5 === 0 ? '#76462d' : '#c18546')
        }
        plank(-3, -16, 6, 5, '#deb158')
        plank(1, -18, 2, 27, '#573525')
        plank(-8, -15, 19, 2, '#583721')
        for (let i = 0; i < 14; i++) {
          const a = Math.floor(Math.sin(i * 0.23) * 3)
          plank(-8 + a, i - 13, 18, 2, i % 6 === 0 ? '#e6c88b' : '#fff1be')
          plank(-6 + a, i - 13, 3, 2, '#b94530')
        }
        plank(2, -23, 2, 9, '#642e1b')
        plank(4, -23, 7, 4, '#ec5740')
        sprite('crate', boat.x, boat.y + 0.56, 0.54)
        g.restore()
      }
      const list = [],
        lights = [],
        farms = []
      for (let y = Math.max(0, Math.floor(U - 1)); y <= Math.min(h - 1, B + 4); y++)
        for (let x = Math.max(0, Math.floor(L - 2)); x <= Math.min(w - 1, R + 2); x++) {
          let c = cells[x + y * w],
            o = c.obj
          if (!o) {
            if (c.regrow === 'tree') sprite('stump', x, y + 0.23, 0.69)
            continue
          }
          if (o === 'footprint') continue
          if (o === 'path' || o === 'farm') {
            const farm = o === 'farm'
            square(x, y, farm ? '#885334' : '#a59e7a')
            for (let k = 0; k < 4; k++) {
              const v = Y(y - 0.49 + k / 4)
              rect(X(x - 0.5), v, T + 1, T * 0.056, farm ? '#663b29' : '#71695a')
              rect(X(x - 0.5), v + T * 0.06, T + 1, T * 0.05, farm ? '#ac7543' : '#c9b890')
              for (let m = 0; m < 6; m++) {
                const n = hash(x + m, y + k, 68)
                rect(
                  X(x - 0.47 + n * 0.91),
                  v + T * 0.15,
                  T * (0.04 + n * 0.05),
                  T * 0.046,
                  farm ? '#5530208c' : '#78756799',
                )
              }
              if (!farm) rect(X(x - 0.41 + (k % 2) * 0.36), v, T * 0.04, T * 0.24, '#776751')
            }
            if (farm) farms.push({ x, y, c })
            continue
          }
          const spec = appearance(c)
          const big = ['tent', 'stock', 'cabin'].includes(o)
          let size = spec?.[1] || 1
          if (['rock', 'berry', 'herb'].includes(o)) size *= 0.79 + (c.variant % 21) * 0.015
          const dy = big ? 0.49 : o === 'tree' ? 0.34 : 0.38
          if (o === 'tree') {
            oval(X(x + 0.37), Y(y + 0.06), size * T * 0.48, T * 0.39, '#193c3433')
            oval(X(x + 0.12), Y(y + 0.08), size * T * 0.35, T * 0.21, '#22382749')
          } else
            oval(X(x + 0.1), Y(y + 0.19), size * T * (big ? 0.37 : 0.4), T * (big ? 0.45 : 0.19), '#20312249')
          list.push({ x, y, dy, o, size, name: spec?.[0], variant: c.variant })
        }
      for (const { x, y, c } of farms) {
        const n = c.growth || 0
        if (c.planted)
          for (let k = 0; k < 4; k++) {
            const size = 0.22 + n * 0.55
            sprite(
              c.variant % 2 ? 'crop' : 'carrot',
              x - 0.23 + (k % 2) * 0.46,
              y - 0.03 + (k >> 1) * 0.48,
              size,
              k === 2,
            )
          }
        for (let dir of [-1, 1])
          if (cells[x + w * (y + dir)]?.obj !== 'farm') {
            const v = Y(y + dir * 0.48)
            rect(X(x - 0.5), v, T + 1, T * 0.065, '#4d2c20')
            rect(X(x - 0.5), v - T * 0.045, T + 1, T * 0.067, '#c18a50')
            for (let i of [-0.49, 0.49]) {
              rect(X(x + i - 0.045), v - T * 0.18, T * 0.097, T * 0.28, '#613721')
              rect(X(x + i - 0.045), v - T * 0.18, T * 0.097, T * 0.07, '#f4bf6c')
            }
          }
      }
      for (const e of list)
        if (e.o === 'cabin' || e.o === 'stock') {
          if (e.o === 'cabin') {
            sprite('logs', e.x - 1.37, e.y + 0.53, 1.06)
            sprite('lamp', e.x + 1.41, e.y + 0.54, 0.77)
            lights.push([e.x + 1.4, e.y - 0.04, 1.32])
          } else sprite('crate', e.x + 1.28, e.y + 0.4, 1.01)
        }
      if (cells[35 + w * 26].obj === 'cabin') sprite('banner', 33.22, 26.37, 0.87)
      for (let [x, y, k] of [
        [44.5, 30.15, 3],
        [23.5, 26, 1],
        [37.8, 21.4, 6],
        [50.5, 30, 7],
        [20, 18, 5],
        [41, 38, 4],
      ]) {
        x += Math.sin(t * 0.27 + k) * 0.46
        y += Math.cos(t * 0.19 + k) * 0.29
        const i = Math.round(x) + Math.round(y) * w
        if (!area(x, y) || !cells[i] || cells[i].obj || cells[i].ground === 'water') continue
        oval(X(x), Y(y + 0.18), T * 0.37, T * 0.16, '#252b2480')
        list.push({ x, y, dy: 0.28, o: 'deer', size: 0.9, name: 'deer', flip: Math.cos(t * 0.27 + k) > 0 })
      }
      for (const p of s.people) {
        const next = p.path[0],
          walk = next !== undefined
        let x = p.x,
          y = p.y
        const other = s.people.filter((z) => Math.hypot(z.x - x, z.y - y) < 0.48)
        if (other.length > 1) x += (other.indexOf(p) - (other.length - 1) / 2) * 0.46
        oval(X(x), Y(y + 0.3), T * 0.36, T * 0.15, '#20242382')
        if (!ui.quiet && ui.person === p.id) {
          g.lineWidth = 2.4
          g.strokeStyle = '#ffea8b'
          g.beginPath()
          g.ellipse(X(x), Y(y + 0.25), T * 0.48, T * 0.22, 0, 0, tau)
          g.stroke()
          let a = p.x,
            b = p.y
          g.setLineDash([4, 4])
          for (let i of p.path) {
            line(X(a), Y(b), X(i % w), Y((i / w) | 0), '#ffe998c9', 2)
            a = i % w
            b = (i / w) | 0
          }
          g.setLineDash([])
        }
        list.push({
          x,
          y,
          dy: 0.38,
          o: 'person',
          person: p,
          name: p.name.toLowerCase(),
          size: 1.03,
          flip: walk && next % w < p.x,
          jump: still
            ? 0
            : walk
              ? Math.round(Math.abs(Math.sin(t * 9 + p.id)) * T * 0.12)
              : p.action === 'job'
                ? Math.round(Math.sin(t * 10) * T * 0.04)
                : 0,
        })
      }
      list.sort((a, b) => a.y + a.dy - b.y - b.dy)
      const labels = [],
        hits = (this.hitboxes = [])
      for (const { x, y, o, dy, size, name, flip, person: p, jump = 0, variant = 0 } of list) {
        const px = X(x),
          py = Y(y + dy)
        if (o === 'wall') {
          const l = X(x - 0.5),
            v = Y(y - 0.7)
          rect(l, v, T + 1, T * 1.15, '#514640')
          for (let a = 0; a < 3; a++)
            for (let b = 0; b < 2; b++)
              rect(
                l + b * T * 0.5 + 1,
                v + a * T * 0.36 + 1,
                T * 0.48,
                T * 0.33,
                a === 0 ? '#ccc5a8' : b === 0 ? '#817c71' : '#958978',
              )
          continue
        }
        if (o === 'fire' || o === 'beacon') {
          const v = o === 'beacon' ? y - 1.95 : y - 0.28,
            f = 1 + 0.05 * Math.sin(t * 8)
          glow(px, Y(v), T * 0.93 * f, '255,169,47', 0.54)
          lights.push([x, v, 3.8 * f])
          for (let k = 0; k < 9; k++) {
            const q = (t * 0.73 + k * 0.32) % 1
            rect(
              px + Math.cos(t * 3 + k) * T * 0.28 * q,
              Y(v - 0.35 - q * 0.83),
              T * 0.05,
              T * 0.068,
              q > 0.47 ? '#ffda5bd6' : '#ff8f1f',
            )
          }
        }
        if (o === 'cabin')
          for (let k = 0; k < 6; k++) {
            const q = (t * 0.26 + k * 0.17) % 1
            const len = T * (0.09 + 0.27 * q)
            rect(
              X(x + 0.72 + q * 0.5 + Math.sin(q * 9) * 0.12),
              Y(y - 2.88 - q * 1.5),
              len,
              len,
              'rgba(244,236,214,' + 0.51 * (1 - q) + ')',
            )
          }
        const isCover = ['tree', 'cabin', 'tent', 'stock', 'beacon'].includes(o)
        const fade =
          isCover && s.people.some((z) => z.y < y && z.y > y - size && Math.abs(z.x - x) < size * 0.34)
        if (fade) g.globalAlpha = 0.52
        const [sw, sh] = sprite(
          name,
          x,
          y + dy,
          o === 'fire' ? size + 0.035 * Math.sin(t * 9) : size,
          flip || (o === 'tree' && variant % 2 === 1),
          0,
          -jump,
        )
        g.globalAlpha = 1
        if (o !== 'deer') {
          let rx = sw * (o === 'person' ? 0.35 : o === 'tree' ? 0.31 : 0.39)
          hits.push({
            x: p ? Math.round(p.x) : x,
            y: p ? Math.round(p.y) : y,
            person: p?.id,
            obj: o,
            l: px - rx,
            r: px + rx,
            t: py - sh * 0.87,
            b: py + 0.1 * T,
          })
        }
        if (p) labels.push({ p, px, py })
        if (['cabin', 'tent', 'stock'].includes(o)) lights.push([x, y - 0.58, o === 'cabin' ? 2.7 : 1.8])
      }
      // Tool strokes throw a small burst of material toward the worker.
      for (const j of s.jobs)
        if (!still && j.worker && j.progress > 0 && area(j.x, j.y)) {
          const timber = j.target === 'tree'
          const tint = j.target === 'rock' ? '#c0c7bc' : timber ? '#f0c77a' : '#f8e18d'
          for (let k = 0; k < 6; k++) {
            const a = (t * 1.75 + k * 0.06) % 1
            if (a > 0.6) continue
            const v = a / 0.6,
              dir = k % 2 === 0 ? 1 : -1
            rect(
              X(j.x + v * dir * (0.11 + k * 0.08)),
              Y(j.y - 0.35 - Math.sin(v * Math.PI) * 0.5 + 0.5 * v),
              T * 0.055,
              T * 0.067,
              tint,
            )
          }
        }
      // Shadows and debris have no hitboxes and cannot alter a harvest.
      for (const e of this.bursts) {
        if (!area(e.x, e.y)) continue
        const wood = e.target === 'tree'
        for (const f of RiverMotion.fragments(e.target, clock - e.t, e.side, e.x + w * e.y)) {
          g.globalAlpha = f.alpha
          const px = X(e.x + f.x),
            py = Y(e.y + 0.24 + f.y),
            r = T * f.size
          oval(px, py, r * 0.6, r * 0.24, '#14252154')
          g.save()
          g.translate(px, py - f.z * T)
          g.rotate(f.spin)
          if (wood) {
            rect(-r, -r * 0.38, r * 2, r * 0.8, '#713e27')
            rect(-r, -r * 0.31, r * 1.86, r * 0.42, ['#e5b769', '#f6cc77', '#df9953'][f.grain])
            rect(r * 0.59, -r * 0.25, r * 0.38, r * 0.5, '#ffe7ab')
          } else {
            rect(-r * 0.81, -r * 0.62, r * 1.6, r * 1.33, '#4e5454')
            rect(-r * 0.65, -r * 0.76, r * 1.3, r * 0.86, ['#a8ac9d', '#cad0bd', '#929d9a'][f.grain])
            rect(-r * 0.36, -r * 0.84, r * 0.73, r * 0.25, '#e5e7d8')
          }
          g.restore()
        }
        g.globalAlpha = 1
      }
      const sun = s.hour,
        night = clamp(Math.max((sun - 17.8) / 3.1, (7.5 - sun) / 2.46), 0, 1),
        dusk = Math.sin(night * Math.PI)
      if (dusk > 0.01) rect(0, 0, W, H, 'rgba(244,125,30,' + 0.25 * dusk + ')')
      if (night > 0) {
        const nightLayer = (this.nightLayer ??= document.createElement('canvas'))
        if (nightLayer.width !== W || nightLayer.height !== H) {
          nightLayer.width = W
          nightLayer.height = H
        }
        const ctx = nightLayer.getContext('2d')
        ctx.clearRect(0, 0, W, H)
        ctx.fillStyle = 'rgba(12,22,66,' + 0.68 * night + ')'
        ctx.fillRect(0, 0, W, H)
        ctx.globalCompositeOperation = 'destination-out'
        for (const [x, y, r] of lights) {
          const px = X(x),
            py = Y(y),
            R = T * r * 0.95
          const fire = ctx.createRadialGradient(px, py, 0, px, py, R)
          fire.addColorStop(0, '#000e')
          fire.addColorStop(0.6, '#0005')
          fire.addColorStop(1, '#0000')
          ctx.fillStyle = fire
          ctx.fillRect(px - R, py - R, 2 * R, 2 * R)
        }
        ctx.globalCompositeOperation = 'source-over'
        g.drawImage(nightLayer, 0, 0)
      }
      if (s.weather !== 'Clear') {
        rect(
          0,
          0,
          W,
          H,
          s.weather === 'Storm' ? '#11294565' : s.weather === 'Fog' ? '#c1d3c952' : '#243a542d',
        )
        if (s.weather !== 'Fog') {
          for (let k = 0; k < (W * H) / 2900; k++) {
            const x = (((hash(k, 5) * W - t * 94) % (W + 35)) + W + 35) % (W + 35),
              y = (hash(k, 1) * H + t * (360 + 160 * hash(k, 4))) % H
            line(x, y, x - 3, y + 11, '#c0ecec6e')
          }
        }
      }
      if (night > 0) {
        g.globalCompositeOperation = 'screen'
        for (const [x, y, r] of lights) {
          glow(X(x), Y(y), T * r, '255,133,28', 0.39 * night)
          glow(X(x), Y(y), T * r * 0.27, '255,177,59', 0.37 * night)
        }
        g.globalCompositeOperation = 'source-over'
      }
      for (let i = 0; i < 60; i++) {
        const x = X(Valley.river(22 + i * 0.3) + hash(i, 30) * 12 - 3 + Math.sin(0.32 * t + i) * 1.5)
        const y = Y(21 + i * 0.3 + Math.sin(0.5 * t + i * 2.5) * 0.64)
        if (Math.sin(t * 1.33 + i) > 0.57) {
          if (night > 0.28) glow(x, y, T * 0.21, '248,237,96', 0.47)
          rect(x, y, 0.063 * T, 0.05 * T, night > 0.28 ? '#faff8e' : '#fff4a8bb')
        }
      }
      this.pops = this.pops.filter((v) => clock - v.t < 1.55)
      if (ui.quiet) return
      const mode = ui.tool,
        planning = Sim.costs[mode] !== undefined
      if (planning) {
        for (let x = Math.floor(L); x <= R + 1; x++) line(X(x - 0.5), 0, X(x - 0.5), H, '#fffacf27')
        for (let y = Math.floor(U); y <= B + 1; y++) line(0, Y(y - 0.5), W, Y(y - 0.5), '#fffacf27')
      }
      if (ui.cell) square(ui.cell.x, ui.cell.y, '#ffdf6e26', '#ffdf75')
      for (const j of s.jobs)
        if (area(j.x, j.y)) {
          let x = X(j.x),
            y = Y(j.y)
          const cancel = j.kind === 'remove',
            build = !!Sim.costs[j.kind]
          const col = cancel ? '#fa886b' : j.priority ? '#ffdb6d' : '#b7eef9'
          for (let i of j.area)
            square(i % w, (i / w) | 0, build ? '#4da8d485' : cancel ? '#fd71504a' : '#9decc733', col)
          if (build && specs[j.kind]) {
            g.globalAlpha = 0.57
            sprite(specs[j.kind][0], j.x, j.y + 0.41, specs[j.kind][1])
            g.globalAlpha = 1
          }
          if (!j.automatic) {
            const r = clamp(T * 0.19, 7, 12)
            oval(x, y, r, r, '#182729e6')
            g.font = 'bold ' + Math.round(1.6 * r) + 'px system-ui'
            g.textAlign = 'center'
            g.fillStyle = col
            g.fillText(
              cancel ? '×' : j.priority ? '!' : build ? '+' : j.kind === 'move' ? '›' : '✓',
              x,
              y + r * 0.54,
            )
          }
          if (j.progress > 0) {
            rect(x - 0.43 * T, y + T * 0.34, 0.86 * T, 6, '#1c2926')
            rect(x - 0.43 * T + 1, y + T * 0.34 + 1, (0.86 * T - 2) * j.progress, 4, col)
          }
        }
      if (ui.over) {
        const { x, y } = ui.over,
          a = ui.drag?.start || ui.over
        if (ui.drag?.batch && ui.drag.moved) {
          for (const mark of ui.drag.plan?.marks || []) square(mark.x, mark.y, '#9bea6655', '#e3ffc0')
          let x0 = X(Math.min(a.x, x) - 0.5),
            y0 = Y(Math.min(a.y, y) - 0.5)
          rect(x0, y0, (1 + Math.abs(x - a.x)) * T, (1 + Math.abs(y - a.y)) * T, '#8bcac342')
          g.strokeStyle = '#c7eed1'
          g.strokeRect(x0, y0, (1 + Math.abs(x - a.x)) * T, (1 + Math.abs(y - a.y)) * T)
        } else if (mode !== 'inspect') {
          const good = !ui.issue
          for (const v of Sim.tiles(mode, x, y))
            square(v.x, v.y, good ? '#95efa257' : '#ee533654', good ? '#c0ffc7' : '#ff9782')
          if (specs[mode]) {
            g.globalAlpha = 0.69
            sprite(specs[mode][0], x, y + 0.42, specs[mode][1])
            g.globalAlpha = 1
          }
        } else if (!ui.over.person) square(x, y, '#fffbdd16', '#fff6c491')
      }
      const placed = []
      for (const { p, px, py } of labels) {
        if (T < 24 && p.id !== ui.person) continue
        const chosen = p.id === ui.person
        let v = py + 3
        const title = p.name
        g.font = '600 ' + Math.round(clamp(T * 0.27, 11, 15)) + 'px -apple-system, system-ui, sans-serif'
        g.textAlign = 'center'
        const width = Math.ceil(g.measureText(title).width) + 14
        for (
          let n = 0;
          n < 4 &&
          placed.some((z) => Math.abs(z.v - v) < 20 && Math.abs(z.px - px) < (width + z.width) / 2 + 1);
          n++
        )
          v += 20
        placed.push({ v, px, width })
        g.fillStyle = chosen ? '#f2cc75' : '#132226df'
        g.beginPath()
        g.roundRect(px - width / 2, v, width, 19, 4)
        g.fill()
        g.fillStyle = chosen ? '#182125' : '#fff4d7'
        g.fillText(title, px, v + 14)
        if (p.action === 'sleep' || p.food < 17 || p.action === 'eat') {
          g.font = 'bold 16px system-ui'
          g.lineWidth = 3
          g.strokeStyle = '#283133'
          g.fillStyle = '#ffecac'
          let msg = p.action === 'sleep' ? 'Zz' : p.action === 'eat' ? '…' : '!'
          g.strokeText(msg, px, py - 1.26 * T)
          g.fillText(msg, px, py - 1.26 * T)
        }
      }
      for (const z of this.pops) {
        const a = (clock - z.t) / 1.55,
          px = X(z.x),
          py = Y(z.y - 0.55 - (still ? 0 : a * 0.82))
        g.globalAlpha = Math.min(1, (1 - a) * 4)
        g.font = 'bold 14px system-ui'
        g.textAlign = 'center'
        g.lineWidth = 4
        g.strokeStyle = '#203429'
        g.fillStyle = '#ffecb2'
        g.strokeText(z.label, px, py)
        g.fillText(z.label, px, py)
      }
      g.globalAlpha = 1
    }
  }
  globalThis.Render = { Scene, ready, appearance }
})()
