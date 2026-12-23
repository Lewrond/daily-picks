/**
 * @typedef {{ video: string } | { channel: string }} Mention a video's id, or a channel's address
 * @typedef {{ url: string | null, mentions: Mention[] }} Article
 * @typedef {{ name: string, read: (fetchPage: (url: string) => Promise<string>) => Promise<Article[]> }} Source
 */

const VIDEO = String.raw`(?:youtube(?:-nocookie)?\.com/(?:watch\?(?:[^"'\s<>#]*&)?v=|embed/)|youtu\.be/|ytimg\.com/vi/)(?!videoseries)([\w-]{11})(?![\w-])`
const CHANNEL = String.raw`youtube\.com/(channel/UC[\w-]{22}|@[\w.-]+|user/[\w-]+|c/[\w.%-]+)`
const MENTION = new RegExp(String.raw`(?<![\w-])(?:${VIDEO}|${CHANNEL})`, 'g')

const AEON_FEED = 'https://aeon.co/feed.rss'
const AEON_VIDEOS = 'https://aeon.co/videos/'
const AEON_OWN = /@aeonvideo$/i
const HACKER_NEWS = 'https://hn.algolia.com/api/v1/search_by_date?tags=story&query=youtube.com&restrictSearchableAttributes=url&numericFilters=points%3E100&hitsPerPage=30'

/** Feeds write the & in an address in several ways, sometimes twice over. */
const plain = (text) => text.replaceAll(/&(?:amp|#0*38|#x0*26);/gi, '&').replaceAll(/&(?:amp|#0*38|#x0*26);/gi, '&')

/**
 * @param {string} text
 * @returns {Mention[]} in the order they appear, once each
 */
export function findMentions(text) {
  const found = new Map()
  for (const [, video, channel] of plain(text).matchAll(MENTION)) {
    found.set(video ?? channel, video ? { video } : { channel: `https://www.youtube.com/${channel}` })
  }
  return [...found.values()]
}

/**
 * Reads an RSS or Atom feed.
 * @param {string} xml
 * @returns {Article[]}
 */
export function parseFeed(xml) {
  return [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/g)].map(([, , entry]) => {
    const link = entry.match(/<link>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)/)?.[1] ??
      entry.match(/<link\b(?![^>]*\brel=["'](?!alternate))[^>]*\bhref=["']([^"']+)/)?.[1]
    // It becomes a link on the page, so nothing but a web address will do
    return { url: /^https?:\/\//.test(link ?? '') ? plain(link) : null, mentions: findMentions(entry) }
  })
}

/**
 * @param {string} json
 * @returns {Article[]}
 */
export function parseHackerNews(json) {
  return JSON.parse(json).hits.map(({ url, objectID }) => ({
    url: `https://news.ycombinator.com/item?id=${encodeURIComponent(objectID)}`, mentions: findMentions(url ?? '')
  }))
}

const feed = (name, address) => ({ name, read: async (fetchPage) => parseFeed(await fetchPage(address)) })

/**
 * Places where people choose and share good videos.
 * @type {Source[]}
 */
export const SOURCES = [
  feed('Open Culture', 'https://www.openculture.com/feed'),
  feed('Kottke', 'https://feeds.kottke.org/main'),
  feed('Hackaday', 'https://hackaday.com/blog/feed/'),
  feed('Laughing Squid', 'https://laughingsquid.com/feed/'),
  {
    name: 'Aeon',
    // The feed only says which articles are videos. Who made one is on its page
    read: async (fetchPage) => {
      const articles = []
      for (const { url } of parseFeed(await fetchPage(AEON_FEED))) {
        if (!url?.startsWith(AEON_VIDEOS)) { continue }
        const mentions = findMentions(await fetchPage(url)).filter(({ channel }) => !AEON_OWN.test(channel ?? ''))
        articles.push({ url, mentions })
      }
      return articles
    }
  },
  { name: 'Hacker News', read: async (fetchPage) => parseHackerNews(await fetchPage(HACKER_NEWS)) }
]
