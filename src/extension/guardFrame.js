// Runs inside the hidden frame, see guard.js
import makeProof from '../botGuardScript'

const isOurs = window !== window.parent && location.ancestorOrigins[0]?.startsWith('chrome-extension://')

if (isOurs) {
  const parentOrigin = location.ancestorOrigins[0]
  const send = (message) => window.parent.postMessage(message, parentOrigin)
  const waiting = new Map()

  /** The frame's own requests would be refused, so the app sends them for it. */
  const request = (url, init) => new Promise((resolve, reject) => {
    const id = crypto.randomUUID()
    waiting.set(id, { resolve, reject })
    send({ kind: 'request', id, url: String(url), init })
  })

  window.addEventListener('message', async ({ source, origin, data }) => {
    if (source !== window.parent || origin !== parentOrigin) { return }

    if (data.kind === 'response') {
      const { resolve, reject } = waiting.get(data.id)
      waiting.delete(data.id)

      if (data.error) {
        reject(new Error(data.error))
      } else {
        resolve({
          url: data.url,
          status: data.status,
          ok: data.status >= 200 && data.status < 300,
          text: async () => data.text,
          json: async () => JSON.parse(data.text)
        })
      }
    } else if (data.kind === 'job') {
      try {
        const proof = await makeProof(
          data.videoId, JSON.parse(data.context), JSON.parse(data.initialAttestationData), JSON.parse(data.ytConfig), request
        )
        send({ kind: 'proof', proof })
      } catch (error) {
        send({ kind: 'failed', message: String(error?.message ?? error) })
      }
    }
  })

  send({ kind: 'ready' })
}
