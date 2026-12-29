/**
 * scene.js — Three.js exclusive module
 *
 * HCI / Multimedia concepts:
 * - Scene Graph: parent-child hierarchy (pivots → planet groups → meshes/moons)
 * - 60 FPS: lightweight primitives, capped pixel ratio, single update path
 */

import * as THREE from 'three';

import {
  enhanceRenderer,
  createPostProcessing,
  createStarfield,
  createSunVisuals,
  updateSunOcclusionFade,
  getSunFade,
  createTexturedPlanetMesh,
  createTexturedMoonMesh,
  createTexturedSaturnRings,
  createEarthClouds,
  loadCelestialTextures,
  applyLoadedTextures,
} from './sceneVisuals.js';

/** Earth year = 1 AU reference; inner linear, outer compressed to fit the scene. */
const AU_INNER_SCALE = 12;
const EARTH_ORBIT_SPEED = 0.35;

function auToOrbitRadius(au) {
  if (au <= 2) return au * AU_INNER_SCALE;
  return 2 * AU_INNER_SCALE + (au - 2) ** 0.62 * 16;
}

function orbitSpeedFromPeriod(periodYears) {
  return EARTH_ORBIT_SPEED / periodYears;
}

let timeScale = 1;
let orbitsVisible = true;

let cameraAnimation = null;
let pendingZoomAfterReset = null;
let gestureZoomBlockedUntil = 0;
const cameraLookOffset = new THREE.Vector3();
const defaultCameraPosition = new THREE.Vector3(0, 48, 95);
const defaultCameraLookAt = new THREE.Vector3(0, 0, 0);
const DEFAULT_CAMERA_FOV = 55;
const MIN_CAMERA_DISTANCE = 13;
const MAX_CAMERA_DISTANCE = 220;
/** Allow panning focus as far as the outermost orbit. */
const MAX_AIM_OFFSET = auToOrbitRadius(30.1) * 1.08;
const MAX_VERTICAL_AIM = 14;
const MAX_AIM_STEP_IDLE = 0.8;
const LOOK_OFFSET_LERP = 0.08;

function getViewCenter(out) {
  return out.copy(defaultCameraLookAt).add(cameraLookOffset);
}

/** Pan slowly toward the pointer. */
export function nudgeLookTowardAim(targetOffset) {
  if (!targetOffset) return;
  const step = _rayPoint.copy(targetOffset).sub(cameraLookOffset).multiplyScalar(LOOK_OFFSET_LERP);
  cameraLookOffset.add(step.clampLength(0, MAX_AIM_STEP_IDLE));
}

function blockGesturesFor(ms) {
  gestureZoomBlockedUntil = Math.max(gestureZoomBlockedUntil, performance.now() + ms);
}

/** Block zoom gestures during planet approach / reset animations. */
export function isGestureZoomBlocked() {
  if (performance.now() < gestureZoomBlockedUntil) return true;
  if (!cameraAnimation) return false;
  if (cameraAnimation.type === 'reset-home') return true;
  if (cameraAnimation.type === 'follow-planet' && !cameraAnimation.tracking) return true;
  return false;
}

const orbitalPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _planeHit = new THREE.Vector3();
const _rayPoint = new THREE.Vector3();

function createOrbitLine(radius) {
  const segments = 128;
  const points = [];
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(theta) * radius, 0, Math.sin(theta) * radius));
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const line = new THREE.LineLoop(geometry, material);
  line.visible = orbitsVisible;
  line.renderOrder = 1;
  return line;
}


/**
 * Scene Graph hierarchy:
 * Scene → pivot (orbital rotation) → group (radial offset) → planet mesh + moon children
 */
