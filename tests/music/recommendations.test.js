import assert from 'node:assert/strict'
import { test } from 'node:test'

import { artistFromTitle, parseArticle, parseColumn, parseReviews } from '../../src/renderer/helpers/music/recommendations.js'

test('finds each month\'s article on a column page, newest first and once each', () => {
  const html = `<a href="https://daily.bandcamp.com/best-jazz">BEST JAZZ</a>
    <a href="/best-jazz/the-best-jazz-on-bandcamp-november-2026"><img></a><a href="/best-jazz/the-best-jazz-on-bandcamp-november-2026">The Best Jazz</a>
    <a href='https://daily.bandcamp.com/best-jazz/the-best-jazz-on-bandcamp-october-2026?from=x'>October</a>
    <a href="/album-of-the-day/something">Other</a><a href="https://evil.example/best-jazz/fake">Fake</a>`
  assert.deepEqual(parseColumn(html, 'best-jazz'), [
    'https://daily.bandcamp.com/best-jazz/the-best-jazz-on-bandcamp-november-2026',
    'https://daily.bandcamp.com/best-jazz/the-best-jazz-on-bandcamp-october-2026'
  ])
})

test('reads artist, album and writer from an article', () => {
  const html = `<h1>The Best Jazz on Bandcamp, November 2026</h1><div class="credit">By <a href="/contributors/x">Jo Writer</a> · November 24, 2026</div>
    <h3>Ada Quill <br><a href="https://adaquill.bandcamp.com/album/slow-tide"><em>Slow Tide</em></a></h3><p>Text about <em>it</em>.</p>
    <h3 class="x">M&eacute;l &amp; the Reeds <em><a href="https://label.example/album/x">Night&#8217;s End</a></em></h3>
    <h3>Various Artists <a href="https://l.bandcamp.com/album/c"><em>Compilation</em></a></h3>
    <h3>Read more in <a href="/jazz">Jazz</a></h3><h3>Top Stories</h3>`
  assert.deepEqual(parseArticle(html), {
    writer: 'Jo Writer',
    recommendations: [{ artist: 'Ada Quill', album: 'Slow Tide' }, { artist: 'Mél & the Reeds', album: 'Night’s End' }]
  })
})

test('a page that looks completely different gives nothing rather than nonsense', () => {
  assert.deepEqual(parseArticle('<div>hello</div>').recommendations, [])
  assert.deepEqual(parseColumn('<div>hello</div>', 'best-jazz'), [])
})

test('reads the artist from the usual ways of naming a session', () => {
  assert.equal(artistFromTitle('Ada Quill - "Boy Howdy" // Field Recording'), 'Ada Quill')
  assert.equal(artistFromTitle('Ada Quill, "Rise When the Rooster Crows"'), 'Ada Quill')
  assert.equal(artistFromTitle('Ada Quill | A Take Away Show'), 'Ada Quill')
  assert.equal(artistFromTitle('Our ten favourite sessions'), null)
  assert.equal(artistFromTitle('Ada Quill - Interview about the new album'), null)
})

test('reads artist and album from the list of reviews, once each', () => {
  const html = `<a href="/album-of-the-day/a-review"><img alt=""></a>
    <a class="title" href="/album-of-the-day/a-review"> Damon Locks &amp; D-Composed, &ldquo;Dawning&rdquo; </a>
    <a href="https://daily.bandcamp.com/album-of-the-day/b-review">Anna Webber, "it's easier, they said"</a>
    <a href="/album-of-the-day/c-review">Various Artists, “Compilation”</a>
    <a href="/lists/bill-evans-album-guide">The Legacy of Bill Evans, “Pianist”</a>
    <a href="/album-of-the-day">ALBUM OF THE DAY</a>`
  assert.deepEqual(parseReviews(html), [
    { artist: 'Damon Locks & D-Composed', album: 'Dawning', url: 'https://daily.bandcamp.com/album-of-the-day/a-review' },
    { artist: 'Anna Webber', album: 'it\'s easier, they said', url: 'https://daily.bandcamp.com/album-of-the-day/b-review' }
  ])
})
