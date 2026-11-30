# HörLabor Repository Rules

## HTML5 Audio/Video Segment-Seeking Guardrails
- When implementing or modifying single-segment playback (`播此句`) on `<audio>` or `<video>` elements:
  - Pause active playback before mutating `currentTime` when jumping to a different segment.
  - Never unlock a seeking guard via a short fixed timeout (e.g. `350ms`) on mobile or non-206 static hosts; wait for `seeked` (and/or verify `currentTime` is actually within the target segment window) before evaluating end-of-segment auto-pause (`currentTime >= segment.endTime`).
  - Handle `200 OK` static audio/video hosts without `206 Partial Content` gracefully when seeking across segments.

## Media & Git Push Size Limits
- Do not stage or commit raw media files larger than 3 MB into Git; store local raw corpus media in `D:\GermanCorpus\` or external CDN/R2.
- Keep each `git push` under ~3–5 MB (split commits if needed) and verify `git ls-remote origin refs/heads/main` matches local `HEAD` after pushing.
