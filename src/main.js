import * as THREE from 'three';
import { createEnvironment } from './environment.js';
import { createStructures } from './structures.js';
import { createProps } from './props.js';
import { createExplorerControls } from './controls.js';

const container = document.getElementById('canvas-container');
const loadingScreen = document.getElementById('loading-screen');
const modeLabel = document.getElementById('mode-label');
const crosshair = document.getElementById('crosshair');
const walkBtn = document.getElementById('toggle-walk-btn');

// 1. Renderer
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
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

// 3. Build World
const env = createEnvironment(scene, renderer);
const structures = createStructures(scene);
const props = createProps(scene);

// Default to Golden Hour
env.setTimeOfDay('golden', (mult) => structures.setBarLightIntensity(mult));

// 4. Controls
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

// 5. HUD Event Wiring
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

// Resize handling
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// 6. Animation Loop
const clock = new THREE.Clock();
let firstFrame = true;

function animate() {
  requestAnimationFrame(animate);
  const delta = clock.getDelta();
  const elapsed = clock.elapsedTime;

  explorer.update(delta);
  env.update(elapsed, delta);
  props.update(elapsed, delta, camera.position);

  renderer.render(scene, camera);

  if (firstFrame) {
    firstFrame = false;
    setTimeout(() => loadingScreen.classList.add('fade-out'), 250);
  }
}

animate();
