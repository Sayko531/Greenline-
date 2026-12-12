import * as THREE from 'three'
import {
  terrainHeightAt,
  roadCurve,
  ROAD_HALF_WIDTH
} from './road.js'

// ============================================
// GREENLINE 3.4 — OPTIMIZED MOUNTAIN TERRAIN
// ============================================

export const environmentColliders = []

const WORLD_SIZE = 1800
const TERRAIN_SEGMENTS = 240
const TREE_COUNT = 1900
const ROCK_COUNT = 260

const clamp = THREE.MathUtils.clamp

function random(seed) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453123
  return value - Math.floor(value)
}

function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

// ============================================
// ROAD DISTANCE — REDUCED SAMPLE COUNT
// ============================================

const ROAD_SAMPLE_COUNT = 180
const roadSamples = roadCurve.getSpacedPoints(ROAD_SAMPLE_COUNT)

function distanceToRoad(x, z) {
  let bestSq = Infinity

  for (let i = 0; i < ROAD_SAMPLE_COUNT; i++) {
    const a = roadSamples[i]
    const b = roadSamples[i + 1]

    const dx = b.x - a.x
    const dz = b.z - a.z
    const lengthSq = dx * dx + dz * dz

    const t = lengthSq > 0
      ? clamp(
          ((x - a.x) * dx + (z - a.z) * dz) / lengthSq,
          0,
          1
        )
      : 0

    const px = a.x + dx * t
    const pz = a.z + dz * t

    const ox = x - px
    const oz = z - pz
    const distanceSq = ox * ox + oz * oz

    if (distanceSq < bestSq) bestSq = distanceSq
  }

  return Math.sqrt(bestSq)
}

// ============================================
// MOUNTAIN PEAKS
// ============================================

const mountainPeaks = [
  { x: -770, z: 650, h: 260, r: 155 },
  { x: -790, z: 100, h: 220, r: 145 },
  { x: -750, z: -620, h: 290, r: 165 },
  { x: -200, z: -770, h: 230, r: 150 },
  { x: 450, z: -760, h: 280, r: 165 },
  { x: 780, z: -430, h: 245, r: 150 },
  { x: 790, z: 180, h: 270, r: 160 },
  { x: 700, z: 690, h: 240, r: 155 },
  { x: 100, z: 790, h: 190, r: 145 }
]

// ============================================
// HEIGHT FUNCTIONS
// ============================================

export function mountainHeightAt(x, z, knownRoadDistance) {
  let height = 0

  const roadDistance =
    knownRoadDistance ?? distanceToRoad(x, z)

  const roadFade = smoothstep(75, 190, roadDistance)

  if (roadFade <= 0) return 0

  for (const peak of mountainPeaks) {
    const dx = x - peak.x
    const dz = z - peak.z
    const distanceSq = dx * dx + dz * dz

    const influence = Math.exp(
      -distanceSq / (2 * peak.r * peak.r)
    )

    height += peak.h * influence
  }

  return height * roadFade
}

export function worldHeightAt(x, z, knownRoadDistance) {
  const roadDistance =
    knownRoadDistance ?? distanceToRoad(x, z)

  return (
    terrainHeightAt(x, z) +
    mountainHeightAt(x, z, roadDistance)
  )
}

// ============================================
// TERRAIN COLORS
// ============================================

const grassA = new THREE.Color(0x526947)
const grassB = new THREE.Color(0x6d7850)
const grassC = new THREE.Color(0x344b39)
const rockA = new THREE.Color(0x77766e)
const rockB = new THREE.Color(0x555b59)
const dryGrass = new THREE.Color(0x827a50)

function createTerrainMesh() {
  const geometry = new THREE.PlaneGeometry(
    WORLD_SIZE,
    WORLD_SIZE,
    TERRAIN_SEGMENTS,
    TERRAIN_SEGMENTS
  )

  geometry.rotateX(-Math.PI / 2)

  const positions = geometry.attributes.position
  const colors = new Float32Array(positions.count * 3)

  const color = new THREE.Color()

  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i)
    const z = positions.getZ(i)

    // Calculate road distance once per vertex.
    const roadDistance = distanceToRoad(x, z)
    const mountain = mountainHeightAt(x, z, roadDistance)
    const y = terrainHeightAt(x, z) + mountain

    positions.setY(i, y)

    const noise =
      Math.sin(x * 0.018) * Math.cos(z * 0.015)

    const detail =
      Math.sin(x * 0.075 + z * 0.03) *
      Math.cos(z * 0.06 - x * 0.02)

    if (mountain > 65 || y > 42) {
      color.copy(random(i + 11) > 0.5 ? rockA : rockB)
    } else if (noise > 0.15) {
      color.copy(grassB)
    } else if (noise < -0.3) {
      color.copy(grassC)
    } else if (detail > 0.55) {
      color.copy(dryGrass)
    } else {
      color.copy(grassA)
    }

    color.multiplyScalar(0.9 + random(i + 50) * 0.2)

    const offset = i * 3
    colors[offset] = color.r
    colors[offset + 1] = color.g
    colors[offset + 2] = color.b
  }

  geometry.attributes.position.needsUpdate = true

  geometry.setAttribute(
    'color',
    new THREE.BufferAttribute(colors, 3)
  )

  geometry.computeVertexNormals()

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 0
  })

  const terrain = new THREE.Mesh(geometry, material)
  terrain.name = 'GREENLINE_MOUNTAIN_TERRAIN'
  terrain.receiveShadow = true
  terrain.frustumCulled = true

  return terrain
}

// ============================================
// MOUNTAIN COLLIDERS
// ============================================

