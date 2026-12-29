/**
 * sceneVisuals.js — Phase 1 visuals: textures, starfield, sun corona, bloom
 *
 * Planet textures: Solar System Scope (CC BY 4.0) — bundled in assets/textures/
 * Earth extras: Three.js examples (MIT)
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const TEX = new URL('../assets/textures/', import.meta.url).href;

export const PLANET_TEXTURE_FILES = {
  Mercurio: `${TEX}moon.jpg`,
  Venus: `${TEX}venus.jpg`,
  Tierra: `${TEX}earth.jpg`,
  Marte: `${TEX}mars.jpg`,
  Júpiter: `${TEX}jupiter.jpg`,
  Saturno: `${TEX}saturn.jpg`,
  Urano: `${TEX}uranus.jpg`,
  Neptuno: `${TEX}neptune.jpg`,
};

const MOON_TEXTURE_FILE = `${TEX}moon.jpg`;
const SUN_TEXTURE_FILE = `${TEX}sun.jpg`;
const STARS_TEXTURE_FILE = `${TEX}stars.jpg`;
const EARTH_CLOUDS_FILE = `${TEX}earth_clouds.png`;
const EARTH_NORMAL_FILE = `${TEX}earth_normal.jpg`;

const BLOOM_HOME = { strength: 0.36, threshold: 0.88, radius: 0.34 };
const BLOOM_ZOOM = { strength: 0.06, threshold: 0.995, radius: 0.2 };

let sunCoronaSprites = [];

const INNER_PLANETS = new Set(['Mercurio', 'Venus', 'Tierra', 'Marte']);
const SUN_FADE_LERP = 6;
const SUN_OPACITY_MIN = 0;
const SUN_HIDE_FADE = 0.45;
const CORONA_OPACITY_BASE = [0.75, 0.28];

function configureColorTexture(texture, renderer) {
  if (!texture) return texture;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() ?? 4;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return texture;
}

function loadTexture(loader, url, renderer) {
  return new Promise((resolve) => {
    loader.load(
      url,
      (tex) => resolve(configureColorTexture(tex, renderer)),
      undefined,
      (err) => {
        console.warn(`Texture failed: ${url}`, err);
        resolve(null);
      }
    );
  });
}

/** Ring brightness from the inner edge (left) to the outer edge (right). */
function createSaturnRingTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 512, 0);
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(0.12, 'rgba(180,150,110,0.15)');
  gradient.addColorStop(0.28, 'rgba(220,200,160,0.55)');
  gradient.addColorStop(0.45, 'rgba(255,240,200,0.75)');
  gradient.addColorStop(0.62, 'rgba(200,170,130,0.5)');
  gradient.addColorStop(0.82, 'rgba(160,130,100,0.25)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function enhanceRenderer(renderer) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
}

export function createPostProcessing(renderer, scene, camera) {
  // The composer's own render target has no antialiasing: orbits would look jagged
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));

  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    BLOOM_HOME.strength,
    BLOOM_HOME.radius,
    BLOOM_HOME.threshold
  );
  composer.addPass(bloom);

  const state = { ...BLOOM_HOME };

  return {
    composer,
    bloomPass: bloom,
    resize(width, height) {
      composer.setSize(width, height);
      bloom.resolution.set(width, height);
    },
    updateForView(camera, followActive, sunFade = 0) {
      const distFromSun = camera.position.length();
      const zoomedIn = followActive || distFromSun < 55;
      const target = zoomedIn ? BLOOM_ZOOM : BLOOM_HOME;
      const rate = 0.07;

      state.strength += (target.strength - state.strength) * rate;
      state.threshold += (target.threshold - state.threshold) * rate;
      state.radius += (target.radius - state.radius) * rate;

      bloom.strength = state.strength;
      bloom.threshold = state.threshold;
      bloom.radius = state.radius;

      if (sunFade >= SUN_HIDE_FADE) return;

      const fadeScale = 1 - sunFade;
      const coronaOpacity = (zoomedIn ? 0.22 : 0.75) * fadeScale;
      const glowOpacity = (zoomedIn ? 0.08 : 0.28) * fadeScale;
      if (sunCoronaSprites[0]?.visible) {
        sunCoronaSprites[0].material.opacity = coronaOpacity;
      }
      if (sunCoronaSprites[1]?.visible) {
        sunCoronaSprites[1].material.opacity = glowOpacity;
      }
    },
    render() {
      composer.render();
    },
  };
}

export function createStarfield(scene, renderer) {
  const loader = new THREE.TextureLoader();
  loader.load(STARS_TEXTURE_FILE, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.mapping = THREE.EquirectangularReflectionMapping;
    scene.background = tex;
  });

  const count = 4200;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const radius = 280;

  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const r = radius * (0.92 + Math.random() * 0.08);

    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);

    const tint = 0.72 + Math.random() * 0.28;
    colors[i * 3] = tint;
    colors[i * 3 + 1] = tint * (0.9 + Math.random() * 0.1);
    colors[i * 3 + 2] = 0.85 + Math.random() * 0.15;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size: 0.55,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });

  const stars = new THREE.Points(geometry, material);
  scene.add(stars);
  return stars;
}

function createCoronaTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255, 240, 180, 0.95)');
  gradient.addColorStop(0.25, 'rgba(255, 200, 80, 0.45)');
  gradient.addColorStop(0.55, 'rgba(255, 140, 40, 0.12)');
  gradient.addColorStop(1, 'rgba(255, 100, 0, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

export function createSunVisuals(sunMesh) {
  const coronaTex = createCoronaTexture();
  coronaTex.colorSpace = THREE.SRGBColorSpace;

  const corona = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: coronaTex,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    })
  );
  corona.scale.set(36, 36, 1);
  corona.renderOrder = -1;
  sunMesh.add(corona);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: coronaTex,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: 0.28,
    })
  );
  glow.scale.set(52, 52, 1);
  glow.renderOrder = -2;
  sunMesh.add(glow);

  sunCoronaSprites = [corona, glow];
  sunMesh.userData.sunFade = 0;
  return { corona, glow };
}

function getFollowTargetName(cameraAnimation) {
  return cameraAnimation?.type === 'follow-planet'
    ? cameraAnimation.target?.userData?.name
    : null;
}

/** The Sun only gets in the way, and is hidden, while following an inner planet. */
function computeSunFadeTarget(cameraAnimation) {
  if (!INNER_PLANETS.has(getFollowTargetName(cameraAnimation))) return 0;
  if (cameraAnimation.tracking) return 1;
  const approach = Math.min(cameraAnimation.elapsed / cameraAnimation.duration, 1);
  return 0.35 + approach * 0.65;
}

export function getSunFade(sunMesh) {
  return sunMesh?.userData?.sunFade ?? 0;
}

export function updateSunOcclusionFade(sunMesh, cameraAnimation, delta, lights = null) {
  if (!sunMesh?.material) return;

  const target = computeSunFadeTarget(cameraAnimation);
  const current = sunMesh.userData.sunFade ?? 0;
  const blend = 1 - Math.exp(-SUN_FADE_LERP * delta);
  sunMesh.userData.sunFade = current + (target - current) * blend;

  const fade = sunMesh.userData.sunFade;
  const hidden = fade >= SUN_HIDE_FADE;
  const mat = sunMesh.material;

  if (lights?.ambientLight) {
    lights.ambientLight.intensity = THREE.MathUtils.lerp(0.32, 0.72, fade);
  }
  if (lights?.hemisphereLight) {
    lights.hemisphereLight.intensity = THREE.MathUtils.lerp(0.15, 0.38, fade);
  }

  sunMesh.visible = !hidden;
  for (const sprite of sunCoronaSprites) {
    if (!sprite) continue;
    sprite.visible = !hidden;
  }

  if (hidden) {
    mat.transparent = true;
    mat.opacity = 0;
    mat.depthWrite = false;
    return;
  }

  const opacity = THREE.MathUtils.lerp(1, 0.12, fade);
  mat.transparent = opacity < 0.99;
  mat.opacity = opacity;
  mat.depthWrite = fade < 0.1;
  sunMesh.renderOrder = fade > 0.1 ? -5 : 0;

  if (fade < 0.05) {
    mat.emissiveIntensity = sunMesh.userData.baseEmissive ?? 1.15;
  }

  for (let i = 0; i < sunCoronaSprites.length; i++) {
    const sprite = sunCoronaSprites[i];
    if (!sprite?.material) continue;
    sprite.visible = true;
    sprite.material.opacity = CORONA_OPACITY_BASE[i] * (1 - fade);
  }
}

export function createTexturedPlanetMesh(radius, color, name) {
  const segments = radius >= 1.5 ? 56 : 48;
  const geometry = new THREE.SphereGeometry(radius, segments, segments);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData = {
    name,
    isPlanet: true,
    baseEmissive: 0,
    baseScale: 1,
    fallbackColor: color,
  };
  material.color.set(color);
  return mesh;
}

export function createTexturedMoonMesh(radius, color, name) {
  const geometry = new THREE.SphereGeometry(radius, 28, 28);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1,
    metalness: 0,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData = {
    name,
    isPlanet: false,
    baseEmissive: 0,
    baseScale: 1,
    fallbackColor: color,
  };
  material.color.set(color);
  return mesh;
}

