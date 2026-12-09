// YouTube 주소 → 동영상 ID (라이브 주소 youtube.com/live/ID, youtu.be/ID, watch?v=ID, embed/ID, 그냥 ID)
export function youtubeId(url) {
  const s = String(url || '').trim()
  if (/^[\w-]{11}$/.test(s)) return s
  const m = /(?:youtu\.be\/|youtube\.com\/(?:live\/|embed\/|shorts\/|watch\?(?:.*&)?v=))([\w-]{11})/.exec(s)
  return m ? m[1] : null
}

export const embedUrl = (id, { mute = false } = {}) =>
  `https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0${mute ? '&mute=1' : ''}`
