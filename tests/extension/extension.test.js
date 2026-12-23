import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { buildRules } from '../../src/extension/rules.js'

const manifest = JSON.parse(readFileSync(new URL('../../static/extension/manifest.json', import.meta.url), 'utf8'))
const rules = buildRules('abcdef', 'Europe/London')

test('the rules only ever apply to this extension, never to ordinary YouTube tabs', () => {
  assert.equal(new Set(rules.map(({ id }) => id)).size, rules.length)
  for (const { condition } of rules) {
    assert.deepEqual(condition.initiatorDomains, ['abcdef'])
    assert.ok(!condition.resourceTypes.includes('main_frame'))
  }
})

test('nothing carries the person\'s own YouTube cookies', () => {
  const youtube = rules.filter(({ condition }) => condition.urlFilter.startsWith('|https://www.youtube.com/') && condition.urlFilter !== '|https://www.youtube.com/youtubei/' && !condition.urlFilter.includes('timedtext'))
  for (const { action, condition } of youtube) {
    const cookie = action.requestHeaders.find(({ header }) => header === 'cookie')
    assert.equal(cookie?.operation, 'set', condition.urlFilter)
    assert.match(cookie.value, /^SOCS=CAI; CONSENT=YES\+/)
  }
})

test('the extension asks only for YouTube and does not load code from elsewhere', () => {
  assert.deepEqual(manifest.permissions, ['declarativeNetRequestWithHostAccess', 'unlimitedStorage'])
  assert.ok(manifest.host_permissions.every(host => /youtube|googlevideo|ytimg|ggpht|googleusercontent|google\.com\/js|daily\.bandcamp\.com|openculture|kottke|hackaday|laughingsquid|aeon\.co|hn\.algolia/.test(host)))
  assert.equal(manifest.content_security_policy.extension_pages, 'script-src \'self\'; object-src \'self\'')
})
