
import './style.css'
import * as THREE from 'three'

import { createWorld } from './world.js'
import { updateCar } from './car.js'

// ============================================
// GREENLINE 3.3 — MAIN GAME ENGINE
// Driving / Camera / HUD / Audio / Drift
// ============================================

const app = document.querySelector('#app')

if (!app) {
  throw new Error('GREENLINE: #app element was not found.')
}

const clamp = (value, min, max) =>
  Math.max(min, Math.min(max, value))

const lerp = (a, b, t) => a + (b - a) * t

// ============================================
// GAME UI
// ============================================

app.innerHTML = `
  <div id="game-ui">
    <div class="brand">GREEN<span>LINE</span><small> MOUNTAIN DRIVE</small></div>

    <div class="top-right">
      <div class="camera-label">CAMERA</div>
      <div id="camera-mode">CHASE</div>
      <div class="controls-hint">C — CHANGE CAMERA</div>
    </div>

    <div class="speed-panel">
      <div class="speed-number">
        <span id="speed">0</span>
        <small>KM/H</small>
      </div>
      <div class="speed-track">
        <div id="speed-fill"></div>
      </div>
      <div class="gear-row">
        <span>GEAR</span>
        <strong id="gear">N</strong>
        <span id="drift-indicator">DRIFT</span>
      </div>
    </div>

    <div id="audio-notice">PRESS ANY KEY TO START ENGINE</div>

    <div id="loading-screen">
      <div class="loading-logo">GREEN<span>LINE</span></div>
      <div class="loading-bar"><div></div></div>
      <p>PREPARING MOUNTAIN ROAD...</p>
    </div>
  </div>
`

// ============================================
// WORLD
// ============================================

const { scene, camera, car } = createWorld()

// ============================================
// RENDERER
// ============================================

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance'
})

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.15

app.appendChild(renderer.domElement)

// ============================================
// INPUT
// ============================================

const input = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  handbrake: false
}

const keys = new Set()

let audioStarted = false

function handleKeyDown(event) {
  const key = event.key.toLowerCase()

  if (
    ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)
  ) {
    event.preventDefault()
  }

  keys.add(key)

  if (
    key === 'w' ||
    key === 'arrowup' ||
    key === 's' ||
    key === 'arrowdown' ||
    key === 'a' ||
    key === 'arrowleft' ||
    key === 'd' ||
    key === 'arrowright' ||
    key === ' '
  ) {
    startAudio()
  }

  if (key === 'c' && !event.repeat) {
    switchCamera()
  }

  updateInput()
}

function handleKeyUp(event) {
  keys.delete(event.key.toLowerCase())
  updateInput()
}

function updateInput() {
  input.forward = keys.has('w') || keys.has('arrowup')
  input.backward = keys.has('s') || keys.has('arrowdown')
  input.left = keys.has('a') || keys.has('arrowleft')
  input.right = keys.has('d') || keys.has('arrowright')
  input.handbrake = keys.has(' ')
}

window.addEventListener('keydown', handleKeyDown)
window.addEventListener('keyup', handleKeyUp)

window.addEventListener('blur', () => {
  keys.clear()
  updateInput()
})

// ============================================
// CAMERA MODES
// ============================================

const cameraModes = [
  {
    name: 'CHASE',
    position: new THREE.Vector3(-9, 4.2, 0),
    target: new THREE.Vector3(3.5, 1.2, 0),
    fov: 70
  },
  {
    name: 'CLOSE CHASE',
    position: new THREE.Vector3(-5.2, 2.5, 0),
    target: new THREE.Vector3(3, 1, 0),
    fov: 76
  },
  {
    name: 'CINEMATIC',
    position: new THREE.Vector3(-12, 5.5, 1.5),
    target: new THREE.Vector3(4, 1, 0),
    fov: 68
  },
  {
    name: 'HOOD',
    position: new THREE.Vector3(1.35, 1.55, 0),
    target: new THREE.Vector3(18, 1.3, 0),
    fov: 78
  },
  {
    name: 'COCKPIT',
    position: new THREE.Vector3(0.15, 1.35, 0),
    target: new THREE.Vector3(15, 1.2, 0),
    fov: 82
  }
]

let cameraIndex = 0
let currentFov = cameraModes[0].fov

const cameraPosition = new THREE.Vector3()
const cameraTarget = new THREE.Vector3()
const desiredCameraPosition = new THREE.Vector3()
const desiredCameraTarget = new THREE.Vector3()

function switchCamera() {
  cameraIndex = (cameraIndex + 1) % cameraModes.length

  document.querySelector('#camera-mode').textContent =
    cameraModes[cameraIndex].name

  currentFov = cameraModes[cameraIndex].fov
}

