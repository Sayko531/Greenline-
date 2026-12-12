
import * as THREE from 'three'

import {
  roadSurfaceHeightAt,
  terrainHeightAt
} from './road.js'

import {
  environmentColliders,
  worldHeightAt
} from './terrain.js'

// ============================================
// GREENLINE 3.5 — COMPLETE CAR SYSTEM
// Original CYBER SPORT model preserved
// Improved suspension / terrain / collisions
// ============================================

const WHEEL_RADIUS = 0.67

const clamp = THREE.MathUtils.clamp
const lerp = THREE.MathUtils.lerp

// ============================================
// MATERIALS
// ============================================

const bodyMaterial = new THREE.MeshPhysicalMaterial({
  color: 0x414950,
  metalness: 0.88,
  roughness: 0.27,
  clearcoat: 0.9,
  clearcoatRoughness: 0.16
})

const darkMaterial = new THREE.MeshStandardMaterial({
  color: 0x101418,
  metalness: 0.7,
  roughness: 0.42
})

const carbonMaterial = new THREE.MeshStandardMaterial({
  color: 0x080b0e,
  metalness: 0.45,
  roughness: 0.55
})

const glassMaterial = new THREE.MeshPhysicalMaterial({
  color: 0x101e29,
  metalness: 0.45,
  roughness: 0.12,
  transparent: true,
  opacity: 0.84,
  clearcoat: 1
})

const chromeMaterial = new THREE.MeshStandardMaterial({
  color: 0x9da8b0,
  metalness: 1,
  roughness: 0.2
})

const tireMaterial = new THREE.MeshStandardMaterial({
  color: 0x101113,
  roughness: 0.95
})

const rimMaterial = new THREE.MeshStandardMaterial({
  color: 0x171d22,
  metalness: 0.92,
  roughness: 0.28
})

const cyanMaterial = new THREE.MeshStandardMaterial({
  color: 0x00dfff,
  emissive: 0x00bde8,
  emissiveIntensity: 2.3,
  metalness: 0.3,
  roughness: 0.25
})

const headlightMaterial = new THREE.MeshStandardMaterial({
  color: 0xe9fbff,
  emissive: 0xa8efff,
  emissiveIntensity: 3.5
})

const brakeLightMaterial = new THREE.MeshStandardMaterial({
  color: 0xff172c,
  emissive: 0xff0018,
  emissiveIntensity: 2.5
})

// ============================================
// HELPERS
// ============================================

function box(parent, name, size, position, material) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(...size),
    material
  )

  mesh.name = name
  mesh.position.set(...position)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)

  return mesh
}

function cylinder(
  parent,
  radiusTop,
  radiusBottom,
  height,
  position,
  material,
  segments = 16
) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(
      radiusTop,
      radiusBottom,
      height,
      segments
    ),
    material
  )

  mesh.position.set(...position)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)

  return mesh
}

// ============================================
// WHEELS
// ============================================

function createWheel(parent, x, z, front) {
  const pivot = new THREE.Group()
  pivot.position.set(x, WHEEL_RADIUS, z)
  parent.add(pivot)

  const wheel = new THREE.Group()
  pivot.add(wheel)

  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(
      WHEEL_RADIUS,
      WHEEL_RADIUS,
      0.42,
      32
    ),
    tireMaterial
  )

  tire.rotation.x = Math.PI / 2
  tire.castShadow = true
  wheel.add(tire)

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.43, 0.43, 0.445, 32),
    rimMaterial
  )

  rim.rotation.x = Math.PI / 2
  wheel.add(rim)

  for (const side of [-1, 1]) {
    const face = new THREE.Group()
    face.position.z = side * 0.23
    wheel.add(face)

    cylinder(
      face,
      0.14,
      0.14,
      0.035,
      [0, 0, 0],
      chromeMaterial,
      20
    )

    for (let i = 0; i < 10; i++) {
      const angle = i / 10 * Math.PI * 2

      const spoke = box(
        face,
        'RIM_SPOKE',
        [0.055, 0.36, 0.045],
        [
          Math.sin(angle) * 0.23,
          Math.cos(angle) * 0.23,
          0
        ],
        chromeMaterial
      )

      spoke.rotation.z = -angle
    }

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.37, 0.025, 8, 32),
      chromeMaterial
    )

    face.add(ring)
  }

  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.34, 0.035, 32),
    darkMaterial
  )

  disc.rotation.x = Math.PI / 2
  wheel.add(disc)

  const caliper = box(
    wheel,
    'BRAKE_CALIPER',
    [0.12, 0.25, 0.09],
    [0.31, 0.02, 0],
    brakeLightMaterial
  )

  caliper.castShadow = false

  return {
    pivot,
    wheel,
    front,
    x,
    z
  }
}

