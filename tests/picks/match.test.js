import assert from 'node:assert/strict'
import { test } from 'node:test'

import { matchChannel, topicsOf } from '../../src/renderer/helpers/picks/match.js'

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

const about = (name, ...titles) => topicsOf({ name, videos: titles.map(title => ({ title })) })

test('works out what an unknown channel is about, from most to least', () => {
  assert.deepEqual(about('Old Mill', 'Forging a hinge as a blacksmith', 'Blacksmith tongs', 'Welding a gate', 'A Roman nail', 'Thanks'), ['metalwork', 'ancient-world'])
})

test('gives no topics when a channel is about something else, or nothing clear', () => {
  assert.deepEqual(about('A', 'Minecraft gameplay', 'Minecraft castle', 'Fortnite win', 'Roblox', 'Roblox again'), [])
  assert.deepEqual(about('A', 'Hello', 'Part two', 'Again', 'More', 'Thanks'), [])
})

test('words that only begin like a keyword do not count', () => {
  assert.deepEqual(about('A', 'Starting over', 'Season two', 'Anti everything', 'Searching for it', 'Booking a room', 'Warm and lightly toasted', 'Getting started'), [])
})

test('a phrase that a channel puts under every video does not decide what it is about', () => {
  const videos = ['Pottery on a kick wheel', 'Mending pottery with gold', 'Glazing a stoneware bowl', 'Firing a kiln', 'Pottery for a small kitchen']
    .map(title => ({ title, description: 'Sources and further reading below.' }))
  assert.deepEqual(topicsOf({ name: 'The Slow Kiln', videos }), ['ceramics'])
})
