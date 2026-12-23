import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createPicksEngine } from '../../src/renderer/helpers/picks/engine.js'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

/** The real database refuses these field names too. */
function refuseDots(value) {
  if (typeof value !== 'object' || value === null) { return }
  for (const [key, inner] of Object.entries(value)) {
    if (!Array.isArray(value) && (key.includes('.') || key.startsWith('$'))) { throw new Error(`Field name ${key}`) }
    refuseDots(inner)
  }
}

function setup(options = {}) {
  const channels = options.channels ?? ['history', 'history', 'history', 'history', 'history', 'history', 'painting', 'painting', 'painting',
    'robotics', 'robotics', 'weather', 'weather'].map((topic, index) => ({
    id: `UC${index}`, name: `Channel ${index}`, topics: [topic], reason: 'Careful work', beginnerFriendly: true
  }))
  const world = {
    now: new Date(2026, 11, 22, 12).getTime(),
    offline: false,
    broken: new Set(),
    unavailable: new Set(),
    channelCalls: [],
    lookupCalls: [],
    lookups: options.lookups ?? {},
    detailCalls: [],
    details: { hasSources: true, likeCount: 50 },
    progress: [],
    waits: [],
    active: 0,
    maxActive: 0,
    videosPerChannel: options.videosPerChannel ?? 12,
    docs: new Map(),
    context: {
      limit: 5,
      interests: [{ topic: 'history', weight: 2 }, { topic: 'painting', weight: 1 }],
      blocked: [],
      wildcardShare: 0.2,
      popularityWeight: 0.2,
      channels,
      subscribedIds: new Set(),
      hiddenChannelIds: new Set(),
      watchedIds: new Set(),
      recentTopics: [],
      ...options.context
    }
  }
  const request = async (id, list, answer) => {
    list.push(id)
    world.active++
    world.maxActive = Math.max(world.maxActive, world.active)
    await Promise.resolve()
    world.active--
    if (world.offline || world.broken.has(id)) { throw new Error('no connection') }
    return answer()
  }
  world.create = () => createPicksEngine({
    storage: {
      get: async (id) => structuredClone(world.docs.get(id)),
      set: async (doc) => {
        refuseDots(doc)
        world.docs.set(doc._id, structuredClone(doc))
      }
    },
    fetchChannel: id => request(id, world.channelCalls, () => ({
      videos: Array.from({ length: world.videosPerChannel }, (_, n) => ({
        videoId: n === 0 && options.shared?.includes(id) ? 'made-together' : `${id}-${n}`,
        title: n === 1 && options.sameTitle?.includes(id) ? ['How a Cathedral Was Built', 'How a cathedral was built!', 'HOW a cathedral was built'][id.at(-1)] : `${id}: a quiet look at part ${n}`,
        authorId: id,
        author: id,
        lengthSeconds: 600,
        viewCount: 1000 * (n < 2 && (options.shared || options.sameTitle) ? 90 : n + 1),
        published: world.now - 400 * DAY,
        liveNow: false,
        isUpcoming: false
      }))
    })),
    findChannelId: ({ name }) => request(name, world.lookupCalls, () => world.lookups[name] ?? null),
    fetchDetails: id => request(id, world.detailCalls, () => world.unavailable.has(id) ? null : world.details),
    wait: async (ms) => { world.waits.push(ms) },
    now: () => world.now,
    onProgress: (progress) => { world.progress.push(progress) },
    getContext: () => world.context
  })
  world.engine = world.create()
  return world
}
const ids = (result) => result.picks.map(pick => pick.video.videoId)

test('offers the daily number, with one wildcard, from different channels', async () => {
  const { engine } = setup()
  const result = await engine.loadToday()
  assert.equal(result.status, 'ready')
  assert.equal(result.day, '2026-12-22')
  assert.equal(result.picks.length, 5)
  assert.equal(result.picks.filter(pick => pick.isWildcard).length, 1)
  assert.equal(new Set(result.picks.map(pick => pick.channelId)).size, 5)
})

test('needs setting up when there are no interests', async () => {
  const world = setup({ context: { interests: [] } })
  assert.deepEqual(await world.engine.loadToday(), { status: 'setup', day: '2026-12-22', picks: [] })
  assert.equal(world.channelCalls.length, 0)
})

test('the same day gives the saved picks with no requests, even after a restart', async () => {
  const world = setup()
  const first = await world.engine.loadToday()
  const calls = world.channelCalls.length + world.detailCalls.length
  world.now += 10 * HOUR
  assert.deepEqual(ids(await world.create().loadToday()), ids(first))
  assert.equal(world.channelCalls.length + world.detailCalls.length, calls)
})

