import { useCallback, useEffect, useRef, useState } from 'react'
import { Activity, Camera, Check, Info, Pause, Play, ShieldCheck, StopCircle, Video } from 'lucide-react'
import {
  calculateJointAngle,
  createSquatTracker,
  updateSquatTracker,
} from '../squat-detection.js'

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm'
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'
const MIN_LANDMARK_VISIBILITY = 0.6
const SKELETON_CONNECTIONS = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [27, 31],
  [24, 26], [26, 28], [28, 32],
]
const BODY_SIDES = [
  { hip: 23, knee: 25, ankle: 27 },
  { hip: 24, knee: 26, ankle: 28 },
]

function selectKneeAngle(landmarks) {
  if (!landmarks) return null
  const candidates = BODY_SIDES.map(({ hip, knee, ankle }) => {
    const joints = [landmarks[hip], landmarks[knee], landmarks[ankle]]
    const visibility = Math.min(...joints.map((joint) => joint?.visibility ?? 0))
    return {
      angle: visibility >= MIN_LANDMARK_VISIBILITY
        ? calculateJointAngle(joints[0], joints[1], joints[2])
        : null,
      visibility,
    }
  }).filter((candidate) => candidate.angle !== null)
  candidates.sort((first, second) => second.visibility - first.visibility)
  return candidates[0]?.angle ?? null
}

function drawPose(canvas, video, landmarks) {
  if (!canvas || !video.videoWidth || !video.videoHeight) return
  if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
  }
  const context = canvas.getContext('2d')
  context.clearRect(0, 0, canvas.width, canvas.height)
  if (!landmarks) return

  context.lineWidth = Math.max(2, canvas.width / 360)
  context.strokeStyle = '#b9f269'
  context.fillStyle = '#5be1d2'
  for (const [start, end] of SKELETON_CONNECTIONS) {
    const first = landmarks[start]
    const second = landmarks[end]
    if ((first?.visibility ?? 0) < MIN_LANDMARK_VISIBILITY || (second?.visibility ?? 0) < MIN_LANDMARK_VISIBILITY) continue
    context.beginPath()
    context.moveTo(first.x * canvas.width, first.y * canvas.height)
    context.lineTo(second.x * canvas.width, second.y * canvas.height)
    context.stroke()
  }
  for (const index of [23, 24, 25, 26, 27, 28]) {
    const landmark = landmarks[index]
    if ((landmark?.visibility ?? 0) < MIN_LANDMARK_VISIBILITY) continue
    context.beginPath()
    context.arc(landmark.x * canvas.width, landmark.y * canvas.height, Math.max(4, canvas.width / 160), 0, Math.PI * 2)
    context.fill()
  }
}

function getFormFeedback(stage, kneeAngle) {
  if (kneeAngle === null) return 'Step back until your hips, knees, and ankles are clearly visible.'
  if (stage === 'standing') return 'Stand fully upright to start or finish a repetition.'
  if (stage === 'descending') return 'Lower with control and keep both feet planted.'
  if (stage === 'bottom') return kneeAngle < 65
    ? 'Deep knee bend detected. Stay within a comfortable range.'
    : 'Depth registered. Press through your feet to stand.'
  return 'Drive up smoothly and finish standing tall.'
}

function getCameraError(error) {
  if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') {
    return 'Camera permission was denied. Allow camera access in your browser settings, then try again.'
  }
  if (error?.name === 'NotFoundError' || error?.name === 'DevicesNotFoundError') {
    return 'No camera was found. Connect a camera and try again.'
  }
  if (error?.name === 'NotReadableError' || error?.name === 'TrackStartError') {
    return 'The camera is already in use by another app. Close it there and try again.'
  }
  if (error?.message?.includes('MediaPipe') || error?.message?.includes('fetch')) {
    return 'Pose detection could not load. Check your internet connection and try again.'
  }
  return 'The camera or pose detector could not start. Check browser permissions and try again.'
}

