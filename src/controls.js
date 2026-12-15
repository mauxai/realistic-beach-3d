import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { getTerrainHeight, getShoreZ } from './environment.js';

export const CAMERA_PRESETS = {
  overview: {
    pos: new THREE.Vector3(-4, 14, 34),
    target: new THREE.Vector3(2, 2.2, -16),
  },
  bar: {
    pos: new THREE.Vector3(-12, 3.4, -13),
    target: new THREE.Vector3(-20, 2.2, -24),
  },
  volleyball: {
    pos: new THREE.Vector3(4, 3.6, -15),
    target: new THREE.Vector3(13, 2.0, -24),
  },
  pier: {
    pos: new THREE.Vector3(-24, 4.2, 16),
    target: new THREE.Vector3(-36, 1.2, 10),
  },
  shore: {
    pos: new THREE.Vector3(28, 2.4, 3),
    target: new THREE.Vector3(-12, 1.6, -4),
  },
};

export function createExplorerControls(camera, domElement, onModeChange) {
  const orbit = new OrbitControls(camera, domElement);
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.06;
  orbit.maxPolarAngle = Math.PI * 0.492;
  orbit.minDistance = 2.0;
  orbit.maxDistance = 150.0;

  let mode = 'orbit'; // 'orbit' | 'walk'
  const keys = new Set();

  // Walk state
  let yaw = 0;
  let pitch = 0;
  let vy = 0;
  let isGrounded = true;
  let walkBobTime = 0;
  let isDragging = false;
  let prevMouse = { x: 0, y: 0 };

  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const moveDir = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  // Pier walkable surface helper
  function getWalkSurfaceHeight(x, z) {
    const pierStartZ = getShoreZ(-36) - 5;
    const onMainPier = Math.abs(x - -36) < 1.8 && z >= pierStartZ && z <= pierStartZ + 30.2;
    const onPierHead =
      Math.abs(x - -36) < 3.7 && z >= pierStartZ + 29.8 && z <= pierStartZ + 33.6;
    if (onMainPier || onPierHead) {
      return 1.14;
    }
    return Math.max(-0.55, getTerrainHeight(x, z));
  }

  function setPreset(name) {
    const p = CAMERA_PRESETS[name];
    if (!p) return;

    if (mode === 'walk') {
      setMode('orbit');
    }
    camera.position.copy(p.pos);
    orbit.target.copy(p.target);
    orbit.update();
  }

  function setMode(nextMode) {
    mode = nextMode;
    if (mode === 'walk') {
      orbit.enabled = false;
      // Extract current camera yaw/pitch
      euler.setFromQuaternion(camera.quaternion, 'YXZ');
      yaw = euler.y;
      pitch = THREE.MathUtils.clamp(euler.x, -Math.PI * 0.42, Math.PI * 0.42);
      // Place player on ground if high in air
      const ground = getWalkSurfaceHeight(camera.position.x, camera.position.z);
      if (camera.position.y > ground + 6) {
        camera.position.set(0, getWalkSurfaceHeight(0, -10) + 1.75, -10);
      } else {
        camera.position.y = ground + 1.75;
      }
      vy = 0;
      isGrounded = true;
    } else {
      if (document.pointerLockElement === domElement) {
        document.exitPointerLock();
      }
      orbit.enabled = true;
      // Set orbit target slightly ahead of camera
      camera.getWorldDirection(forward);
      orbit.target.copy(camera.position).addScaledVector(forward, 12);
      orbit.target.y = Math.max(0.5, orbit.target.y);
      orbit.update();
    }
    if (onModeChange) onModeChange(mode);
  }

  function toggleMode() {
    setMode(mode === 'orbit' ? 'walk' : 'orbit');
  }

  // Keyboard listeners
  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'KeyM') {
      toggleMode();
    } else if (e.code === 'Space' && mode === 'walk' && isGrounded) {
      vy = 5.4;
      isGrounded = false;
    } else if (e.code === 'Digit1') {
      setPreset('overview');
    } else if (e.code === 'Digit2') {
      setPreset('bar');
    } else if (e.code === 'Digit3') {
      setPreset('volleyball');
    } else if (e.code === 'Digit4') {
      setPreset('pier');
    } else if (e.code === 'Digit5') {
      setPreset('shore');
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  // Mouse look for walk mode (Pointer Lock + Drag fallback)
  domElement.addEventListener('click', () => {
    if (mode === 'walk' && document.pointerLockElement !== domElement) {
      domElement.requestPointerLock?.();
    }
  });

  domElement.addEventListener('mousedown', (e) => {
    if (mode === 'walk') {
      isDragging = true;
      prevMouse = { x: e.clientX, y: e.clientY };
    }
  });

  window.addEventListener('mouseup', () => {
    isDragging = false;
  });

  window.addEventListener('mousemove', (e) => {
    if (mode !== 'walk') return;
    let dx = 0;
    let dy = 0;
    if (document.pointerLockElement === domElement) {
      dx = e.movementX;
      dy = e.movementY;
    } else if (isDragging) {
      dx = e.clientX - prevMouse.x;
      dy = e.clientY - prevMouse.y;
      prevMouse = { x: e.clientX, y: e.clientY };
    } else {
      return;
    }
    yaw -= dx * 0.0024;
    pitch = THREE.MathUtils.clamp(pitch - dy * 0.0024, -Math.PI * 0.44, Math.PI * 0.44);
  });

  // Initialize at overview
  setPreset('overview');

  function update(delta) {
    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const dt = Math.min(delta, 0.05);

    // Compute horizontal move input
    let fIn = 0;
    let rIn = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) fIn += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) fIn -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) rIn += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) rIn -= 1;

    if (mode === 'orbit') {
      if (fIn !== 0 || rIn !== 0 || keys.has('KeyQ') || keys.has('KeyE')) {
        camera.getWorldDirection(forward);
        forward.y = 0;
        if (forward.lengthSq() > 0.0001) forward.normalize();
        right.crossVectors(forward, camera.up).normalize();

        moveDir.set(0, 0, 0);
        moveDir.addScaledVector(forward, fIn);
        moveDir.addScaledVector(right, rIn);
        if (moveDir.lengthSq() > 0.001) moveDir.normalize();

        const speed = (sprint ? 24 : 11) * dt;
        camera.position.addScaledVector(moveDir, speed);
        orbit.target.addScaledVector(moveDir, speed);

        if (keys.has('KeyE')) {
          camera.position.y += speed * 0.6;
          orbit.target.y += speed * 0.6;
        }
        if (keys.has('KeyQ')) {
          camera.position.y -= speed * 0.6;
          orbit.target.y -= speed * 0.6;
        }
      }

      // Clamp orbit camera above terrain/water
      const minH = Math.max(0.45, getTerrainHeight(camera.position.x, camera.position.z) + 0.6);
      if (camera.position.y < minH) {
        camera.position.y = minH;
      }
      orbit.update();
    } else {
      // First-Person Walk Mode
      euler.set(pitch, yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(euler);

      forward.set(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      right.set(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);

      moveDir.set(0, 0, 0);
      moveDir.addScaledVector(forward, fIn);
      moveDir.addScaledVector(right, rIn);
      const isMoving = moveDir.lengthSq() > 0.001;
      if (isMoving) moveDir.normalize();

      const walkSpeed = (sprint ? 9.8 : 5.2) * dt;
      camera.position.x = THREE.MathUtils.clamp(camera.position.x + moveDir.x * walkSpeed, -85, 85);
      camera.position.z = THREE.MathUtils.clamp(camera.position.z + moveDir.z * walkSpeed, -75, 42);

      const surfaceY = getWalkSurfaceHeight(camera.position.x, camera.position.z);
      const eyeHeight = 1.75;

      if (!isGrounded) {
        vy -= 15.0 * dt;
        camera.position.y += vy * dt;
        if (camera.position.y <= surfaceY + eyeHeight) {
          camera.position.y = surfaceY + eyeHeight;
          vy = 0;
          isGrounded = true;
        }
      } else {
        if (isMoving) {
          walkBobTime += dt * (sprint ? 12 : 8);
        }
        const bob = isMoving ? Math.sin(walkBobTime) * 0.045 : 0;
        const targetY = surfaceY + eyeHeight + bob;
        camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, 0.22);
      }
    }
  }

  return {
    update,
    setMode,
    toggleMode,
    setPreset,
    getMode: () => mode,
  };
}
