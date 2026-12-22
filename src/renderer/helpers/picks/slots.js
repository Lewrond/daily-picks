/**
 * Shares a day's slots between interests in proportion to their weight. Each interest earns credit every day,
 * so one that misses out today goes first tomorrow.
 * @param {object} options
 * @param {number} options.limit
 * @param {{ topic: string, weight: number }[]} options.interests
 * @param {number} options.wildcardShare
 * @param {Record<string, number>} options.credits left over from the previous day
 * @returns {{ topics: string[], wildcards: number, credits: Record<string, number> }}
 */
export function allocateSlots({ limit, interests, wildcardShare, credits }) {
  const minimumWildcards = wildcardShare > 0 && limit >= 3 ? 1 : 0
  const wildcards = limit >= 3 ? Math.max(minimumWildcards, Math.round(limit * wildcardShare)) : 0
  const slots = limit - wildcards
  const totalWeight = interests.reduce((total, { weight }) => total + weight, 0)

  /** @type {Record<string, number>} */
  const remaining = {}
  for (const { topic, weight } of interests) {
    remaining[topic] = (credits[topic] ?? 0) + slots * weight / totalWeight
  }

  const topics = []
  while (interests.length > 0 && topics.length < slots) {
    const next = interests.reduce((best, { topic }) => remaining[topic] > remaining[best] ? topic : best, interests[0].topic)
    remaining[next]--
    topics.push(next)
  }

  return { topics, wildcards, credits: remaining }
}