function createMountainColliders() {
  for (const peak of mountainPeaks) {
    const roadDistance = distanceToRoad(peak.x, peak.z)

    // Keep mountain collision zones away from the road.
    if (roadDistance < 210) continue

    environmentColliders.push({
      x: peak.x,
      z: peak.z,
      radius: peak.r * 0.58,
      type: 'mountain'
    })
  }
}

// ============================================
// PINE FOREST
// ============================================

function createTrees() {
  const group = new THREE.Group()
  group.name = 'GREENLINE_DENSE_FOREST'

  const trunkGeometry = new THREE.CylinderGeometry(
    0.22, 0.42, 5.5, 7
  )

  const trunkMaterial = new THREE.MeshStandardMaterial({
    color: 0x59402b,
    roughness: 1
  })

  const crownGeometry = new THREE.ConeGeometry(1, 1, 8)

  const crownMaterials = [
    new THREE.MeshStandardMaterial({ color: 0x203e2b, roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: 0x2b5033, roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: 0x3c603b, roughness: 1 })
  ]

  const trunks = new THREE.InstancedMesh(
    trunkGeometry,
    trunkMaterial,
    TREE_COUNT
  )

  const crowns = crownMaterials.map(material =>
    new THREE.InstancedMesh(
      crownGeometry,
      material,
      TREE_COUNT * 3
    )
  )

  const dummy = new THREE.Object3D()
  const crownCounts = [0, 0, 0]

  let trunkCount = 0
  let attempts = 0

  while (trunkCount < TREE_COUNT && attempts < TREE_COUNT * 12) {
    const i = attempts++

    const x = (random(i * 3 + 1) - 0.5) * WORLD_SIZE
    const z = (random(i * 3 + 2) - 0.5) * WORLD_SIZE

    const roadDistance = distanceToRoad(x, z)

    if (roadDistance < ROAD_HALF_WIDTH + 20) continue

    const scale = 0.85 + random(i * 3 + 3) * 1.25
    const groundY = worldHeightAt(x, z, roadDistance)
    const trunkHeight = 5.5 * scale

    dummy.position.set(
      x,
      groundY + trunkHeight / 2,
      z
    )

    dummy.rotation.set(
      0,
      random(i + 20) * Math.PI * 2,
      0
    )

    dummy.scale.setScalar(scale)
    dummy.updateMatrix()

    trunks.setMatrixAt(trunkCount, dummy.matrix)

    const crownType = Math.floor(random(i + 30) * 3)

    for (let layer = 0; layer < 3; layer++) {
      const crownMesh = crowns[crownType]
      const crownIndex = crownCounts[crownType]++

      const layerScale = scale * (1 - layer * 0.19)

      dummy.position.set(
        x,
        groundY + trunkHeight * 0.65 + layer * 1.65 * scale,
        z
      )

      dummy.rotation.set(
        0,
        random(i + layer * 7) * 0.2,
        0
      )

      dummy.scale.set(
        3.2 * layerScale,
        4.8 * layerScale,
        3.2 * layerScale
      )

      dummy.updateMatrix()
      crownMesh.setMatrixAt(crownIndex, dummy.matrix)
    }

    // Only nearby trees need runtime collision checks.
    if (roadDistance < 105) {
      environmentColliders.push({
        x,
        z,
        radius: 1.5 * scale,
        type: 'tree'
      })
    }

    trunkCount++
  }

  trunks.count = trunkCount
  trunks.instanceMatrix.needsUpdate = true
  group.add(trunks)

  crowns.forEach((mesh, index) => {
    mesh.count = crownCounts[index]
    mesh.instanceMatrix.needsUpdate = true
    group.add(mesh)
  })

  return group
}

// ============================================
// ROCKS
// ============================================

function createRocks() {
  const group = new THREE.Group()
  group.name = 'GREENLINE_ROCKS'

  const geometry = new THREE.DodecahedronGeometry(1, 1)

  const material = new THREE.MeshStandardMaterial({
    color: 0x777873,
    roughness: 1,
    flatShading: true
  })

  const rocks = new THREE.InstancedMesh(
    geometry,
    material,
    ROCK_COUNT
  )

  const dummy = new THREE.Object3D()

  let count = 0
  let attempts = 0

  while (count < ROCK_COUNT && attempts < ROCK_COUNT * 8) {
    const i = attempts++

    const x = (random(i * 7 + 1) - 0.5) * WORLD_SIZE
    const z = (random(i * 7 + 2) - 0.5) * WORLD_SIZE

    const roadDistance = distanceToRoad(x, z)

    if (roadDistance < ROAD_HALF_WIDTH + 27) continue

    const scale = 1.5 + random(i * 7 + 3) * 5
    const y = worldHeightAt(x, z, roadDistance)

    dummy.position.set(x, y + scale * 0.35, z)

    dummy.rotation.set(
      random(i + 4),
      random(i + 5) * Math.PI * 2,
      random(i + 6)
    )

    dummy.scale.set(
      scale * 1.4,
      scale * 0.85,
      scale
    )

    dummy.updateMatrix()
    rocks.setMatrixAt(count, dummy.matrix)

    // Distant rocks remain visual-only.
    if (roadDistance < 115) {
      environmentColliders.push({
        x,
        z,
        radius: scale * 1.15,
        type: 'rock'
      })
    }

    count++
  }

  rocks.count = count
  rocks.instanceMatrix.needsUpdate = true
  group.add(rocks)

  return group
}

// ============================================
// CREATE TERRAIN
// ============================================

export function createTerrain() {
  environmentColliders.length = 0

  const group = new THREE.Group()
  group.name = 'GREENLINE_3_4_WORLD'

  createMountainColliders()

  group.add(createTerrainMesh())
  group.add(createTrees())
  group.add(createRocks())

  return group
}