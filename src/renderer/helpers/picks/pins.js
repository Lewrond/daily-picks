/**
 * @typedef {{ videoId: string, title: string, author: string, authorId: string, lengthSeconds: number, published: number | null }} PinnedVideo
 */

/**
 * Pins a video in first place, or removes it when it was pinned already.
 * @param {PinnedVideo[]} pins
 * @param {PinnedVideo} video
 * @returns {PinnedVideo[]}
 */
export function togglePinned(pins, video) {
  const others = pins.filter(({ videoId }) => videoId !== video.videoId)
  if (others.length !== pins.length) { return others }

  const { videoId, title, author, authorId, lengthSeconds, published } = video
  return [{ videoId, title, author, authorId, lengthSeconds, published }, ...others]
}

/**
 * @param {{ lengthSeconds: number }} video
 * @param {{ watchProgress?: number }} [historyEntry]
 * @returns {number} from 0 to 1
 */
export function watchedShare({ lengthSeconds }, historyEntry) {
  if (!(lengthSeconds > 0)) { return 0 }
  return Math.min(1, Math.max(0, (historyEntry?.watchProgress ?? 0) / lengthSeconds))
}