function updateCamera(dt) {
  const mode = cameraModes[cameraIndex]
  const physics = car.userData.physics || {}
  const speed = Math.abs(physics.speed || 0)
  const kmh = speed * 3.6

  // Convert local camera positions into world positions.
  desiredCameraPosition.copy(
    car.localToWorld(mode.position.clone())
  )

  desiredCameraTarget.copy(
    car.localToWorld(mode.target.clone())
  )

  // Camera follows more tightly at high speed.
  const followSpeed = cameraIndex === 2 ? 2.4 : 4.5
  const followAmount = 1 - Math.exp(-followSpeed * dt)

  cameraPosition.lerp(desiredCameraPosition, followAmount)
  cameraTarget.lerp(desiredCameraTarget, followAmount)

  camera.position.copy(cameraPosition)

  // Speed-based FOV gives a stronger sense of acceleration.
  const speedFov = clamp((kmh / 210) * 13, 0, 13)
  const targetFov = mode.fov + speedFov

  currentFov = lerp(
    currentFov,
    targetFov,
    1 - Math.exp(-2.8 * dt)
  )

  camera.fov = currentFov
  camera.updateProjectionMatrix()
  camera.lookAt(cameraTarget)
}

// ============================================
// SKID MARKS
// ============================================

const skidMaterial = new THREE.LineBasicMaterial({
  color: 0x171717,
  transparent: true,
  opacity: 0.55
})

const skidPositions = []
const MAX_SKID_POINTS = 700

const skidGeometry = new THREE.BufferGeometry()
const skidArray = new Float32Array(MAX_SKID_POINTS * 3)

skidGeometry.setAttribute(
  'position',
  new THREE.BufferAttribute(skidArray, 3)
)

skidGeometry.setDrawRange(0, 0)

const skidLines = new THREE.LineSegments(
  skidGeometry,
  skidMaterial
)

skidLines.frustumCulled = false
scene.add(skidLines)

let skidTimer = 0

function updateSkidMarks(dt) {
  const physics = car.userData.physics || {}
  const speed = Math.abs(physics.speed || 0)
  const lateralSpeed = Math.abs(physics.lateralSpeed || 0)

  const isDrifting =
    physics.drifting ||
    (input.handbrake && speed > 8)

  if (!isDrifting || speed < 8 || lateralSpeed < 0.5) {
    skidTimer = 0
    return
  }

  skidTimer += dt

  if (skidTimer < 0.035) return
  skidTimer = 0

  const leftWheel = car.localToWorld(
    new THREE.Vector3(-0.7, 0.12, -0.82)
  )

  const rightWheel = car.localToWorld(
    new THREE.Vector3(-0.7, 0.12, 0.82)
  )

  skidPositions.push(
    leftWheel.x, leftWheel.y, leftWheel.z,
    rightWheel.x, rightWheel.y, rightWheel.z
  )

  const maxValues = MAX_SKID_POINTS * 3

  while (skidPositions.length > maxValues) {
    skidPositions.splice(0, 6)
  }

  skidArray.fill(0)

  for (let i = 0; i < skidPositions.length; i++) {
    skidArray[i] = skidPositions[i]
  }

  skidGeometry.attributes.position.needsUpdate = true
  skidGeometry.setDrawRange(0, skidPositions.length / 3)
}

// ============================================
// AUDIO ENGINE
// ============================================

let audioContext = null

let engineOscillator = null
let harmonicOscillator = null
let superchargerOscillator = null
let tireOscillator = null

let engineGain = null
let harmonicGain = null
let superchargerGain = null
let tireGain = null

let engineFilter = null
let superchargerFilter = null
let tireFilter = null

function startAudio() {
  if (audioStarted) {
    if (audioContext?.state === 'suspended') {
      audioContext.resume()
    }
    return
  }

  audioStarted = true

  try {
    audioContext = new (
      window.AudioContext || window.webkitAudioContext
    )()

    // Main engine tone
    engineOscillator = audioContext.createOscillator()
    engineOscillator.type = 'triangle'

    engineFilter = audioContext.createBiquadFilter()
    engineFilter.type = 'lowpass'
    engineFilter.frequency.value = 550
    engineFilter.Q.value = 0.8

    engineGain = audioContext.createGain()
    engineGain.gain.value = 0.0001

    engineOscillator.connect(engineFilter)
    engineFilter.connect(engineGain)
    engineGain.connect(audioContext.destination)

    engineOscillator.start()

    // Engine harmonics
    harmonicOscillator = audioContext.createOscillator()
    harmonicOscillator.type = 'sawtooth'

    harmonicGain = audioContext.createGain()
    harmonicGain.gain.value = 0.0001

    harmonicOscillator.connect(harmonicGain)
    harmonicGain.connect(engineFilter)
    harmonicOscillator.start()

    // Supercharger whine
    superchargerOscillator = audioContext.createOscillator()
    superchargerOscillator.type = 'sine'

    superchargerFilter = audioContext.createBiquadFilter()
    superchargerFilter.type = 'bandpass'
    superchargerFilter.frequency.value = 1200
    superchargerFilter.Q.value = 1.2

    superchargerGain = audioContext.createGain()
    superchargerGain.gain.value = 0.0001

    superchargerOscillator.connect(superchargerFilter)
    superchargerFilter.connect(superchargerGain)
    superchargerGain.connect(audioContext.destination)

    superchargerOscillator.start()

    // Tire squeal
    tireOscillator = audioContext.createOscillator()
    tireOscillator.type = 'sawtooth'

    tireFilter = audioContext.createBiquadFilter()
    tireFilter.type = 'bandpass'
    tireFilter.frequency.value = 1500
    tireFilter.Q.value = 2

    tireGain = audioContext.createGain()
    tireGain.gain.value = 0.0001

    tireOscillator.connect(tireFilter)
    tireFilter.connect(tireGain)
    tireGain.connect(audioContext.destination)

    tireOscillator.start()

    document.querySelector('#audio-notice').style.display = 'none'
  } catch (error) {
    console.warn('GREENLINE audio could not start:', error)
  }
}

