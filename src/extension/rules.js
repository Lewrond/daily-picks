/* global chrome */
// Chrome applies these to requests made by this extension only. Ordinary YouTube tabs are never touched.
// They do the same job as onBeforeSendHeaders and onHeadersReceived in src/main/index.js.

const YOUTUBE = 'https://www.youtube.com'
const CONSENT_COOKIES = 'SOCS=CAI; CONSENT=YES+'

const set = (header, value) => ({ header, operation: 'set', value })
const remove = (header) => ({ header, operation: 'remove' })

/**
 * @param {string} extensionId
 * @param {string} timeZone
 * @returns {chrome.declarativeNetRequest.Rule[]}
 */
export function buildRules(extensionId, timeZone) {
  // The person's own YouTube cookies are replaced, so nothing they watch here is tied to their account
  const cookies = set('cookie', CONSENT_COOKIES)
  const sameSite = [set('referer', `${YOUTUBE}/`), set('origin', YOUTUBE)]

  const rules = [
    {
      priority: 1,
      filter: '|https://www.youtube.com/',
      types: ['xmlhttprequest'],
      request: [cookies, ...sameSite]
    },
    {
      priority: 2,
      filter: '|https://www.youtube.com/youtubei/',
      types: ['xmlhttprequest'],
      request: [
        set('sec-fetch-site', 'same-origin'),
        set('sec-fetch-mode', 'same-origin'),
        set('x-youtube-bootstrap-logged-in', 'false')
      ]
    },
    ...['|https://www.youtube.com/watch', '|https://www.youtube.com/|'].map(filter => ({
      priority: 2,
      filter,
      types: ['xmlhttprequest'],
      request: [
        set('cookie', `${CONSENT_COOKIES}; PREF=tz=${timeZone.replace('/', '.')}`),
        remove('referer'),
        remove('origin'),
        set('sec-fetch-dest', 'document'),
        set('sec-fetch-mode', 'navigate'),
        set('sec-fetch-site', 'none'),
        set('sec-fetch-user', '?1')
      ]
    })),
    {
      priority: 2,
      filter: '|https://www.youtube.com/api/timedtext',
      types: ['xmlhttprequest'],
      request: [
        set('referer', `${YOUTUBE}/sw.js`),
        set('sec-fetch-site', 'same-origin'),
        set('sec-fetch-mode', 'same-origin')
      ]
    },
    {
      priority: 1,
      filter: '||googlevideo.com/videoplayback',
      types: ['xmlhttprequest', 'media'],
      request: [...sameSite, remove('content-type')]
    },
    ...['||ytimg.com/', '||ggpht.com/', '||googleusercontent.com/'].map(filter => ({
      priority: 1,
      filter,
      types: ['xmlhttprequest', 'image'],
      request: sameSite
    })),
    {
      priority: 1,
      filter: '|https://www.google.com/js/',
      types: ['xmlhttprequest'],
      request: [remove('cookie'), set('sec-fetch-dest', 'script'), set('sec-fetch-site', 'cross-site')]
    },
    {
      // The hidden page that proves a real browser is asking, see guard.js
      priority: 1,
      filter: '|https://www.youtube.com/robots.txt',
      types: ['sub_frame'],
      request: [cookies],
      response: ['x-frame-options', 'content-security-policy', 'cross-origin-opener-policy', 'cross-origin-embedder-policy', 'cross-origin-resource-policy'].map(remove)
    }
  ]

  return rules.map(({ priority, filter, types, request, response }, index) => ({
    id: index + 1,
    priority,
    action: { type: 'modifyHeaders', requestHeaders: request, ...(response ? { responseHeaders: response } : {}) },
    condition: { urlFilter: filter, resourceTypes: types, initiatorDomains: [extensionId] }
  }))
}

export async function installRules() {
  const rules = buildRules(chrome.runtime.id, Intl.DateTimeFormat().resolvedOptions().timeZone)
  const old = await chrome.declarativeNetRequest.getSessionRules()

  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: old.map(({ id }) => id), addRules: rules })
}
