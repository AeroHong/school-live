import { useEffect, useState } from 'react'

/** 소리 크기(0~1) — 마이크·받은 소리 막대 */
export function useLevel(stream) {
  const [level, setLevel] = useState(0)
  useEffect(() => {
    if (!stream) { setLevel(0); return undefined }
    const ctx = new AudioContext()
    const an = ctx.createAnalyser()
    an.fftSize = 512
    ctx.createMediaStreamSource(stream).connect(an)
    const buf = new Uint8Array(an.fftSize)
    let raf
    const tick = () => {
      an.getByteTimeDomainData(buf)
      let sum = 0
      for (const v of buf) sum += ((v - 128) / 128) ** 2
      setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4))
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => { cancelAnimationFrame(raf); ctx.close() }
  }, [stream])
  return level
}

