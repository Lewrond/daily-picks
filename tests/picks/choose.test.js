import assert from 'node:assert/strict'
import { test } from 'node:test'

import { choosePicks } from '../../src/renderer/helpers/picks/choose.js'

const NOW = Date.UTC(2026, 11, 22)
let next = 0

function candidate(topic, video = {}, channel = {}) {
  const id = `c${next++}`
  return {
    channel: {
      id, name: id, topics: [topic], reason: 'A careful channel', beginnerFriendly: false, medianViews: 100000, ...channel
    },
    video: {
      videoId: `v-${id}`,
      title: `A quiet look at subject ${id}`,
      description: '',
      authorId: channel.id ?? id,
      author: id,
      lengthSeconds: 900,
      viewCount: null,
      likeCount: null,
      published: null,
      hasSources: null,
      hasChapters: null,
      hasHumanCaptions: null,
      sponsorShare: null,
      liveNow: false,
      isUpcoming: false,
      ...video
    }
  }
}
const many = (count, topic, video, channel) => Array.from({ length: count }, () => candidate(topic, video, channel))

const choose = (candidates, options = {}) => choosePicks({
  dayKey: '2026-12-22',
  now: NOW,
  candidates,
  topicSlots: ['history'],
  wildcardTopics: [],
  fallbackTopics: [],
  blocked: [],
  excludedVideoIds: new Set(),
  subscribedIds: new Set(),
  hiddenChannelIds: new Set(),
  feedbackFor: () => 0.5,
  popularityWeight: 0.2,
  ...options
})
const ids = ({ picks }) => picks.map(pick => pick.video.videoId)

test('the same input always gives the same picks, whatever order it arrives in', () => {
  const candidates = many(20, 'history')
  const options = { topicSlots: ['history', 'history', 'history'] }
  assert.deepEqual(ids(choose(candidates, options)), ids(choose([...candidates].reverse(), options)))
})

test('one video per channel', () => {
  const candidates = [1, 2, 3].map(n => candidate('history', { videoId: `same${n}` }, { id: 'same' }))
  const result = choose(candidates, { topicSlots: ['history', 'history'] })
  assert.equal(result.picks.length, 1)
  assert.equal(result.short, true)
})

test('leaves out everything that should never be offered', () => {
  const unwanted = [
    candidate('history', {}, { id: 'subscribed' }), candidate('history', {}, { id: 'hidden' }),
    candidate('history', { videoId: 'seen' }), candidate('history', { lengthSeconds: 60 }),
    candidate('history', { lengthSeconds: '' }), candidate('history', { liveNow: true }),
    candidate('history', { isUpcoming: true }), candidate('history', { title: "You WON'T BELIEVE this castle!!!" })
  ]
  const good = candidate('history')
  const result = choose([...unwanted, good], {
    topicSlots: ['history', 'history', 'history'],
    subscribedIds: new Set(['subscribed']),
    hiddenChannelIds: new Set(['hidden']),
    excludedVideoIds: new Set(['seen'])
  })
  assert.deepEqual(ids(result), [good.video.videoId])
})

test('a blocked topic never appears, even as a wildcard or a channel\'s second topic', () => {
  const result = choose([candidate('jazz'), candidate('history', {}, { topics: ['history', 'jazz'] })], {
    wildcardTopics: ['jazz'], blocked: ['jazz']
  })
  assert.deepEqual(result.picks, [])
})

test('at least a third of the picks come from creators with under 100,000 subscribers', () => {
  const large = many(12, 'history', { hasSources: true }, { subscribers: 2e6 })
  const small = many(4, 'history', { hasSources: false }, { subscribers: 99999 })
  const smallCount = (count) => choose([...large, ...small], { topicSlots: Array(count).fill('history') }).picks
    .filter(({ channelId }) => small.some(({ channel }) => channel.id === channelId)).length
  assert.deepEqual([2, 3, 5, 6, 10].map(smallCount), [0, 1, 2, 2, 4])
})

test('small creators still have to be good enough', () => {
  const poor = many(5, 'history', { hasSources: false }, { subscribers: 500, trusted: false })
  const result = choose([...many(6, 'history', {}, { subscribers: 2e6 }), ...poor], { topicSlots: Array(5).fill('history') })
  assert.equal(result.picks.length, 5)
  assert.ok(result.picks.every(({ channelId }) => !poor.some(({ channel }) => channel.id === channelId)))
})

