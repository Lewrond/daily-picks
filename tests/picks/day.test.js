import assert from 'node:assert/strict'
import { test } from 'node:test'

import { dayKey, monthWeeks, seededOrder } from '../../src/renderer/helpers/picks/day.js'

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

test('a month is laid out in weeks from the chosen first weekday', () => {
  const december = monthWeeks(2026, 11, 1)
  assert.deepEqual(december[0], [null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'])
  assert.equal(december.flat().filter(Boolean).length, 31)
  assert.equal(monthWeeks(2026, 11, 0)[0][2], '2026-12-01')
  assert.equal(monthWeeks(2028, 1, 1).flat().filter(Boolean).at(-1), '2028-02-29')
  assert.ok(december.every(week => week.length === 7))
})
