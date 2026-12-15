import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Water } from 'three/examples/jsm/objects/Water.js';
import {
  createSandTextures,
  createWaterNormalMap,
  createPalmFrondTexture,
} from './textures.js';

// Natural curved shoreline Z coordinate for a given X
export function getShoreZ(x) {
  return Math.sin(x * 0.024) * 5.5 + Math.cos(x * 0.011 + 0.6) * 4.0;
}

// Continuous terrain heightfield used by terrain mesh, props, and player walk physics
export function getTerrainHeight(x, z) {
  const shoreZ = getShoreZ(x);
  const distFromShore = shoreZ - z; // positive = inland, negative = offshore

  let h = 0;
  if (distFromShore >= 0) {
    // Gentle foreshore slope then flat-ish beach terrace, then dunes further back
    const foreshore = Math.min(distFromShore, 14) * 0.085;
    const terrace = Math.max(0, Math.min(distFromShore - 14, 30)) * 0.025;
    const dunes = Math.pow(Math.max(0, distFromShore - 44), 1.35) * 0.035;
    const undulation =
      Math.sin(x * 0.06) * Math.cos(z * 0.05) * 0.22 +
      Math.sin(x * 0.14 + z * 0.11) * 0.08;
    // Fade undulation near shoreline so water edge is clean
    const undFade = Math.min(1, distFromShore / 12);
    h = foreshore + terrace + dunes + undulation * undFade;
  } else {
    // Seabed sloping into the ocean
    const depth = -distFromShore;
    h = -Math.min(7.5, depth * 0.11 + Math.pow(depth, 1.15) * 0.03);
  }

  // Framing rocky headlands on far left and right
  const absX = Math.abs(x);
  if (absX > 62) {
    const t = Math.min(1, (absX - 62) / 45);
    const headland = t * t * (5.5 + Math.sin(x * 0.12) * 1.4 + Math.cos(z * 0.1) * 1.1);
    if (z < 28) {
      h += headland * Math.max(0, 1 - Math.max(0, z - 5) / 23);
    }
  }

  return h;
}

export const TIME_PRESETS = {
  noon: {
    elevation: 62,
    azimuth: 165,
    turbidity: 2.2,
    rayleigh: 1.1,
    mieCoefficient: 0.003,
    mieDirectionalG: 0.82,
    sunColor: 0xfff8eb,
    sunIntensity: 3.1,
    hemiSky: 0x8ecae6,
    hemiGround: 0xd9b98b,
    hemiIntensity: 1.15,
    fogColor: 0xc8e4f5,
    fogDensity: 0.0018,
    waterColor: 0x006d77,
    exposure: 0.95,
    barLights: 0.15,
  },
  golden: {
    elevation: 13,
    azimuth: 205,
    turbidity: 6.5,
    rayleigh: 2.3,
    mieCoefficient: 0.005,
    mieDirectionalG: 0.86,
    sunColor: 0xffb76b,
    sunIntensity: 3.2,
    hemiSky: 0xffcda3,
    hemiGround: 0x7c5a3c,
    hemiIntensity: 0.9,
    fogColor: 0xe8c49e,
    fogDensity: 0.0022,
    waterColor: 0x004e64,
    exposure: 0.92,
    barLights: 0.85,
  },
  sunset: {
    elevation: 3.2,
    azimuth: 215,
    turbidity: 10.0,
    rayleigh: 3.4,
    mieCoefficient: 0.008,
    mieDirectionalG: 0.9,
    sunColor: 0xff7b47,
    sunIntensity: 2.6,
    hemiSky: 0xf4845f,
    hemiGround: 0x3b2c35,
    hemiIntensity: 0.72,
    fogColor: 0xd47d65,
    fogDensity: 0.0026,
    waterColor: 0x0b2d48,
    exposure: 0.88,
    barLights: 2.2,
  },
  twilight: {
    elevation: -1.5,
    azimuth: 222,
    turbidity: 4.0,
    rayleigh: 2.8,
    mieCoefficient: 0.01,
    mieDirectionalG: 0.85,
    sunColor: 0x7a6bb8,
    sunIntensity: 0.45,
    hemiSky: 0x3a4e7a,
    hemiGround: 0x1b1926,
    hemiIntensity: 0.55,
    fogColor: 0x222c46,
    fogDensity: 0.0032,
    waterColor: 0x06192e,
    exposure: 0.82,
    barLights: 3.6,
  },
};

