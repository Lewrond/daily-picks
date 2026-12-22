import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { TOPICS, getTopic } from '../../src/renderer/helpers/picks/topics.js'

const read = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'))
const sources = read('_scripts/data/channels.json')
const channels = read('static/trusted-channels.json')

test('every suggested channel has a unique name, known topics, a reason and a tier', () => {
  assert.equal(new Set(sources.map(({ name }) => name.toLowerCase())).size, sources.length)
  for (const { name, topics, reason, tier } of sources) {
    assert.ok(topics.length > 0 && topics.every(getTopic), name)
    assert.ok(reason.length >= 15 && reason.length <= 160, name)
    assert.ok(['trusted', 'listed'].includes(tier), name)
  }
})

test('every topic has at least two trusted channels, so any interest and any wildcard can be filled', () => {
  for (const { id } of TOPICS) {
    assert.ok(sources.filter(({ tier, topics }) => tier === 'trusted' && topics.includes(id)).length >= 2, id)
  }
})

test('the app has the whole list, and every id it already knows is real and unique', () => {
  assert.deepEqual(channels.map(({ name }) => name), sources.map(({ name }) => name))
  const known = channels.filter(({ id }) => id)
  assert.ok(known.length >= 98)
  assert.equal(new Set(known.map(({ id }) => id)).size, known.length)
  for (const { id, name } of known) { assert.match(id, /^UC[\w-]{22}$/, name) }
})
