import assert from 'node:assert/strict'
import { test } from 'node:test'

import { TOPICS, chooseWildcardTopics, topicDistance } from '../../src/renderer/helpers/picks/topics.js'

const base = { count: 1, interests: ['history'], recent: [], blocked: [], resting: [], lastUsed: {}, available: [] }

test('the map has about 60 unique topics and neighbours agree with each other', () => {
  assert.ok(TOPICS.length >= 55 && TOPICS.length <= 65, `${TOPICS.length} topics`)
  assert.equal(new Set(TOPICS.map(t => t.id)).size, TOPICS.length)
  for (const topic of TOPICS) {
    for (const near of topic.near) {
      const other = TOPICS.find(t => t.id === near)
      assert.ok(other, `${topic.id} -> ${near} is missing`)
      assert.ok(other.near.includes(topic.id), `${near} does not list ${topic.id}`)
    }
  }
})

test('distance grows from same, to near, to same area, to unrelated', () => {
  assert.equal(topicDistance('history', 'history'), 0)
  assert.equal(topicDistance('history', 'archaeology'), 1)
  assert.equal(topicDistance('geology', 'botany'), 2)
  assert.equal(topicDistance('geology', 'puppetry'), 3)
})

test('wildcards avoid interests, their neighbours, blocked topics and resting topics', () => {
  const got = chooseWildcardTopics({
    ...base,
    count: 3,
    blocked: ['puppetry'],
    resting: ['geology'],
    available: ['history', 'archaeology', 'puppetry', 'geology', 'dance', 'botany', 'maths']
  })
  assert.deepEqual(got.sort(), ['botany', 'dance', 'maths'])
})

test('topics watched recently do not count as wildcards', () => {
  assert.deepEqual(chooseWildcardTopics({ ...base, count: 2, recent: ['dance'], available: ['dance', 'botany'] }), ['botany'])
})

test('the least recently used topic goes first and unused topics go before used ones', () => {
  const lastUsed = { dance: '2026-12-01', botany: '2026-12-20' }
  assert.deepEqual(chooseWildcardTopics({ ...base, lastUsed, available: ['botany', 'dance'] }), ['dance'])
  assert.deepEqual(chooseWildcardTopics({ ...base, lastUsed, available: ['botany', 'dance', 'maths'] }), ['maths'])
})

test('falls back to the same area, but never to an interest or its neighbour', () => {
  const got = chooseWildcardTopics({ ...base, count: 3, interests: ['geology'], available: ['geology', 'botany', 'oceans', 'dance'] })
  assert.deepEqual(got, ['dance', 'botany'])
})