// ============================================
// SUPERCHARGER
// ============================================

function createSupercharger(parent) {
  const group = new THREE.Group()
  group.name = 'SUPERCHARGER'

  group.position.set(1.85, 1.99, 0)
  parent.add(group)

  const metal = new THREE.MeshStandardMaterial({
    color: 0x9ba8b1,
    metalness: 0.96,
    roughness: 0.19
  })

  const black = new THREE.MeshStandardMaterial({
    color: 0x11171c,
    metalness: 0.8,
    roughness: 0.3
  })

  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.32, 0.72),
    metal
  )

  housing.position.set(0, 0.08, 0)
  housing.castShadow = true
  group.add(housing)

  const intake = new THREE.Mesh(
    new THREE.CylinderGeometry(0.23, 0.3, 0.48, 24),
    black
  )

  intake.rotation.z = Math.PI / 2
  intake.position.set(0.1, 0.4, 0)
  group.add(intake)

  const pulley = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.13, 32),
    black
  )

  pulley.rotation.x = Math.PI / 2
  pulley.position.set(-0.1, 0.1, 0.39)
  group.add(pulley)

  const pulleyCenter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.15, 20),
    metal
  )

  pulleyCenter.rotation.x = Math.PI / 2
  pulleyCenter.position.copy(pulley.position)
  group.add(pulleyCenter)

  const belt = new THREE.Mesh(
    new THREE.TorusGeometry(0.27, 0.035, 8, 32),
    black
  )

  belt.position.set(-0.1, 0.1, 0.39)
  group.add(belt)

  const support = box(
    group,
    'SUPERCHARGER_SUPPORT',
    [0.7, 0.08, 0.65],
    [0, -0.13, 0],
    black
  )

  support.castShadow = false

  return {
    group,
    pulley,
    pulleyCenter
  }
}

// ============================================
// SMOKE
// ============================================

function createSmokeSystem(parent) {
  const particles = []
  const geometry = new THREE.SphereGeometry(0.22, 7, 7)

  for (let i = 0; i < 32; i++) {
    const material = new THREE.MeshBasicMaterial({
      color: 0xb9c2c8,
      transparent: true,
      opacity: 0,
      depthWrite: false
    })

    const mesh = new THREE.Mesh(geometry, material)
    mesh.visible = false
    mesh.frustumCulled = false

    parent.add(mesh)

    particles.push({
      mesh,
      velocity: new THREE.Vector3(),
      life: 0,
      maxLife: 1
    })
  }

  return particles
}

// ============================================
// EXHAUST
// ============================================

function createExhaust(parent, x, z) {
  const group = new THREE.Group()
  group.position.set(x, 0.55, z)
  parent.add(group)

  const outerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.15, 0.85, 10),
    new THREE.MeshBasicMaterial({
      color: 0x13aaff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    })
  )

  outerFlame.rotation.z = Math.PI / 2
  outerFlame.position.x = -0.4
  outerFlame.visible = false
  group.add(outerFlame)

  const innerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.085, 0.52, 8),
    new THREE.MeshBasicMaterial({
      color: 0xdafaff,
      transparent: true,
      opacity: 0.95,
      depthWrite: false
    })
  )

  innerFlame.rotation.z = Math.PI / 2
  innerFlame.position.x = -0.34
  innerFlame.visible = false
  group.add(innerFlame)

  return {
    group,
    flame: outerFlame,
    innerFlame,
    timer: 0
  }
}

// ============================================
// CREATE CAR
// ============================================

