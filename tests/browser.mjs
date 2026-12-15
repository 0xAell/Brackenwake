/* Optional acceptance run with Playwright, without injecting game state. */
import { chromium, webkit } from 'playwright'
import { strict as assert } from 'node:assert'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { mkdirSync } from 'node:fs'
const engine = process.argv[2] || 'chromium'
const url = pathToFileURL(path.resolve(process.argv[3] || 'dist/Brackenwake.html')).href
const out = process.argv[4]
if (out) mkdirSync(out, { recursive: true })
const browser = await { chromium, webkit }[engine].launch({ headless: true })
const width = 1440,
  height = 900
const p = await browser.newPage({ viewport: { width, height } })
const errors = []
p.on('pageerror', (e) => errors.push(String(e)))
p.on('request', (r) => {
  if (/^https?:/.test(r.url())) errors.push('Unexpected network request')
})
p.setDefaultTimeout(4500)
const click = async (act) =>
  p
    .locator('[data-action="' + act + '"]:visible')
    .first()
    .click()
const shot = async (name) => {
  if (out) await p.screenshot({ path: path.join(out, name + '.png') })
}
const key = (k) => p.keyboard.press(k)
const point = (x, y) => [width / 2 + ((x - 37.7) * width) / 26.8, height / 2 + ((y - 27.65) * width) / 26.8]
const tile = (x, y) => p.mouse.click(...point(x, y))
const drag = async (a, b) => {
  await p.mouse.move(...point(...a))
  await p.mouse.down()
  await p.mouse.move(...point(...b), { steps: 5 })
  assert.match(await p.locator('#hint').textContent(), /×/)
  await shot('drag')
  await p.mouse.up()
}
const number = async (selector) => Number(await p.locator(selector).textContent())
const wait = async (fn, timeout = 16000) => p.waitForFunction(fn, null, { timeout })
try {
  await p.goto(url)
  await p.locator('#boot').waitFor({ state: 'hidden' })
  assert.equal(await p.locator('.settler').count(), 3)
  await shot('opening')
  await key('Space')
  await click('audio')
  await click('audio')
  await click('person:1')
  await click('pref:build')
  assert.equal(await p.locator('[data-action="pref:build"].on').count(), 1)
  await click('shift:early')
  assert.match(await p.locator('#panel').innerText(), /19:00–03:00/)
  await click('shift:usual')
  await click('friends')
  assert.equal(await p.locator('.bond').count(), 2)
  await shot('friends')
  await click('profile')
  await shot('routine')
  await key('h')
  assert.equal(await p.locator('#dock:visible').count(), 0)
  await key('h')
  await key('Escape')
  await click('tool:farm')
  await drag([39, 30], [40, 31])
  assert.equal(await number('#r-wood'), 16)
  await click('tool:orders')
  const priority = p.locator('#panel .job [data-action^="priority:"]').first()
  await priority.click()
  assert.equal(await p.locator('#panel .job .on').count(), 1)
  await click('tool:cancel')
  await drag([39, 30], [40, 31])
  assert.equal(await number('#r-wood'), 24)
  await key('Escape')
  await click('tool:build')
  await click('build:cabin')
  await tile(38, 31)
  assert.equal(await number('#r-wood'), 8)
  await click('tool:farm')
  await tile(45, 27)
  await tile(41, 27)
  assert.equal(await number('#r-wood'), 4)
  await click('tool:gather')
  for (let a of [
    [45, 25],
    [46, 26],
    [46, 29],
    [45, 32],
    [43, 33],
    [41, 34],
    [42, 34],
    [32, 27],
    [43, 24],
    [43, 31],
    [44, 31],
    [33, 26],
    [42, 25],
    [45, 28],
    [41, 31],
  ])
    await tile(...a)
  await key('Escape')
  await shot('queue')
  assert.equal(await number('#counter'), 18)
  await click('menu')
  await click('save')
  await click('tool:orders')
  await click('cancel:5')
  assert.equal(await number('#counter'), 17)
  await click('menu')
  await click('load')
  await click('restore')
  await click('speed:6')
  console.log(engine, 'playing the queued plan')
  await wait(
    () =>
      Number(document.getElementById('r-wood').textContent) >= 44 &&
      Number(document.getElementById('r-stone').textContent) >= 22,
  )
  await key('Space')
  await click('tool:build')
  await click('build:beacon')
  await tile(40, 28)
  if ((await number('#r-wood')) >= 44) await tile(39, 27)
  assert.ok((await number('#r-wood')) < 44)
  await key('Space')
  await wait(() => document.querySelector('#modal [data-action="keep"]'), 21500)
  await shot('first-light')
  await click('keep')
  await shot('river')
  await click('trade')
  await shot('trade')
  await click('resume')
  await wait(() => document.querySelector('#modal [data-action="choose:0"]'), 27000)
  await click('choose:0')
  assert.equal(await p.locator('.settler').count(), 4)
  await p.reload()
  await p.locator('#boot').waitFor({ state: 'hidden' })
  assert.equal(await p.locator('.settler').count(), 4)
  assert.match(await p.locator('#mission').innerText(), /River trade/)
  await p.setViewportSize({ width: 393, height: 852 })
  await click('tool:build')
  await shot('small')
  assert.ok(await p.locator('#dock').evaluate((el) => el.getBoundingClientRect().right <= innerWidth))
  assert.equal(await p.locator('#sub .tile').count(), 8)
  await key('Escape')
  await click('menu')
  await click('new')
  await p.locator('#seed').fill('173')
  await click('reset:marooned')
  assert.equal(await number('#r-wood'), 0)
  assert.equal(await number('#r-food'), 6)
  assert.match(await p.locator('#mission').textContent(), /0\/5/)
  assert.deepEqual(errors, [])
  console.log(engine, 'passed, including victory, trade UI, arrival and restored save')
} catch (e) {
  console.log(engine, errors, await p.locator('body').innerText())
  await shot('error')
  throw e
} finally {
  await browser.close()
}
