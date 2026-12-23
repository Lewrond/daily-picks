import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createRediscover, pickOlderVideo } from '../../src/renderer/helpers/picks/rediscover.js'

const DAY = 24 * 60 * 60 * 1000
const now = new Date(2026, 11, 22, 12).getTime()
const video = (videoId, extra = {}) => ({
  videoId, title: videoId, author: 'A', lengthSeconds: 600, viewCount: 1000, published: now - 5 * 365 * DAY, liveNow: false, isUpcoming: false, ...extra
})
const pick = (videos, options = {}) => pickOlderVideo({ videos, typicalViews: 1000, now, excludedVideoIds: new Set(), random: () => 0.5, ...options })?.videoId ?? null

test('really poorly performing videos are left out, compared with what is usual for that channel', () => {
  assert.equal(pick([video('poor', { viewCount: 150 })]), null)
  assert.equal(pick([video('modest', { viewCount: 300 })]), 'modest')
  assert.equal(pick([video('small-channel', { viewCount: 150 })], { typicalViews: 200 }), 'small-channel')
})

test('newer, seen, short, live and undated videos are left out', () => {
  assert.equal(pick([
    video('new', { published: now - 100 * DAY }), video('seen'), video('short', { lengthSeconds: 45 }), video('live', { liveNow: true }), video('undated', { published: null })
  ], { excludedVideoIds: new Set(['seen']) }), null)
})

test('the rest are picked at random, with no favour for popular ones', () => {
  const videos = [video('a', { viewCount: 300 }), video('b'), video('c', { viewCount: 9_000_000 })]
  assert.deepEqual([0, 0.4, 0.99].map(value => pick(videos, { random: () => value })), ['a', 'b', 'c'])
})

function setup(count = 20) {
  const world = {
    now,
    calls: [],
    checks: [],
    restricted: new Set(),
    docs: new Map(),
    broken: false,
    seed: 7,
    subscriptions: Array.from({ length: count }, (_, n) => ({ id: `UC${n}`, name: `Channel ${n}` }))
  }
  world.create = () => createRediscover({
    storage: { get: async id => structuredClone(world.docs.get(id)), set: async doc => { world.docs.set(doc._id, structuredClone(doc)) } },
    fetchArchive: async (id) => {
      world.calls.push(id)
      if (world.broken) { throw new Error('no connection') }
      return { typicalViews: 1000, videos: Array.from({ length: 10 }, (_, n) => video(`${id}-${n}`, { author: '' })) }
    },
    isWatchable: async (id) => {
      world.checks.push(id)
      if (world.checksBroken) { throw new Error('no connection') }
      return !world.restricted.has(id)
    },
    wait: async () => {},
    now: () => world.now,
    random: () => { world.seed = (world.seed * 16807) % 2147483647; return world.seed / 2147483647 }
  })
  world.find = (options = {}) => {
    const found = []
    return world.create().find({ subscriptions: world.subscriptions, excludedVideoIds: new Set(), count: 12, onFound: item => found.push(item), isCancelled: () => false, ...options })
      .then(status => ({ status, found }))
  }
  world.day = async (options = {}) => {
    let videos = []
    const status = await world.create().loadDay({
      subscriptions: world.subscriptions, excludedVideoIds: new Set(), limit: 5, onChange: list => { videos = list }, isCancelled: () => false, ...options
    })
    return { status, videos }
  }
  return world
}

test('gives a batch from different subscriptions, with the channel name filled in', async () => {
  const { status, found } = await setup().find()
  assert.equal(status, 'ready')
  assert.equal(found.length, 12)
  assert.equal(new Set(found.map(({ authorId }) => authorId)).size, 12)
  assert.match(found[0].author, /^Channel \d+$/)
})

test('with few subscriptions it goes round again, without repeating a video', async () => {
  const { found } = await setup(3).find()
  assert.equal(found.length, 12)
  assert.equal(new Set(found.map(({ videoId }) => videoId)).size, 12)
})

