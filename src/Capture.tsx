import { useEffect, useRef, useState } from 'react'
import { Camera, Check, Circle, FileImage, Minus, Plus, Square, Video, X } from 'lucide-react'
import Modal from './Modal'
import type { Load, Unit } from './model'
import { kg } from './model'
import './capture.css'

type Draft = { reps?: number; seconds?: number; watts?: number; weight?: number; note?: string }
type CaptureProps = {
  name: string
  unit?: Unit
  load?: Load
  initialWeight?: number
  onClose: () => void
  onApply: (data: Draft) => void
}
type CameraMode = 'off' | 'asking' | 'live' | 'recording' | 'finalizing'
type Clip = { url: string; video: boolean; recorded?: number }
const round = (n: number) => Math.round(n * 100) / 100
const asTime = (n: number) => Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0')
const stopTracks = (stream: MediaStream | null) => stream?.getTracks().forEach((t) => t.stop())
const maxClip = 120

// These small luminance samples stay in the modal. Only the confirmed count leaves it.
function sample(video: HTMLVideoElement, canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx || video.readyState < 2 || video.seeking) throw new Error('Frame unavailable')
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return Uint8Array.from(
    { length: data.length / 4 },
    (_, i) => (data[4 * i] + 2 * data[4 * i + 1] + data[4 * i + 2]) / 4,
  )
}

// Compare pixels that change most between the two user-selected poses.
// A full return to the first pose counts once. No distance or weight inferred.
function motionCounter(a: Uint8Array, b: Uint8Array) {
  let norm = 0
  const pixels: number[] = []
  for (let i = 0; i < a.length; i++) {
    const diff = b[i] - a[i]
    if (Math.abs(diff) < 30) continue
    pixels.push(i)
    norm += diff * diff
  }
  if (pixels.length < 32 || pixels.length > a.length * 0.65) return null
  let state = 0,
    count = 0,
    last = -1
  return (frame: Uint8Array, time: number) => {
    let projection = 0
    for (const i of pixels) projection += (frame[i] - a[i]) * (b[i] - a[i])
    const pos = projection / norm
    if (time - last >= 0.2) {
      if (state === 1 && pos > 0.72) {
        state = 2
        last = time
      } else if (state !== 1 && pos < 0.28) {
        if (state === 2) count++
        state = 1
        last = time
      }
    }
    return count
  }
}

function CountRepeats({
  video,
  accept,
}: {
  video: () => HTMLVideoElement | null
  accept: (count: number) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const a = useRef<Uint8Array | null>(null)
  const counter = useRef<ReturnType<typeof motionCounter>>(null)
  const cancel = useRef<(() => void) | null>(null)
  const [stage, setStage] = useState<'first' | 'second' | 'ready' | 'playing' | 'done'>('first')
  const [message, setMessage] = useState('')
  const [count, setCount] = useState(0)
  useEffect(
    () => () => {
      cancel.current?.()
    },
    [],
  )
  function captureFrame() {
    const v = video()
    if (!v || !canvas.current) return
    v.pause()
    setMessage('')
    try {
      const f = sample(v, canvas.current)
      if (stage === 'first') {
        a.current = f
        setStage('second')
      } else if (a.current) {
        counter.current = motionCounter(a.current, f)
        if (counter.current) setStage('ready')
        else setMessage('Choose a clearer second position with the camera held still.')
      }
    } catch {
      setMessage('Pause on a visible video frame, then try again.')
    }
  }
  function play() {
    const v = video()
    if (!v || !counter.current || !canvas.current) return
    let raf = 0,
      previous = -1
    v.pause()
    v.currentTime = 0
    setStage('playing')
    setCount(0)
    setMessage('')
    const detach = () => {
      cancelAnimationFrame(raf)
      v.removeEventListener('ended', done)
      v.removeEventListener('seeking', seek)
      cancel.current = null
    }
    const done = () => {
      detach()
      setStage('done')
    }
    const fail = (msg: string) => {
      detach()
      v.pause()
      setStage('first')
      setMessage(msg)
    }
    const seek = () => {
      if (previous >= 0) fail('The clip was moved. Mark the two positions again or count by hand.')
    }
    const update = () => {
      if (
        !v.seeking &&
        v.readyState >= 2 &&
        v.currentTime - previous >= 0.05 &&
        counter.current &&
        canvas.current
      ) {
        try {
          previous = v.currentTime
          setCount(counter.current(sample(v, canvas.current), v.currentTime))
        } catch {
          fail('This format needs manual counting.')
          return
        }
      }
      raf = requestAnimationFrame(update)
    }
    cancel.current = detach
    v.addEventListener('ended', done)
    v.addEventListener('seeking', seek)
    v.play()
      .then(() => {
        if (cancel.current === detach) update()
      })
      .catch(() => {
        if (cancel.current === detach) fail('Playback failed. Use the manual counter instead.')
      })
  }
  function reset() {
    cancel.current?.()
    video()?.pause()
    setStage('first')
    setMessage('')
    a.current = null
    counter.current = null
  }
  return (
    <details
      className="cap-more"
      onToggle={(e) => {
        if (!e.currentTarget.open && stage === 'playing') reset()
      }}
    >
      <summary>
        Estimate reps from motion <span>Beta</span>
      </summary>
      <canvas hidden width={72} height={54} ref={canvas} />
      <div className="cap-stack">
        <p className="muted">
          Use a fixed camera and a single lifter. Mark two poses using the video controls. Each return to
          the first pose counts as one rep. Check the result before applying.
        </p>
        <div className="row">
          {(stage === 'first' || stage === 'second') && (
            <button type="button" className="btn" onClick={captureFrame}>
              {stage === 'first' ? 'Mark start pose' : 'Mark opposite pose'}
            </button>
          )}
          {stage === 'ready' && (
            <button type="button" className="btn" onClick={play}>
              Play &amp; count
            </button>
          )}
          {stage === 'playing' && <span className="num">{count} detected</span>}
          {stage === 'done' &&
            (count > 0 ? (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  accept(count)
                  reset()
                }}
              >
                Use estimate · {count} reps
              </button>
            ) : (
              <span>No complete reps detected.</span>
            ))}
          {stage !== 'first' && (
            <button type="button" className="btn ghost" onClick={reset}>
              {stage === 'playing' ? 'Cancel' : 'Reset'}
            </button>
          )}
        </div>
        {message && <p role="alert">{message}</p>}
      </div>
    </details>
  )
}

