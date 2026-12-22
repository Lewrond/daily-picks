import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

import { nextPick } from '../../src/renderer/helpers/picks/next.js'

const picks = ['a', 'b', 'c', 'd'].map(videoId => ({ video: { videoId } }))
const next = (id, watched = []) => nextPick(picks, id, other => watched.includes(other))?.video.videoId ?? null

test('the next pick is the one below, skipping any already watched', () => {
  assert.equal(next('a'), 'b')
  assert.equal(next('a', ['a', 'b']), 'c')
})

test('after the last pick it goes back to ones that were skipped, then stops', () => {
  assert.equal(next('d', ['a', 'd']), 'b')
  assert.equal(next('d', ['a', 'b', 'c', 'd']), null)
})

test('a video that is not a pick offers nothing', () => {
  assert.equal(next('elsewhere'), null)
})

test('YouTube\'s own suggestions are gone from the watch page', () => {
  const url = (path) => new URL(`../../src/renderer/${path}`, import.meta.url)
  assert.ok(!existsSync(url('components/WatchVideoRecommendations')))
  for (const path of ['views/Watch/Watch.vue', 'views/Watch/Watch.js', 'store/modules/settings.js', 'components/DistractionSettings/DistractionSettings.vue', 'components/PlayerSettings/PlayerSettings.vue']) {
    assert.doesNotMatch(readFileSync(url(path), 'utf8'), /ecommendedVideo|watch-video-recommendations|PlayNextVideo/, path)
  }
})