function updateAudio() {
  if (!audioStarted || !audioContext) return

  const physics = car.userData.physics || {}

  const speed = Math.abs(physics.speed || 0)
  const kmh = speed * 3.6

  const throttle = input.forward ? 1 : 0
  const drifting = Boolean(physics.drifting)

  // Smooth RPM calculation.
  const gearRatio =
    kmh < 35 ? 1.65 :
    kmh < 65 ? 1.3 :
    kmh < 100 ? 1.05 :
    kmh < 145 ? 0.86 : 0.72

  const rpm = clamp(
    900 + kmh * gearRatio * 31 + throttle * 500,
    850,
    6800
  )

  const baseFrequency = rpm / 30

  const now = audioContext.currentTime

  engineOscillator.frequency.setTargetAtTime(
    baseFrequency,
    now,
    0.08
  )

  harmonicOscillator.frequency.setTargetAtTime(
    baseFrequency * 2.02,
    now,
    0.1
  )

  engineFilter.frequency.setTargetAtTime(
    480 + (rpm / 6800) * 1150,
    now,
    0.12
  )

  engineGain.gain.setTargetAtTime(
    0.012 + throttle * 0.018 + (speed / 58) * 0.006,
    now,
    0.09
  )

  harmonicGain.gain.setTargetAtTime(
    0.002 + (rpm / 6800) * 0.004,
    now,
    0.12
  )

  // Softer supercharger: rises with RPM and throttle.
  superchargerOscillator.frequency.setTargetAtTime(
    350 + rpm * 0.55,
    now,
    0.12
  )

  superchargerFilter.frequency.setTargetAtTime(
    1000 + rpm * 0.3,
    now,
    0.12
  )

  superchargerGain.gain.setTargetAtTime(
    throttle ? 0.0015 + (rpm / 6800) * 0.004 : 0.0001,
    now,
    0.1
  )

  // Tire sound only while sliding.
  tireOscillator.frequency.setTargetAtTime(
    900 + speed * 30,
    now,
    0.08
  )

  tireGain.gain.setTargetAtTime(
    drifting ? clamp(speed / 58, 0, 1) * 0.025 : 0.0001,
    now,
    0.08
  )
}

// ============================================
// HUD
// ============================================

const speedElement = document.querySelector('#speed')
const speedFill = document.querySelector('#speed-fill')
const gearElement = document.querySelector('#gear')
const driftElement = document.querySelector('#drift-indicator')

function updateHUD() {
  const physics = car.userData.physics || {}

  const speed = Math.abs(physics.speed || 0)
  const kmh = Math.round(speed * 3.6)

  speedElement.textContent = kmh
  speedFill.style.width = `${clamp(kmh / 240 * 100, 0, 100)}%`

  let gear = 'N'

  if (speed > 0.5) {
    gear =
      kmh < 35 ? '1' :
      kmh < 65 ? '2' :
      kmh < 100 ? '3' :
      kmh < 145 ? '4' : '5'
  }

  gearElement.textContent = gear

  const drifting = Boolean(physics.drifting)

  driftElement.style.opacity = drifting ? '1' : '0.25'
  driftElement.style.color = drifting ? '#ff4a35' : '#ffffff'
}

// ============================================
// RESIZE
// ============================================

function handleResize() {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()

  renderer.setSize(window.innerWidth, window.innerHeight)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
}

window.addEventListener('resize', handleResize)

// ============================================
// GAME LOOP
// ============================================

const clock = new THREE.Clock()

let elapsedTime = 0

function animate() {
  requestAnimationFrame(animate)

  const dt = Math.min(clock.getDelta(), 0.04)
  elapsedTime += dt

  // Driving physics
  updateCar(car, input, dt)

  // Camera and effects
  updateCamera(dt)
  updateSkidMarks(dt)

  // Interface and audio
  updateHUD()
  updateAudio()

  renderer.render(scene, camera)
}

// ============================================
// START
// ============================================

document.querySelector('#loading-screen')?.remove()

document.querySelector('#camera-mode').textContent =
  cameraModes[cameraIndex].name

cameraPosition.copy(camera.position)
cameraTarget.copy(car.position)

animate()

console.log('GREENLINE 3.3 — GAME STARTED')
