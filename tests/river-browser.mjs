/* Use a real trade in an isolated profile with a disposable post-victory fixture. */
import { chromium, webkit } from 'playwright'
import { strict as assert } from 'node:assert'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const engine = process.argv[2] || 'chromium'
const out = process.argv[3]
if (out) mkdirSync(out, { recursive: true })
const browser = await { chromium, webkit }[engine].launch({ headless: true })
try {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const p = await browser.newPage({ viewport: { width: 1350, height: 810 }, reducedMotion, offline: true })
    const errors = []
    p.on('pageerror', (e) => errors.push(String(e)))
    p.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url())
    })
    p.setDefaultTimeout(6000)
    await p.goto(pathToFileURL(path.resolve('dist/Brackenwake.html')).href)
    const ready = () => p.locator('#boot').waitFor({ state: 'hidden' })
    await ready()
    const save = await p.evaluate(() => {
      const state = Sim.create(Valley.create(171))
      state.endless = true
      state.world.cells[22].obj = 'beacon'
      return JSON.stringify({ state, version: 1, camera: [28.7, 23.7, 1.55] })
    })
    await p.addInitScript((save) => {
      if (sessionStorage.getItem('staged-trade')) return
      localStorage.setItem('brackenwake.v1.auto', save)
      sessionStorage.setItem('staged-trade', 'yes')
    }, save)
    await p.reload()
    await ready()
    await p.evaluate(() => {
      const cast = Render.Scene.prototype.castOff
      Render.Scene.prototype.castOff = function (t) {
        cast.call(this, t)
        window.examined = this
      }
    })
    const click = (id) =>
      p
        .locator('[data-action="' + id + '"]:visible')
        .first()
        .click()
    await click('trade')
    await click('deliver:0')
    await p.waitForFunction(() => !!window.examined)
    await p.keyboard.press('Space')
    const result = await p.evaluate(() => {
      const view = window.examined
      const state = JSON.parse(localStorage.getItem('brackenwake.v1.auto')).state
      const saved = JSON.stringify(state)
      const t = view.departure ?? 0
      const ui = { quiet: true }
      const sample = (age) => {
        view.draw(state, ui, t + age)
        return view.canvas.toDataURL()
      }
      const a = sample(1.15),
        same = a === sample(1.15)
      const b = sample(2.22)
      const hits = JSON.stringify(view.hitboxes)
      const photo = b === sample(2.22)
      for (let i = 0; i < 19; i++)
        view.complete({ kind: 'gather', target: i % 2 ? 'tree' : 'rock', x: 32, y: 25 }, t + 2.22, { x: 31 })
      const bursts = view.bursts.length
      view.draw(state, ui, t + 2.22)
      const sameHits = hits === JSON.stringify(view.hitboxes)
      view.draw(state, ui, t + 10)
      return {
        stock: state.resources,
        route: state.river.routes,
        clean: saved === JSON.stringify(state),
        same,
        photo,
        sameHits,
        still: a === b,
        bursts,
        finished: view.departure === null && view.bursts.length === 0,
      }
    })
    assert.deepEqual(result.route, [1, 0, 0])
    assert.equal(result.stock.wood, 2)
    assert.equal(result.stock.stone, 28)
    assert.equal(result.still, reducedMotion === 'reduce')
    assert.equal(result.bursts, reducedMotion === 'reduce' ? 0 : 8)
    for (const name of ['clean', 'same', 'photo', 'sameHits', 'finished']) assert.ok(result[name], name)
    if (out && reducedMotion !== 'reduce') {
      for (const [tag, age] of [
        ['cast', 1.95],
        ['bend', 4.86],
        ['bridge', 6.11],
        ['wood', 0.35],
      ]) {
        const data = await p.evaluate(
          ({ age, tag }) => {
            const view = window.examined
            const state = JSON.parse(localStorage.getItem('brackenwake.v1.auto')).state
            view.pops = []
            view.castOff(0)
            const b = RiverMotion.boat(age)
            if (tag === 'wood') {
              view.focus(33, 26.5)
              view.complete({ kind: 'gather', target: 'tree', x: 32, y: 27 }, 0, { x: 31 })
              view.complete({ kind: 'gather', target: 'rock', x: 34, y: 26 }, 0, { x: 35 })
            } else view.focus(b.x, b.y)
            view.draw(state, { quiet: true }, age)
            return view.canvas.toDataURL('image/jpeg', 0.94)
          },
          { age, tag },
        )
        const { writeFileSync } = await import('node:fs')
        writeFileSync(path.join(out, 'bracken-' + tag + '.jpg'), Buffer.from(data.split(',')[1], 'base64'))
      }
    }
    await p.reload()
    await ready()
    await click('trade')
    assert.equal(await p.locator('[data-action="deliver:0"]').isDisabled(), true)
    assert.deepEqual(errors, [])
    await p.close()
    console.log(engine, reducedMotion, 'saved trade, fixed sampling, hitboxes, limits and reload passed')
  }
} finally {
  await browser.close()
}
