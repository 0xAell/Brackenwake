// Optional browser test of the offline project notes. It doesn't visit YouTube.
import { chromium, webkit } from 'playwright'
import { strict as assert } from 'node:assert'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
const url = pathToFileURL(path.resolve(process.argv[2] || 'dist/Field-Notes.html')).href
const data = fs.readFileSync(
  'docs/' + (fs.existsSync('docs/frame_minutes_60.csv') ? 'frame_minutes_60' : 'frame_minutes') + '.csv',
  'utf8',
)
const rows = data
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => line.split(','))
const peaks = rows.reduce((a, b) => (Number(a[11]) > Number(b[11]) ? a : b))
const peakTime = Math.floor(peaks[12].split(':').reduce((a, b) => a * 60 + Number(b), 0))
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch({ headless: true })
  try {
    for (const width of [1150, 390, 320]) {
      const p = await browser.newPage({
        offline: true,
        viewport: { width, height: 1040 },
        hasTouch: width < 500,
      })
      p.setDefaultTimeout(4000)
      const errors = []
      p.on('pageerror', (e) => errors.push(e.message))
      await p.goto(url)
      await p.locator('details').evaluateAll((nodes) => nodes.forEach((el) => (el.open = true)))
      assert.ok((await p.evaluate(() => document.documentElement.scrollWidth)) <= width)
      const time = () => p.locator('#time').textContent()
      assert.equal(await time(), '05:25:00')
      await p.locator('#minute').press('ArrowRight')
      assert.equal(await time(), '05:26:00')
      await p.locator('#minute').press('Home')
      assert.equal(await time(), '00:00:00')
      await p.locator('#minute').press('End')
      assert.equal(await time(), '08:59:00')
      await p.locator('#back').click()
      assert.equal(await time(), '08:58:00')
      await p.locator('#next').click()
      assert.equal(await time(), '08:59:00')
      await p.locator('#metric').selectOption({ label: 'Peak' })
      await p.locator('#minute')[width < 500 ? 'tap' : 'click']()
      assert.notEqual(await time(), '08:59:00')
      await p.locator('button', { hasText: 'Guest beds' }).click()
      assert.equal(await time(), '05:25:00')
      await p.locator('button', { hasText: 'Largest change' }).click()
      assert.equal(
        await p.locator('#watch').getAttribute('href'),
        'https://youtu.be/a-erI3bZ_P0?t=' + peakTime,
      )
      assert.deepEqual(errors, [])
      console.log(engine.name(), width, 'px passed')
      await p.close()
    }
  } finally {
    await browser.close()
  }
}