export function createScene(container) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020208);

  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  const camera = new THREE.PerspectiveCamera(55, width / height, 0.1, 500);
  camera.position.copy(defaultCameraPosition);
  camera.lookAt(defaultCameraLookAt);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  enhanceRenderer(renderer);
  container.appendChild(renderer.domElement);

  createStarfield(scene, renderer);

  const ambientLight = new THREE.AmbientLight(0x334466, 0.32);
  const hemisphereLight = new THREE.HemisphereLight(0x6688bb, 0x101018, 0.15);
  scene.add(ambientLight);
  scene.add(hemisphereLight);

  const sunGeometry = new THREE.SphereGeometry(4, 48, 48);
  const sunMaterial = new THREE.MeshStandardMaterial({
    color: 0xffcc33,
    emissive: 0xffaa00,
    emissiveIntensity: 1.2,
    roughness: 0.6,
  });
  const sunMesh = new THREE.Mesh(sunGeometry, sunMaterial);
  sunMesh.userData = {
    name: 'Sol',
    isPlanet: false,
    isSun: true,
    baseEmissive: 1.15,
    baseScale: 1,
  };
  scene.add(sunMesh);
  createSunVisuals(sunMesh);

  const sunLight = new THREE.PointLight(0xfff4dd, 3.2, 0, 0);
  sunLight.decay = 0;
  sunLight.position.set(0, 0, 0);
  scene.add(sunLight);

  const postProcessing = createPostProcessing(renderer, scene, camera);

  const planetMeshes = [];
  const moonMeshes = [];
  const orbitLines = [];
  const pivots = [];
  let earthCloudsMesh = null;
  let saturnRingsMesh = null;

  // Sizes and distances are compressed to fit the screen; start angles are arbitrary
  const celestialBodies = [
    {
      name: 'Mercurio', radius: 0.55, color: 0x9a9a9a, au: 0.39, periodYears: 0.24, startAngle: 0.9, moons: [],
    },
    {
      name: 'Venus', radius: 0.95, color: 0xe8cda0, au: 0.72, periodYears: 0.62, startAngle: 3.6, moons: [],
    },
    {
      name: 'Tierra', radius: 1.2, color: 0x4488ff, au: 1.0, periodYears: 1.0, startAngle: 5.3,
      moons: [{ name: 'Luna', radius: 0.32, color: 0xbbbbbb, distance: 2.4, periodDays: 27.3 }],
    },
    {
      name: 'Marte', radius: 0.75, color: 0xcc4422, au: 1.52, periodYears: 1.88, startAngle: 2.3,
      moons: [
        { name: 'Fobos', radius: 0.14, color: 0x886655, distance: 1.3, periodDays: 0.32 },
        { name: 'Deimos', radius: 0.1, color: 0x776655, distance: 1.9, periodDays: 1.26 },
      ],
    },
    {
      name: 'Júpiter', radius: 2.8, color: 0xc9a066, au: 5.2, periodYears: 11.86, startAngle: 3.55,
      moons: [
        { name: 'Ío', radius: 0.38, color: 0xffee88, distance: 4.2, periodDays: 1.77 },
        { name: 'Europa', radius: 0.34, color: 0xdde8ff, distance: 5.2, periodDays: 3.55 },
        { name: 'Ganímedes', radius: 0.42, color: 0xaa9977, distance: 6.4, periodDays: 7.15 },
        { name: 'Calisto', radius: 0.4, color: 0x665544, distance: 7.8, periodDays: 16.69 },
      ],
    },
    {
      name: 'Saturno', radius: 2.35, color: 0xe8d8a8, au: 9.5, periodYears: 29.46, startAngle: 0.2, rings: true,
      moons: [
        { name: 'Titán', radius: 0.4, color: 0xccaa66, distance: 6.5, periodDays: 15.95 },
        { name: 'Encélado', radius: 0.22, color: 0xeeeeff, distance: 4.8, periodDays: 1.37 },
        { name: 'Rea', radius: 0.28, color: 0xaaa999, distance: 5.8, periodDays: 4.52 },
      ],
    },
    {
      name: 'Urano', radius: 1.65, color: 0x88ccdd, au: 19.2, periodYears: 84.01, startAngle: 0.9,
      moons: [
        { name: 'Titania', radius: 0.26, color: 0x99aabb, distance: 3.6, periodDays: 8.71 },
        { name: 'Oberón', radius: 0.25, color: 0x8899aa, distance: 4.5, periodDays: 13.46 },
      ],
    },
    {
      name: 'Neptuno', radius: 1.55, color: 0x3355cc, au: 30.1, periodYears: 164.8, startAngle: 1.9,
      moons: [
        { name: 'Tritón', radius: 0.3, color: 0xbbccdd, distance: 3.8, periodDays: 5.88 },
      ],
    },
  ];

  const moonSpeedFromDays = (days) => (2 * Math.PI) / days * 0.12;

  for (const body of celestialBodies) {
    const orbitRadius = auToOrbitRadius(body.au);
    const orbitSpeed = orbitSpeedFromPeriod(body.periodYears);

    const pivot = new THREE.Object3D();
    pivot.rotation.y = body.startAngle;
    pivot.userData = { orbitSpeed };
    scene.add(pivot);
    pivots.push(pivot);

    const group = new THREE.Object3D();
    group.position.set(orbitRadius, 0, 0);
    pivot.add(group);

    const planetMesh = createTexturedPlanetMesh(body.radius, body.color, body.name);
    group.add(planetMesh);
    planetMeshes.push(planetMesh);

    if (body.name === 'Tierra') {
      earthCloudsMesh = createEarthClouds(group, body.radius);
    }

    if (body.rings) {
      saturnRingsMesh = createTexturedSaturnRings(body.radius);
      group.add(saturnRingsMesh);
    }

    for (const moon of body.moons) {
      const moonPivot = new THREE.Object3D();
      moonPivot.userData = { moonSpeed: moonSpeedFromDays(moon.periodDays) };
      group.add(moonPivot);

      const moonMesh = createTexturedMoonMesh(moon.radius, moon.color, moon.name);
      moonMesh.position.set(moon.distance, 0, 0);
      moonPivot.add(moonMesh);
      moonMeshes.push(moonMesh);
    }

    const orbitLine = createOrbitLine(orbitRadius);
    scene.add(orbitLine);
    orbitLines.push(orbitLine);
  }

  function update(delta) {
    const scaledDelta = delta * timeScale;

    for (const pivot of pivots) {
      pivot.rotation.y += pivot.userData.orbitSpeed * scaledDelta;
      for (const child of pivot.children) {
        for (const sub of child.children) {
          if (sub.userData.moonSpeed) {
            sub.rotation.y += sub.userData.moonSpeed * scaledDelta;
          }
        }
      }
    }

    sunMesh.rotation.y += 0.08 * scaledDelta;
    if (earthCloudsMesh) {
      earthCloudsMesh.rotation.y += 0.045 * scaledDelta;
    }

    updateSunOcclusionFade(sunMesh, cameraAnimation, delta, {
      ambientLight,
      hemisphereLight,
    });

    if (cameraAnimation?.type === 'follow-planet') {
      if (!cameraAnimation.tracking) {
        cameraAnimation.elapsed += delta;
      }
      const t = cameraAnimation.tracking
        ? 1
        : Math.min(cameraAnimation.elapsed / cameraAnimation.duration, 1);
      updateFollowPlanetCamera(camera, cameraAnimation, t);
    } else if (cameraAnimation?.type === 'reset-home') {
      cameraAnimation.elapsed += delta;
      const t = Math.min(cameraAnimation.elapsed / cameraAnimation.duration, 1);
      updateResetHomeCamera(camera, cameraAnimation, t);
    }
  }

  function resize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    postProcessing.resize(w, h);
  }

  loadCelestialTextures(renderer).then((textures) => {
    applyLoadedTextures(
      { planetMeshes, moonMeshes, sunMesh, earthCloudsMesh, saturnRingsMesh },
      textures
    );
  });

  const bodyMeshes = [...planetMeshes, sunMesh];

  return {
    scene,
    camera,
    renderer,
    planetMeshes,
    bodyMeshes,
    sunMesh,
    orbitLines,
    update,
    resize,
    render() {
      const followActive = cameraAnimation?.type === 'follow-planet';
      postProcessing.updateForView(camera, followActive, getSunFade(sunMesh));
      postProcessing.render();
    },
  };
}