test('asking twice at once does the work once', async () => {
  const world = setup()
  const [a, b] = await Promise.all([world.engine.loadToday(), world.engine.loadToday()])
  assert.deepEqual(ids(a), ids(b))
  assert.equal(new Set(world.channelCalls).size, world.channelCalls.length)
})

test('requests go one at a time, with pauses', async () => {
  const world = setup()
  await world.engine.loadToday()
  assert.equal(world.maxActive, 1)
  assert.ok(world.waits.length >= world.channelCalls.length - 1)
  assert.ok(world.waits.every(ms => ms === 700))
})

test('a week of picks never repeats a video', async () => {
  const world = setup()
  const seen = []
  for (let day = 0; day < 7; day++) {
    seen.push(...ids(await world.engine.loadToday()))
    world.now += DAY
  }
  assert.equal(seen.length, 35)
  assert.equal(new Set(seen).size, 35)
})

test('channels are read again only after 3 days', async () => {
  const world = setup()
  await world.engine.loadToday()
  await world.engine.refreshInBackground()
  assert.equal(world.channelCalls.length, 13)
  world.now += 2 * DAY
  await world.engine.loadToday()
  await world.engine.refreshInBackground()
  assert.equal(world.channelCalls.length, 13)
  world.now += 2 * DAY
  await world.engine.loadToday()
  await world.engine.refreshInBackground()
  assert.equal(world.channelCalls.length, 26)
})

test('no more than 40 channels and 120 videos are looked up in a day', async () => {
  const channels = Array.from({ length: 90 }, (_, n) => ({
    id: `UC${n}`, name: `${n}`, topics: [n % 2 ? 'history' : 'painting'], reason: 'Careful', beginnerFriendly: false
  }))
  const world = setup({ channels, context: { limit: 0 } })
  await world.engine.loadToday()
  for (let i = 0; i < 6; i++) { await world.engine.loadMore() }
  await world.engine.refreshInBackground()
  await world.create().refreshInBackground()
  assert.ok(world.channelCalls.length <= 40, `${world.channelCalls.length} channels`)
  assert.ok(world.detailCalls.length <= 120, `${world.detailCalls.length} videos`)
})

test('one failing channel does not stop the rest', async () => {
  const world = setup()
  world.broken.add('UC0')
  const result = await world.engine.loadToday()
  assert.equal(result.picks.length, 5)
  assert.ok(!result.picks.some(pick => pick.channelId === 'UC0'))
})

test('offline with nothing saved is an error, and retry works once back online', async () => {
  const world = setup()
  world.offline = true
  assert.deepEqual(await world.engine.loadToday(), { status: 'error', day: '2026-12-22', picks: [] })
  world.offline = false
  assert.equal((await world.engine.loadToday()).status, 'ready')
})

test('offline on a later day shows the last picks as stale, and recovers', async () => {
  const world = setup()
  const first = await world.engine.loadToday()
  world.now += 5 * DAY
  world.offline = true
  const stale = await world.engine.loadToday()
  assert.equal(stale.status, 'stale')
  assert.equal(stale.day, '2026-12-22')
  assert.deepEqual(ids(stale), ids(first))
  world.offline = false
  const fresh = await world.engine.loadToday()
  assert.equal(fresh.status, 'ready')
  assert.equal(fresh.day, '2026-12-27')
})

test('raising the number adds to the end; lowering and raising it brings the same picks back', async () => {
  const world = setup()
  const five = ids(await world.engine.loadToday())
  world.context.limit = 7
  const seven = ids(await world.engine.loadToday())
  assert.equal(seven.length, 7)
  assert.deepEqual(seven.slice(0, 5), five)
  world.context.limit = 3
  assert.deepEqual(ids(await world.engine.loadToday()), five.slice(0, 3))
  world.context.limit = 7
  assert.deepEqual(ids(await world.engine.loadToday()), seven)
})

test('videos that turn out to be unavailable are not offered', async () => {
  const world = setup()
  const usual = ids(await setup().engine.loadToday())
  usual.slice(0, 2).forEach(id => world.unavailable.add(id))
  const result = await world.engine.loadToday()
  assert.equal(result.picks.length, 5)
  assert.ok(ids(result).every(id => !world.unavailable.has(id)))
})

test('a pick that disappears later is replaced in the same place', async () => {
  const world = setup()
  const before = ids(await world.engine.loadToday())
  const result = await world.engine.reportUnavailable({ day: '2026-12-22', videoId: before[1] })
  assert.equal(result.picks.length, 5)
  assert.ok(!ids(result).includes(before[1]))
  assert.deepEqual(ids(result).filter((_, index) => index !== 1), before.filter((_, index) => index !== 1))
  assert.deepEqual(ids(await world.engine.reportUnavailable({ day: '2026-12-22', videoId: before[1] })), ids(result))
})

