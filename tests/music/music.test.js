import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createMusic, findTrack } from '../../src/renderer/helpers/music/music.js'
import { GENRES } from '../../src/renderer/helpers/music/genres.js'

const DAY = 24 * 60 * 60 * 1000
const wishes = { limit: 5, interests: [{ genre: 'jazz', weight: 2 }, { genre: 'ambient', weight: 1 }], blocked: [], withoutAlbums: false, withoutLive: false, watchedIds: new Set() }
const video = (extra = {}) => ({ videoId: 'v', title: 'Slow Tide', author: 'Ada Quill', authorId: 'UCa', lengthSeconds: 240, viewCount: 900, published: 1, ...extra })

function setup(options = {}) {
  const world = { now: new Date(2026, 11, 22, 12).getTime(), docs: new Map(), pages: [], searches: [], restricted: options.restricted ?? (() => false), offline: false, famous: new Set(options.famous) }
  const guard = () => { if (world.offline) { throw new Error('no connection') } }
  world.create = () => createMusic({
    storage: { get: async id => structuredClone(world.docs.get(id)), set: async doc => { world.docs.set(doc._id, structuredClone(doc)) } },
    fetchPage: async (url) => {
      guard()
      world.pages.push(url)
      const [, column, month] = url.match(/com\/([\w-]+)(?:\/m(\d))?/)
      if (column === 'genres') { return options.reviews?.(url) ?? '' }
      if (!month) { return [1, 2, 3].map(n => `<a href="/${column}/m${n}">x</a>`).join('') }
      return `<p>By Jo Writer · </p>${Array.from({ length: 8 }, (_, n) => `<h3>${column} ${month} act ${n} <a href="https://x.bandcamp.com/album/y"><em>Record ${n}</em></a></h3>`).join('')}`
    },
    fetchCurator: async () => { guard(); return options.curated ?? [] },
    countSubscribers: async (artist) => { guard(); return world.famous.has(artist) ? 900_000 : 1200 },
    searchVideos: async (query) => {
      guard()
      world.searches.push(query)
      const artist = query.replace(/ (?:Record \d|Rubbish)$/, '')
      return [video({ videoId: `id ${artist}`, title: `${artist} - ${query.slice(-8)}`, author: artist })]
    },
    isWatchable: async (id) => { guard(); return !world.restricted(id) },
    wait: async () => {},
    now: () => world.now
  })
  world.day = async (extra = {}, isCancelled = () => false) => {
    let tracks = []
    const status = await world.create().loadDay({ wishes: { ...wishes, ...extra }, onChange: list => { tracks = list }, isCancelled })
    return { status, tracks }
  }
  return world
}

