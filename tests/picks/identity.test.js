import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')
const pkg = JSON.parse(read('package.json'))

test('the app uses its own name and keeps the licence', () => {
  assert.equal(pkg.name, 'daily-picks')
  assert.equal(pkg.productName, 'Daily Picks')
  assert.equal(pkg.license, 'AGPL-3.0-or-later')
})

test('the app does not claim FreeTube links or app id', () => {
  const builder = read('_scripts/ebuilder.config.mjs')
  assert.doesNotMatch(builder, /io\.freetubeapp/)
  assert.doesNotMatch(builder, /'freetube'/)
  assert.doesNotMatch(read('src/main/index.js'), /ProtocolClient\('freetube'/)
})

test('users are never offered FreeTube releases as updates', () => {
  assert.doesNotMatch(read('src/renderer/App.vue'), /freetube\/releases|freetubeapp\.io#download/)
})