test('too few good videos gives a short day, without asking again and again', async () => {
  const world = setup({ videosPerChannel: 1, context: { limit: 20 } })
  const result = await world.engine.loadToday()
  assert.equal(result.status, 'short')
  assert.ok(result.picks.length > 0 && result.picks.length < 20)
  const calls = world.channelCalls.length
  await world.engine.loadToday()
  assert.equal(world.channelCalls.length, calls)
})

test('unlimited loads up to 10 at a time and ends when nothing good is left', async () => {
  const world = setup({ videosPerChannel: 2, context: { limit: 0 } })
  const first = await world.engine.loadToday()
  assert.ok(first.picks.length > 5 && first.picks.length <= 10)
  let last = first
  for (let i = 0; i < 12 && last.status !== 'short'; i++) { last = await world.engine.loadMore() }
  assert.equal(last.status, 'short')
  assert.equal(new Set(ids(last)).size, last.picks.length)
  assert.ok(last.picks.length > first.picks.length)
})

test('"less" makes a channel less likely, and changing to "more" undoes it', async () => {
  const world = setup()
  const { picks } = await world.engine.loadToday()
  const pick = picks.find(({ isWildcard }) => !isWildcard)
  const send = (kind) => world.engine.sendFeedback({ day: '2026-12-22', videoId: pick.video.videoId, kind })
  const score = () => world.docs.get('feedback').channels[pick.channelId]
  await send('less')
  const low = score()
  assert.ok(low < 0)
  await send('less')
  assert.equal(score(), low)
  await send('more')
  assert.ok(score() > 0)
  const shown = await world.engine.loadToday()
  assert.equal(shown.picks.find(({ video }) => video.videoId === pick.video.videoId).feedback, 'more')
})

test('"less" on a wildcard rests the topic for 60 days without blaming the channel', async () => {
  const world = setup()
  const wildcard = (await world.engine.loadToday()).picks.find(pick => pick.isWildcard)
  await world.engine.sendFeedback({ day: '2026-12-22', videoId: wildcard.video.videoId, kind: 'less' })
  assert.equal(world.docs.get('feedback').channels[wildcard.channelId], undefined)
  for (let day = 1; day < 60; day += 7) {
    world.now += (day === 1 ? 1 : 7) * DAY
    const { picks } = await world.engine.loadToday()
    assert.ok(picks.some(pick => pick.isWildcard))
    assert.ok(picks.every(pick => pick.topic !== wildcard.topic))
  }
})

test('"never this channel" replaces the pick and keeps the channel away', async () => {
  const world = setup()
  const { picks } = await world.engine.loadToday()
  const result = await world.engine.sendFeedback({ day: '2026-12-22', videoId: picks[0].video.videoId, kind: 'never-channel' })
  assert.equal(result.picks.length, 5)
  for (let day = 0; day < 8; day++) {
    assert.ok((await world.engine.loadToday()).picks.every(pick => pick.channelId !== picks[0].channelId))
    world.now += DAY
  }
})

test('feedback given after 4 am applies to the picks still on screen', async () => {
  const world = setup()
  const { picks } = await world.engine.loadToday()
  world.now += DAY
  const result = await world.engine.sendFeedback({ day: '2026-12-22', videoId: picks[0].video.videoId, kind: 'more' })
  assert.equal(result.day, '2026-12-22')
  assert.deepEqual(ids(result), picks.map(pick => pick.video.videoId))
})

test('a topic blocked during the day disappears straight away', async () => {
  const world = setup()
  await world.engine.loadToday()
  world.context.blocked = ['painting']
  world.context.interests = [{ topic: 'history', weight: 2 }]
  assert.ok((await world.engine.loadToday()).picks.every(pick => pick.topic !== 'painting'))
})

const withoutIds = (topics) => topics.map((topic, index) => ({
  id: null, name: `New ${index}`, url: null, topics: [topic], reason: 'Careful work', beginnerFriendly: true
}))

test('channels without an id are looked up once, then remembered', async () => {
  const channels = withoutIds(['history', 'history', 'painting', 'painting', 'robotics', 'weather'])
  const world = setup({ channels, lookups: Object.fromEntries(channels.map(({ name }, index) => [name, `UCnew${index}`])) })
  const result = await world.engine.loadToday()
  assert.equal(result.picks.length, 5)
  assert.ok(result.picks.every(({ channelId }) => channelId.startsWith('UCnew')))
  assert.equal(new Set(world.lookupCalls).size, world.lookupCalls.length)
  const before = world.lookupCalls.length
  world.now += 4 * DAY
  await world.create().loadToday()
  assert.ok(world.lookupCalls.length <= channels.length && before > 0)
  assert.equal(new Set(world.lookupCalls).size, world.lookupCalls.length)
})

