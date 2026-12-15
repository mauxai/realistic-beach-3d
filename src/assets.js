import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export async function loadAllAssets(renderer, onProgress) {
  const manager = new THREE.LoadingManager();
  manager.onProgress = (_url, loaded, total) => {
    if (onProgress && total > 0) {
      onProgress(Math.round((loaded / total) * 100));
    }
  };

  const texLoader = new THREE.TextureLoader(manager);
  const rgbeLoader = new RGBELoader(manager);
  const gltfLoader = new GLTFLoader(manager);

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  function loadPBRSet(folder, repeatX, repeatY) {
    const base = `./assets/textures/${folder}`;
    const map = texLoader.load(`${base}/diff.jpg`);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(repeatX, repeatY);
    map.anisotropy = maxAniso;

    const normalMap = texLoader.load(`${base}/nor.jpg`);
    normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
    normalMap.repeat.set(repeatX, repeatY);
    normalMap.anisotropy = maxAniso;

    const roughnessMap = texLoader.load(`${base}/rough.jpg`);
    roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.repeat.set(repeatX, repeatY);
    roughnessMap.anisotropy = maxAniso;

    return { map, normalMap, roughnessMap };
  }

  const pbr = {
    sand: loadPBRSet('sand', 42, 42),
    wood: loadPBRSet('wood', 2, 2),
    thatch: loadPBRSet('thatch', 3, 2),
    rock: loadPBRSet('rock', 2, 2),
  };

  const loadHDR = (file) =>
    new Promise((resolve) => {
      rgbeLoader.load(
        `./assets/hdri/${file}`,
        (tex) => {
          tex.mapping = THREE.EquirectangularReflectionMapping;
          resolve(tex);
        },
        undefined,
        () => resolve(null)
      );
    });

  const loadGLTF = (name) =>
    new Promise((resolve) => {
      gltfLoader.load(
        `./assets/models/${name}/${name}.gltf`,
        (gltf) => {
          gltf.scene.traverse((child) => {
            if (child.isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
            }
          });
          resolve(gltf.scene);
        },
        undefined,
        () => resolve(null)
      );
    });

  const [dayHDR, sunsetHDR, boulderModel, barChairModel, woodenChairModel] =
    await Promise.all([
      loadHDR('day.hdr'),
      loadHDR('sunset.hdr'),
      loadGLTF('boulder_01'),
      loadGLTF('bar_chair_round_01'),
      loadGLTF('WoodenChair_01'),
    ]);

  return {
    pbr,
    hdris: {
      day: dayHDR,
      sunset: sunsetHDR,
    },
    models: {
      boulder: boulderModel,
      barChair: barChairModel,
      woodenChair: woodenChairModel,
    },
  };
}
