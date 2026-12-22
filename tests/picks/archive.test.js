import assert from 'node:assert/strict'
import { test } from 'node:test'

import { chooseArchive } from '../../src/renderer/helpers/picks/archive.js'

const DAY = 24 * 60 * 60 * 1000
const now = new Date(2026, 11, 22, 12).getTime()
const video = (videoId, years, extra = {}) => ({
  videoId, title: `A quiet look at ${videoId}`, lengthSeconds: 600, viewCount: 1000, published: now - years * 365 * DAY, liveNow: false, isUpcoming: false, ...extra
})
const channel = (id, ...videos) => ({ id, name: id, videos, medianViews: 1000 })
const choose = (channels, options = {}) => chooseArchive({
  dayKey: '2026-12-22', now, channels, count: 1, excludedVideoIds: new Set(), lastOffered: {}, feedbackFor: () => 0.5, popularityWeight: 0.2, ...options
})
const ids = (picks) => picks.map(pick => pick.video.videoId)

test('only videos more than a year old count as older ones', () => {
  assert.deepEqual(ids(choose([channel('UCa', video('new', 0.5), video('old', 6))])), ['old'])
  assert.deepEqual(choose([channel('UCa', video('new', 0.5), video('undated', 1, { published: null }))]), [])
})

test('each one comes from a different subscription, marked so the card can say why', () => {
  const picks = choose([channel('UCa', video('a1', 5), video('a2', 6)), channel('UCb', video('b1', 4))], { count: 3 })
  assert.equal(picks.length, 2)
  assert.equal(new Set(picks.map(({ channelId }) => channelId)).size, 2)
  assert.ok(picks.every(({ isArchive, isWildcard, topic }) => isArchive && !isWildcard && topic === null))
})

test('seen, short, live and clickbait videos are left out', () => {
  const videos = [video('seen', 5), video('short', 5, { lengthSeconds: 40 }), video('live', 5, { liveNow: true }), video('loud', 5, { title: 'YOU WON\'T BELIEVE THIS INSANE TRICK!!!' }), video('fine', 5)]
  assert.deepEqual(ids(choose([channel('UCa', ...videos)], { count: 5, excludedVideoIds: new Set(['seen']) })), ['fine'])
})

test('subscriptions take turns, starting with the one offered longest ago', () => {
  const channels = [channel('UCa', video('a', 5)), channel('UCb', video('b', 5)), channel('UCc', video('c', 5))]
  assert.deepEqual(ids(choose(channels, { lastOffered: { UCa: '2026-12-21', UCb: '2026-12-01', UCc: '2026-12-20' } })), ['b'])
})

test('it varies between good older videos rather than always taking the biggest hit', () => {
  const videos = Array.from({ length: 12 }, (_, n) => video(`v${n}`, 5, { viewCount: 1000 * (n + 1) }))
  const chosen = new Set(Array.from({ length: 28 }, (_, n) => ids(choose([{ ...channel('UCa', ...videos), medianViews: 6000 }], { dayKey: `2026-02-${String(n + 1).padStart(2, '0')}` }))[0]))
  assert.ok(chosen.size >= 4, [...chosen].join())
  assert.ok(!chosen.has('v0'))
})