export function createEnvironment(scene, renderer) {
  // 1. Sky
  const sky = new Sky();
  sky.scale.setScalar(10000);
  scene.add(sky);

  // 2. Lights
  const sunLight = new THREE.DirectionalLight(0xffb76b, 3.0);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 260;
  const d = 85;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.02;
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(0xffcda3, 0x7c5a3c, 0.9);
  scene.add(hemiLight);

  // Subtle fill light from ocean bounce
  const oceanBounce = new THREE.DirectionalLight(0x6ec6df, 0.45);
  oceanBounce.position.set(0, 15, 80);
  scene.add(oceanBounce);

  scene.fog = new THREE.FogExp2(0xe8c49e, 0.0022);

  // 3. Ocean Water
  const waterGeo = new THREE.PlaneGeometry(1200, 1200);
  const waterNormals = createWaterNormalMap(256);
  const water = new Water(waterGeo, {
    textureWidth: 512,
    textureHeight: 512,
    waterNormals,
    sunDirection: new THREE.Vector3(0.5, 0.2, 0.8),
    sunColor: 0xffd2a0,
    waterColor: 0x004e64,
    distortionScale: 3.2,
    fog: true,
  });
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0;
  scene.add(water);

  // 4. Shoreline Foam Strip
  const foamGeo = new THREE.PlaneGeometry(280, 5.5, 160, 4);
  foamGeo.rotateX(-Math.PI / 2);
  const foamPos = foamGeo.attributes.position;
  for (let i = 0; i < foamPos.count; i++) {
    const x = foamPos.getX(i);
    const zLocal = foamPos.getZ(i);
    const shoreZ = getShoreZ(x);
    foamPos.setZ(i, shoreZ + zLocal - 0.6);
    foamPos.setY(i, 0.045);
  }
  foamGeo.computeVertexNormals();

  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xf4fbff,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const foamMesh = new THREE.Mesh(foamGeo, foamMat);
  scene.add(foamMesh);

  // 5. Sand Terrain with wet-to-dry vertex shading
  const sandTextures = createSandTextures(256);
  const terrainGeo = new THREE.PlaneGeometry(280, 260, 220, 200);
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(0, 0, -45); // cover z from -175 (inland) to +85 (seabed)

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const dryColor = new THREE.Color(0xf0d9b5);
  const wetColor = new THREE.Color(0x9a7d56);
  const rockTint = new THREE.Color(0x7c7469);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = getTerrainHeight(x, z);
    posAttr.setY(i, y);

    // Wet sand near waterline (y <= 0.35)
    const wetFactor = 1 - THREE.MathUtils.clamp((y - 0.02) / 0.42, 0, 1);
    tmpColor.copy(dryColor).lerp(wetColor, wetFactor);

    // Rocky tint on steep headlands
    if (Math.abs(x) > 66 && y > 1.8) {
      const rFactor = THREE.MathUtils.clamp((y - 1.8) / 3.5, 0, 0.75);
      tmpColor.lerp(rockTint, rFactor);
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: sandTextures.map,
    normalMap: sandTextures.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.02,
  });

  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  scene.add(terrain);

  // 6. Palm Trees & Coastal Vegetation
  const palmFronds = [];
  const frondTex = createPalmFrondTexture();
  const frondMat = new THREE.MeshStandardMaterial({
    map: frondTex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.68,
    metalness: 0.02,
  });

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x6f533b,
    roughness: 0.92,
  });

  const coconutMat = new THREE.MeshStandardMaterial({
    color: 0x4b331f,
    roughness: 0.75,
  });

  function createPalmTree(x, z, scale = 1.0, leanAngle = 0.25, leanDir = 0) {
    const group = new THREE.Group();
    const baseY = getTerrainHeight(x, z);
    group.position.set(x, baseY - 0.15, z);

    const segments = 9;
    const totalH = 7.8 * scale;
    const segH = totalH / segments;
    let curX = 0;
    let curY = 0;
    let curZ = 0;

    for (let s = 0; s < segments; s++) {
      const t = s / segments;
      const rBot = THREE.MathUtils.lerp(0.24, 0.11, t) * scale;
      const rTop = THREE.MathUtils.lerp(0.22, 0.1, (s + 1) / segments) * scale;
      const segGeo = new THREE.CylinderGeometry(rTop, rBot, segH * 1.08, 9);
      const seg = new THREE.Mesh(segGeo, trunkMat);
      seg.castShadow = true;
      seg.receiveShadow = true;

      const bend = Math.sin(t * Math.PI * 0.65) * leanAngle;
      const dx = Math.cos(leanDir) * Math.sin(bend) * segH;
      const dz = Math.sin(leanDir) * Math.sin(bend) * segH;
      const dy = Math.cos(bend) * segH;

      seg.position.set(curX + dx * 0.5, curY + dy * 0.5, curZ + dz * 0.5);
      seg.rotation.z = -Math.cos(leanDir) * bend;
      seg.rotation.x = Math.sin(leanDir) * bend;
      group.add(seg);

      curX += dx;
      curY += dy;
      curZ += dz;
    }

    // Crown of coconuts + arched fronds
    const crown = new THREE.Group();
    crown.position.set(curX, curY, curZ);
    group.add(crown);

    for (let c = 0; c < 4; c++) {
      const a = (c / 4) * Math.PI * 2 + 0.4;
      const coco = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 8, 8), coconutMat);
      coco.position.set(Math.cos(a) * 0.18 * scale, -0.1 * scale, Math.sin(a) * 0.18 * scale);
      coco.castShadow = true;
      crown.add(coco);
    }

    const frondCount = 11;
    for (let f = 0; f < frondCount; f++) {
      const angle = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.15;
      const tier = f % 2 === 0 ? 0.38 : 0.68;
      const frondLen = (3.2 + (f % 3) * 0.35) * scale;
      const frondW = 1.45 * scale;

      const fGeo = new THREE.PlaneGeometry(frondW, frondLen, 2, 6);
      fGeo.translate(0, frondLen * 0.5, 0);
      // Arch the frond downward along its length
      const fp = fGeo.attributes.position;
      for (let i = 0; i < fp.count; i++) {
        const py = fp.getY(i);
        const u = py / frondLen;
        fp.setZ(i, -Math.pow(u, 1.8) * frondLen * 0.48);
      }
      fGeo.computeVertexNormals();

      const frond = new THREE.Mesh(fGeo, frondMat);
      frond.castShadow = true;
      const pivot = new THREE.Group();
      pivot.rotation.y = angle;
      pivot.rotation.x = tier;
      pivot.add(frond);
      crown.add(pivot);

      palmFronds.push({
        pivot,
        baseX: tier,
        phase: x * 0.3 + z * 0.2 + f * 0.8,
      });
    }

    scene.add(group);
  }

  // Place palm groves framing the beach, shacks, and dunes
  const palmSpots = [
    [-34, -18, 1.05, 0.28, 0.3],
    [-38, -24, 0.92, 0.32, 0.8],
    [-26, -32, 1.15, 0.22, -0.4],
    [-18, -36, 0.98, 0.25, 0.1],
    [-46, -15, 1.1, 0.35, 1.2],
    [-52, -26, 0.88, 0.24, 0.5],
    [16, -34, 1.08, 0.26, -0.7],
    [24, -38, 0.95, 0.3, -1.1],
    [35, -26, 1.12, 0.24, 2.2],
    [41, -18, 0.9, 0.34, 2.6],
    [48, -30, 1.05, 0.28, 1.8],
    [55, -22, 0.96, 0.3, 2.4],
    [-8, -42, 1.14, 0.2, 0.2],
    [6, -45, 1.02, 0.24, -0.3],
  ];
  for (const [px, pz, sc, lean, dir] of palmSpots) {
    createPalmTree(px, pz, sc, lean, dir);
  }

  // 7. Coastal Rocks along headlands and a few near shoreline
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x6b675e,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true,
  });

  function createRock(x, z, rx, ry, rz, seed) {
    const geo = new THREE.DodecahedronGeometry(1, 1);
    const rp = geo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const vx = rp.getX(i);
      const vy = rp.getY(i);
      const vz = rp.getZ(i);
      const n = 1 + 0.18 * Math.sin(vx * 3.1 + seed) * Math.cos(vz * 2.7 - seed);
      rp.setXYZ(i, vx * rx * n, vy * ry * n, vz * rz * n);
    }
    geo.computeVertexNormals();
    const rock = new THREE.Mesh(geo, rockMat);
    rock.position.set(x, getTerrainHeight(x, z) + ry * 0.28, z);
    rock.rotation.y = seed;
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
  }

  const rockSpots = [
    [-64, 4, 3.2, 1.8, 2.6, 1.1],
    [-68, -4, 4.5, 2.4, 3.8, 2.3],
    [-59, 8, 2.1, 1.1, 1.9, 0.7],
    [-72, 10, 3.8, 2.1, 3.2, 4.1],
    [62, 5, 3.4, 1.9, 2.8, 3.2],
    [67, -2, 4.8, 2.6, 4.0, 5.4],
    [58, 9, 2.0, 1.0, 1.8, 1.9],
    [71, 11, 3.6, 2.0, 3.0, 2.8],
    [-42, 3, 1.4, 0.7, 1.2, 6.1],
    [45, 2, 1.6, 0.8, 1.3, 0.4],
  ];
  for (const r of rockSpots) {
    createRock(...r);
  }

  // 8. PMREM Environment & Time-of-Day updater
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();
  let envRT = null;
  const sunVec = new THREE.Vector3();

  function setTimeOfDay(presetKey, onBarLightChange) {
    const p = TIME_PRESETS[presetKey] || TIME_PRESETS.golden;

    const skyUniforms = sky.material.uniforms;
    skyUniforms['turbidity'].value = p.turbidity;
    skyUniforms['rayleigh'].value = p.rayleigh;
    skyUniforms['mieCoefficient'].value = p.mieCoefficient;
    skyUniforms['mieDirectionalG'].value = p.mieDirectionalG;

    const phi = THREE.MathUtils.degToRad(90 - p.elevation);
    const theta = THREE.MathUtils.degToRad(p.azimuth);
    sunVec.setFromSphericalCoords(1, phi, theta);
    skyUniforms['sunPosition'].value.copy(sunVec);

    sunLight.position.copy(sunVec).multiplyScalar(120);
    sunLight.color.setHex(p.sunColor);
    sunLight.intensity = p.sunIntensity;

    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity;

    scene.fog.color.setHex(p.fogColor);
    scene.fog.density = p.fogDensity;

    water.material.uniforms['sunDirection'].value.copy(sunVec).normalize();
    water.material.uniforms['sunColor'].value.setHex(p.sunColor);
    water.material.uniforms['waterColor'].value.setHex(p.waterColor);

    renderer.toneMappingExposure = p.exposure;

    if (envRT) envRT.dispose();
    envRT = pmremGenerator.fromScene(sky);
    scene.environment = envRT.texture;

    if (onBarLightChange) {
      onBarLightChange(p.barLights);
    }
  }

  function update(elapsed, delta) {
    water.material.uniforms['time'].value += delta * 0.55;

    // Gentle shoreline foam wash
    const wash = Math.sin(elapsed * 1.15) * 0.85;
    foamMesh.position.z = wash;
    foamMat.opacity = 0.24 + (Math.sin(elapsed * 1.15) * 0.5 + 0.5) * 0.18;

    // Palm frond breeze
    for (const f of palmFronds) {
      f.pivot.rotation.x =
        f.baseX + Math.sin(elapsed * 1.4 + f.phase) * 0.045 + Math.sin(elapsed * 2.7 + f.phase) * 0.015;
    }
  }

  return {
    water,
    sky,
    setTimeOfDay,
    update,
  };
}
