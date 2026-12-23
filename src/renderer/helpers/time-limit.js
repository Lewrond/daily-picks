/** Checking a video includes proving that this is a real browser, which can take 25 seconds by itself. */
export const REQUEST_TIME = 40_000

/**
 * Makes sure that something that never answers cannot hold up everything after it.
 * @template {any[]} A
 * @template T
 * @param {(...args: A) => Promise<T>} send
 * @param {number} [ms]
 * @returns {(...args: A) => Promise<T>}
 */
export function withTimeLimit(send, ms = REQUEST_TIME) {
  return async (...args) => {
    let timer
    const limit = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`It took longer than ${ms / 1000} seconds`)), ms)
    })
    try {
      return await Promise.race([send(...args), limit])
    } finally {
      clearTimeout(timer)
    }
  }
}