export function createCar() {
  const car = new THREE.Group()
  car.name = 'GREENLINE_CYBER_SPORT'

  const visual = new THREE.Group()
  car.add(visual)

  // Body
  box(
    visual,
    'MAIN_BODY',
    [5.9, 1.05, 2.55],
    [0, 1.35, 0],
    bodyMaterial
  )

  box(
    visual,
    'LOWER_CHASSIS',
    [5.6, 0.32, 2.65],
    [0, 0.88, 0],
    carbonMaterial
  )

  box(
    visual,
    'HOOD',
    [1.8, 0.18, 2.45],
    [2.05, 1.85, 0],
    bodyMaterial
  )

  box(
    visual,
    'FRONT_BUMPER',
    [0.35, 0.48, 2.8],
    [3.02, 1.12, 0],
    darkMaterial
  )

  box(
    visual,
    'REAR_BUMPER',
    [0.35, 0.48, 2.8],
    [-3.02, 1.12, 0],
    darkMaterial
  )

  for (const side of [-1, 1]) {
    box(
      visual,
      'CARBON_SIDE_SKIRT',
      [4.5, 0.16, 0.18],
      [0, 0.72, side * 1.34],
      carbonMaterial
    )
  }

  // Cabin
  const cabin = new THREE.Group()
  cabin.position.set(-0.35, 2.02, 0)
  visual.add(cabin)

  box(
    cabin,
    'ROOF',
    [2.35, 0.22, 1.95],
    [0, 0.78, 0],
    bodyMaterial
  )

  const windshield = box(
    cabin,
    'WINDSHIELD',
    [0.12, 1.05, 1.95],
    [1.02, 0.25, 0],
    glassMaterial
  )

  windshield.rotation.z = -0.28

  const rearGlass = box(
    cabin,
    'REAR_GLASS',
    [0.12, 0.95, 1.9],
    [-1.02, 0.22, 0],
    glassMaterial
  )

  rearGlass.rotation.z = 0.28

  for (const side of [-1, 1]) {
    box(
      cabin,
      'SIDE_WINDOW',
      [1.75, 0.75, 0.055],
      [0, 0.25, side * 0.99],
      glassMaterial
    )

    box(
      visual,
      'SIDE_MIRROR',
      [0.42, 0.16, 0.22],
      [1.15, 2.15, side * 1.35],
      darkMaterial
    )
  }

  // Aero
  box(
    visual,
    'FRONT_CARBON_SPLITTER',
    [0.75, 0.09, 3.05],
    [3.15, 0.78, 0],
    carbonMaterial
  )

  box(
    visual,
    'REAR_DIFFUSER',
    [0.8, 0.12, 2.6],
    [-3.12, 0.76, 0],
    carbonMaterial
  )

  box(
    visual,
    'SPOILER',
    [0.38, 0.12, 2.9],
    [-2.65, 2.5, 0],
    carbonMaterial
  )

  for (const side of [-1, 1]) {
    box(
      visual,
      'SPOILER_SUPPORT',
      [0.13, 0.65, 0.12],
      [-2.5, 2.18, side * 0.75],
      chromeMaterial
    )
  }

  // Lights
  for (const side of [-1, 1]) {
    box(
      visual,
      'CYAN_HEADLIGHT',
      [0.08, 0.22, 0.72],
      [3.12, 1.58, side * 0.83],
      headlightMaterial
    )

    box(
      visual,
      'REAR_LED',
      [0.08, 0.17, 0.78],
      [-3.17, 1.53, side * 0.78],
      brakeLightMaterial
    )

    box(
      visual,
      'CYAN_SIDE_LED',
      [2.8, 0.055, 0.045],
      [0, 0.9, side * 1.4],
      cyanMaterial
    )
  }

  // Supercharger
  const supercharger = createSupercharger(visual)

  // Dashboard
  const dashboard = box(
    visual,
    'DASHBOARD',
    [1.1, 0.22, 1.75],
    [1.1, 2.0, 0],
    darkMaterial
  )

  dashboard.castShadow = false

  const steeringGroup = new THREE.Group()
  steeringGroup.position.set(0.85, 2.05, 0.48)
  visual.add(steeringGroup)

  const steeringWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.31, 0.045, 8, 24),
    darkMaterial
  )

  steeringWheel.rotation.y = Math.PI / 2
  steeringGroup.add(steeringWheel)

  box(
    steeringGroup,
    'STEERING_CENTER',
    [0.12, 0.12, 0.12],
    [0, 0, 0],
    chromeMaterial
  )

  for (const side of [-1, 1]) {
    box(
      visual,
      'SPORT_SEAT',
      [0.55, 0.85, 0.65],
      [-0.5, 1.9, side * 0.48],
      darkMaterial
    )
  }

  // Wheels
  const wheels = [
    createWheel(visual, 1.85, 1.22, true),
    createWheel(visual, 1.85, -1.22, true),
    createWheel(visual, -1.9, 1.22, false),
    createWheel(visual, -1.9, -1.22, false)
  ]

  // Exhausts
  const exhausts = [
    createExhaust(visual, -3.18, 0.72),
    createExhaust(visual, -3.18, -0.72)
  ]

  // Smoke
  const smokeParticles = createSmokeSystem(visual)

  // Headlights
  const headlights = []

  for (const side of [-1, 1]) {
    const light = new THREE.SpotLight(
      0xbdefff,
      22,
      95,
      Math.PI / 7,
      0.5,
      1.5
    )

    light.position.set(3.1, 1.65, side * 0.8)
    light.target.position.set(25, 0, side * 0.8)

    visual.add(light)
    visual.add(light.target)

    headlights.push(light)
  }

  // Physics
  car.userData.physics = {
    speed: 0,
    heading: 0,
    velocityX: 0,
    velocityZ: 0,
    lateralSpeed: 0,
    steering: 0,
    throttle: 0,
    braking: false,
    handbrake: false,
    drifting: false,
    previousSpeed: 0,
    smokeTimer: 0,
    wheelSpin: 0,
    suspensionPitch: 0,
    suspensionRoll: 0
  }

  car.userData.wheels = wheels
  car.userData.visual = visual
  car.userData.steeringGroup = steeringGroup
  car.userData.smokeParticles = smokeParticles
  car.userData.exhausts = exhausts
  car.userData.headlights = headlights
  car.userData.supercharger = supercharger

  // Start position is set by world.js
  car.position.set(0, 1, 0)

  return car
}

