import assert from 'node:assert/strict'
import { test } from 'node:test'

import { dayKey, seededOrder } from '../../src/renderer/helpers/picks/day.js'

test('the day turns at 4 am local time', () => {
  assert.equal(dayKey(new Date(2026, 11, 23, 3, 59)), '2026-12-22')
  assert.equal(dayKey(new Date(2026, 11, 23, 4, 0)), '2026-12-23')
  assert.equal(dayKey(new Date(2027, 0, 1, 2, 0)), '2026-12-31')
})

test('the 4 am turn holds on the days the clocks change', () => {
  for (const [month, day] of [[2, 29], [9, 25]]) {
    assert.equal(Number(dayKey(new Date(2026, month, day, 3, 59)).slice(-2)), day - 1)
    assert.equal(Number(dayKey(new Date(2026, month, day, 4, 0)).slice(-2)), day)
  }
})

test('order is stable within a day and changes between days', () => {
  assert.equal(seededOrder('2026-12-22', 'abc'), seededOrder('2026-12-22', 'abc'))
  assert.notEqual(seededOrder('2026-12-22', 'abc'), seededOrder('2026-12-23', 'abc'))
})