test('a channel that cannot be found is skipped and not asked for again that month', async () => {
  const channels = withoutIds(['history', 'history', 'history', 'painting', 'painting', 'robotics', 'weather'])
  const lookups = Object.fromEntries(channels.slice(1).map(({ name }, index) => [name, `UCnew${index}`]))
  const world = setup({ channels, lookups })
  await world.engine.loadToday()
  await world.engine.refreshInBackground()
  world.now += DAY
  await world.create().loadToday()
  assert.equal(world.lookupCalls.filter(name => name === 'New 0').length, 1)
  assert.ok(!world.channelCalls.some(id => id.startsWith('?')))
})

test('a removed channel stays away whether or not its id is known yet', async () => {
  const channels = withoutIds(['history', 'history', 'painting', 'painting', 'robotics', 'weather'])
  const lookups = Object.fromEntries(channels.map(({ name }, index) => [name, `UCnew${index}`]))
  const world = setup({ channels, lookups, context: { hiddenChannelIds: new Set(['New 0']) } })
  await world.engine.loadToday()
  await world.engine.refreshInBackground()
  assert.ok(!world.lookupCalls.includes('New 0'))
})

test('a channel you subscribe to is left out once its id is found', async () => {
  const channels = withoutIds(['history', 'history', 'painting', 'painting', 'robotics', 'weather'])
  const lookups = Object.fromEntries(channels.map(({ name }, index) => [name, `UCnew${index}`]))
  const world = setup({ channels, lookups, context: { subscribedIds: new Set(['UCnew0']) } })
  const result = await world.engine.loadToday()
  assert.ok(!result.picks.some(({ channelId }) => channelId === 'UCnew0'))
})

test('saved picks can be shown again without choosing or asking YouTube', async () => {
  const world = setup()
  assert.equal(await world.engine.loadSaved(), null)
  assert.equal(world.channelCalls.length, 0)
  const chosen = await world.engine.loadToday()
  const before = world.channelCalls.length
  assert.deepEqual(ids(await world.create().loadSaved()), ids(chosen))
  assert.equal(world.channelCalls.length, before)
})

test('the calendar finds earlier days and shows them in full, even after lowering the number', async () => {
  const world = setup()
  const first = await world.engine.loadToday()
  world.now += DAY
  await world.engine.loadToday()
  world.context.limit = 2
  const calls = world.channelCalls.length
  assert.deepEqual(await world.engine.countPicks(['2026-12-21', '2026-12-22', '2026-12-23']), { '2026-12-22': 5, '2026-12-23': 5 })
  const earlier = await world.engine.loadDay('2026-12-22')
  assert.equal(earlier.day, '2026-12-22')
  assert.deepEqual(ids(earlier), ids(first))
  assert.equal(await world.engine.loadDay('2026-12-21'), null)
  assert.equal(world.channelCalls.length, calls)
})

test('channels with a full stop or a dollar sign in their name work too', async () => {
  const channels = ['Mr. Volt', '$tudio', 'Dr. No', 'Mr. Paint', 'P. Aint', 'R. Obot', 'W. Eather'].map((name, index) => ({
    id: null, name, url: null, topics: [['history', 'history', 'history', 'painting', 'painting', 'robotics', 'weather'][index]], reason: 'Careful work', beginnerFriendly: true
  }))
  const world = setup({ channels, lookups: Object.fromEntries(channels.filter(({ name }) => name !== 'Dr. No').map(({ name }, index) => [name, `UCnew${index}`])) })
  assert.equal((await world.engine.loadToday()).picks.length, 5)
  await world.engine.refreshInBackground()
  world.now += DAY
  await world.create().loadToday()
  assert.equal(new Set(world.lookupCalls).size, world.lookupCalls.length)
})

const twoOfEach = (extra) => ({
  channels: ['history', 'history', 'history', 'painting', 'painting', 'robotics', 'weather'].map((topic, index) => ({
    id: `UC${index}`, name: `Channel ${index}`, topics: [topic], reason: 'Careful work', beginnerFriendly: true
  })),
  ...extra
})

test('a video that two channels made together is only ever offered once', async () => {
  const world = setup(twoOfEach({ shared: ['UC0', 'UC1', 'UC2', 'UC3'] }))
  const seen = []
  for (let day = 0; day < 4; day++) {
    seen.push(...ids(await world.engine.loadToday()))
    world.now += DAY
  }
  assert.equal(new Set(seen).size, seen.length)
})

