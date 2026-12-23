const PAGE_TIME = 15_000

/**
 * Reads a page of another site, without the person's cookies.
 * @param {string} url
 * @returns {Promise<string>}
 */
export async function fetchPage(url) {
  const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(PAGE_TIME) })
  if (!response.ok) { throw new Error(`${url} answered ${response.status}`) }
  return await response.text()
}
