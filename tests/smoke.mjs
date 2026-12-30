// Offline checks only. Imported HTML and inline scripts are never executed.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import vm from 'node:vm'

const base = fileURLToPath(new URL('../', import.meta.url))
const read = name => fs.readFileSync(path.join(base, name), 'utf8')
const sources = ['index.html', 'workbench.html', 'evaluation.html',
  'examples/feedback.html', 'examples/prototype.html', 'examples/implementation.html']
for (const name of sources) {
  const document = read(name)
  const scripts = [...document.matchAll(/<script>([\s\S]*?)<\/script>/gi)]
  assert(scripts.length, name)
  for (const script of scripts) new vm.Script(script[1], {filename:name})
}
for (const name of ['index.html','README.md','docs/start.md','docs/dynamic.md','docs/delivery.md']) {
  const links = name.endsWith('.html') ? /(?:href|src)="([^"]+)"/g : /\]\(([^)]+)\)/g
  for (const [,url] of read(name).matchAll(links)) {
    if (/^https:|^#/.test(url) || url.includes("'")) continue
    const target = path.resolve(base, path.dirname(name), url.split('#')[0])
    assert(target.startsWith(base) && fs.statSync(target).isFile(), name+' -> '+url)
  }
}
const home = read('index.html')
const tasks = read('evaluation.html')
const rows = home.split('const rows=[')[1].split('const get=id=>')[0]
assert.equal((rows.match(/^\s*\['/gm)||[]).length, 27)
assert.equal((tasks.match(/^\[[0-3],'/gm)||[]).length, 21)
assert(tasks.includes('workbench.html#') && tasks.includes('index.html'))
assert(JSON.parse(read('docs/ui-delivery.schema.json')).$schema)
console.log('OK: embedded scripts, internal links, 27 example definitions, 21 evaluation tasks and schema.')
