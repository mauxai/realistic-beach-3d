import * as THREE from 'three';
import { loadAllAssets } from './assets.js';
import { createEnvironment } from './environment.js';
import { createStructures } from './structures.js';
import { createProps } from './props.js';
import { createExplorerControls } from './controls.js';
import { createPostProcessing } from './postprocessing.js';
import { createCoastalAudio } from './audio.js';

const container = document.getElementById('canvas-container');
const loadingScreen = document.getElementById('loading-screen');
const loadingProgress = document.getElementById('loading-progress');
const modeLabel = document.getElementById('mode-label');
const crosshair = document.getElementById('crosshair');
const walkBtn = document.getElementById('toggle-walk-btn');
const qualityBtn = document.getElementById('quality-btn');
const audioBtn = document.getElementById('audio-btn');

// 1. Renderer
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 0.96;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// 2. Scene & Camera
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  56,
  window.innerWidth / window.innerHeight,
  0.1,
  1600
);

async function init() {
  // 3. Load CC0 HDRI, PBR textures & glTF models
  const assets = await loadAllAssets(renderer, (pct) => {
    if (loadingProgress) {
      loadingProgress.textContent = `Loading HDRI sky, PBR textures & 3D models... ${pct}%`;
    }
  });

  // 4. Build World
  const env = createEnvironment(scene, renderer, assets);
  const structures = createStructures(scene, assets);
  const props = createProps(scene, assets);
  const post = createPostProcessing(renderer, scene, camera);
  const audio = createCoastalAudio();

  // Default to Golden Hour
  env.setTimeOfDay('golden', (mult) => structures.setBarLightIntensity(mult));

  // 5. Controls
  const explorer = createExplorerControls(camera, renderer.domElement, (mode) => {
    if (mode === 'walk') {
      modeLabel.textContent = 'First-Person Walk · Click to Look + WASD';
      walkBtn.textContent = 'Exit Walk Mode (M)';
      walkBtn.classList.add('walking');
      crosshair.classList.remove('hidden');
    } else {
      modeLabel.textContent = 'Explore Mode · Orbit + WASD';
      walkBtn.textContent = 'Walk on Beach (M)';
      walkBtn.classList.remove('walking');
      crosshair.classList.add('hidden');
    }
  });

  // 6. HUD Event Wiring
  const timeButtons = document.querySelectorAll('#time-buttons button');
  timeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      timeButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      env.setTimeOfDay(btn.dataset.time, (mult) => structures.setBarLightIntensity(mult));
    });
  });

  const presetButtons = document.querySelectorAll('#preset-buttons button');
  presetButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      presetButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      explorer.setPreset(btn.dataset.preset);
    });
  });

  walkBtn.addEventListener('click', () => {
    explorer.toggleMode();
  });

  qualityBtn.addEventListener('click', () => {
    const next = post.getQuality() === 'high' ? 'medium' : 'high';
    post.setQuality(next);
    env.setQuality(next);
    qualityBtn.textContent = next === 'high' ? 'Quality: High' : 'Quality: Med';
    qualityBtn.classList.toggle('active', next === 'high');
  });

  audioBtn.addEventListener('click', () => {
    const playing = audio.toggle();
    audioBtn.textContent = playing ? 'Sound: On' : 'Sound: Off';
    audioBtn.classList.toggle('active', playing);
  });

  // Resize handling
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    post.setSize(window.innerWidth, window.innerHeight);
  });

  // 7. Animation Loop
  const clock = new THREE.Clock();
  let firstFrame = true;

  function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    const elapsed = clock.elapsedTime;

    explorer.update(delta);
    env.update(elapsed);
    props.update(elapsed, delta, camera.position);

    post.render();

    if (firstFrame) {
      firstFrame = false;
      setTimeout(() => loadingScreen.classList.add('fade-out'), 250);
    }
  }

  animate();
}

init();
