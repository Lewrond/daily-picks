import assert from 'node:assert/strict'
import { test } from 'node:test'

import { withTimeLimit } from '../../src/renderer/helpers/time-limit.js'

test('passes on the answer, or the error, of something that finishes in time', async () => {
  assert.equal(await withTimeLimit(async (a, b) => a + b, 1000)(1, 2), 3)
  await assert.rejects(withTimeLimit(async () => { throw new Error('own error') }, 1000)(), /own error/)
})

test('gives up on something that never answers', async () => {
  await assert.rejects(withTimeLimit(() => new Promise(() => {}), 20)(), /took longer/)
})
