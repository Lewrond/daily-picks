/* global chrome */
// A page that tries each step of playing a video and says which ones work, so a problem can be reported exactly.
import { generatePoToken, getLastFrameUsed } from './guard'
import { installRules } from './rules'

const DEFAULT_VIDEO = 'jNQXAC9IVRw'
const PLAY_TIME = 20000

window.picksExtension = { generatePoToken }

const list = document.getElementById('steps')
const button = document.getElementById('start')
const copy = document.getElementById('copy')
const video = document.getElementById('video')
let report = []

function show(name, passed, detail) {
  const line = `${passed ? 'Works' : 'Failed'}: ${name}${detail ? ` (${detail})` : ''}`
  report.push(line)
  const item = document.createElement('li')
  item.className = passed ? 'works' : 'failed'
  item.textContent = line
  list.append(item)
}

/**
 * @template T
 * @param {string} name
 * @param {() => Promise<{ value: T, detail?: string }>} run
 * @returns {Promise<T>}
 */
async function step(name, run) {
  try {
    const { value, detail } = await run()
    show(name, true, detail)
    return value
  } catch (error) {
    show(name, false, String(error?.message ?? error).slice(0, 400))
    throw error
  }
}

function play(url) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Nothing played within 20 seconds')), PLAY_TIME)
    video.addEventListener('timeupdate', () => {
      if (video.currentTime > 1) { clearTimeout(timer); resolve() }
    })
    video.addEventListener('error', () => { clearTimeout(timer); reject(new Error(video.error?.message || 'The video could not be loaded')) }, { once: true })
    video.src = url
    video.play().catch(reject)
  })
}

async function check() {
  const { version, name } = chrome.runtime.getManifest()
  report = [`${name} ${version}, ${navigator.userAgent}`]
  list.replaceChildren()
  button.disabled = true
  const id = document.getElementById('id').value.match(/[\w-]{11}/)?.[0] ?? DEFAULT_VIDEO

  try {
    await step('Rules for talking to YouTube', async () => {
      await installRules()
      return { detail: `${(await chrome.declarativeNetRequest.getSessionRules()).length} set` }
    })
    const api = await import('../renderer/helpers/api/local')
    await step('Search', async () => {
      const { results } = await api.getLocalSearchResults('pottery', {}, false)
      if (results.length === 0) { throw new Error('No results came back') }
      return { detail: `${results.length} results` }
    })
    const found = await step('Finding a channel by name', async () => {
      const channelId = await api.findLocalChannelId({ name: 'Clickspring', url: null })
      if (!channelId) { throw new Error('Not found') }
      return { value: channelId, detail: channelId }
    })
    await step('Reading a channel', async () => {
      const channel = await api.getLocalChannelVideos(found)
      return { detail: `${channel?.videos.length ?? 0} videos, ${channel?.subscribers ?? 'unknown'} subscribers` }
    })
    await step('Reading music recommendations', async () => {
      const { columnAddress, parseArticle, parseColumn } = await import('../renderer/helpers/music/recommendations')
      const readPage = async (url) => (await fetch(url, { credentials: 'omit' })).text()
      const articles = parseColumn(await readPage(columnAddress('best-jazz')), 'best-jazz')
      if (articles.length === 0) { throw new Error('The list of articles looks different from what was expected') }
      const { writer, recommendations } = parseArticle(await readPage(articles[0]))
      if (recommendations.length === 0) { throw new Error(`No artists found in ${articles[0]}`) }
      return { detail: `${articles.length} articles, ${recommendations.length} artists in the latest, by ${writer ?? 'unknown'}` }
    }).catch(() => {})
    const { SOURCES } = await import('../renderer/helpers/picks/sources')
    const { fetchPage } = await import('../renderer/helpers/fetch-page')
    for (const { name, read } of SOURCES) {
      await step(`Reading ${name}`, async () => {
        const articles = await read(fetchPage)
        const count = articles.flatMap(({ mentions }) => mentions).length
        if (count === 0) { throw new Error(`No videos in ${articles.length} articles`) }
        return { detail: `${articles.length} articles, ${count} videos or channels` }
      }).catch(() => {})
    }
    const info = await step('Opening a video', async () => {
      const result = await api.getLocalVideoInfo(id)
      const { status, reason } = result.info.playability_status
      if (status !== 'OK') { throw new Error(`YouTube said ${status}: ${reason ?? 'no reason'}`) }
      return {
        value: result.info,
        detail: `proof made in the ${getLastFrameUsed()} frame, adaptive stream: ${result.info.streaming_data?.server_abr_streaming_url ? 'yes' : 'no'}`
      }
    })
    await step('Playing it', async () => {
      const url = info.streaming_data?.formats?.[0]?.freeTubeUrl
      if (!url) { throw new Error('No simple format for this video. Try playing one in the app instead') }
      await play(url)
      return {}
    })
  } catch (error) {
    console.error(error)
  }
  button.disabled = false
  copy.hidden = false
}

button.addEventListener('click', check)
copy.addEventListener('click', async () => {
  await navigator.clipboard.writeText(report.join('\n'))
  copy.textContent = 'Copied'
})
