import assert from 'node:assert/strict'
import { test } from 'node:test'

import { buildContext } from '../../src/renderer/helpers/picks/context.js'

const NOW = Date.UTC(2026, 11, 22)
const channels = [
  { id: 'UC1', topics: ['dance'] }, { id: 'UC2', topics: ['botany'] }
]
const build = (extra) => buildContext({
  now: NOW,
  channels,
  subscribedIds: new Set(['UC9']),
  history: [],
  settings: {
    picksDailyLimit: 5,
    picksInterests: '[{"topic":"history","weight":2}]',
    picksBlockedTopics: '[]',
    picksRemovedChannels: '[]',
    picksWildcardShare: 0.2,
    picksPopularityWeight: 0.2,
    channelsHidden: '[]',
    ...extra?.settings
  },
  ...extra?.rest
})

test('reads saved settings', () => {
  const context = build()
  assert.deepEqual(context.interests, [{ topic: 'history', weight: 2 }])
  assert.equal(context.limit, 5)
  assert.ok(context.subscribedIds.has('UC9'))
})

test('ignores broken, unknown and contradictory settings', () => {
  assert.deepEqual(build({ settings: { picksInterests: 'oops' } }).interests, [])
  assert.deepEqual(build({ settings: { picksInterests: '[{"topic":"nope","weight":1}]' } }).interests, [])
  assert.deepEqual(build({ settings: { picksBlockedTopics: '["history"]' } }).interests, [])
  assert.equal(build({ settings: { picksDailyLimit: -3 } }).limit, 1)
  assert.equal(build({ settings: { picksDailyLimit: 'x' } }).limit, 5)
})

test('respects channels hidden in FreeTube settings and removed from the trusted list', () => {
  const context = build({ settings: { channelsHidden: '[{"name":"UC1"}]', picksRemovedChannels: '["UC2"]' } })
  assert.deepEqual([...context.hiddenChannelIds].sort(), ['UC1', 'UC2'])
})

test('topics watched in the last 30 days count as familiar', () => {
  const history = [
    { videoId: 'a', authorId: 'UC1', timeWatched: NOW - 864e5 },
    { videoId: 'b', authorId: 'UC2', timeWatched: NOW - 40 * 864e5 }
  ]
  const context = build({ rest: { history } })
  assert.deepEqual(context.recentTopics, ['dance'])
  assert.deepEqual([...context.watchedIds], ['a', 'b'])
})

test('the number of older videos stays between 0 and 3, whatever was saved', () => {
  const read = (picksFromArchive) => buildContext({ now: 0, channels: [], subscribedIds: new Set(), history: [], settings: { picksFromArchive } }).archivePicks
  assert.deepEqual([undefined, 0, 2, 9, -1, 'x'].map(read), [0, 0, 2, 3, 0, 0])
})
