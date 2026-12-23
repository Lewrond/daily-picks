import assert from 'node:assert/strict'
import { test } from 'node:test'

import { extractDetails } from '../../src/renderer/helpers/picks/details.js'

const info = (basic = {}, rest = {}) => ({
  playability_status: { status: 'OK' },
  basic_info: { short_description: '', like_count: 10, view_count: 200, duration: 600, ...basic },
  ...rest
})

test('reads the signs of care', () => {
  const details = extractDetails(info({ short_description: '0:00 Intro\n1:30 Tools\n12:05 Finish\n\nSources:\nhttps://example.org/paper' }, {
    captions: { caption_tracks: [{ kind: 'asr' }, { language_code: 'en' }] }
  }))
  assert.equal(details.hasSources, true)
  assert.equal(details.hasChapters, true)
  assert.equal(details.hasHumanCaptions, true)
  assert.equal(details.likeCount, 10)
  assert.equal(details.viewCount, 200)
  assert.equal(details.lengthSeconds, 600)
})

test('shop, social and sponsor links are not sources', () => {
  const details = extractDetails(info({
    short_description: 'Get 20% off: https://sponsor.com/me\nhttps://instagram.com/me\nhttps://www.patreon.com/me\nHe resources the team'
  }, { captions: { caption_tracks: [{ kind: 'asr' }] } }))
  assert.equal(details.hasSources, false)
  assert.equal(details.hasChapters, false)
  assert.equal(details.hasHumanCaptions, false)
})

test('links to papers and archives count without a heading', () => {
  assert.equal(extractDetails(info({ short_description: 'Read it: https://doi.org/10.1000/1' })).hasSources, true)
  assert.equal(extractDetails(info({ short_description: 'https://www.jstor.org/stable/1' })).hasSources, true)
})

test('unknown likes and captions stay unknown', () => {
  const details = extractDetails(info({ like_count: NaN }))
  assert.equal(details.likeCount, null)
  assert.equal(details.hasHumanCaptions, null)
})

test('private, removed and members-only videos are unavailable', () => {
  for (const status of ['LOGIN_REQUIRED', 'UNPLAYABLE', 'ERROR']) {
    assert.equal(extractDetails({ playability_status: { status }, basic_info: {} }), null)
  }
})

test('a bot check is a connection problem, not a missing video', () => {
  assert.throws(() => extractDetails({
    playability_status: { status: 'LOGIN_REQUIRED', reason: 'Sign in to confirm you’re not a bot' },
    basic_info: {}
  }), /bot/)
})

test('an age-restricted video counts as one that cannot be watched, even when it would play', () => {
  assert.equal(extractDetails(info({ is_family_safe: false })), null)
  assert.notEqual(extractDetails(info({ is_family_safe: true })), null)
  assert.equal(extractDetails({ playability_status: { status: 'LOGIN_REQUIRED', reason: 'Sign in to confirm your age' }, basic_info: {} }), null)
})