test('the same video uploaded again under a new address is not offered again', async () => {
  const world = setup(twoOfEach({ sameTitle: ['UC0', 'UC1', 'UC2'] }))
  const titles = []
  for (let day = 0; day < 4; day++) {
    titles.push(...(await world.engine.loadToday()).picks.map(({ video }) => video.title.toLowerCase().replaceAll(/\W/g, '')))
    world.now += DAY
  }
  assert.equal(titles.filter(title => title === 'howacathedralwasbuilt').length, 1)
})

test('a doubled video saved by an earlier version is shown once', async () => {
  const world = setup()
  const { picks } = await world.engine.loadToday()
  const saved = world.docs.get('day:2026-12-22')
  saved.picks = [picks[0], picks[1], { ...picks[0], channelId: 'UCother' }]
  world.context.limit = 3
  assert.deepEqual(ids(await world.create().loadSaved()), ids({ picks: picks.slice(0, 2) }))
})

test('pinned videos are not picked as well', async () => {
  const world = setup({ videosPerChannel: 1 })
  world.context.pinnedIds = new Set(['UC0-0', 'UC1-0', 'UC2-0'])
  const got = ids(await world.engine.loadToday())
  assert.ok(!got.some(id => world.context.pinnedIds.has(id)))
})

test('a video that could not be checked is never offered, as it may be age-restricted', async () => {
  const world = setup()
  // The connection is lost after the first two videos were checked
  world.broken = { has: id => world.detailCalls.at(-1) === id && world.detailCalls.length > 2 }
  const result = await world.engine.loadToday()
  assert.ok(result.picks.length < 5)
  assert.ok(result.picks.every(({ video }) => video.isDetailed))

  world.broken = new Set()
  const later = await world.engine.loadToday()
  assert.equal(later.status, 'ready')
  assert.equal(later.picks.length, 5)
})

test('a pick from a channel that a site mentioned says which site', async () => {
  const source = { name: 'Site', url: 'https://site.example/a' }
  const channels = ['history', 'history', 'history', 'painting', 'painting', 'robotics', 'weather'].map((topic, n) => ({
    id: `UC${n}`, name: `${n}`, topics: [topic], reason: '', tier: 'listed', beginnerFriendly: false, source
  }))
  const { picks } = await setup({ channels }).engine.loadToday()
  assert.deepEqual(picks[0].source, source)
  assert.ok(picks[0].reasons.includes('found'))
  assert.ok(!picks[0].reasons.includes('listed'))
})

test('when the three best videos of every channel are age-restricted, it keeps looking until the day is full', async () => {
  const world = setup()
  world.unavailable = { has: id => Number(id.split('-')[1]) >= 9 }
  const { status, picks } = await world.engine.loadToday()
  assert.equal(status, 'ready')
  assert.equal(picks.length, 5)
})

test('unlimited is not cut short by checking every video', async () => {
  const channels = Array.from({ length: 60 }, (_, n) => ({ id: `UC${n}`, name: `${n}`, topics: [n % 2 ? 'history' : 'painting'], reason: 'Careful', beginnerFriendly: false }))
  const world = setup({ channels, context: { limit: 0 } })
  await world.engine.loadToday()
  for (let i = 0; i < 4; i++) { await world.engine.loadMore() }
  assert.ok((await world.engine.loadToday()).picks.length >= 45)
})

test('a checked video keeps its place when its page shows it is a little less good, so few are checked', async () => {
  const world = setup()
  world.details = { hasSources: false, hasChapters: false, hasHumanCaptions: false, likeCount: 1 }
  const { status, picks } = await world.engine.loadToday()
  assert.equal(status, 'ready')
  assert.equal(picks.length, 5)
  assert.ok(world.detailCalls.length <= 10, `${world.detailCalls.length} were checked`)
})

test('says how far it is while choosing', async () => {
  const world = setup()
  await world.engine.loadToday()
  assert.deepEqual(world.progress[0], { step: 'channels', count: 1 })
  assert.deepEqual(world.progress.filter(({ step }) => step === 'videos').map(({ count }) => count), world.detailCalls.map((_, index) => index + 1))
})

test('when no video could be checked, it says so instead of showing an empty day', async () => {
  const world = setup()
  world.broken = { has: id => world.detailCalls.includes(id) }
  assert.equal((await world.engine.loadToday()).status, 'error')
  world.broken = new Set()
  const later = await world.engine.loadToday()
  assert.equal(later.status, 'ready')
  assert.equal(later.picks.length, 5)
})