test('views stand in for subscribers until those are known, and an established channel is included too', () => {
  const small = candidate('history', { hasSources: false }, { medianViews: 2000 })
  const result = choose([...many(8, 'history', { hasSources: true }), small], { topicSlots: Array(4).fill('history') })
  assert.ok(ids(result).includes(small.video.videoId))
  const large = candidate('history', { hasSources: false }, { medianViews: 9e5 })
  const other = choose([...many(8, 'history', { hasSources: true }, { medianViews: 2000 }), large], { topicSlots: Array(4).fill('history') })
  assert.ok(ids(other).includes(large.video.videoId))
})

test('a small creator is said to be one', () => {
  assert.ok(choose([candidate('history', {}, { subscribers: 4000 })]).picks[0].reasons.includes('small-creator'))
  assert.ok(!choose([candidate('history', {}, { subscribers: 4e6 })]).picks[0].reasons.includes('small-creator'))
})

test('no more than half the picks run over 40 minutes when shorter ones are good enough', () => {
  const result = choose([...many(6, 'history', { lengthSeconds: 5000, hasSources: true }), ...many(4, 'history', { hasSources: false })], {
    topicSlots: Array(4).fill('history')
  })
  assert.equal(result.picks.length, 4)
  assert.ok(result.picks.filter(pick => pick.video.lengthSeconds > 2400).length <= 2)
})

test('offers fewer picks rather than weaker ones', () => {
  const poor = many(5, 'history', { viewCount: 9e8, hasSources: false, hasChapters: false }, { trusted: false })
  const result = choose([candidate('history'), ...poor], { topicSlots: Array(4).fill('history') })
  assert.equal(result.picks.length, 1)
  assert.equal(result.short, true)
})

test('an interest with nothing to offer passes its slot to another', () => {
  const result = choose(many(3, 'history'), { topicSlots: ['jazz', 'history'], fallbackTopics: ['history'] })
  assert.equal(result.picks.length, 2)
  assert.equal(result.short, false)
})

test('wildcards need higher quality and are marked', () => {
  const options = { topicSlots: [], wildcardTopics: ['puppetry'], feedbackFor: () => 0 }
  // vouched for, but no care taken and poor feedback: 0.4 / 0.75 = 0.53, enough for an interest but not a wildcard
  assert.equal(choose([candidate('puppetry', { hasSources: false })], options).picks.length, 0)
  const [pick] = choose([candidate('puppetry', { hasSources: true })], options).picks
  assert.equal(pick.isWildcard, true)
  assert.equal(pick.topic, 'puppetry')
  assert.ok(pick.reasons.includes('outside-interests'))
})

test('equal wildcards favour channels that welcome newcomers', () => {
  const friendly = candidate('puppetry', {}, { beginnerFriendly: true })
  const result = choose([...many(9, 'puppetry'), friendly], { topicSlots: [], wildcardTopics: ['puppetry'] })
  assert.deepEqual(ids(result), [friendly.video.videoId])
})

test('a wildcard is never first when there are other picks', () => {
  for (const day of ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25']) {
    const { picks } = choose([...many(4, 'history'), candidate('puppetry')], {
      dayKey: day, topicSlots: ['history', 'history'], wildcardTopics: ['puppetry']
    })
    assert.equal(picks[0].isWildcard, false)
    assert.equal(picks.length, 3)
  }
})

test('reserves are spare good videos that are not already picks', () => {
  const result = choose(many(20, 'history'), { topicSlots: ['history', 'history'] })
  assert.equal(result.reserves.length, 10)
  assert.ok(result.reserves.every(reserve => !ids(result).includes(reserve.video.videoId)))
})

test('reasons say why, using only what is true', () => {
  const [pick] = choose([candidate('history', { hasSources: true, viewCount: 1e6 })], { feedbackFor: () => 0.9 }).picks
  assert.deepEqual(pick.reasons, ['trusted', 'liked-similar', 'cites-sources', 'channel-standout'])
  const [plain] = choose([candidate('history')]).picks
  assert.deepEqual(plain.reasons, ['trusted'])
})

test('channels offered lately wait behind others, but are used when nothing else is good enough', () => {
  const recent = candidate('history', { hasSources: true }, { id: 'recent' })
  const other = candidate('history', { hasSources: false })
  const recentChannelIds = new Set(['recent'])
  assert.deepEqual(ids(choose([recent, other], { recentChannelIds })), [other.video.videoId])
  assert.deepEqual(ids(choose([recent], { recentChannelIds })), [recent.video.videoId])
})

test('listed channels can be picks but never wildcards, and are not called trusted', () => {
  const listed = (topic) => candidate(topic, { hasSources: true }, { tier: 'listed' })
  assert.deepEqual(choose([listed('puppetry')], { topicSlots: [], wildcardTopics: ['puppetry'] }).picks, [])
  assert.deepEqual(choose([listed('history')]).picks[0].reasons, ['listed', 'cites-sources'])
})
