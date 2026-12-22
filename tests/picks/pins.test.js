import assert from 'node:assert/strict'
import { test } from 'node:test'

import { togglePinned, watchedShare } from '../../src/renderer/helpers/picks/pins.js'

const video = (videoId) => ({ videoId, title: videoId, author: 'A', authorId: 'UCa', lengthSeconds: 600, published: 1 })

test('pinning puts a video first, and pinning it again removes it', () => {
  let pins = togglePinned([], video('a'))
  pins = togglePinned(pins, video('b'))
  assert.deepEqual(pins.map(({ videoId }) => videoId), ['b', 'a'])
  assert.deepEqual(togglePinned(pins, video('b')).map(({ videoId }) => videoId), ['a'])
})

test('only what the home page needs is kept', () => {
  assert.deepEqual(togglePinned([], { ...video('a'), description: 'long' }), [video('a')])
})

test('the progress is a share of the length, and unknown when there is no length', () => {
  assert.equal(watchedShare({ lengthSeconds: 600 }, { watchProgress: 150 }), 0.25)
  assert.equal(watchedShare({ lengthSeconds: 600 }, undefined), 0)
  assert.equal(watchedShare({ lengthSeconds: 0 }, { watchProgress: 150 }), 0)
  assert.equal(watchedShare({ lengthSeconds: 600 }, { watchProgress: 900 }), 1)
})
