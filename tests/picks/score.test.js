import assert from 'node:assert/strict'
import { test } from 'node:test'

import { clickbaitScore, finalScore, popularityScore, qualityScore } from '../../src/renderer/helpers/picks/score.js'

const NOW = Date.UTC(2026, 11, 22)
const video = (extra) => ({
  title: 'How medieval masons cut stone',
  description: '',
  viewCount: null,
  likeCount: null,
  published: null,
  hasSources: null,
  hasChapters: null,
  hasHumanCaptions: null,
  sponsorShare: null,
  ...extra
})
const channel = (extra) => ({ topics: ['history'], medianViews: null, trusted: true, ...extra })
const quality = (v, c, topic = 'history', feedback = 0.5) => qualityScore({ video: video(v), channel: channel(c), topic, feedback })

test('clickbait is recognised', () => {
  for (const title of [
    "You WON'T BELIEVE what happened next!!!", 'THIS CHANGES EVERYTHING', 'I tried it and it went WRONG 😱😱'
  ]) { assert.ok(clickbaitScore(title) >= 0.5, `${title}: ${clickbaitScore(title)}`) }
})

test('ordinary titles are left alone, including acronyms', () => {
  for (const title of [
    'How NASA and the BBC archived the Moon landings', 'What is DNA?', 'BWV 565', 'The end of the Bronze Age', 'Why do cats purr?'
  ]) { assert.ok(clickbaitScore(title) < 0.2, `${title}: ${clickbaitScore(title)}`) }
})

test('care, feedback and topic match each raise quality', () => {
  assert.ok(quality({ hasSources: true, hasChapters: true }) > quality({ hasSources: false, hasChapters: false }))
  assert.ok(quality({}, {}, 'history', 1) > quality({}, {}, 'history', 0))
  assert.ok(quality({}, { topics: ['history'] }) > quality({ title: 'My new kitchen' }, { topics: ['history', 'cooking'] }))
})

test('human vouching outweighs every sign of care', () => {
  const untrusted = quality({ hasSources: true, hasChapters: true, hasHumanCaptions: true, sponsorShare: 0 }, { trusted: false })
  assert.ok(quality({ hasSources: false, hasChapters: false, hasHumanCaptions: false, sponsorShare: 0.3 }) > untrusted)
})

test('quality stays between 0 and 1, with or without a topic', () => {
  const best = { hasSources: true, hasChapters: true, hasHumanCaptions: true, sponsorShare: 0 }
  for (const topic of ['history', null]) {
    assert.ok(Math.abs(quality(best, {}, topic, 1) - 1) < 1e-9)
    assert.ok(quality({ title: 'THIS IS INSANE!!! YOU WONT BELIEVE IT 😱😱' }, { trusted: false, topics: ['jazz'] }, topic, 0) >= 0)
  }
})

test('views cannot rescue a poor video', () => {
  assert.equal(finalScore(0.44, 1, 0.4), null)
  assert.notEqual(finalScore(0.45, 0, 0.4), null)
})

test('popularity counts for 40% at most', () => {
  assert.equal(finalScore(0.5, 1, 0.9), finalScore(0.5, 1, 0.4))
  assert.equal(finalScore(0.8, 0.1, 0), 0.8)
})

test('a small channel standout beats a large channel average', () => {
  const small = popularityScore(video({ viewCount: 40000 }), channel({ medianViews: 5000 }), NOW)
  const large = popularityScore(video({ viewCount: 2e6 }), channel({ medianViews: 2e6 }), NOW)
  assert.ok(small > large)
})

test('missing numbers, zero views and new videos are neutral', () => {
  assert.equal(popularityScore(video(), channel(), NOW), 0.5)
  assert.equal(popularityScore(video({ viewCount: 0, likeCount: 0 }), channel({ medianViews: 0 }), NOW), 0.5)
  assert.equal(popularityScore(video({ viewCount: 9e6, published: NOW - 2 * 864e5 }), channel({ medianViews: 100 }), NOW), 0.5)
})

test('a listed channel counts for less than a trusted one, but more than an unknown one', () => {
  const [trusted, listed, unknown] = [{}, { tier: 'listed' }, { trusted: false }].map(extra => quality({}, extra))
  assert.ok(trusted > listed && listed > unknown)
  assert.ok(listed >= 0.45)
})