// ============================================
// GROUND HEIGHT
// ============================================

function groundHeightAt(x, z) {
  const roadHeight = roadSurfaceHeightAt(x, z)
  const baseHeight = terrainHeightAt(x, z)

  // Raised road surface
  if (Math.abs(roadHeight - baseHeight) > 0.35) {
    return roadHeight
  }

  // Mountain / normal terrain
  return worldHeightAt(x, z)
}

// ============================================
// SMOKE UPDATE
// ============================================

function updateSmoke(car, dt, drifting) {
  const particles = car.userData.smokeParticles
  const physics = car.userData.physics

  for (const particle of particles) {
    if (particle.life <= 0) continue

    particle.life -= dt

    particle.mesh.position.addScaledVector(
      particle.velocity,
      dt
    )

    particle.velocity.y += dt * 0.8

    const alpha = clamp(
      particle.life / particle.maxLife,
      0,
      1
    )

    particle.mesh.material.opacity = alpha * 0.3

    const scale = 0.65 + (1 - alpha) * 2.3
    particle.mesh.scale.setScalar(scale)

    if (particle.life <= 0) {
      particle.mesh.visible = false
    }
  }

  if (!drifting) return

  physics.smokeTimer -= dt

  if (physics.smokeTimer > 0) return

  physics.smokeTimer = 0.045

  for (const wheel of car.userData.wheels.slice(2)) {
    const particle = particles.find(p => p.life <= 0)
    if (!particle) break

    const localPosition = new THREE.Vector3(
      wheel.x - 0.25,
      0.15,
      wheel.z
    )

    car.localToWorld(localPosition)
    particle.mesh.position.copy(localPosition)

    particle.velocity.set(
      -0.6 + (Math.random() - 0.5) * 1.4,
      0.8 + Math.random() * 1.1,
      (Math.random() - 0.5) * 1.8
    )

    particle.life = 0.8 + Math.random() * 0.45
    particle.maxLife = particle.life

    particle.mesh.material.opacity = 0.3
    particle.mesh.scale.setScalar(0.65)
    particle.mesh.visible = true
  }
}

// ============================================
// EXHAUST UPDATE
// ============================================

function updateExhaust(car, dt, accelerating) {
  for (const exhaust of car.userData.exhausts) {
    exhaust.timer = Math.max(0, exhaust.timer - dt)

    if (
      accelerating &&
      exhaust.timer <= 0 &&
      Math.random() < 0.035
    ) {
      exhaust.timer = 0.13 + Math.random() * 0.12
    }

    const visible = exhaust.timer > 0

    exhaust.flame.visible = visible
    exhaust.innerFlame.visible = visible

    if (visible) {
      const pulse = 0.8 + Math.random() * 0.35

      exhaust.flame.scale.setScalar(pulse)
      exhaust.innerFlame.scale.setScalar(pulse)
    }
  }
}

// ============================================
// COLLISIONS
// ============================================

