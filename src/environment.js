import * as THREE from 'three';
import { createPalmFrondTexture } from './textures.js';
import { createGerstnerOcean } from './ocean.js';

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
    const foreshore = Math.min(distFromShore, 14) * 0.085;
    const terrace = Math.max(0, Math.min(distFromShore - 14, 30)) * 0.025;
    const dunes = Math.pow(Math.max(0, distFromShore - 44), 1.35) * 0.035;
    const undulation =
      Math.sin(x * 0.06) * Math.cos(z * 0.05) * 0.22 +
      Math.sin(x * 0.14 + z * 0.11) * 0.08;
    const undFade = Math.min(1, distFromShore / 12);
    h = foreshore + terrace + dunes + undulation * undFade;
  } else {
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
    hdri: 'day',
    envIntensity: 1.05,
    elevation: 60,
    azimuth: 165,
    sunColor: 0xfff8eb,
    sunIntensity: 3.2,
    hemiSky: 0x8ecae6,
    hemiGround: 0xd9b98b,
    hemiIntensity: 0.9,
    fogColor: 0xcbe4f2,
    fogDensity: 0.0016,
    skyTint: 0x90d5ec,
    shallowColor: 0x2ec4b6,
    deepColor: 0x023e68,
    exposure: 1.0,
    barLights: 0.15,
  },
  golden: {
    hdri: 'day',
    envIntensity: 0.9,
    elevation: 15,
    azimuth: 205,
    sunColor: 0xffb76b,
    sunIntensity: 3.4,
    hemiSky: 0xffcda3,
    hemiGround: 0x7c5a3c,
    hemiIntensity: 0.85,
    fogColor: 0xe6c29d,
    fogDensity: 0.0019,
    skyTint: 0xf4c095,
    shallowColor: 0x24a89d,
    deepColor: 0x022c49,
    exposure: 0.96,
    barLights: 0.95,
  },
  sunset: {
    hdri: 'sunset',
    envIntensity: 0.95,
    elevation: 5,
    azimuth: 215,
    sunColor: 0xff7b47,
    sunIntensity: 2.8,
    hemiSky: 0xf4845f,
    hemiGround: 0x3b2c35,
    hemiIntensity: 0.72,
    fogColor: 0xd07b64,
    fogDensity: 0.0022,
    skyTint: 0xee8561,
    shallowColor: 0x1a6f75,
    deepColor: 0x071d36,
    exposure: 0.94,
    barLights: 2.4,
  },
  twilight: {
    hdri: 'sunset',
    envIntensity: 0.42,
    elevation: -1.5,
    azimuth: 222,
    sunColor: 0x7a6bb8,
    sunIntensity: 0.55,
    hemiSky: 0x3a4e7a,
    hemiGround: 0x1b1926,
    hemiIntensity: 0.5,
    fogColor: 0x1f2840,
    fogDensity: 0.0028,
    skyTint: 0x394b78,
    shallowColor: 0x0f3b4c,
    deepColor: 0x041122,
    exposure: 0.82,
    barLights: 3.8,
  },
};

