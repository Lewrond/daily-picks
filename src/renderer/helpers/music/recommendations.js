/**
 * @typedef {{ artist: string, album: string }} Recommendation
 */

const COLUMNS_ADDRESS = 'https://daily.bandcamp.com'
const VARIOUS = /^(?:various|v\/?a\b)/i
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', eacute: 'é' }

/**
 * @param {string} html
 */
function toText(html) {
  return html
    .replaceAll(/<br\s*\/?>/gi, ' ')
    .replaceAll(/<[^>]*>/g, '')
    .replaceAll(/&#(x?)([\da-f]+);/gi, (_, isHex, code) => String.fromCodePoint(Number.parseInt(code, isHex ? 16 : 10)))
    .replaceAll(/&(\w+);/g, (whole, name) => ENTITIES[name] ?? whole)
    .replaceAll(/\s+/g, ' ')
    .trim()
}

/** @param {string} column */
export const columnAddress = (column) => `${COLUMNS_ADDRESS}/${column}`

/**
 * The articles linked from a column's own page, newest first.
 * @param {string} html
 * @param {string} column
 * @returns {string[]}
 */
export function parseColumn(html, column) {
  const links = [...html.matchAll(/href=["']([^"'#?]+)/g)]
    .map(([, link]) => new URL(link, COLUMNS_ADDRESS))
    .filter(({ origin, pathname }) => origin === COLUMNS_ADDRESS && pathname.startsWith(`/${column}/`) && pathname.length > column.length + 2)
    .map(({ href }) => href)
  return [...new Set(links)]
}

/** @param {string} page */
export const genreAddress = (page) => `${COLUMNS_ADDRESS}/genres/${page}`

const REVIEWS = '/album-of-the-day/'

/**
 * The reviews of single albums on a genre's page, newest first. Their links read: Artist, "Album".
 * @param {string} html
 * @returns {(Recommendation & { url: string })[]}
 */
export function parseReviews(html) {
  const reviews = new Map()
  for (const [, link, inner] of html.matchAll(/<a\b[^>]*\bhref=["']([^"'#?]+)[^>]*>([\s\S]*?)<\/a>/gi)) {
    const { origin, pathname, href } = new URL(link, COLUMNS_ADDRESS)
    const [, artist, album] = toText(inner).match(/^(.+?),\s*["“](.+)["”]$/) ?? []
    if (origin === COLUMNS_ADDRESS && pathname.startsWith(REVIEWS) && artist && !VARIOUS.test(artist)) {
      reviews.set(href, { artist, album, url: href })
    }
  }
  return [...reviews.values()]
}

/**
 * Each record has a heading with the artist's name, then a link to the album.
 * @param {string} html
 * @returns {{ writer: string | null, recommendations: Recommendation[] }}
 */
export function parseArticle(html) {
  const recommendations = []

  for (const [, , heading] of html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) {
    const link = heading.match(/<a\b[^>]*>[\s\S]*?<\/a>/i)?.[0] ?? heading.match(/<(em|i)\b[^>]*>[\s\S]*?<\/\1>/i)?.[0]
    if (!link || !/<(?:em|i)\b|\/(?:album|track)\//i.test(link)) { continue }

    const artist = toText(heading.replace(link, '')).replace(/[\s,:–—-]+$/, '')
    const album = toText(link).replaceAll(/^[“"]|[”"]$/g, '')
    if (artist && album && !VARIOUS.test(artist)) { recommendations.push({ artist, album }) }
  }

  const writer = html.match(/>\s*By\s+(?:<[^>]+>\s*)*([^<\n]{3,60}?)\s*[<·]/i)?.[1]
  return { writer: writer ? toText(writer) : null, recommendations }
}

/**
 * Reads the artist from titles such as `Willi Carlisle - "Boy Howdy"` or `Nick Shoulders, "Rise When the Rooster Crows"`.
 * @param {string} title
 * @returns {string | null} null when it does not look like one artist's performance
 */
export function artistFromTitle(title) {
  const match = title.match(/^(.{2,60}?)\s*(?:\s[-–—|:]\s|,?\s+["“]|:\s)/u)
  const artist = match?.[1].trim() ?? null
  return artist && !/interview|playlist|episode|best of|full (?:show|festival)|trailer|\blive on\b|various/i.test(title.replace(/live on kexp/i, '')) ? artist : null
}