export default function Capture({
  name,
  unit = 'lb',
  load = 'total',
  initialWeight,
  onClose,
  onApply,
}: CaptureProps) {
  const [mode, setMode] = useState<CameraMode>('off')
  const [clip, setClip] = useState<Clip | null>(null)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [device, setDevice] = useState('')
  const [error, setError] = useState('')
  const [elapsed, setElapsed] = useState(0)
  const [weight, setWeight] = useState(initialWeight?.toString() ?? '')
  const [reps, setReps] = useState('')
  const [duration, setDuration] = useState('')
  const [mark, setMark] = useState<number | null>(null)
  const [travel, setTravel] = useState('')
  const [ascent, setAscent] = useState('')
  const [bottom, setBottom] = useState<number | null>(null)
  const [includePower, setIncludePower] = useState(false)
  const [slow, setSlow] = useState(false)
  const [estimated, setEstimated] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const player = useRef<HTMLVideoElement>(null)
  const live = useRef<HTMLVideoElement>(null)
  const camera = useRef<MediaStream | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const token = useRef(0)
  const url = useRef('')
  const power =
    Number(ascent) > 0
      ? Math.round((kg(Number(weight), unit) * 9.80665 * Number(travel) * 0.01) / Number(ascent))
      : 0
  const weightLabel =
    load === 'each'
      ? 'Per hand'
      : load === 'added'
        ? 'Added load'
        : load === 'assisted'
          ? 'Assistance'
          : 'Weight'
  const canApply =
    Number.isInteger(+reps) &&
    +reps >= 1 &&
    +reps <= 10000 &&
    (load === 'bodyweight' || (weight !== '' && +weight >= 0 && +weight <= 100000)) &&
    (!duration || (+duration > 0 && +duration < 86400)) &&
    (!includePower ||
      (+ascent > 0 && +travel > 0 && power > 0 && power <= 1e6 && (!duration || +ascent <= +duration)))

  function release() {
    token.current++
    window.clearInterval(timer.current)
    const rec = recorder.current
    if (rec && rec.state !== 'inactive') rec.stop()
    recorder.current = null
    stopTracks(camera.current)
    camera.current = null
    if (live.current) live.current.srcObject = null
    if (url.current) URL.revokeObjectURL(url.current)
    url.current = ''
  }
  useEffect(() => {
    function interrupt() {
      if ((document.hidden || camera.current?.active === false) && camera.current) {
        release()
        setMode('off')
        setError('Camera stopped. Start again to record a new clip.')
      }
    }
    function hide() {
      if (camera.current || mode === 'asking') {
        release()
        setMode('off')
      }
    }
    document.addEventListener('visibilitychange', interrupt)
    window.addEventListener('pagehide', hide)
    return () => {
      document.removeEventListener('visibilitychange', interrupt)
      window.removeEventListener('pagehide', hide)
    }
  }, [mode])
  useEffect(() => () => release(), [])
  function clearMedia() {
    release()
    setMode('off')
    setClip(null)
    setError('')
    setMark(null)
    setBottom(null)
    setSlow(false)
    setDuration('')
    setAscent('')
    setReps('')
    setEstimated(false)
    setIncludePower(false)
  }
  function useFile(blob: Blob, video: boolean, recorded?: number) {
    clearMedia()
    url.current = URL.createObjectURL(blob)
    setClip({ url: url.current, video, recorded })
    if (recorded) setDuration(String(round(recorded)))
  }
  function readFile(f: File) {
    if (!f.size) {
      setError('The file is empty. Try another.')
      return
    }
    if (/^video\/(mp4|webm|quicktime|ogg|x-m4v|3gpp|x-msvideo|x-matroska)$/i.test(f.type)) useFile(f, true)
    else if (/^image\/(jpeg|png|gif|webp|bmp|avif|heic|heif)$/i.test(f.type)) useFile(f, false)
    else setError('Choose a supported photo or video, such as JPEG or MP4.')
  }
  async function openCamera(id?: string) {
    clearMedia()
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera unavailable. Open over HTTPS or choose a saved photo or clip.')
      return
    }
    const request = token.current
    setMode('asking')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          ...(id ? { deviceId: { exact: id } } : { facingMode: { ideal: 'environment' } }),
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      })
      if (token.current !== request || document.hidden) {
        stopTracks(stream)
        if (token.current === request) setMode('off')
        return
      }
      camera.current = stream
      const track = stream.getVideoTracks()[0]
      track.onended = () => {
        if (request !== token.current) return
        clearMedia()
        setError('The camera disconnected. Choose another source.')
      }
      setDevice(track.getSettings().deviceId ?? '')
      setMode('live')
      if (live.current) {
        live.current.srcObject = stream
        live.current.play().catch(() => {})
      }
      const devices = await navigator.mediaDevices.enumerateDevices().catch(() => [])
      if (request === token.current) setDevices(devices.filter((d) => d.kind === 'videoinput'))
    } catch {
      if (request === token.current) {
        clearMedia()
        setError('Camera unavailable. Check access, reopen the camera or choose a file.')
      }
    }
  }
  function takePhoto() {
    const v = live.current
    if (!v?.videoWidth) {
      setError('Wait for the camera preview, then try again.')
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = v.videoWidth
    canvas.height = v.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      setError('This browser cannot capture a still. Choose a file.')
      return
    }
    ctx.drawImage(v, 0, 0)
    const request = token.current
    setMode('finalizing')
    canvas.toBlob(
      (blob) => {
        if (request !== token.current) return
        if (blob) useFile(blob, false)
        else {
          setMode('live')
          setError('Photo capture failed. Please try again.')
        }
      },
      'image/jpeg',
      0.9,
    )
  }
  function finish() {
    window.clearInterval(timer.current)
    const rec = recorder.current
    if (rec && rec.state !== 'inactive') {
      setMode('finalizing')
      rec.stop()
    }
  }
  function record() {
    const stream = camera.current
    if (!stream) return
    const request = token.current
    try {
      const rec = new MediaRecorder(stream)
      recorder.current = rec
      const parts: Blob[] = []
      const start = performance.now()
      const since = () => Math.max(0.01, (performance.now() - start) / 1000)
      rec.ondataavailable = (e) => {
        if (e.data.size > 0 && request === token.current) parts.push(e.data)
      }
      rec.onerror = () => {
        if (request === token.current) {
          clearMedia()
          setError('Recording failed. Try a saved video.')
        }
      }
      rec.onstop = () => {
        if (request !== token.current) return
        if (!parts.length) {
          clearMedia()
          setError('Empty video. Record for a little longer.')
          return
        }
        useFile(new Blob(parts, { type: rec.mimeType || parts[0].type }), true, since())
      }
      rec.start(1000)
      setElapsed(0)
      setMode('recording')
      setError('')
      timer.current = window.setInterval(() => {
        setElapsed(since())
        if (since() >= maxClip) finish()
      }, 250)
    } catch {
      setError('This browser cannot record here. Use the phone camera and choose a file.')
    }
  }
  function timeMark(which: 'set' | 'ascent') {
    const v = player.current
    if (!v) return
    v.pause()
    const p = round(v.currentTime),
      start = which === 'set' ? mark : bottom
    if (start === null) {
      if (which === 'set') setMark(p)
      else setBottom(p)
      return
    }
    if (p <= start) {
      setError('Move ahead in the clip before marking the end.')
      return
    }
    setError('')
    if (which === 'set') {
      setDuration(String(round(p - start)))
      setMark(null)
    } else {
      setAscent(String(round(p - start)))
      setBottom(null)
    }
  }
  function step(by: number) {
    setReps(String(Math.min(10000, Math.max(0, Math.floor(Number(reps) || 0) + by))))
    setEstimated(false)
  }
  function apply() {
    if (!canApply) return
    const data: Draft = { reps: +reps }
    if (load !== 'bodyweight') data.weight = +weight
    if (duration) data.seconds = +duration
    const notes: string[] = []
    if (estimated) notes.push('Reviewed motion count')
    if (includePower) {
      data.watts = power
      notes.push(
        'Estimated mean bar power, ' +
          weight +
          ' ' +
          unit +
          ', ' +
          travel +
          ' cm rise over ' +
          ascent +
          ' s on one ascent',
      )
    }
    if (notes.length) data.note = notes.join('. ')
    release()
    onApply(data)
    onClose()
  }
  return (
    <Modal title="Review a set" onClose={onClose}>
      <div className="cap-root stack">
        <div>
          <h3>{name}</h3>
          <p className="muted">
            Media stays on this device and is discarded when you close. No audio is recorded.
          </p>
        </div>
        <input
          hidden
          ref={file}
          type="file"
          accept="image/*,video/*"
          aria-label="Select media"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) readFile(f)
            e.target.value = ''
          }}
        />
        {!clip && (mode === 'off' || mode === 'asking') && (
          <div className="cap-choices">
            <button type="button" className="btn" onClick={() => file.current?.click()}>
              <FileImage size={20} />
              Photo or clip
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => (mode === 'asking' ? clearMedia() : openCamera())}
            >
              <Video size={20} />
              {mode === 'asking' ? 'Cancel camera' : 'Use camera'}
            </button>
          </div>
        )}
        {mode === 'asking' && <p className="muted">Waiting for camera permission…</p>}
        {mode !== 'off' && (
          <div className="cap-stack">
            <video
              hidden={mode === 'asking'}
              className="cap-preview"
              aria-label="Live camera preview"
              playsInline
              autoPlay
              muted
              ref={live}
            />
            {mode === 'live' && devices.length > 1 && (
              <label className="field">
                Camera
                <select value={device} onChange={(e) => openCamera(e.target.value)}>
                  {devices.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || 'Camera ' + (i + 1)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {mode === 'live' && (
              <div className="between">
                <button type="button" className="btn" onClick={takePhoto}>
                  <Camera size={17} />
                  Photo
                </button>
                {typeof MediaRecorder !== 'undefined' && (
                  <button type="button" className="btn" onClick={record}>
                    <Circle size={14} fill="var(--red)" color="var(--red)" />
                    Record
                  </button>
                )}
                <button type="button" className="icon-btn" aria-label="Stop camera" onClick={clearMedia}>
                  <X size={19} />
                </button>
              </div>
            )}
            {mode === 'recording' && (
              <div className="between">
                <span className="num">
                  {asTime(elapsed)} / {asTime(maxClip)}
                </span>
                <button type="button" className="btn" onClick={finish}>
                  <Square size={14} fill="currentColor" />
                  Stop recording
                </button>
              </div>
            )}
            {mode === 'finalizing' && <p>Preparing preview…</p>}
          </div>
        )}
        {clip && (
          <div className="cap-stack">
            {clip.video ? (
              <video
                controls
                playsInline
                muted
                className="cap-preview"
                aria-label="Set video"
                ref={player}
                src={clip.url}
                onLoadedMetadata={(e) => {
                  const t = e.currentTarget.duration
                  if (Number.isFinite(t) && t > 0 && t < 86400) setDuration(String(round(t)))
                }}
                onError={() =>
                  setError('Cannot play this format. Try a different video or enter values by hand.')
                }
              />
            ) : (
              <img
                className="cap-preview"
                src={clip.url}
                alt="Selected set for review"
                onError={() => setError('Cannot display this photo. Try a JPEG or PNG.')}
              />
            )}
            <div className="between">
              {clip.video && (
                <button
                  type="button"
                  className="btn"
                  aria-pressed={slow}
                  onClick={() => {
                    if (player.current) {
                      player.current.playbackRate = slow ? 1 : 0.5
                      setSlow(!slow)
                    }
                  }}
                >
                  {slow ? 'Normal speed' : 'Half speed'}
                </button>
              )}
              <button type="button" className="btn ghost" onClick={clearMedia}>
                <X size={15} />
                Remove media
              </button>
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="cap-error">
            {error}
          </p>
        )}
        {mode === 'off' && (
          <>
            <div className="cap-stack">
              <div className="between">
                <h3>Reps</h3>
                {clip?.video && <span className="muted">Tap + for each rep</span>}
              </div>
              <div className="cap-counter">
                <button
                  type="button"
                  className="btn"
                  disabled={!Number(reps)}
                  aria-label="Remove one rep"
                  onClick={() => step(-1)}
                >
                  <Minus size={21} />
                </button>
                <input
                  type="number"
                  aria-label="Repetitions"
                  inputMode="numeric"
                  min={1}
                  max={10000}
                  value={reps}
                  placeholder="0"
                  onChange={(e) => {
                    setReps(e.target.value)
                    setEstimated(false)
                  }}
                />
                <button type="button" className="btn" aria-label="Count one rep" onClick={() => step(1)}>
                  <Plus size={21} />
                </button>
              </div>
              {clip?.video && (
                <CountRepeats
                  video={() => player.current}
                  accept={(n) => {
                    setReps(String(n))
                    setEstimated(true)
                  }}
                />
              )}
            </div>
            <div className="cap-stack">
              <div className="cap-fields">
                {load !== 'bodyweight' && (
                  <label className="field">
                    {weightLabel} ({unit})
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min={0}
                      value={weight}
                      placeholder="0"
                      onChange={(e) => setWeight(e.target.value)}
                    />
                  </label>
                )}
                <label className="field">
                  Set length (s)
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min={0}
                    placeholder="Optional"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                  />
                </label>
              </div>
              {clip?.video && (
                <>
                  <p className="muted">
                    Length starts at the whole clip. Trim it by marking the start and end of the set.
                  </p>
                  <div className="row">
                    <button type="button" className="btn" onClick={() => timeMark('set')}>
                      {mark === null ? 'Mark set start' : 'Mark set end'}
                    </button>
                    {mark !== null && (
                      <button type="button" className="btn ghost" onClick={() => setMark(null)}>
                        Clear {mark} s
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
            {load === 'total' && (
              <div className="cap-stack cap-power">
                <label className="row">
                  <input
                    type="checkbox"
                    checked={includePower}
                    onChange={(e) => setIncludePower(e.target.checked)}
                  />
                  Estimate barbell power
                </label>
                {includePower && (
                  <>
                    <p className="muted">
                      For one barbell ascent from rest to rest, enter total load including the bar and
                      measured vertical rise. This estimates mean power on the bar alone.
                    </p>
                    <div className="cap-fields">
                      <label className="field">
                        Rise (cm)
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min={0}
                          value={travel}
                          onChange={(e) => setTravel(e.target.value)}
                        />
                      </label>
                      <label className="field">
                        Ascent (s)
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min={0}
                          value={ascent}
                          onChange={(e) => setAscent(e.target.value)}
                        />
                      </label>
                    </div>
                    {clip?.video && (
                      <div className="row">
                        <button type="button" className="btn" onClick={() => timeMark('ascent')}>
                          {bottom === null ? 'Mark bottom' : 'Mark top'}
                        </button>
                        {bottom !== null && (
                          <button type="button" className="btn ghost" onClick={() => setBottom(null)}>
                            Clear {bottom} s
                          </button>
                        )}
                      </div>
                    )}
                    {power > 0 && power <= 1e6 && <strong className="num">≈ {power} W</strong>}
                    {duration && +ascent > +duration && (
                      <p className="cap-error">The ascent must fit within the set length.</p>
                    )}
                  </>
                )}
              </div>
            )}
            <button
              type="button"
              className="btn primary"
              disabled={!canApply || mark !== null || (includePower && bottom !== null)}
              onClick={apply}
            >
              <Check size={18} />
              Apply to draft
            </button>
          </>
        )}
      </div>
    </Modal>
  )
}