export default function SquatDetectionPage() {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const landmarkerRef = useRef(null)
  const frameRef = useRef(null)
  const runIdRef = useRef(0)
  const trackerRef = useRef(createSquatTracker())
  const filteredAngleRef = useRef(null)
  const [cameraState, setCameraState] = useState('idle')
  const [cameraError, setCameraError] = useState('')
  const [tracker, setTracker] = useState(trackerRef.current)
  const [kneeAngle, setKneeAngle] = useState(null)
  const [poseVisible, setPoseVisible] = useState(false)

  const stopFrames = useCallback(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    frameRef.current = null
  }, [])

  const processFrame = useCallback(() => {
    const video = videoRef.current
    const landmarker = landmarkerRef.current
    if (!video || video.readyState < 2 || !landmarker) {
      frameRef.current = requestAnimationFrame(processFrame)
      return
    }

    let result
    try {
      result = landmarker.detectForVideo(video, performance.now())
    } catch {
      stopFrames()
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      if (videoRef.current) videoRef.current.srcObject = null
      landmarkerRef.current?.close()
      landmarkerRef.current = null
      setCameraError('Pose analysis stopped unexpectedly. Restart detection and try again.')
      setCameraState('error')
      return
    }
    const landmarks = result.landmarks?.[0] ?? null
    drawPose(canvasRef.current, video, landmarks)
    const measuredAngle = selectKneeAngle(landmarks)
    setPoseVisible(measuredAngle !== null)

    if (measuredAngle === null) {
      filteredAngleRef.current = null
      setKneeAngle(null)
    } else {
      const previous = filteredAngleRef.current
      const smoothed = previous === null ? measuredAngle : previous * 0.65 + measuredAngle * 0.35
      filteredAngleRef.current = smoothed
      setKneeAngle(smoothed)
      const nextTracker = updateSquatTracker(trackerRef.current, smoothed, performance.now())
      if (nextTracker !== trackerRef.current) {
        trackerRef.current = nextTracker
        setTracker(nextTracker)
      }
    }
    frameRef.current = requestAnimationFrame(processFrame)
  }, [])

  const releaseCamera = useCallback(() => {
    runIdRef.current += 1
    stopFrames()
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    if (canvasRef.current) {
      const context = canvasRef.current.getContext('2d')
      context?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height)
    }
    landmarkerRef.current?.close()
    landmarkerRef.current = null
    trackerRef.current = createSquatTracker()
    filteredAngleRef.current = null
    setTracker(trackerRef.current)
    setKneeAngle(null)
    setPoseVisible(false)
    setCameraState('idle')
  }, [stopFrames])

  const startCamera = async () => {
    setCameraError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is unavailable in this browser or page context. Open this page on localhost or HTTPS and try again.')
      setCameraState('error')
      return
    }

    const runId = ++runIdRef.current
    try {
      setCameraState('requesting')
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      })
      if (runId !== runIdRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      streamRef.current = stream
      if (!videoRef.current) throw new Error('Camera video is unavailable')
      videoRef.current.srcObject = stream
      await videoRef.current.play()

      setCameraState('loading')
      if (!landmarkerRef.current) {
        const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision')
        const vision = await FilesetResolver.forVisionTasks(WASM_URL)
        const options = {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.6,
          minPosePresenceConfidence: 0.6,
          minTrackingConfidence: 0.6,
        }
        try {
          landmarkerRef.current = await PoseLandmarker.createFromOptions(vision, options)
        } catch {
          landmarkerRef.current = await PoseLandmarker.createFromOptions(vision, {
            ...options,
            baseOptions: { ...options.baseOptions, delegate: 'CPU' },
          })
        }
      }

      if (runId !== runIdRef.current) {
        landmarkerRef.current?.close()
        landmarkerRef.current = null
        return
      }
      trackerRef.current = createSquatTracker()
      filteredAngleRef.current = null
      setTracker(trackerRef.current)
      setCameraState('active')
      frameRef.current = requestAnimationFrame(processFrame)
    } catch (error) {
      if (runId !== runIdRef.current) return
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      if (videoRef.current) videoRef.current.srcObject = null
      landmarkerRef.current?.close()
      landmarkerRef.current = null
      setCameraError(getCameraError(error))
      setCameraState('error')
    }
  }

  const pauseCamera = () => {
    stopFrames()
    setCameraState('paused')
  }

  const resumeCamera = () => {
    setCameraState('active')
    frameRef.current = requestAnimationFrame(processFrame)
  }

  useEffect(() => () => {
    runIdRef.current += 1
    stopFrames()
    streamRef.current?.getTracks().forEach((track) => track.stop())
    landmarkerRef.current?.close()
  }, [stopFrames])

  const running = cameraState === 'active'
  const busy = cameraState === 'requesting' || cameraState === 'loading'
  const stage = tracker.stage
  const statusLabel = cameraState === 'active' ? 'ANALYSIS LIVE'
    : cameraState === 'paused' ? 'PAUSED'
      : busy ? 'STARTING'
        : cameraState === 'error' ? 'UNAVAILABLE' : 'CAMERA OFF'

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">YOUR PERFORMANCE</p>
          <h1>Live squat detection</h1>
          <p className="page-description">Real-time squat tracking runs locally in your browser.</p>
        </div>
        <div className="heading-action"><span className="camera-phase-pill"><span /> MEDIAPIPE POSE</span></div>
      </div>
      <div className="squat-layout">
        <section className="squat-stage-panel">
          <div className="camera-stage">
            <video ref={videoRef} className={streamRef.current ? 'camera-video camera-video-active' : 'camera-video'} autoPlay muted playsInline />
            <canvas ref={canvasRef} className="pose-canvas" aria-hidden="true" />
            {cameraState !== 'active' && cameraState !== 'paused' && (
              <div className="camera-placeholder">
                <div className="camera-frame-icon"><Camera size={25} /></div>
                <span className="camera-stage-title">
                  {busy ? 'Loading camera and pose model…' : cameraState === 'error' ? 'Camera or detector unavailable' : 'Your camera preview'}
                </span>
                <span className="camera-stage-subtitle">
                  {cameraState === 'error' ? cameraError : 'Your camera stays in this browser. No video is uploaded.'}
                </span>
              </div>
            )}
            <div className="camera-corner camera-corner-tl" />
            <div className="camera-corner camera-corner-tr" />
            <div className="camera-corner camera-corner-bl" />
            <div className="camera-corner camera-corner-br" />
            <div className={`camera-state-chip ${running ? 'camera-state-active' : ''}`}><span />{statusLabel}</div>
            <div className="camera-stage-meta">
              <span><ShieldCheck size={13} /> On-device pose analysis</span>
              <span>16:9</span>
            </div>
          </div>
          <div className="camera-controls">
            <div className="camera-start-copy">
              <span className={`camera-status-icon ${running ? 'is-active' : ''}`}><Video size={17} /></span>
              <div>
                <b>{running ? 'Camera and analysis are on' : cameraState === 'paused' ? 'Analysis is paused' : 'Start squat detection'}</b>
                <small>{busy ? 'Loading the pose model; first start may take a moment.' : poseVisible ? 'Hips, knees, and ankles are in view.' : 'For best results, keep your full body in view.'}</small>
              </div>
            </div>
            <div className="camera-action-group">
              {running && <button className="button button-secondary" onClick={pauseCamera}><Pause size={15} /> Pause</button>}
              {cameraState === 'paused' && <button className="button button-primary" onClick={resumeCamera}><Play size={15} fill="currentColor" /> Resume</button>}
              {(cameraState === 'idle' || cameraState === 'error') && <button className="button button-primary" onClick={() => void startCamera()}><Play size={15} fill="currentColor" /> Start detection</button>}
              {busy && <button className="button button-secondary" onClick={releaseCamera}>Cancel</button>}
              {(running || cameraState === 'paused') && <button className="button button-danger" onClick={releaseCamera}><StopCircle size={16} /> Stop</button>}
            </div>
          </div>
        </section>
        <aside className="squat-side">
          <section className="panel rep-counter-panel">
            <span className="mini-overline"><Activity size={14} /> REP COUNTER</span>
            <strong>{tracker.reps}<small>reps</small></strong>
            <p>{getFormFeedback(stage, kneeAngle)}</p>
            <div className="live-metrics-row">
              <span>STAGE <b>{stage}</b></span>
              <span>KNEE ANGLE <b>{kneeAngle === null ? '--' : `${Math.round(kneeAngle)}°`}</b></span>
            </div>
            <div className="rep-counter-footer"><span><i /> {statusLabel}</span><Info size={15} /></div>
          </section>
          <section className="panel movement-panel">
            <div className="section-heading"><div><h2>Movement phases</h2><span>Landmark-driven states</span></div></div>
            <div className="movement-phase-list">
              {['standing', 'descending', 'bottom', 'ascending'].map((phase, index) => (
                <div className={stage === phase ? 'phase-row-active' : ''} key={phase}>
                  <span className={`phase-marker ${stage === phase ? 'phase-standing' : ''}`}>{stage === phase ? <Check size={12} /> : `0${index + 1}`}</span>
                  <b>{phase[0].toUpperCase() + phase.slice(1)}</b>
                  <small>{['Upright position', 'Lowering under control', 'Squat depth reached', 'Returning to standing'][index]}</small>
                  {stage === phase && <span className="phase-idle">CURRENT</span>}
                </div>
              ))}
            </div>
          </section>
          <section className="pose-note">
            <Info size={16} />
            <div>
              <b>Fitness guidance, not medical advice.</b>
              <p>Knee angles are estimates from visible 2D landmarks. Camera angle, clothing, lighting, and occlusion can affect detection. Use a side-on view and move within a comfortable range.</p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