export function createTexturedSaturnRings(planetRadius) {
  const inner = planetRadius * 1.35;
  const outer = planetRadius * 2.2;
  const geometry = new THREE.RingGeometry(inner, outer, 128);

  // RingGeometry maps textures flat across the disc; map them along the radius
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const r = Math.hypot(position.getX(i), position.getY(i));
    geometry.attributes.uv.setXY(i, (r - inner) / (outer - inner), 0.5);
  }

  const material = new THREE.MeshBasicMaterial({
    color: 0xc9b896,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });

  const rings = new THREE.Mesh(geometry, material);
  rings.rotation.x = Math.PI / 2;
  rings.userData.isSaturnRings = true;
  return rings;
}

function applySurfaceTexture(mesh, texture) {
  if (!mesh?.material) return false;
  const mat = mesh.material;
  if (!texture) {
    mat.map = null;
    mat.color.set(mesh.userData.fallbackColor ?? 0xffffff);
    mat.needsUpdate = true;
    return false;
  }
  mat.map = texture;
  mat.color.set(0xffffff);
  mat.emissive.set(0x000000);
  mat.emissiveIntensity = 0;
  mat.roughness = 0.88;
  mat.metalness = 0.03;
  mat.needsUpdate = true;
  return true;
}

export function createEarthClouds(parent, radius) {
  const geometry = new THREE.SphereGeometry(radius * 1.018, 56, 56);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const clouds = new THREE.Mesh(geometry, material);
  clouds.userData.isEarthClouds = true;
  parent.add(clouds);
  return clouds;
}

export async function loadCelestialTextures(renderer) {
  const loader = new THREE.TextureLoader();

  const [
    sun,
    moon,
    earthClouds,
    earthNormal,
    mercury,
    venus,
    earth,
    mars,
    jupiter,
    saturn,
    uranus,
    neptune,
  ] = await Promise.all([
    loadTexture(loader, SUN_TEXTURE_FILE, renderer),
    loadTexture(loader, MOON_TEXTURE_FILE, renderer),
    loadTexture(loader, EARTH_CLOUDS_FILE, renderer),
    loadTexture(loader, EARTH_NORMAL_FILE, renderer),
    loadTexture(loader, PLANET_TEXTURE_FILES.Mercurio, renderer),
    loadTexture(loader, PLANET_TEXTURE_FILES.Venus, renderer),
    loadTexture(loader, PLANET_TEXTURE_FILES.Tierra, renderer),
    loadTexture(loader, PLANET_TEXTURE_FILES.Marte, renderer),
    loadTexture(loader, PLANET_TEXTURE_FILES.Júpiter, renderer),
    loadTexture(loader, PLANET_TEXTURE_FILES.Saturno, renderer),
    loadTexture(loader, PLANET_TEXTURE_FILES.Urano, renderer),
    loadTexture(loader, PLANET_TEXTURE_FILES.Neptuno, renderer),
  ]);

  return {
    planets: {
      Mercurio: mercury,
      Venus: venus,
      Tierra: earth,
      Marte: mars,
      Júpiter: jupiter,
      Saturno: saturn,
      Urano: uranus,
      Neptuno: neptune,
    },
    moon,
    sun,
    saturnRing: createSaturnRingTexture(),
    earthClouds,
    earthNormal,
  };
}

export function applyLoadedTextures(sceneObjects, textures) {
  const { planetMeshes, sunMesh, earthCloudsMesh, saturnRingsMesh } = sceneObjects;

  if (textures.sun && sunMesh) {
    sunMesh.material.map = textures.sun;
    sunMesh.material.emissiveMap = textures.sun;
    sunMesh.material.color.set(0xffffff);
    sunMesh.material.emissive.set(0xffcc66);
    sunMesh.material.emissiveIntensity = 1.15;
    sunMesh.material.roughness = 0.55;
    sunMesh.material.needsUpdate = true;
  }

  for (const mesh of planetMeshes) {
    const name = mesh.userData.name;
    const tex = textures.planets[name];
    applySurfaceTexture(mesh, tex);

    if (name === 'Tierra' && textures.earthNormal && mesh.material) {
      mesh.material.normalMap = textures.earthNormal;
      mesh.material.normalScale.set(0.45, 0.45);
      mesh.material.roughness = 0.78;
    }
  }

  if (textures.moon) {
    for (const obj of sceneObjects.moonMeshes || []) {
      applySurfaceTexture(obj, textures.moon);
    }
  }

  if (textures.earthClouds && earthCloudsMesh) {
    earthCloudsMesh.material.map = textures.earthClouds;
    earthCloudsMesh.material.alphaMap = textures.earthClouds;
    earthCloudsMesh.material.needsUpdate = true;
  }

  if (textures.saturnRing && saturnRingsMesh) {
    saturnRingsMesh.material.map = textures.saturnRing;
    saturnRingsMesh.material.color.set(0xffffff);
    saturnRingsMesh.material.transparent = true;
    saturnRingsMesh.material.alphaTest = 0.04;
    saturnRingsMesh.material.opacity = 0.9;
    saturnRingsMesh.material.needsUpdate = true;
  }
}