test('offers the daily number, by different artists, saying who recommended each', async () => {
  const { status, tracks } = await setup().day()
  assert.equal(status, 'ready')
  assert.equal(tracks.length, 5)
  assert.equal(new Set(tracks.map(({ artist }) => artist)).size, 5)
  assert.equal(tracks[0].source.name, 'Bandcamp Daily')
  assert.equal(tracks[0].source.writer, 'Jo Writer')
  assert.match(tracks[0].source.url, /^https:\/\/daily\.bandcamp\.com\//)
})

test('follows the chosen genres, with one surprise that is never an excluded genre', async () => {
  const blocked = GENRES.map(({ id }) => id).filter(id => !['jazz', 'ambient', 'soul'].includes(id))
  const { tracks } = await setup().day({ blocked })
  assert.equal(tracks.filter(({ isSurprise }) => isSurprise).length, 1)
  assert.equal(tracks.find(({ isSurprise }) => isSurprise).genre, 'soul')
  assert.ok(tracks.filter(({ genre }) => genre === 'jazz').length >= 2)
})

test('well-known artists are passed over', async () => {
  const famous = Array.from({ length: 8 }, (_, n) => `best-jazz 1 act ${n}`).slice(0, 6)
  const { tracks } = await setup({ famous }).day()
  assert.equal(tracks.length, 5)
  assert.ok(!tracks.some(({ artist }) => famous.includes(artist)))
})

test('stays the same all day, and no artist ever comes back', async () => {
  const world = setup()
  const first = await world.day()
  const searches = world.searches.length
  assert.deepEqual((await world.day()).tracks, first.tracks)
  assert.equal(world.searches.length, searches)

  const seen = first.tracks.map(({ artist }) => artist)
  for (let day = 0; day < 4; day++) {
    world.now += DAY
    seen.push(...(await world.day()).tracks.map(({ artist }) => artist))
  }
  assert.equal(new Set(seen).size, seen.length)
  assert.ok(seen.length >= 20)
})

test('dismissing one brings another; disliking also means less of the genre', async () => {
  const world = setup()
  const { tracks } = await world.day()
  await world.create().dismiss(tracks[0].video.videoId, true)
  const after = (await world.day()).tracks
  assert.equal(after.length, 5)
  assert.ok(!after.some(({ artist }) => artist === tracks[0].artist))
  assert.ok(world.docs.get('music-feedback').genres[tracks[0].genre] < 0)
})

test('offline is not mistaken for having run out', async () => {
  const world = setup()
  world.offline = true
  assert.equal((await world.day()).status, 'offline')
  world.offline = false
  assert.equal((await world.day()).tracks.length, 5)
})

test('music from people who film artists counts too, with the same limits', async () => {
  const curated = [
    video({ videoId: 'small', title: 'Ada Quill - "River"', author: 'GemsOnVHS', authorId: 'UCgems' }),
    video({ videoId: 'viral', title: 'Bo Reed - "Hit"', author: 'GemsOnVHS', viewCount: 3_000_000 })
  ]
  // Indie has no written column, so these are all there is
  const all = (await setup({ curated }).day({ interests: [{ genre: 'indie', weight: 1 }] })).tracks
  assert.ok(all.some(({ video: { videoId } }) => videoId === 'small'))
  assert.ok(!all.some(({ video: { videoId } }) => videoId === 'viral'))
})

test('only accepts the artist\'s own music, not something that shares a word', () => {
  const find = (...videos) => findTrack(videos, { artist: 'Milk', album: 'All About Milk' }, wishes)?.videoId ?? null
  assert.equal(find(video({ videoId: 'a', author: 'Cooking Fun', title: 'How milk is made' })), null)
  assert.equal(find(video({ videoId: 'b', author: 'Milk - Topic', title: 'Song' })), 'b')
  assert.equal(find(video({ videoId: 'c', author: 'Tiny Label', title: 'Milk - All About Milk' })), 'c')
  assert.equal(find(video({ videoId: 'd', author: 'Milk', title: 'Song', viewCount: 5_000_000 })), null)
})

test('albums and live recordings can be left out', () => {
  const find = (extra, options) => findTrack([video(extra)], { artist: 'Ada Quill', album: 'Slow Tide' }, { ...wishes, ...options })
  assert.ok(find({ lengthSeconds: 2400 }, {}))
  assert.equal(find({ lengthSeconds: 2400 }, { withoutAlbums: true }), null)
  assert.equal(find({ title: 'Slow Tide (Live at home)' }, { withoutLive: true }), null)
})

test('age-restricted music is passed over', async () => {
  const { tracks } = await setup({ restricted: id => /act [0-3]$/.test(id) }).day()
  assert.equal(tracks.length, 5)
  assert.ok(tracks.every(({ artist }) => !/act [0-3]$/.test(artist)))
})

test('single album reviews count too, so a genre does not wait for its monthly article', async () => {
  const reviews = url => url.endsWith('/genres/alternative') ? '<a href="/album-of-the-day/x-review">Soup Friends, &ldquo;Rubbish&rdquo;</a>' : ''
  const world = setup({ reviews })
  const { tracks } = await world.day({ interests: [{ genre: 'indie', weight: 1 }], limit: 1 })
  assert.equal(tracks[0].artist, 'Soup Friends')
  assert.deepEqual(tracks[0].source, { name: 'Bandcamp Daily', writer: null, url: 'https://daily.bandcamp.com/album-of-the-day/x-review' })
})

test('every site is checked for new music once a week', async () => {
  const world = setup()
  await world.day()
  const listPages = () => world.pages.filter(url => url.endsWith('/best-jazz')).length
  assert.equal(listPages(), 1)
  for (let day = 0; day < 6; day++) { world.now += DAY; await world.day() }
  assert.equal(listPages(), 1)
  world.now += DAY
  await world.day()
  assert.equal(listPages(), 2)
})
