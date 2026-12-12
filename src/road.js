
import * as THREE from 'three'

// ============================================
// GREENLINE 3.1 — FIXED MOUNTAIN TOUGE ROAD
// Asphalt / Hairpins / S-curves / Road markings
// ============================================

export const ROAD_WIDTH = 18
export const ROAD_HALF_WIDTH = ROAD_WIDTH / 2
export const ROAD_HEIGHT = 0.42

const SAMPLE_COUNT = 1800
const SHOULDER_WIDTH = 5

// ============================================
// TERRAIN HEIGHT
// ============================================

export function terrainHeightAt(x, z) {
  return (
    Math.sin(x * 0.0022) * 19 +
    Math.cos(z * 0.0025) * 16 +
    Math.sin((x + z) * 0.0018) * 13 +
    Math.sin(x * 0.006 + Math.sin(z * 0.002) * 2) * 5 +
    Math.cos(z * 0.005 + Math.cos(x * 0.002) * 2) * 4 +
    Math.sin((x - z) * 0.0012) * 8
  )
}

// ============================================
// ROUTE
// ============================================

const routePoints = [
  [-520, 0, 560],
  [-350, 0, 530],
  [-170, 0, 490],
  [20, 0, 530],
  [190, 0, 620],
  [360, 0, 590],
  [500, 0, 470],

  [540, 0, 280],
  [410, 0, 180],
  [210, 0, 210],
  [30, 0, 110],
  [80, 0, -60],

  [270, 0, -150],
  [470, 0, -260],
  [420, 0, -430],
  [230, 0, -510],

  [30, 0, -440],
  [-160, 0, -350],
  [-350, 0, -420],
  [-540, 0, -310],

  [-580, 0, -100],
  [-420, 0, 30],
  [-230, 0, -20],
  [-100, 0, 160],
  [-230, 0, 330],
  [-420, 0, 390]
]

const curvePoints = routePoints.map(([x, , z]) =>
  new THREE.Vector3(
    x,
    terrainHeightAt(x, z) + 0.65,
    z
  )
)

export const roadCurve = new THREE.CatmullRomCurve3(
  curvePoints,
  true,
  'centripetal',
  0.35
)

export const connectorCurve = roadCurve

// ============================================
// ROAD SAMPLES
// ============================================

const roadSamples = roadCurve.getSpacedPoints(SAMPLE_COUNT)

const roadSampleData = roadSamples.slice(0, SAMPLE_COUNT).map((p, i) => ({
  x: p.x,
  y: p.y,
  z: p.z,
  index: i
}))

// ============================================
// ROAD HEIGHT LOOKUP
// ============================================

export function roadSurfaceHeightAt(x, z) {
  let nearest = Infinity
  let nearestY = terrainHeightAt(x, z)
  let nearestIndex = 0

  for (let i = 0; i < roadSampleData.length; i += 8) {
    const p = roadSampleData[i]
    const dx = x - p.x
    const dz = z - p.z
    const d = dx * dx + dz * dz

    if (d < nearest) {
      nearest = d
      nearestY = p.y
      nearestIndex = i
    }
  }

  for (let offset = -8; offset <= 8; offset++) {
    const index =
      (nearestIndex + offset + SAMPLE_COUNT) % SAMPLE_COUNT

    const p = roadSampleData[index]
    const dx = x - p.x
    const dz = z - p.z
    const d = dx * dx + dz * dz

    if (d < nearest) {
      nearest = d
      nearestY = p.y
    }
  }

  const roadLimit = ROAD_HALF_WIDTH + SHOULDER_WIDTH

  if (nearest <= roadLimit * roadLimit) {
    return nearestY + ROAD_HEIGHT
  }

  return terrainHeightAt(x, z)
}

// ============================================
// ASPHALT TEXTURE
// ============================================

function createRoadTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512

  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#303234'
  ctx.fillRect(0, 0, 512, 512)

  for (let i = 0; i < 22000; i++) {
    const shade = 35 + Math.random() * 35

    ctx.fillStyle = `rgb(${shade},${shade},${shade})`
    ctx.fillRect(
      Math.random() * 512,
      Math.random() * 512,
      1 + Math.random() * 2,
      1 + Math.random() * 2
    )
  }

  const texture = new THREE.CanvasTexture(canvas)

  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(2, 90)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4

  return texture
}

