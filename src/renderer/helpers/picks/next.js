/**
 * The pick to offer when a video ends: the next one down the list, then any that were skipped earlier.
 * @template {{ video: { videoId: string } }} T
 * @param {T[]} picks
 * @param {string} videoId the video that just ended
 * @param {(videoId: string) => boolean} isWatched
 * @returns {T | null} null when that was the last one, or when the video is not one of today's picks
 */
export function nextPick(picks, videoId, isWatched) {
  const index = picks.findIndex(({ video }) => video.videoId === videoId)
  if (index === -1) { return null }

  return [...picks.slice(index + 1), ...picks.slice(0, index)].find(({ video }) => !isWatched(video.videoId)) ?? null
}
