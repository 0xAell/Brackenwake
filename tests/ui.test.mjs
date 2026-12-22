import test from 'node:test'
import assert from 'node:assert/strict'

function makeEnv() {
  const byId = new Map()
  const docListeners = new Map()
  const winListeners = new Map()
  let rafCallback = null
  let simNow = 0
  const realSetTimeout = globalThis.setTimeout
  globalThis.setTimeout = (...args) => realSetTimeout(...args).unref?.() ?? realSetTimeout(...args)

  class ClassList {
    constructor() {
      this.set = new Set()
    }
    add(c) {
      this.set.add(c)
    }
    remove(c) {
      this.set.delete(c)
    }
    toggle(c, force) {
      const on = force === undefined ? !this.set.has(c) : !!force
      if (on) this.set.add(c)
      else this.set.delete(c)
      return on
    }
    contains(c) {
      return this.set.has(c)
    }
  }

  class Element {
    constructor(tag, id = '') {
      this.tagName = tag.toUpperCase()
      this.id = id
      this.hidden = false
      this.disabled = false
      this.textContent = ''
      this.value = ''
      this.scrollTop = 0
      this.clientWidth = id === 'valley' ? 1440 : 304
      this.clientHeight = id === 'valley' ? 900 : 224
      this.width = id === 'mini' ? 304 : 1440
      this.height = id === 'mini' ? 224 : 900
      this.offsetWidth = 100
      this.offsetHeight = 28
      this.style = {}
      this.dataset = {}
      this.attributes = new Map()
      this.classList = new ClassList()
      this.parentNode = null
      this.children = []
      this.listeners = new Map()
      this.captures = new Set()
      this.isConnected = true
      this._html = ''
      if (id) byId.set(id, this)
    }
    set className(v) {
      this.classList.set = new Set(String(v).split(/\s+/).filter(Boolean))
    }
    get className() {
      return [...this.classList.set].join(' ')
    }
    set innerHTML(html) {
      this._html = String(html)
      this.children = []
      const tagRe = /<(button|span|b|div|section|label)\b([^>]*)>([\s\S]*?)<\/\1>|<(input)\b([^>]*)>/g
      let m
      while ((m = tagRe.exec(this._html))) {
        const tag = m[1] || m[4]
        const attrs = m[2] || m[5] || ''
        const body = m[3] || ''
        const idMatch = attrs.match(/\bid="([^"]+)"/)
        const child = (idMatch && byId.get(idMatch[1])) || new Element(tag, idMatch?.[1] || '')
        child.parentNode = this
        child.hidden = /\bhidden\b/.test(attrs)
        child.disabled = /\bdisabled\b/.test(attrs)
        const cls = attrs.match(/\bclass="([^"]+)"/)
        if (cls) child.className = cls[1]
        const act = attrs.match(/\bdata-action="([^"]+)"/)
        if (act) child.dataset.action = act[1]
        const tip = attrs.match(/\bdata-tip="([^"]+)"/)
        if (tip) child.dataset.tip = tip[1]
        const val = attrs.match(/\bvalue="([^"]+)"/)
        if (val) {
          child.value = val[1]
          child.valueAsNumber = Number(val[1])
        }
        child.textContent = body.replace(/<[^>]+>/g, '')
        if (/<(button|span|b|div|section|label|input)\b/.test(body)) child.innerHTML = body
        this.children.push(child)
      }
    }
    get innerHTML() {
      return this._html
    }
    setAttribute(k, v) {
      this.attributes.set(k, String(v))
    }
    getAttribute(k) {
      return this.attributes.get(k) ?? null
    }
    addEventListener(type, fn) {
      const list = this.listeners.get(type) || []
      list.push(fn)
      this.listeners.set(type, list)
    }
    dispatch(type, props = {}) {
      const e = {
        type,
        target: this,
        button: 0,
        pointerId: 1,
        clientX: 0,
        clientY: 0,
        preventDefault() {},
        ...props,
      }
      for (const fn of this.listeners.get(type) || []) fn(e)
      return e
    }
    setPointerCapture(id) {
      this.captures.add(id)
    }
    hasPointerCapture(id) {
      return this.captures.has(id)
    }
    getBoundingClientRect() {
      return {
        left: 0,
        top: 0,
        width: this.width,
        height: this.height,
        right: this.width,
        bottom: this.height,
      }
    }
    closest(sel) {
      let cur = this
      while (cur) {
        if (sel === 'button' && cur.tagName === 'BUTTON') return cur
        if (sel === 'button[data-action]' && cur.tagName === 'BUTTON' && cur.dataset.action) return cur
        if (sel === '[data-tip]' && cur.dataset.tip) return cur
        if (sel === '#panel,#roster,#sub' && ['panel', 'roster', 'sub'].includes(cur.id)) return cur
        cur = cur.parentNode
      }
      return null
    }
    contains(other) {
      let cur = other
      while (cur) {
        if (cur === this) return true
        cur = cur.parentNode
      }
      return false
    }
    walk(pred, acc = []) {
      for (const c of this.children) {
        if (pred(c)) acc.push(c)
        c.walk(pred, acc)
      }
      return acc
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null
    }
    querySelectorAll(sel) {
      if (sel === 'button') return this.walk((c) => c.tagName === 'BUTTON')
      if (sel === 'button:enabled,input')
        return this.walk((c) => (c.tagName === 'BUTTON' && !c.disabled) || c.tagName === 'INPUT')
      return []
    }
    focus() {
      globalThis.document.activeElement = this
    }
    getContext() {
      return {
        canvas: this,
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData() {},
        fillRect() {},
        clearRect() {},
        strokeRect() {},
        drawImage() {},
        setTransform() {},
        beginPath() {},
        rect() {},
        fill() {},
        stroke() {},
        ellipse() {},
        moveTo() {},
        lineTo() {},
        save() {},
        restore() {},
        translate() {},
        scale() {},
        setLineDash() {},
        roundRect() {},
        fillText() {},
        strokeText() {},
        measureText: (t) => ({ width: String(t).length * 7 }),
        createRadialGradient: () => ({ addColorStop() {} }),
      }
    }
  }

  for (const id of [
    'game',
    'valley',
    'top',
    'brand',
    'resources',
    'clock',
    'speeds',
    'audio',
    'roster',
    'mission',
    'pause',
    'mapgroup',
    'lens',
    'chart',
    'mini',
    'dock',
    'hint',
    'panel',
    'sub',
    'toast',
    'tip',
    'modal',
    'boot',
  ]) {
    const tag =
      id === 'valley' || id === 'mini' ? 'canvas' : id === 'brand' || id === 'audio' ? 'button' : 'div'
    const el = new Element(tag, id)
    if (['pause', 'hint', 'panel', 'sub', 'toast', 'tip', 'modal'].includes(id)) el.hidden = true
  }
  byId.get('brand').dataset.action = 'home'
  byId.get('audio').dataset.action = 'audio'
  const menuBtn = new Element('button')
  menuBtn.dataset.action = 'menu'
  menuBtn.parentNode = byId.get('top')
  byId.get('top').children.push(menuBtn)

  const storage = new Map()
  globalThis.localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    clear: () => storage.clear(),
  }
  globalThis.innerWidth = 1440
  globalThis.innerHeight = 900
  globalThis.devicePixelRatio = 1

  globalThis.requestAnimationFrame = (fn) => {
    rafCallback = fn
    return 1
  }
  globalThis.asset = (name) => 'assets/' + name + '.png'
  globalThis.Image = class {
    constructor() {
      this.width = 32
      this.height = 32
    }
    set src(_) {
      if (this.onload) queueMicrotask(() => this.onload())
    }
  }
  globalThis.window = {
    addEventListener(type, fn) {
      const list = winListeners.get(type) || []
      list.push(fn)
      winListeners.set(type, list)
    },
  }
  globalThis.document = {
    hidden: false,
    activeElement: null,
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => new Element(tag),
    addEventListener(type, fn) {
      const list = docListeners.get(type) || []
      list.push(fn)
      docListeners.set(type, list)
    },
    querySelectorAll(sel) {
      if (sel === '#speeds button,#dock button') {
        return [...byId.get('speeds').children, ...byId.get('dock').children].filter(
          (c) => c.tagName === 'BUTTON',
        )
      }
      return []
    },
  }

  const findButton = (el, action) => {
    if (el.tagName === 'BUTTON' && el.dataset.action === action) return el
    for (const c of el.children) {
      const nested = findButton(c, action)
      if (nested) return nested
    }
    return null
  }
  const clickAction = (action) => {
    for (const parent of byId.values()) {
      const btn = findButton(parent, action)
      if (btn) {
        const e = { target: btn, preventDefault() {} }
        for (const fn of docListeners.get('click') || []) fn(e)
        return
      }
    }
    throw new Error('Missing action button: ' + action)
  }

  const stepFrame = (seconds) => {
    simNow = Math.max(simNow, performance.now())
    let left = seconds
    while (left > 1e-9) {
      const dt = Math.min(0.2, left)
      simNow += dt * 1000
      left -= dt
      rafCallback(simNow)
    }
  }

  return { byId, storage, clickAction, stepFrame }
}

