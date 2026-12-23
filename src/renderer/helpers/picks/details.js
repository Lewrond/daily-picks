const SOURCE_HEADING = /^\W*(?:sources?|references?|bibliography|further reading|citations?|works cited)\b/im
const SOURCE_LINK = /https?:\/\/(?:[\w-]+\.)*(?:doi\.org|jstor\.org|arxiv\.org|nature\.com|science\.org|archive\.org|wikipedia\.org|[\w-]+\.edu|[\w-]+\.gov|ac\.uk|nih\.gov)\b/i
const CHAPTER_LINE = /^\W*(?:\d{1,2}:)?\d{1,2}:\d{2}\b/gm
const MINIMUM_CHAPTERS = 3

/**
 * Reads what the chooser needs from a video's own page.
 * @param {import('youtubei.js').YT.VideoInfo} info
 * @returns {Partial<import('./score.js').Video> | null} null when the video cannot be watched
 */
export function extractDetails(info) {
  const { status, reason } = info.playability_status ?? {}

  if (/not a bot/i.test(reason ?? '')) {
    // YouTube says this for every video, so it must not count as this one being unavailable
    throw new Error(`YouTube asked for a bot check: ${reason}`)
  }

  // Age-restricted videos need an account. YouTube marks them even when they would play
  if (status !== 'OK' || info.basic_info.is_family_safe === false) { return null }

  const { short_description: description = '', like_count: likes, view_count: views, duration } = info.basic_info
  const captionTracks = info.captions?.caption_tracks

  const details = {
    description: description.slice(0, 1000),
    likeCount: Number.isFinite(likes) ? likes : null,
    hasSources: SOURCE_HEADING.test(description) || SOURCE_LINK.test(description),
    hasChapters: (description.match(CHAPTER_LINE) ?? []).length >= MINIMUM_CHAPTERS,
    hasHumanCaptions: captionTracks ? captionTracks.some(track => track.kind !== 'asr') : null
  }

  if (Number.isFinite(views)) { details.viewCount = views }
  if (duration > 0) { details.lengthSeconds = duration }

  return details
}