test('a channel is read once a month at most, and no more than 40 in a day', async () => {
  const world = setup(100)
  for (let round = 0; round < 6; round++) { await world.find() }
  assert.equal(world.calls.length, 40)
  assert.equal(new Set(world.calls).size, 40)
  assert.equal((await world.find()).found.length, 12)
})

test('says so when there are no subscriptions, nothing suitable or no connection', async () => {
  assert.equal((await setup(0).find()).status, 'empty')
  const offline = setup()
  offline.broken = true
  assert.equal((await offline.find()).status, 'offline')
  assert.equal(offline.calls.length, 3)
})

test('stops asking when someone leaves the page', async () => {
  const world = setup()
  await world.find({ isCancelled: () => world.calls.length >= 2 })
  assert.equal(world.calls.length, 2)
})

test('the day\'s set stays the same on every visit and after a restart, until the next day', async () => {
  const world = setup()
  const first = await world.day()
  assert.equal(first.videos.length, 5)
  const calls = world.calls.length
  assert.deepEqual((await world.day()).videos, first.videos)
  world.now += 6 * 60 * 60 * 1000
  assert.deepEqual((await world.day()).videos, first.videos)
  assert.equal(world.calls.length, calls)

  world.now += DAY
  const next = await world.day()
  assert.equal(next.videos.length, 5)
  assert.ok(!next.videos.some(({ videoId }) => first.videos.some(other => other.videoId === videoId)))
})

test('raising the number adds to the end, and lowering it only hides some', async () => {
  const world = setup()
  const five = await world.day()
  const eight = await world.day({ limit: 8 })
  assert.equal(eight.videos.length, 8)
  assert.deepEqual(eight.videos.slice(0, 5), five.videos)
  assert.deepEqual((await world.day({ limit: 3 })).videos, five.videos.slice(0, 3))
  assert.deepEqual((await world.day({ limit: 8 })).videos, eight.videos)
})

test('leaving the page early keeps what was found, and the next visit finishes it', async () => {
  const world = setup()
  const early = await world.day({ isCancelled: () => world.calls.length >= 3 })
  assert.equal(early.videos.length, 2)
  const later = await world.day()
  assert.equal(later.videos.length, 5)
  assert.deepEqual(later.videos.slice(0, 2), early.videos)
})

test('losing the connection halfway is tried again, but running out of videos is not', async () => {
  const world = setup()
  world.broken = true
  assert.equal((await world.day()).status, 'offline')
  world.broken = false
  assert.equal((await world.day()).videos.length, 5)

  const few = setup(1)
  const excludedVideoIds = new Set(['UC0-0', 'UC0-1', 'UC0-2', 'UC0-3', 'UC0-4', 'UC0-5', 'UC0-6', 'UC0-7'])
  assert.equal((await few.day({ excludedVideoIds })).videos.length, 2)
  assert.equal((await few.day()).videos.length, 2)
})

test('a video that is dismissed is replaced and never comes back', async () => {
  const world = setup()
  const { videos } = await world.day()
  await world.create().dismiss(videos[1].videoId)
  const after = await world.day()
  assert.equal(after.videos.length, 5)
  assert.deepEqual(after.videos.slice(0, 4), videos.filter((_, index) => index !== 1))
  for (let day = 0; day < 5; day++) {
    world.now += DAY
    assert.ok(!(await world.day()).videos.some(({ videoId }) => videoId === videos[1].videoId))
  }
})

test('age-restricted videos are passed over, and not looked up again', async () => {
  const world = setup(2)
  world.restricted = new Set(Array.from({ length: 8 }, (_, n) => [`UC0-${n}`, `UC1-${n}`]).flat())
  const { videos } = await world.day({ limit: 4 })
  assert.deepEqual(videos.map(({ videoId }) => videoId).sort(), ['UC0-8', 'UC0-9', 'UC1-8', 'UC1-9'])
  assert.equal(new Set(world.checks).size, world.checks.length)
})

test('a video that could not be checked is not shown', async () => {
  const world = setup()
  world.checksBroken = true
  const { status, videos } = await world.day()
  assert.equal(status, 'offline')
  assert.equal(videos.length, 0)
  assert.equal(world.checks.length, 3)
})