export function createEnvironment(scene, renderer, assets) {
  // 1. Lights
  const sunLight = new THREE.DirectionalLight(0xffb76b, 3.2);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 260;
  const d = 88;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.00035;
  sunLight.shadow.normalBias = 0.02;
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(0xffcda3, 0x7c5a3c, 0.85);
  scene.add(hemiLight);

  scene.fog = new THREE.FogExp2(0xe6c29d, 0.0019);

  // 2. Gerstner 3D Ocean
  const ocean = createGerstnerOcean(scene);

  // 3. Real CC0 PBR Sand Terrain with wet-sand glossiness near waterline
  const terrainGeo = new THREE.PlaneGeometry(280, 260, 180, 160);
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(0, 0, -45);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const dryColor = new THREE.Color(0xf6ead6);
  const wetColor = new THREE.Color(0x8c704c);
  const rockTint = new THREE.Color(0x6e675e);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = getTerrainHeight(x, z);
    posAttr.setY(i, y);

    const wetFactor = 1 - THREE.MathUtils.clamp((y - 0.02) / 0.45, 0, 1);
    tmpColor.copy(dryColor).lerp(wetColor, wetFactor);

    if (Math.abs(x) > 65 && y > 1.8) {
      const rFactor = THREE.MathUtils.clamp((y - 1.8) / 3.5, 0, 0.8);
      tmpColor.lerp(rockTint, rFactor);
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const sandPBR = assets.pbr.sand;
  const terrainMat = new THREE.MeshStandardMaterial({
    map: sandPBR.map,
    normalMap: sandPBR.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: sandPBR.roughnessMap,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.03,
  });

  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  scene.add(terrain);

  // 4. Palm Trees (detailed curved trunks + fibrous crowns + swaying fronds)
  const palmFronds = [];
  const frondTex = createPalmFrondTexture();
  const frondMat = new THREE.MeshStandardMaterial({
    map: frondTex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.62,
    metalness: 0.02,
  });

  const trunkMat = new THREE.MeshStandardMaterial({
    map: assets.pbr.thatch.map,
    normalMap: assets.pbr.thatch.normalMap,
    color: 0x7c5f44,
    roughness: 0.94,
  });

  const coconutMat = new THREE.MeshStandardMaterial({
    color: 0x4b331f,
    roughness: 0.72,
  });

  function createPalmTree(x, z, scale = 1.0, leanAngle = 0.25, leanDir = 0) {
    const group = new THREE.Group();
    const baseY = getTerrainHeight(x, z);
    group.position.set(x, baseY - 0.15, z);

    const segments = 11;
    const totalH = 8.0 * scale;
    const segH = totalH / segments;
    let curX = 0;
    let curY = 0;
    let curZ = 0;

    for (let s = 0; s < segments; s++) {
      const t = s / segments;
      const rBot = THREE.MathUtils.lerp(0.25, 0.105, t) * scale;
      const rTop = THREE.MathUtils.lerp(0.22, 0.095, (s + 1) / segments) * scale;
      const segGeo = new THREE.CylinderGeometry(rTop, rBot, segH * 1.1, 10);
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

    const crown = new THREE.Group();
    crown.position.set(curX, curY, curZ);
    group.add(crown);

    for (let c = 0; c < 4; c++) {
      const a = (c / 4) * Math.PI * 2 + 0.4;
      const coco = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 10, 10), coconutMat);
      coco.position.set(Math.cos(a) * 0.18 * scale, -0.1 * scale, Math.sin(a) * 0.18 * scale);
      coco.castShadow = true;
      crown.add(coco);
    }

    const frondCount = 12;
    for (let f = 0; f < frondCount; f++) {
      const angle = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.14;
      const tier = f % 2 === 0 ? 0.36 : 0.68;
      const frondLen = (3.3 + (f % 3) * 0.35) * scale;
      const frondW = 1.5 * scale;

      const fGeo = new THREE.PlaneGeometry(frondW, frondLen, 2, 7);
      fGeo.translate(0, frondLen * 0.5, 0);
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

  // 5. Real CC0 glTF Coastal Boulders + PBR Rock Fallback
  const rockMat = new THREE.MeshStandardMaterial({
    map: assets.pbr.rock.map,
    normalMap: assets.pbr.rock.normalMap,
    roughnessMap: assets.pbr.rock.roughnessMap,
    roughness: 0.9,
  });

  const rockSpots = [
    [-64, 4, 2.8, 1.1],
    [-68, -4, 3.8, 2.3],
    [-59, 8, 1.8, 0.7],
    [-72, 10, 3.2, 4.1],
    [62, 5, 3.0, 3.2],
    [67, -2, 4.0, 5.4],
    [58, 9, 1.7, 1.9],
    [71, 11, 3.1, 2.8],
    [-42, 3, 1.2, 6.1],
    [45, 2, 1.3, 0.4],
  ];

  for (const [rx, rz, scale, rotY] of rockSpots) {
    if (assets.models.boulder) {
      const b = assets.models.boulder.clone();
      b.position.set(rx, getTerrainHeight(rx, rz) - 0.15, rz);
      b.scale.setScalar(scale * 1.4);
      b.rotation.y = rotY;
      scene.add(b);
    } else {
      const geo = new THREE.DodecahedronGeometry(scale, 2);
      const rock = new THREE.Mesh(geo, rockMat);
      rock.position.set(rx, getTerrainHeight(rx, rz) + scale * 0.25, rz);
      rock.rotation.y = rotY;
      rock.castShadow = true;
      rock.receiveShadow = true;
      scene.add(rock);
    }
  }

  // 6. Instanced Swaying Coastal Dune Grass
  const MAX_GRASS = 2400;
  const grassGeo = new THREE.PlaneGeometry(0.11, 0.85, 1, 3);
  grassGeo.translate(0, 0.425, 0);
  // Taper blade tip
  const gp = grassGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    const py = gp.getY(i);
    const t = py / 0.85;
    gp.setX(i, gp.getX(i) * (1.0 - t * 0.88));
    gp.setZ(i, Math.pow(t, 2.0) * 0.18);
  }
  grassGeo.computeVertexNormals();

  const grassUniforms = { uTime: { value: 0 } };
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x738a42,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = grassUniforms.uTime;
    shader.vertexShader =
      `uniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float hFrac = clamp(position.y / 0.85, 0.0, 1.0);
        vec4 instPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sway = sin(uTime * 2.1 + instPos.x * 0.25 + instPos.z * 0.2) * 0.16 * hFrac * hFrac;
        transformed.x += sway;
        transformed.z += sway * 0.4;
        `
      );
  };

  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, MAX_GRASS);
  grassMesh.castShadow = false;
  grassMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const grassColor = new THREE.Color();
  let gIdx = 0;
  for (let i = 0; i < MAX_GRASS; i++) {
    // Cluster grass in upper dunes (z between -28 and -72) and near headlands
    const gx = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 140 - 70;
    const randZ = Math.abs((Math.sin(i * 78.233) * 19341.123) % 1);
    const gz = -27 - randZ * 42;
    const gy = getTerrainHeight(gx, gz);
    dummy.position.set(gx, gy - 0.05, gz);
    dummy.rotation.set(0, (i * 1.618) % (Math.PI * 2), 0);
    const s = 0.7 + ((i * 7) % 10) * 0.07;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(gIdx, dummy.matrix);

    grassColor.setHSL(0.22 + ((i % 7) - 3) * 0.015, 0.36, 0.34 + (i % 5) * 0.03);
    grassMesh.setColorAt(gIdx, grassColor);
    gIdx++;
  }
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  scene.add(grassMesh);

  // 7. Scattered Seashells & Pebbles along shoreline
  const shellCount = 280;
  const shellGeo = new THREE.SphereGeometry(0.08, 6, 5);
  shellGeo.scale(1.2, 0.35, 1.0);
  const shellMat = new THREE.MeshStandardMaterial({
    color: 0xf4ece1,
    roughness: 0.45,
  });
  const shellMesh = new THREE.InstancedMesh(shellGeo, shellMat, shellCount);
  for (let i = 0; i < shellCount; i++) {
    const sx = ((Math.sin(i * 45.123) * 98123.45) % 1) * 110 - 55;
    const offset = Math.abs((Math.sin(i * 19.71) * 41231.11) % 1) * 7.5 + 1.0;
    const sz = getShoreZ(sx) - offset;
    const sy = getTerrainHeight(sx, sz);
    dummy.position.set(sx, sy + 0.01, sz);
    dummy.rotation.set(0, i * 2.1, 0);
    const sc = 0.6 + (i % 5) * 0.2;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    shellMesh.setMatrixAt(i, dummy.matrix);
  }
  shellMesh.instanceMatrix.needsUpdate = true;
  scene.add(shellMesh);

  // 8. Animated Soaring Seagulls
  const seagulls = [];
  const gullMat = new THREE.MeshStandardMaterial({ color: 0xf8f9fa, roughness: 0.6 });
  const wingGeo = new THREE.BoxGeometry(0.55, 0.03, 0.18);
  wingGeo.translate(0.275, 0, 0);

  for (let i = 0; i < 9; i++) {
    const gull = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.45, 6), gullMat);
    body.rotation.x = Math.PI / 2;
    gull.add(body);

    const leftWing = new THREE.Mesh(wingGeo, gullMat);
    const rightWing = new THREE.Mesh(wingGeo, gullMat);
    rightWing.scale.x = -1;
    gull.add(leftWing, rightWing);

    scene.add(gull);
    seagulls.push({
      group: gull,
      leftWing,
      rightWing,
      radius: 18 + (i % 4) * 9,
      height: 11 + (i % 5) * 3.5,
      speed: 0.22 + (i % 3) * 0.06,
      phase: i * 1.3,
      centerX: (i % 2 === 0 ? -12 : 16),
      centerZ: 12 + (i % 3) * 12,
    });
  }

  // 9. Time-of-Day & Quality Updater
  const sunVec = new THREE.Vector3();

  function setTimeOfDay(presetKey, onBarLightChange) {
    const p = TIME_PRESETS[presetKey] || TIME_PRESETS.golden;

    const hdrTex = assets.hdris[p.hdri];
    if (hdrTex) {
      scene.background = hdrTex;
      scene.environment = hdrTex;
      scene.backgroundBlurriness = 0.03;
      scene.environmentIntensity = p.envIntensity;
    }

    const phi = THREE.MathUtils.degToRad(90 - p.elevation);
    const theta = THREE.MathUtils.degToRad(p.azimuth);
    sunVec.setFromSphericalCoords(1, phi, theta);

    sunLight.position.copy(sunVec).multiplyScalar(120);
    sunLight.color.setHex(p.sunColor);
    sunLight.intensity = p.sunIntensity;

    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity;

    scene.fog.color.setHex(p.fogColor);
    scene.fog.density = p.fogDensity;

    ocean.uniforms.uSunDir.value.copy(sunVec).normalize();
    ocean.uniforms.uSunColor.value.setHex(p.sunColor);
    ocean.uniforms.uSkyColor.value.setHex(p.skyTint);
    ocean.uniforms.uShallowColor.value.setHex(p.shallowColor);
    ocean.uniforms.uDeepColor.value.setHex(p.deepColor);
    ocean.uniforms.uFogColor.value.setHex(p.fogColor);
    ocean.uniforms.uFogDensity.value = p.fogDensity;

    renderer.toneMappingExposure = p.exposure;

    if (onBarLightChange) {
      onBarLightChange(p.barLights);
    }
  }

  function setQuality(level) {
    grassMesh.count = level === 'high' ? MAX_GRASS : 1000;
    const mapSize = level === 'high' ? 2048 : 1024;
    if (sunLight.shadow.mapSize.width !== mapSize) {
      sunLight.shadow.mapSize.set(mapSize, mapSize);
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
    }
  }

  function update(elapsed) {
    ocean.update(elapsed);
    grassUniforms.uTime.value = elapsed;

    // Palm frond breeze
    for (const f of palmFronds) {
      f.pivot.rotation.x =
        f.baseX + Math.sin(elapsed * 1.4 + f.phase) * 0.045 + Math.sin(elapsed * 2.7 + f.phase) * 0.015;
    }

    // Seagull flight & wing flapping
    for (const g of seagulls) {
      const ang = elapsed * g.speed + g.phase;
      const nx = g.centerX + Math.cos(ang) * g.radius;
      const nz = g.centerZ + Math.sin(ang) * g.radius;
      const ny = g.height + Math.sin(elapsed * 0.9 + g.phase) * 1.2;
      g.group.position.set(nx, ny, nz);
      g.group.rotation.y = -ang;

      const flap = Math.sin(elapsed * 7.5 + g.phase * 3.0) * 0.45;
      g.leftWing.rotation.z = flap;
      g.rightWing.rotation.z = -flap;
    }
  }

  return {
    setTimeOfDay,
    setQuality,
    update,
  };
}