function resolveCollisions(car, physics) {
  const carRadius = 2.1

  for (const obstacle of environmentColliders) {
    const dx = car.position.x - obstacle.x
    const dz = car.position.z - obstacle.z

    const obstacleRadius = obstacle.radius || 1
    const minDistance = carRadius + obstacleRadius

    const distanceSquared = dx * dx + dz * dz

    // Skip distant colliders
    if (distanceSquared >= minDistance * minDistance) {
      continue
    }

    const distance = Math.sqrt(distanceSquared)

    if (distance < 0.001) continue

    const nx = dx / distance
    const nz = dz / distance

    const overlap = minDistance - distance

    car.position.x += nx * overlap
    car.position.z += nz * overlap

    const velocityDot =
      physics.velocityX * nx +
      physics.velocityZ * nz

    if (velocityDot < 0) {
      physics.velocityX -= nx * velocityDot * 1.35
      physics.velocityZ -= nz * velocityDot * 1.35
    }

    physics.speed *= 0.72
  }
}

// ============================================
// SUSPENSION
// ============================================

function updateSuspension(car, dt) {
  const physics = car.userData.physics
  const wheels = car.userData.wheels

  const samples = wheels.map(wheel => {
    const local = new THREE.Vector3(
      wheel.x,
      0,
      wheel.z
    )

    car.localToWorld(local)

    return groundHeightAt(local.x, local.z)
  })

  const frontHeight = (samples[0] + samples[1]) / 2
  const rearHeight = (samples[2] + samples[3]) / 2
  const leftHeight = (samples[0] + samples[2]) / 2
  const rightHeight = (samples[1] + samples[3]) / 2

  const averageHeight =
    samples.reduce((sum, height) => sum + height, 0) / 4

  // Smooth body movement
  car.position.y = lerp(
    car.position.y,
    averageHeight,
    1 - Math.exp(-12 * dt)
  )

  // Independent wheel suspension
  for (let i = 0; i < wheels.length; i++) {
    const wheel = wheels[i]

    const targetY = clamp(
      WHEEL_RADIUS + samples[i] - averageHeight,
      0.48,
      0.86
    )

    wheel.pivot.position.y = lerp(
      wheel.pivot.position.y,
      targetY,
      1 - Math.exp(-18 * dt)
    )
  }

  // Pitch and roll
  const targetPitch = clamp(
    (rearHeight - frontHeight) * 0.09,
    -0.13,
    0.13
  )

  const targetRoll = clamp(
    (rightHeight - leftHeight) * 0.08,
    -0.12,
    0.12
  )

  physics.suspensionPitch = lerp(
    physics.suspensionPitch,
    targetPitch,
    1 - Math.exp(-8 * dt)
  )

  physics.suspensionRoll = lerp(
    physics.suspensionRoll,
    targetRoll,
    1 - Math.exp(-8 * dt)
  )
}

// ============================================
// CAR UPDATE
// ============================================

