// YouTube Unlisted video ID parsing and privacy-enhanced embed URL helpers.

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/

/**
 * Extracts a valid 11-character YouTube video ID from common YouTube URL formats:
 * - https://www.youtube.com/watch?v=VIDEO_ID
 * - https://youtu.be/VIDEO_ID
 * - https://www.youtube.com/embed/VIDEO_ID (or youtube-nocookie.com/embed/VIDEO_ID)
 * - https://www.youtube.com/shorts/VIDEO_ID
 * - Raw 11-character video ID
 *
 * Returns null for empty or invalid inputs.
 */
export function extractYouTubeId(input) {
  if (typeof input !== 'string') return null
  const trimmed = input.trim()
  if (!trimmed) return null

  // Direct 11-character YouTube video ID
  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return trimmed
  }

  // Normalize scheme-less URLs (e.g. "youtu.be/abc12345678") so URL() can parse them
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`

  let parsed
  try {
    parsed = new URL(candidate)
  } catch {
    return null
  }

  // Strip common YouTube subdomains so host matching stays clean
  const host = parsed.hostname
    .toLowerCase()
    .replace(/^(www\.|m\.|music\.)/, '')

  const segments = parsed.pathname.split('/').filter(Boolean)
  let videoId = null

  if (host === 'youtu.be') {
    videoId = segments[0] || null
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (segments[0] === 'watch') {
      videoId = parsed.searchParams.get('v')
    } else if (
      (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live') &&
      segments[1]
    ) {
      videoId = segments[1]
    }
  } else {
    return null
  }

  return videoId && YOUTUBE_ID_REGEX.test(videoId) ? videoId : null
}

/**
 * Builds a privacy-enhanced YouTube Unlisted embed URL from any valid YouTube link or ID.
 * Returns null if the input cannot be resolved to a valid YouTube video ID.
 */
export function getYouTubeEmbedUrl(input) {
  const videoId = extractYouTubeId(input)
  if (!videoId) return null
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`
}