// ============================================
// ROAD GEOMETRY
// ============================================

function createRoadGeometry(width, heightOffset = 0) {
  const positions = []
  const uvs = []
  const indices = []

  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    const t = i / SAMPLE_COUNT

    const point = roadCurve.getPointAt(t)
    const tangent = roadCurve.getTangentAt(t).normalize()

    const side = new THREE.Vector3(
      -tangent.z,
      0,
      tangent.x
    ).normalize()

    const left = point.clone().addScaledVector(side, width / 2)
    const right = point.clone().addScaledVector(side, -width / 2)

    positions.push(
      left.x, point.y + heightOffset, left.z,
      right.x, point.y + heightOffset, right.z
    )

    uvs.push(
      0, t * 90,
      1, t * 90
    )

    if (i < SAMPLE_COUNT) {
      const a = i * 2
      const b = a + 1
      const c = a + 2
      const d = a + 3

      // Corrected winding + DoubleSide material
      indices.push(a, b, c)
      indices.push(b, d, c)
    }
  }

  const geometry = new THREE.BufferGeometry()

  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3)
  )

  geometry.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(uvs, 2)
  )

  geometry.setIndex(indices)
  geometry.computeVertexNormals()

  return geometry
}

// ============================================
// ROAD EDGE LINES
// ============================================

function createRoadLine(scene, offset, color) {
  const points = []

  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    const t = i / SAMPLE_COUNT

    const point = roadCurve.getPointAt(t)
    const tangent = roadCurve.getTangentAt(t).normalize()

    const side = new THREE.Vector3(
      -tangent.z,
      0,
      tangent.x
    ).normalize()

    point.addScaledVector(side, offset)
    point.y += ROAD_HEIGHT + 0.09

    points.push(point)
  }

  const geometry = new THREE.BufferGeometry().setFromPoints(points)

  const material = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.95
  })

  const line = new THREE.LineLoop(geometry, material)
  scene.add(line)
}

// ============================================
// CENTER LINE
// ============================================

function createCenterLine(scene) {
  const points = []

  const dashCount = 260

  for (let i = 0; i < dashCount; i++) {
    const start = i / dashCount
    const end = start + 0.0025

    const a = roadCurve.getPointAt(start)
    const b = roadCurve.getPointAt(Math.min(end, 1))

    a.y += ROAD_HEIGHT + 0.11
    b.y += ROAD_HEIGHT + 0.11

    points.push(a, b)
  }

  const geometry = new THREE.BufferGeometry().setFromPoints(points)

  const material = new THREE.LineBasicMaterial({
    color: 0xf5d65b,
    transparent: true,
    opacity: 0.95
  })

  scene.add(new THREE.LineSegments(geometry, material))
}

// ============================================
// ROAD CREATION
// ============================================

export function createRoad(scene) {
  // Gravel shoulder
  const shoulderGeometry = createRoadGeometry(
    ROAD_WIDTH + SHOULDER_WIDTH * 2,
    -0.07
  )

  const shoulderMaterial = new THREE.MeshStandardMaterial({
    color: 0x625d52,
    roughness: 1,
    side: THREE.DoubleSide
  })

  const shoulders = new THREE.Mesh(
    shoulderGeometry,
    shoulderMaterial
  )

  shoulders.receiveShadow = true
  scene.add(shoulders)

  // Asphalt
  const roadGeometry = createRoadGeometry(ROAD_WIDTH, 0.02)

  const roadMaterial = new THREE.MeshStandardMaterial({
    map: createRoadTexture(),
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.02,
    side: THREE.DoubleSide
  })

  const road = new THREE.Mesh(roadGeometry, roadMaterial)

  road.receiveShadow = true
  road.castShadow = false

  scene.add(road)

  // White edges
  createRoadLine(
    scene,
    ROAD_HALF_WIDTH - 0.35,
    0xf0f0e9
  )

  createRoadLine(
    scene,
    -ROAD_HALF_WIDTH + 0.35,
    0xf0f0e9
  )

  // Yellow center markings
  createCenterLine(scene)

  return road
}
