/* global chrome */
// YouTube only streams to pages that can prove they run in a real browser. The proof is made by YouTube's own script,
// which must never run in the same place as this app's data, so it runs in a hidden frame that is thrown away afterwards.
// The desktop app does the same in src/main/poTokenGenerator.js.

const READY_TIME = 5000
const PROOF_TIME = 25000

const ALLOWED_REQUESTS = [
  'https://www.youtube.com/youtubei/v1/att/get',
  'https://www.youtube.com/api/jnn/',
  'https://www.google.com/js/'
]

/** Tried in order: a page that belongs to YouTube, then an empty page of our own. */
const FRAMES = [
  { name: 'youtube', src: () => 'https://www.youtube.com/robots.txt?daily-picks' },
  { name: 'sandbox', src: () => chrome.runtime.getURL('guard.html') }
]

/** @type {string | null} */
let lastFrameUsed = null

export const getLastFrameUsed = () => lastFrameUsed

/**
 * @param {string} src
 * @param {object} job
 * @returns {Promise<string>}
 */
function runInFrame(src, job) {
  const frame = document.createElement('iframe')
  frame.src = src
  frame.tabIndex = -1
  frame.setAttribute('aria-hidden', 'true')
  Object.assign(frame.style, {
    position: 'fixed', insetBlockStart: '0', insetInlineStart: '0', width: '1920px', height: '1080px', border: '0', opacity: '0', pointerEvents: 'none', zIndex: '-1'
  })

  return new Promise((resolve, reject) => {
    let timer = setTimeout(() => finish(reject, new Error('The hidden frame did not start')), READY_TIME)

    function finish(settle, value) {
      clearTimeout(timer)
      window.removeEventListener('message', onMessage)
      frame.remove()
      settle(value)
    }

    const send = (message) => frame.contentWindow?.postMessage(message, '*')

    async function answerRequest({ id, url, init }) {
      try {
        if (!ALLOWED_REQUESTS.some(prefix => url.startsWith(prefix))) { throw new Error(`Not allowed: ${url}`) }

        const response = await fetch(url, init)
        send({ kind: 'response', id, url: response.url, status: response.status, text: await response.text() })
      } catch (error) {
        send({ kind: 'response', id, error: error.message })
      }
    }

    function onMessage({ source, data }) {
      if (source !== frame.contentWindow) { return }

      if (data?.kind === 'ready') {
        clearTimeout(timer)
        timer = setTimeout(() => finish(reject, new Error('The proof took too long')), PROOF_TIME)
        send({ kind: 'job', ...job })
      } else if (data?.kind === 'request') {
        answerRequest(data)
      } else if (data?.kind === 'proof') {
        finish(resolve, data.proof)
      } else if (data?.kind === 'failed') {
        finish(reject, new Error(data.message))
      }
    }

    window.addEventListener('message', onMessage)
    document.body.append(frame)
  })
}

/**
 * Takes the same values as `window.ftElectron.generatePoToken`.
 * @param {string} videoId
 * @param {string} context
 * @param {string} initialAttestationData
 * @param {string} ytConfig
 * @returns {Promise<string>}
 */
export async function generatePoToken(videoId, context, initialAttestationData, ytConfig) {
  const job = { videoId, context, initialAttestationData, ytConfig }
  const problems = []

  for (const { name, src } of FRAMES) {
    try {
      const proof = await runInFrame(src(), job)
      lastFrameUsed = name
      return proof
    } catch (error) {
      problems.push(`${name}: ${error.message}`)
    }
  }
  throw new Error(`Could not prove this is a real browser (${problems.join('; ')})`)
}