test('UI map inspection, footprint completion, dead selection, and batch drag start', async (t) => {
  const { byId, storage, clickAction, stepFrame } = makeEnv()
  await import('../src/world.js')
  await import('../src/sim.js')
  await import('../src/river.js')
  await import('../src/orders.js')
  await import('../src/audio.js')
  await import('../src/terrain.js')
  await import('../src/render.js')
  await import('../src/game.js')
  await globalThis.Render.ready
  await new Promise((r) => setTimeout(r, 10))

  const map = byId.get('valley')
  const panel = byId.get('panel')
  const mission = byId.get('mission')
  const hint = byId.get('hint')
  const toast = byId.get('toast')

  const screenOf = (tx, ty) => {
    const saved = JSON.parse(storage.get('brackenwake.v1.auto') || '{}')
    const [cx, cy, zoom] = saved.camera || [37.7, 27.65, 1]
    const base = Math.max(32, Math.min(86, Math.min(1440 / 26.8, 900 / 15.9)))
    const tile = base * zoom
    return [1440 / 2 + (tx - cx) * tile, 900 / 2 + (ty - cy) * tile]
  }
  const tapMap = (px, py, button = 0) => {
    map.dispatch('pointerdown', { clientX: px, clientY: py, button })
    map.dispatch('pointerup', { clientX: px, clientY: py, button })
  }

  const resetUi = () => {
    map.dispatch('pointercancel')
    clickAction('home')
    clickAction('tool:inspect')
    if (!panel.hidden || !byId.get('sub').hidden) clickAction('tool:inspect')
    clickAction('speed:0')
  }

  clickAction('menu')
  clickAction('save')

  await t.test('same-tile batch drag threshold computes initial 1x1 plan', () => {
    resetUi()
    clickAction('tool:farm')
    const [fx, fy] = screenOf(41, 27)
    map.dispatch('pointerdown', { clientX: fx, clientY: fy, button: 0 })
    map.dispatch('pointermove', { clientX: fx + 8, clientY: fy, button: 0 })
    assert.match(hint.textContent, /1 × 1\s+·\s+1 order · 2 wood/)
  })

  await t.test('out-of-bounds map edge clicks do not wrap across grid rows', () => {
    resetUi()
    const [, ey] = screenOf(37, 22)
    map.dispatch('pointerdown', { clientX: 1200, clientY: ey, button: 0 })
    map.dispatch('pointermove', { clientX: -2000, clientY: ey, button: 0 })
    map.dispatch('pointerup', { clientX: -2000, clientY: ey, button: 0 })
    assert.equal(panel.hidden, true)
    tapMap(1440, ey, 0) // x rounds to 76 at the right map boundary
    assert.equal(panel.hidden, true)

    map.dispatch('pointerdown', { clientX: 100, clientY: ey, button: 0 })
    map.dispatch('pointermove', { clientX: 4000, clientY: ey, button: 0 })
    map.dispatch('pointerup', { clientX: 4000, clientY: ey, button: 0 })
    map.dispatch('pointerdown', { clientX: 1, clientY: ey, button: 0 })
    map.dispatch('pointerup', { clientX: -2, clientY: ey, button: 0 }) // x rounds to -1
    assert.equal(panel.hidden, true)
  })

  await t.test('inspecting a non-anchor blueprint tile resolves to the finished building', () => {
    resetUi()
    clickAction('tool:build')
    clickAction('build:cabin')
    tapMap(...screenOf(38, 31), 0)
    tapMap(...screenOf(37, 30), 0)
    assert.equal(panel.hidden, false)
    assert.match(panel.innerHTML, /Tile 37, 30/)
    clickAction('speed:6')
    for (let i = 0; i < 60 && /progress/i.test(panel.innerHTML); i++) stepFrame(0.5)
    clickAction('speed:0')
    assert.doesNotMatch(panel.innerHTML, /Footprint/)
    assert.match(panel.innerHTML, /<h2>Cabin<\/h2>/)
    assert.match(panel.innerHTML, /Tile 38, 31/)
    assert.match(panel.innerHTML, /data-action="direct:remove"/)
  })

  await t.test('tile inspection prefers tile work orders over a shared move order', () => {
    resetUi()
    clickAction('person:1')
    tapMap(...screenOf(41, 27), 2)
    clickAction('tool:farm')
    tapMap(...screenOf(41, 27), 0)
    clickAction('tool:inspect')
    tapMap(...screenOf(41, 27), 0)
    assert.match(panel.innerHTML, /<h3>Farm plot<\/h3>/)
  })

  await t.test('selected settler death clears selection, move tool, and right-click move', () => {
    resetUi()
    const checkpoint = JSON.parse(storage.get('brackenwake.v1.checkpoint'))
    checkpoint.state.resources.food = 0
    checkpoint.state.resources.herbs = 0
    checkpoint.state.people[0].food = 0
    checkpoint.state.people[0].health = 0.2
    storage.set('brackenwake.v1.checkpoint', JSON.stringify(checkpoint))
    clickAction('menu')
    clickAction('load')
    clickAction('restore')

    clickAction('person:1')
    clickAction('move')
    assert.equal(hint.hidden, false)
    stepFrame(1)
    assert.equal(hint.hidden, true)
    assert.equal(panel.hidden, true)
    assert.equal(mission.hidden, false)

    toast.hidden = true
    tapMap(...screenOf(37, 28), 2)
    assert.equal(toast.hidden, true)
  })
})
