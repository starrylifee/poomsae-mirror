function playbackEnds(clip, count) {
  const ends = clip.marks.slice(0, count)
  // Treat the first and last frames as anchors outside the step list.
  let left = -1
  let from = 0
  for (let right = 0; right <= count; right++) {
    const to = right === count ? clip.frames.length - 1 : ends[right]
    if (to == null) continue
    for (let i = left + 1; i < right; i++) {
      ends[i] = from + (to - from) * (i - left) / (right - left)
    }
    left = right
    from = to
  }
  return ends
}

export function plan(clip, count, custom = [], slow = false) {
  const factor = slow ? 1.5 : 1
  const ends = clip && playbackEnds(clip, count)
  return Array.from({ length: count }, (_, i) => {
    let start = null
    let end = null
    let seconds = 1.5
    let canScore = false
    const record = custom[i]
    if (record) {
      const previous = custom[i - 1]
      end = record.time
      start = previous && previous.file === record.file && previous.time < end
        ? previous.time
        : Math.max(0, end - 2)
      seconds = end - start
      canScore = true
    } else if (clip) {
      end = ends[i]
      start = i === 0 ? Math.max(0, end - Math.round(1.2 * clip.fps)) : ends[i - 1]
      seconds = (end - start) / clip.fps
      canScore = clip.marks[i] != null
    }
    const motion = Math.round(Math.max(800, seconds * 1000) * factor)
    const duration = motion + 700 * factor
    const sampleFrom = motion - Math.min(200 * factor, Math.round(0.2 * motion))
    return { start, end, motion, duration, sampleFrom, canScore }
  })
}

export function position(step, elapsed) {
  const { start, end, motion } = step
  if (start == null || end == null) return null
  if (elapsed <= 0) return start
  if (elapsed >= motion) return end
  return start + (end - start) * (elapsed / motion)
}