export function updateCar(car, input = {}, dt = 1 / 60) {
  if (!car || !car.userData.physics) return

  const physics = car.userData.physics
  const visual = car.userData.visual

  dt = clamp(dt, 0, 0.04)

  // ==========================================
  // INPUT
  // ==========================================

  const throttle = input.forward ? 1 : 0
  const reverse = input.backward ? 1 : 0

  const steeringInput =
    (input.right ? 1 : 0) -
    (input.left ? 1 : 0)

  const handbrake = !!input.handbrake

  physics.throttle = throttle
  physics.handbrake = handbrake
  physics.braking = reverse

  // ==========================================
  // ENGINE + SPEED
  // ==========================================

  const maxForwardSpeed = 58
  const maxReverseSpeed = 13

  if (throttle) {
    physics.speed += 20 * dt
  } else if (reverse && physics.speed > 1) {
    physics.speed -= 34 * dt
  } else if (reverse) {
    physics.speed -= 10 * dt
  } else {
    physics.speed *= Math.exp(-0.24 * dt)
  }

  if (throttle && physics.speed < 0) {
    physics.speed += 32 * dt
  }

  if (reverse && physics.speed > 0) {
    physics.speed -= 32 * dt
  }

  if (handbrake) {
    physics.speed *= Math.exp(-0.2 * dt)
  }

  physics.speed = clamp(
    physics.speed,
    -maxReverseSpeed,
    maxForwardSpeed
  )

  // ==========================================
  // STEERING
  // ==========================================

  physics.steering = lerp(
    physics.steering,
    steeringInput,
    1 - Math.exp(-6.5 * dt)
  )

  const speedFactor = clamp(
    Math.abs(physics.speed) / 16,
    0.12,
    1
  )

  const reverseDirection = physics.speed < -0.1 ? -1 : 1

  const turnRate =
    -physics.steering *
    speedFactor *
    1.45 *
    reverseDirection

  physics.heading += turnRate * dt

  // ==========================================
  // DIRECTION
  // ==========================================

  const forwardX = Math.cos(physics.heading)
  const forwardZ = -Math.sin(physics.heading)

  const rightX = Math.sin(physics.heading)
  const rightZ = Math.cos(physics.heading)

  const targetVelocityX = forwardX * physics.speed
  const targetVelocityZ = forwardZ * physics.speed

  // ==========================================
  // DRIFT PHYSICS
  // ==========================================

  const speed = Math.abs(physics.speed)

  const steeringDrift =
    Math.abs(physics.steering) > 0.58 &&
    speed > 15

  const driftInput =
    speed > 6 &&
    (handbrake || steeringDrift)

  const grip = driftInput ? 0.85 : 5.5

  physics.velocityX = lerp(
    physics.velocityX,
    targetVelocityX,
    1 - Math.exp(-grip * dt)
  )

  physics.velocityZ = lerp(
    physics.velocityZ,
    targetVelocityZ,
    1 - Math.exp(-grip * dt)
  )

  if (driftInput) {
    const driftStrength = handbrake ? 15 : 10

    physics.velocityX +=
      rightX * physics.steering * driftStrength * dt

    physics.velocityZ +=
      rightZ * physics.steering * driftStrength * dt
  }

  physics.lateralSpeed =
    physics.velocityX * rightX +
    physics.velocityZ * rightZ

  physics.drifting =
    driftInput &&
    (
      Math.abs(physics.lateralSpeed) > 0.65 ||
      handbrake
    )

  // ==========================================
  // MOVEMENT
  // ==========================================

  car.position.x += physics.velocityX * dt
  car.position.z += physics.velocityZ * dt

  car.rotation.y = physics.heading

  // World boundaries
  const worldLimit = 870

  if (Math.abs(car.position.x) > worldLimit) {
    car.position.x = clamp(
      car.position.x,
      -worldLimit,
      worldLimit
    )

    physics.velocityX *= -0.3
  }

  if (Math.abs(car.position.z) > worldLimit) {
    car.position.z = clamp(
      car.position.z,
      -worldLimit,
      worldLimit
    )

    physics.velocityZ *= -0.3
  }

  // ==========================================
  // COLLISIONS
  // ==========================================

  resolveCollisions(car, physics)

  // ==========================================
  // SUSPENSION
  // ==========================================

  updateSuspension(car, dt)

  // ==========================================
  // WHEEL ROTATION
  // ==========================================

  physics.wheelSpin += physics.speed * dt / WHEEL_RADIUS

  for (const wheel of car.userData.wheels) {
    if (wheel.front) {
      wheel.pivot.rotation.y = -physics.steering * 0.43
    }

    wheel.wheel.rotation.z = physics.wheelSpin
  }

  // ==========================================
  // STEERING WHEEL
  // ==========================================

  car.userData.steeringGroup.rotation.x =
    physics.steering * 0.55

  // ==========================================
  // SUPERCHARGER
  // ==========================================

  const supercharger = car.userData.supercharger

  supercharger.pulley.rotation.z +=
    (8 + Math.abs(physics.speed) * 0.7) * dt

  supercharger.pulleyCenter.rotation.z =
    supercharger.pulley.rotation.z

  // ==========================================
  // EXHAUST
  // ==========================================

  updateExhaust(
    car,
    dt,
    throttle && physics.speed > 8
  )

  // ==========================================
  // SMOKE
  // ==========================================

  updateSmoke(car, dt, physics.drifting)

  // ==========================================
  // BODY LEAN
  // ==========================================

  const acceleration =
    (physics.speed - physics.previousSpeed) /
    Math.max(dt, 0.001)

  const accelerationLean = clamp(
    acceleration * -0.001,
    -0.045,
    0.045
  )

  const driftLean = clamp(
    physics.lateralSpeed * -0.012,
    -0.12,
    0.12
  )

  // Combine suspension and driving movement
  visual.rotation.z = lerp(
    visual.rotation.z,
    physics.suspensionPitch + accelerationLean,
    1 - Math.exp(-7 * dt)
  )

  visual.rotation.x = lerp(
    visual.rotation.x,
    physics.suspensionRoll + driftLean,
    1 - Math.exp(-7 * dt)
  )

  // ==========================================
  // SAVE PREVIOUS SPEED
  // ==========================================

  physics.previousSpeed = physics.speed
}
