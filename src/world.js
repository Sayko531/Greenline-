
import * as THREE from 'three'

import { createTerrain } from './terrain.js'
import {
  createRoad,
  roadSurfaceHeightAt,
  roadCurve
} from './road.js'
import { createCar } from './car.js'

// ============================================
// GREENLINE 3.2 — CINEMATIC WORLD
// ============================================

export function createWorld() {
  const scene = new THREE.Scene()
  scene.name = 'GREENLINE_3_2_WORLD'

  // SKY
  scene.background = new THREE.Color(0x9aabb5)

  scene.fog = new THREE.FogExp2(
    0x9aabb5,
    0.00072
  )

  // CAMERA
  const camera = new THREE.PerspectiveCamera(
    70,
    window.innerWidth / window.innerHeight,
    0.1,
    3000
  )

  // LIGHTING
  const hemisphere = new THREE.HemisphereLight(
    0xc9e4f2,
    0x344334,
    1.55
  )

  scene.add(hemisphere)

  const sun = new THREE.DirectionalLight(
    0xffe1b7,
    3.0
  )

  sun.position.set(-300, 500, 220)
  sun.castShadow = true

  sun.shadow.mapSize.set(2048, 2048)

  sun.shadow.camera.left = -220
  sun.shadow.camera.right = 220
  sun.shadow.camera.top = 220
  sun.shadow.camera.bottom = -220

  sun.shadow.camera.near = 1
  sun.shadow.camera.far = 1100
  sun.shadow.normalBias = 0.035

  scene.add(sun)

  const fill = new THREE.DirectionalLight(
    0x9bc9e5,
    0.75
  )

  fill.position.set(250, 180, -300)
  scene.add(fill)

  // WORLD
  const terrain = createTerrain()
  scene.add(terrain)

  const road = createRoad(scene)
  road.name = 'GREENLINE_ROAD'

  // CAR SPAWN ON ROAD
  const car = createCar()

  const spawnT = 0.006
  const spawnPoint = roadCurve.getPointAt(spawnT)
  const tangent = roadCurve.getTangentAt(spawnT).normalize()

  car.position.set(
    spawnPoint.x,
    roadSurfaceHeightAt(spawnPoint.x, spawnPoint.z),
    spawnPoint.z
  )

  car.rotation.y = Math.atan2(-tangent.z, tangent.x)

  scene.add(car)

  scene.userData.sun = sun
  scene.userData.terrain = terrain
  scene.userData.road = road

  return { scene, camera, car }
}
