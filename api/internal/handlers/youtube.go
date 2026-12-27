package handlers

import (
	"fmt"
	"net/url"
	"regexp"
	"strings"
)

var youtubeIDPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{11}$`)

// ExtractYouTubeID parses common YouTube URL formats (watch, youtu.be, embed,
// shorts, live) or a raw 11-character YouTube video ID. Returns "" if invalid.
func ExtractYouTubeID(input string) string {
	trimmed := strings.TrimSpace(input)
	if trimmed == "" {
		return ""
	}

	// Raw 11-character YouTube ID
	if youtubeIDPattern.MatchString(trimmed) {
		return trimmed
	}

	// Allow URLs pasted without a protocol (e.g. "youtu.be/abc12345678")
	candidate := trimmed
	if !strings.HasPrefix(strings.ToLower(candidate), "http://") &&
		!strings.HasPrefix(strings.ToLower(candidate), "https://") {
		candidate = "https://" + candidate
	}

	parsed, err := url.Parse(candidate)
	if err != nil || parsed.Host == "" {
		return ""
	}

	host := strings.ToLower(parsed.Hostname())
	host = strings.TrimPrefix(host, "www.")
	host = strings.TrimPrefix(host, "m.")
	host = strings.TrimPrefix(host, "music.")

	segments := strings.Split(strings.Trim(parsed.Path, "/"), "/")

	var videoID string
	switch host {
	case "youtu.be":
		if len(segments) >= 1 {
			videoID = segments[0]
		}
	case "youtube.com", "youtube-nocookie.com":
		if len(segments) >= 1 && segments[0] == "watch" {
			videoID = parsed.Query().Get("v")
		} else if len(segments) >= 2 && (segments[0] == "embed" || segments[0] == "shorts" || segments[0] == "live") {
			videoID = segments[1]
		}
	default:
		return ""
	}

	if !youtubeIDPattern.MatchString(videoID) {
		return ""
	}
	return videoID
}

// BuildYouTubeEmbedURL validates a YouTube URL or video ID and returns the
// privacy-enhanced embed URL (youtube-nocookie.com).
func BuildYouTubeEmbedURL(input string) (videoID string, embedURL string, ok bool) {
	videoID = ExtractYouTubeID(input)
	if videoID == "" {
		return "", "", false
	}
	return videoID, fmt.Sprintf("https://www.youtube-nocookie.com/embed/%s?rel=0&modestbranding=1", videoID), true
}
