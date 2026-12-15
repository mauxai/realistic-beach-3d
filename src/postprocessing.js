import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/examples/jsm/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export function createPostProcessing(renderer, scene, camera) {
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const ssaoPass = new SSAOPass(
    scene,
    camera,
    window.innerWidth,
    window.innerHeight
  );
  ssaoPass.kernelRadius = 2.4;
  ssaoPass.minDistance = 0.001;
  ssaoPass.maxDistance = 0.085;
  composer.addPass(ssaoPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.24,
    0.45,
    0.88
  );
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  let quality = 'high'; // 'high' | 'medium'

  function setQuality(level) {
    quality = level;
    if (quality === 'high') {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      ssaoPass.enabled = true;
      bloomPass.enabled = true;
    } else {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
      ssaoPass.enabled = false;
      bloomPass.enabled = false;
    }
    setSize(window.innerWidth, window.innerHeight);
  }

  function setSize(w, h) {
    renderer.setSize(w, h);
    composer.setSize(w, h);
    ssaoPass.setSize(w, h);
    bloomPass.setSize(w, h);
  }

  function render() {
    if (quality === 'high') {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  return {
    render,
    setSize,
    setQuality,
    getQuality: () => quality,
  };
}