export const TIME_SCALE_MIN = 0;
export const TIME_SCALE_MAX = 3;
export const TIME_SCALE_STEP = 0.5;
export const TIME_SCALE_DEFAULT = 1;

export function setTimeScale(scale) {
  const snapped = Math.round(scale * 2) / 2;
  timeScale = Math.max(TIME_SCALE_MIN, Math.min(TIME_SCALE_MAX, snapped));
}

export function getTimeScale() {
  return timeScale;
}

export function adjustTimeScale(step) {
  setTimeScale(timeScale + step);
  return timeScale;
}

export function formatTimeScaleLabel(scale = timeScale) {
  if (scale === 0) return '×0';
  return Number.isInteger(scale) ? `×${scale}` : `×${scale.toFixed(1)}`;
}

export function setOrbitsVisible(visible) {
  orbitsVisible = visible;
}

export function applyOrbitsVisible(orbitLines, visible) {
  setOrbitsVisible(visible);
  for (const line of orbitLines) {
    line.visible = visible;
  }
}

export function highlightPlanet(mesh, active) {
  if (!mesh || !mesh.material) return;

  if (mesh.userData.isSun) {
    if (active) {
      mesh.material.emissiveIntensity = 1.45;
      mesh.scale.setScalar(1.06);
    } else {
      mesh.material.emissiveIntensity = mesh.userData.baseEmissive;
      mesh.scale.setScalar(mesh.userData.baseScale);
    }
    return;
  }

  if (active) {
    mesh.material.emissive.set(0x4466aa);
    mesh.material.emissiveIntensity = mesh.material.map ? 0.18 : 0.35;
    mesh.scale.setScalar(1.08);
  } else {
    mesh.material.emissive.set(0x000000);
    mesh.material.emissiveIntensity = mesh.userData.baseEmissive;
    mesh.scale.setScalar(mesh.userData.baseScale);
  }
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function quadraticBezier(p0, p1, p2, t, out) {
  const u = 1 - t;
  out.set(
    u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    u * u * p0.z + 2 * u * t * p1.z + t * t * p2.z
  );
}

/** Camera pose orbiting a moving planet — recomputed every frame. */
function computeFollowCameraPosition(planetPos, out) {
  const fromSun = planetPos.clone().sub(defaultCameraLookAt);
  const orbitRadius = fromSun.length();

  if (orbitRadius < 0.001) {
    out.copy(planetPos).add(new THREE.Vector3(0, 5, 12));
    return;
  }

  fromSun.normalize();

  const side = new THREE.Vector3(-fromSun.z, 0, fromSun.x);
  if (side.lengthSq() < 0.001) side.set(0, 0, 1);
  side.normalize();

  const lift = new THREE.Vector3(0, 4, 0);
  const sunwardDist = orbitRadius * 0.22 + 7;
  const sideDist = Math.min(orbitRadius * 0.35, 6);

  out.copy(planetPos)
    .add(fromSun.clone().multiplyScalar(-sunwardDist))
    .add(side.multiplyScalar(sideDist))
    .add(lift);

  const minSunDist = 10;
  if (out.length() < minSunDist) {
    out.normalize().multiplyScalar(minSunDist);
  }
}

function updateFollowPlanetCamera(camera, anim, t) {
  const planetPos = _planeHit;
  anim.target.getWorldPosition(planetPos);

  computeFollowCameraPosition(planetPos, _rayPoint);

  if (!anim.tracking) {
    const eased = easeInOutCubic(t);
    camera.position.lerpVectors(anim.startPos, _rayPoint, eased);
    camera.lookAt(planetPos);

    camera.fov = THREE.MathUtils.lerp(anim.startFov, anim.endFov, eased);
    camera.updateProjectionMatrix();

    if (t >= 1) {
      anim.tracking = true;
      camera.position.copy(_rayPoint);
      camera.lookAt(planetPos);
    }
  } else {
    camera.position.lerp(_rayPoint, 0.14);
    camera.lookAt(planetPos);
  }
}

function accumulatePendingZoom(zoomDelta, aimOffset) {
  if (pendingZoomAfterReset) {
    pendingZoomAfterReset.zoomDelta += zoomDelta;
  } else {
    pendingZoomAfterReset = { zoomDelta, aimOffset };
  }
}

function updateResetHomeCamera(camera, anim, t) {
  const eased = easeInOutCubic(t);

  quadraticBezier(anim.startPos, anim.arcPos, anim.endPos, eased, _rayPoint);
  camera.position.copy(_rayPoint);

  _planeHit.copy(anim.startLookAt).lerp(anim.endLookAt, eased);
  camera.lookAt(_planeHit);

  camera.fov = THREE.MathUtils.lerp(anim.startFov, anim.endFov, eased);
  camera.updateProjectionMatrix();

  if (t >= 1) {
    camera.position.copy(anim.endPos);
    camera.lookAt(anim.endLookAt);
    camera.fov = anim.endFov;
    camera.updateProjectionMatrix();

    const pending = pendingZoomAfterReset;
    pendingZoomAfterReset = null;
    cameraAnimation = null;

    if (pending) {
      gestureZoomBlockedUntil = 0;
      applyGestureZoom(camera, pending.zoomDelta, pending.aimOffset);
    }
  }
}

function startResetHomeAnimation(camera, followTarget = null) {
  blockGesturesFor(1600);
  cameraLookOffset.set(0, 0, 0);
  const startPos = camera.position.clone();
  const endPos = defaultCameraPosition.clone();

  const startLookAt = new THREE.Vector3();
  if (followTarget) {
    followTarget.getWorldPosition(startLookAt);
  } else {
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    startLookAt.copy(startPos).add(dir.multiplyScalar(30));
  }

  const arcPos = startPos.clone().lerp(endPos, 0.38).add(new THREE.Vector3(0, 12, -8));

  cameraAnimation = {
    type: 'reset-home',
    startPos,
    endPos,
    arcPos,
    startLookAt,
    endLookAt: defaultCameraLookAt.clone(),
    startFov: camera.fov,
    endFov: DEFAULT_CAMERA_FOV,
    duration: 1.4,
    elapsed: 0,
  };
}

export function isFollowingPlanet() {
  return cameraAnimation?.type === 'follow-planet';
}

export function isPlanetFollowTracking() {
  return cameraAnimation?.type === 'follow-planet' && cameraAnimation.tracking;
}

export function getFollowedPlanetMesh() {
  return cameraAnimation?.type === 'follow-planet' ? cameraAnimation.target : null;
}

export function getFollowedPlanetName() {
  return cameraAnimation?.target?.userData?.name ?? null;
}

/**
 * Smooth zoom toward a planet, then keep tracking it as it orbits.
 */
export function animateCameraTo(camera, targetObject, durationMs = 1800) {
  pendingZoomAfterReset = null;
  cameraLookOffset.set(0, 0, 0);
  blockGesturesFor(durationMs + 600);
  cameraAnimation = {
    type: 'follow-planet',
    startPos: camera.position.clone(),
    target: targetObject,
    startFov: camera.fov,
    endFov: targetObject.userData.isSun ? 48 : 42,
    duration: durationMs / 1000,
    elapsed: 0,
    tracking: false,
  };
}

/** Voice / explicit reset: animate back to default view with the Sun centered. */
export function resetZoomView(camera) {
  if (cameraAnimation?.type === 'reset-home') return;

  if (isFollowingPlanet()) {
    const followTarget = cameraAnimation.target;
    pendingZoomAfterReset = null;
    startResetHomeAnimation(camera, followTarget);
    return;
  }

  const atDefault =
    camera.position.distanceTo(defaultCameraPosition) < 1 &&
    cameraLookOffset.lengthSq() < 0.01 &&
    Math.abs(camera.fov - DEFAULT_CAMERA_FOV) < 1;

  cameraLookOffset.set(0, 0, 0);

  if (atDefault) {
    camera.position.copy(defaultCameraPosition);
    camera.lookAt(defaultCameraLookAt);
    camera.fov = DEFAULT_CAMERA_FOV;
    camera.updateProjectionMatrix();
    return;
  }

  pendingZoomAfterReset = null;
  startResetHomeAnimation(camera, null);
}

/**
 * World point under the finger: planet surface hit, else orbital plane, else ray depth.
 */
export function computeRayFocusPoint(camera, raycaster, ndc, planetMeshes) {
  raycaster.setFromCamera(ndc, camera);

  const hits = raycaster.intersectObjects(planetMeshes, false);
  if (hits.length > 0) {
    return hits[0].point.clone();
  }

  if (raycaster.ray.intersectPlane(orbitalPlane, _planeHit)) {
    _planeHit.y = THREE.MathUtils.clamp(_planeHit.y, -MAX_VERTICAL_AIM, MAX_VERTICAL_AIM);
    return _planeHit.clone();
  }

  const depth = Math.max(50, camera.position.distanceTo(defaultCameraLookAt) * 0.75);
  const fallback = raycaster.ray.at(depth, _rayPoint.clone());
  fallback.y = THREE.MathUtils.clamp(fallback.y, -MAX_VERTICAL_AIM, MAX_VERTICAL_AIM);
  return fallback;
}

/**
 * World point being aimed at, kept within the outermost orbit.
 */
export function computeAimOffset(camera, raycaster, ndc, planetMeshes) {
  const finger = computeRayFocusPoint(camera, raycaster, ndc, planetMeshes);
  const offset = finger.sub(defaultCameraLookAt);

  offset.y = THREE.MathUtils.clamp(offset.y, -MAX_VERTICAL_AIM, MAX_VERTICAL_AIM);

  if (offset.length() > MAX_AIM_OFFSET) {
    offset.setLength(MAX_AIM_OFFSET);
  }

  return offset;
}

/** Dolly along the pointer's ray, so whatever is under the pointer stays under it. */
export function applyGestureZoom(camera, zoomDelta, aimPoint = null) {
  if (!zoomDelta) return;
  if (isGestureZoomBlocked()) return;

  if (isFollowingPlanet()) {
    accumulatePendingZoom(zoomDelta, aimPoint);
    const followTarget = cameraAnimation.target;
    startResetHomeAnimation(camera, followTarget);
    return;
  }

  if (cameraAnimation?.type === 'reset-home') {
    accumulatePendingZoom(zoomDelta, aimPoint);
    return;
  }

  if (cameraAnimation) return;

  const toTarget = _rayPoint.copy(aimPoint ?? getViewCenter(_planeHit)).sub(camera.position);
  // Stop in front of the target instead of flying through it
  const room = Math.max(toTarget.length() - MIN_CAMERA_DISTANCE, 0);
  camera.position.addScaledVector(toTarget.normalize(), Math.min(zoomDelta, room));

  const fromSun = _planeHit.copy(camera.position).sub(defaultCameraLookAt);
  fromSun.clampLength(MIN_CAMERA_DISTANCE, MAX_CAMERA_DISTANCE);
  camera.position.copy(defaultCameraLookAt).add(fromSun);

  // Same orientation as before: look where the view now meets the orbital plane
  const forward = camera.getWorldDirection(_rayPoint);
  const reach = forward.y < -0.05 ? Math.max(-camera.position.y / forward.y, 1) : 50;
  cameraLookOffset.copy(camera.position).addScaledVector(forward, reach).sub(defaultCameraLookAt);
}

/** Keep the last aim focus when idle (does not snap back to the Sun). */
export function maintainCameraLook(camera) {
  if (cameraAnimation) return;
  if (cameraLookOffset.lengthSq() < 0.001) {
    camera.lookAt(defaultCameraLookAt);
  } else {
    camera.lookAt(getViewCenter(_planeHit));
  }
}
