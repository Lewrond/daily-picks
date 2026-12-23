import assert from 'node:assert/strict'
import { test } from 'node:test'

import { SOURCES, findMentions, parseFeed, parseHackerNews } from '../../src/renderer/helpers/picks/sources.js'

test('finds videos however a page mentions them, once each', () => {
  assert.deepEqual(findMentions(`
    <iframe src="https://www.youtube.com/embed/XUyPSw2w_DY?version=3&#038;rel=1"></iframe>
    <a href="https://www.youtube.com/watch?v=XUyPSw2w_DY">again</a>
    <a href="https://www.youtube.com/watch?list=PL1&amp;v=QP3seVRAe1g">x</a>
    <img src="https://i.ytimg.com/vi/zmUKu1FJI1w/maxresdefault.jpg">
    https://youtu.be/pSo5y6sMYvs?t=3 and https://www.youtube-nocookie.com/embed/9b3CHTZLeCw
    &lt;a href="https://www.youtube.com/watch?v=dJ1ZMFTgd50"&gt;
  `).map(({ video }) => video), ['XUyPSw2w_DY', 'QP3seVRAe1g', 'zmUKu1FJI1w', 'pSo5y6sMYvs', '9b3CHTZLeCw', 'dJ1ZMFTgd50'])
})

test('finds channels, but not playlists, the home page or other sites', () => {
  assert.deepEqual(findMentions(`
    <a href="https://www.youtube.com/user/minutephysics">a</a> <a href="https://www.youtube.com/@Some.Maker/videos">b</a>
    <a href="https://www.youtube.com/channel/UC0123456789012345678901">c</a>
    <a href="https://www.youtube.com/embed/videoseries?list=PL2">d</a> <a href="https://www.youtube.com/playlist?list=PL2">e</a>
    <a href="https://www.youtube.com/">f</a> <a href="https://notyoutube.com/@fake">g</a>
  `), [
    { channel: 'https://www.youtube.com/user/minutephysics' },
    { channel: 'https://www.youtube.com/@Some.Maker' },
    { channel: 'https://www.youtube.com/channel/UC0123456789012345678901' }
  ])
})

test('reads both kinds of feed, keeping the address of each article', () => {
  const rss = '<rss><item><title>A</title><link>https://site.example/a</link><content:encoded><![CDATA[https://youtu.be/pSo5y6sMYvs]]></content:encoded></item><item><link>https://site.example/b</link></item></rss>'
  const atom = '<feed><link href="https://site.example/"/><entry><link rel="alternate" type="text/html" href="https://site.example/c?x=1&amp;y=2"/><content>https://youtu.be/9b3CHTZLeCw</content></entry></feed>'
  assert.deepEqual(parseFeed(rss), [
    { url: 'https://site.example/a', mentions: [{ video: 'pSo5y6sMYvs' }] }, { url: 'https://site.example/b', mentions: [] }
  ])
  assert.deepEqual(parseFeed(atom), [{ url: 'https://site.example/c?x=1&y=2', mentions: [{ video: '9b3CHTZLeCw' }] }])
})

test('an article address that is not a web address is dropped', () => {
  assert.equal(parseFeed(`<item><link>${'javascript:alert(1)'}</link>https://youtu.be/9b3CHTZLeCw</item>`)[0].url, null)
})

test('Hacker News links back to its own discussion', () => {
  assert.deepEqual(parseHackerNews(JSON.stringify({ hits: [{ url: 'https://www.youtube.com/watch?v=QP3seVRAe1g', objectID: '42' }, { url: null, objectID: '43' }] })), [
    { url: 'https://news.ycombinator.com/item?id=42', mentions: [{ video: 'QP3seVRAe1g' }] }, { url: 'https://news.ycombinator.com/item?id=43', mentions: [] }
  ])
})

test('Aeon names the maker on the page of each video, next to a link to its own channel', async () => {
  const pages = {
    'https://aeon.co/feed.rss': '<item><link>https://aeon.co/essays/x</link></item><item><link>https://aeon.co/videos/y</link></item>',
    'https://aeon.co/videos/y': '<a href="https://www.youtube.com/user/minutephysics">m</a><a href="https://www.youtube.com/@AeonVideo">us</a>'
  }
  const read = []
  const aeon = SOURCES.find(({ name }) => name === 'Aeon')
  const articles = await aeon.read(async (url) => { read.push(url); return pages[url] })
  assert.deepEqual(articles, [{ url: 'https://aeon.co/videos/y', mentions: [{ channel: 'https://www.youtube.com/user/minutephysics' }] }])
  assert.deepEqual(read, Object.keys(pages))
})
