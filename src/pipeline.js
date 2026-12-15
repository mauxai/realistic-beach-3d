import * as THREE from 'three';

export function createMultiPassPipeline(renderer) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio, 2);

  // Pass 1: Refraction + DepthTexture
  const depthTexture = new THREE.DepthTexture(
    Math.floor(width * dpr),
    Math.floor(height * dpr)
  );
  depthTexture.type = THREE.UnsignedShortType;
  depthTexture.minFilter = THREE.NearestFilter;
  depthTexture.magFilter = THREE.NearestFilter;

  const refractionRT = new THREE.WebGLRenderTarget(
    Math.floor(width * dpr),
    Math.floor(height * dpr),
    {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      depthTexture,
    }
  );

  // Pass 2: Planar Reflection (half-res for 60 FPS)
  const reflectionRT = new THREE.WebGLRenderTarget(
    Math.max(256, Math.floor(width * dpr * 0.5)),
    Math.max(256, Math.floor(height * dpr * 0.5)),
    {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
    }
  );

  const reflectCamera = new THREE.PerspectiveCamera();
  const forward = new THREE.Vector3();
  const target = new THREE.Vector3();
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.04);

  let quality = 'high';

  function setQuality(level) {
    quality = level;
    setSize(window.innerWidth, window.innerHeight);
  }

  function setSize(w, h) {
    const curDpr = quality === 'high' ? Math.min(window.devicePixelRatio, 2) : Math.min(window.devicePixelRatio, 1.25);
    const rw = Math.max(1, Math.floor(w * curDpr));
    const rh = Math.max(1, Math.floor(h * curDpr));
    refractionRT.setSize(rw, rh);
    reflectionRT.setSize(Math.max(256, Math.floor(rw * 0.5)), Math.max(256, Math.floor(rh * 0.5)));
  }

  function renderPrePasses(rendererInstance, scene, camera, oceanMesh, setReflectionEnabled) {
    // Ensure ocean is hidden for both pre-passes (prevents feedback loop & captures seabed)
    const prevOceanVis = oceanMesh.visible;
    oceanMesh.visible = false;

    // Disable wet-sand reflection sampling during pre-passes to avoid feedback loops
    if (setReflectionEnabled) setReflectionEnabled(false);

    // 1. Refraction + Depth Pass
    const prevTarget = rendererInstance.getRenderTarget();
    rendererInstance.setRenderTarget(refractionRT);
    rendererInstance.clear();
    rendererInstance.render(scene, camera);

    // 2. Planar Reflection Pass (mirrored across y = 0)
    reflectCamera.fov = camera.fov;
    reflectCamera.aspect = camera.aspect;
    reflectCamera.near = camera.near;
    reflectCamera.far = camera.far;
    reflectCamera.updateProjectionMatrix();

    camera.getWorldDirection(forward);
    reflectCamera.position.set(camera.position.x, -camera.position.y, camera.position.z);
    forward.y = -forward.y;
    target.copy(reflectCamera.position).add(forward);
    reflectCamera.up.set(0, 1, 0);
    reflectCamera.lookAt(target);
    reflectCamera.updateMatrixWorld();

    rendererInstance.clippingPlanes = [clipPlane];
    rendererInstance.setRenderTarget(reflectionRT);
    rendererInstance.clear();
    rendererInstance.render(scene, reflectCamera);
    rendererInstance.clippingPlanes = [];

    // Restore
    rendererInstance.setRenderTarget(prevTarget);
    oceanMesh.visible = prevOceanVis;
    if (setReflectionEnabled) setReflectionEnabled(true);
  }

  return {
    refractionRT,
    reflectionRT,
    depthTexture,
    renderPrePasses,
    setSize,
    setQuality,
  };
}
