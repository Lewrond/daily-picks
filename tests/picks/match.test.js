import assert from 'node:assert/strict'
import { test } from 'node:test'

import { matchChannel } from '../../src/renderer/helpers/picks/match.js'

const videos = (...titles) => titles.map(title => ({ title, description: '' }))
const gaming = videos('Minecraft but it gets harder', 'My best Fortnite win', 'Elden Ring gameplay part 4', 'Speedrun world record', 'New Nintendo game', 'I tried Roblox')
const pottery = videos('Throwing a tall pottery vase', 'Glazing porcelain cups', 'Building a wood kiln', 'Clay for beginners', 'A visit to a potter')

test('a channel about one of the interests matches', () => {
  assert.equal(matchChannel({ name: 'Slow Clay', videos: pottery }, ['ceramics']).result, 'match')
})

test('a channel about something else does not, and says what it seems to be about', () => {
  assert.deepEqual(matchChannel({ name: 'PixelDan', videos: gaming }, ['ceramics', 'history']), { result: 'mismatch', about: 'gaming' })
  assert.deepEqual(matchChannel({ name: 'Slow Clay', videos: pottery }, ['physics']), { result: 'mismatch', about: 'ceramics' })
})

test('a closely related topic counts as a match', () => {
  assert.equal(matchChannel({ name: 'Slow Clay', videos: pottery }, ['glass']).result, 'match')
})

test('channels on our own list use the topics already known', () => {
  assert.equal(matchChannel({ name: 'X', topics: ['clocks'], videos: [] }, ['clocks']).result, 'match')
  assert.deepEqual(matchChannel({ name: 'X', topics: ['clocks'], videos: [] }, ['poetry']), { result: 'mismatch', about: 'clocks' })
})

test('when there is too little to go on it says so instead of guessing', () => {
  assert.equal(matchChannel({ name: 'Someone', videos: [] }, ['history']).result, 'unclear')
  assert.equal(matchChannel({ name: 'Someone', videos: videos('Hello', 'Again', 'Part 3', 'Thoughts', 'One more', 'Finally') }, ['history']).result, 'unclear')
})

test('one stray word is not enough to call a gaming channel a history channel', () => {
  const mixed = [...gaming, ...videos('God of War gameplay')]
  assert.equal(matchChannel({ name: 'PixelDan', videos: mixed }, ['history']).result, 'mismatch')
})
