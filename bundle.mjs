// Bundle a self-contained file. The browser makes no requests when this is played.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const base = path.dirname(fileURLToPath(import.meta.url))
const read = (name) => fs.readFileSync(path.join(base, name), 'utf8')
const manifest = {}
for (const name of fs.readdirSync(path.join(base, 'assets')).sort()) {
  if (!name.endsWith('.png')) continue
  const data = fs.readFileSync(path.join(base, 'assets', name))
  if (data.readUInt32BE(0) !== 0x89504e47) throw Error('Expected PNG asset ' + name)
  manifest[name.slice(0, -4)] = 'data:image/png;base64,' + data.toString('base64')
}
const html = read('index.html')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, file) => '<style>' + read(file) + '</style>')
  .replace(
    /<script>globalThis.asset=.*?<\/script>/,
    () => '<script>{ const images=' + JSON.stringify(manifest) + '; globalThis.asset=k=>images[k] }</script>',
  )
  .replace(/<script src="([^"]+)"><\/script>/g, (_, file) => '<script>\n' + read(file) + '\n</script>')
if (/<script src=|<link rel="stylesheet"|pixl_[a-f0-9]{12,}/i.test(html))
  throw Error('Unexpected linked asset or credential')
const dest = path.resolve(process.argv[2] || 'dist/Brackenwake.html')
fs.mkdirSync(path.dirname(dest), { recursive: true })
fs.writeFileSync(dest, html)
console.log(
  'Packed ' +
    Object.keys(manifest).length +
    ' sprites into ' +
    dest +
    ' (' +
    Buffer.byteLength(html) +
    ' bytes)',
)
