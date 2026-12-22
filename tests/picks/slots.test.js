import assert from 'node:assert/strict'
import { test } from 'node:test'

import { allocateSlots } from '../../src/renderer/helpers/picks/slots.js'

const equal = (...topics) => topics.map(topic => ({ topic, weight: 1 }))

test('an interest marked "lots" gets about twice as many slots', () => {
  const result = allocateSlots({
    limit: 6,
    wildcardShare: 0.2,
    credits: {},
    interests: [{ topic: 'physics', weight: 2 }, { topic: 'painting', weight: 1 }, { topic: 'history', weight: 1 }]
  })
  assert.equal(result.wildcards, 1)
  assert.equal(result.topics.length, 5)
  const count = (id) => result.topics.filter(topic => topic === id).length
  assert.ok(count('physics') >= 2 && count('painting') >= 1 && count('history') >= 1)
})

test('interests that miss out go first the next day', () => {
  const interests = equal('a', 'b', 'c', 'd', 'e', 'f')
  const first = allocateSlots({ limit: 3, wildcardShare: 0, credits: {}, interests })
  const second = allocateSlots({ limit: 3, wildcardShare: 0, credits: first.credits, interests })
  assert.equal(new Set([...first.topics, ...second.topics]).size, 6)
})

test('about one pick in five is a wildcard', () => {
  const wildcards = (limit, wildcardShare) => allocateSlots({ limit, wildcardShare, credits: {}, interests: equal('a') }).wildcards
  assert.deepEqual([1, 2, 3, 5, 10].map(limit => wildcards(limit, 0.2)), [0, 0, 1, 1, 2])
  assert.equal(wildcards(10, 0), 0)
})

test('credit left by a removed interest is forgotten', () => {
  const { credits } = allocateSlots({ limit: 1, wildcardShare: 0, credits: { gone: 5 }, interests: equal('a', 'b') })
  assert.deepEqual(Object.keys(credits).sort(), ['a', 'b'])
})
