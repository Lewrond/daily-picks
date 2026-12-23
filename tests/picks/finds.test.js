import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createFinds } from '../../src/renderer/helpers/picks/finds.js'

const DAY = 24 * 60 * 60 * 1000

const titles = {
  pottery: n => `Throwing a stoneware vase, pottery lesson ${n}`,
  gaming: n => `Minecraft gameplay part ${n}`,
  hello: n => `Hello again ${n}`,
  shouty: n => `You WON'T BELIEVE this INSANE pottery trick ${n}!!!`
}

function setup(mentions = { SiteA: ['pottery-1'] }, options = {}) {
  const world = { now: 1_800_000_000_000, docs: new Map(), pages: [], origins: [], brokenSites: new Set(), offline: false, categories: {}, unwatchable: new Set(), mentions }
  world.create = () => createFinds({
    storage: { get: async id => structuredClone(world.docs.get(id)), set: async doc => { world.docs.set(doc._id, structuredClone(doc)) } },
    sources: Object.keys(mentions).map(name => ({
      name,
      read: async () => {
        if (world.brokenSites.has(name)) { throw new Error('no answer') }
        world.pages.push(name)
        return world.mentions[name].map(video => ({ url: `https://${name}.example/${video}`, mentions: [video.startsWith('http') ? { channel: video } : { video }] }))
      }
    })),
    fetchPage: async () => '',
    fetchOrigin: async (video) => {
      world.origins.push(video)
      if (world.offline) { throw new Error('no connection') }
      return world.unwatchable.has(video) ? null : { channelId: `UC-${video}`, category: world.categories[video] ?? 'Education' }
    },
    findChannel: async url => `UC-${url.split('@')[1]}`,
    fetchChannel: async id => ({
      name: `Channel ${id.slice(3)}`,
      videos: Array.from({ length: options.videos ?? 12 }, (_, n) => ({ title: titles[id.slice(3).split('-')[0]](n), description: '' }))
    }),
    wait: async () => {},
    now: () => world.now
  })
  world.check = (known = []) => world.create().check(known)
  world.names = async () => (await world.create().list()).map(({ name }) => name)
  return world
}

test('a channel that a site mentions joins the list, with its topics and who mentioned it', async () => {
  const world = setup()
  await world.check()
  assert.deepEqual(await world.create().list(), [{
    id: 'UC-pottery-1',
    name: 'Channel pottery-1',
    topics: ['ceramics'],
    reason: '',
    tier: 'listed',
    beginnerFriendly: false,
    source: { name: 'SiteA', url: 'https://SiteA.example/pottery-1' }
  }])
})

test('a link to a channel works as well as a link to a video', async () => {
  const world = setup({ SiteA: ['https://www.youtube.com/@pottery-9'] })
  await world.check()
  assert.deepEqual(await world.names(), ['Channel pottery-9'])
})

test('sites are read once a week, and what they mentioned before is not looked up again', async () => {
  const world = setup()
  await world.check()
  world.now += 6 * DAY
  await world.check()
  assert.equal(world.pages.length, 1)
  world.now += DAY
  world.mentions.SiteA.unshift('pottery-2')
  await world.check()
  assert.equal(world.pages.length, 2)
  assert.deepEqual(world.origins, ['pottery-1', 'pottery-2'])
  assert.deepEqual(await world.names(), ['Channel pottery-1', 'Channel pottery-2'])
})

test('a site that does not answer is tried again the next day, and does not stop the others', async () => {
  const world = setup({ SiteA: ['pottery-1'], SiteB: ['pottery-2'] })
  world.brokenSites.add('SiteA')
  await world.check()
  assert.deepEqual(await world.names(), ['Channel pottery-2'])
  world.brokenSites.clear()
  await world.check()
  assert.equal(world.pages.length, 1)
  world.now += DAY
  await world.check()
  assert.deepEqual(await world.names(), ['Channel pottery-2', 'Channel pottery-1'])
})

test('unwanted subjects, unclear channels, clickbait and age-restricted videos are left out', async () => {
  const world = setup({ SiteA: ['gaming-1', 'hello-1', 'shouty-1', 'pottery-3', 'pottery-4', 'pottery-5'] })
  world.unwatchable.add('pottery-3')
  world.categories['pottery-4'] = 'News & Politics'
  await world.check()
  assert.deepEqual(await world.names(), ['Channel pottery-5'])
})

test('a channel with only a few videos cannot be judged yet', async () => {
  const world = setup(undefined, { videos: 3 })
  await world.check()
  assert.deepEqual(await world.names(), [])
})

test('channels already on the list are not added twice', async () => {
  const world = setup({ SiteA: ['pottery-1'], SiteB: ['pottery-1', 'https://www.youtube.com/@pottery-1', 'pottery-2'] })
  await world.check([{ id: null, name: 'channel POTTERY 2' }])
  assert.deepEqual(await world.names(), ['Channel pottery-1'])
})

test('no more than 40 are looked up in a day; the rest follow the next day, every site getting a turn', async () => {
  const list = (from) => Array.from({ length: 30 }, (_, n) => `pottery-${from + n}`)
  const world = setup({ SiteA: list(100), SiteB: list(200) })
  await world.check()
  await world.check()
  assert.equal(world.origins.length, 40)
  assert.equal(world.origins.filter(id => id.startsWith('pottery-2')).length, 20)
  world.now += DAY
  await world.check()
  assert.equal(world.origins.length, 60)
  assert.equal(world.pages.length, 2)
})

test('without a connection nothing is lost', async () => {
  const world = setup({ SiteA: ['pottery-1', 'pottery-2', 'pottery-3', 'pottery-4', 'pottery-5'] })
  world.offline = true
  await world.check()
  assert.equal(world.origins.length, 3)
  world.offline = false
  await world.check()
  assert.equal((await world.names()).length, 5)
})

test('says which channels are new until that was read, also when more are added later', async () => {
  const world = setup()
  await world.check()
  const news = async () => (await world.create().listNew()).map(({ name }) => name)
  assert.deepEqual(await news(), ['Channel pottery-1'])
  assert.deepEqual(await news(), ['Channel pottery-1'])
  await world.create().markRead(['UC-pottery-1'])
  assert.deepEqual(await news(), [])

  world.now += 7 * DAY
  world.mentions.SiteA = ['pottery-2']
  await world.check()
  assert.deepEqual(await news(), ['Channel pottery-2'])
  assert.equal((await world.names()).length, 2)
})
