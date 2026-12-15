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
    envIntensity: 1.08,
    elevation: 58,
    azimuth: 165,
    sunColor: 0xfff8eb,
    sunIntensity: 3.3,
    hemiSky: 0x8ecae6,
    hemiGround: 0xd9b98b,
    hemiIntensity: 0.9,
    fogColor: 0xcbe4f2,
    fogDensity: 0.0015,
    shallowColor: 0x2ec4b6,
    deepColor: 0x023e68,
    exposure: 1.0,
    barLights: 0.15,
    sunDiscOpacity: 0.35,
  },
  golden: {
    hdri: 'day',
    envIntensity: 0.92,
    elevation: 14,
    azimuth: 205,
    sunColor: 0xffb76b,
    sunIntensity: 3.4,
    hemiSky: 0xffcda3,
    hemiGround: 0x7c5a3c,
    hemiIntensity: 0.85,
    fogColor: 0xe6c29d,
    fogDensity: 0.0018,
    shallowColor: 0x24a89d,
    deepColor: 0x022c49,
    exposure: 0.96,
    barLights: 0.95,
    sunDiscOpacity: 0.75,
  },
  sunset: {
    hdri: 'sunset',
    envIntensity: 0.95,
    elevation: 4.5,
    azimuth: 215,
    sunColor: 0xff7b47,
    sunIntensity: 2.9,
    hemiSky: 0xf4845f,
    hemiGround: 0x3b2c35,
    hemiIntensity: 0.72,
    fogColor: 0xd07b64,
    fogDensity: 0.0021,
    shallowColor: 0x1a6f75,
    deepColor: 0x071d36,
    exposure: 0.95,
    barLights: 2.4,
    sunDiscOpacity: 0.95,
  },
  twilight: {
    hdri: 'sunset',
    envIntensity: 0.44,
    elevation: -1.5,
    azimuth: 222,
    sunColor: 0x7a6bb8,
    sunIntensity: 0.55,
    hemiSky: 0x3a4e7a,
    hemiGround: 0x1b1926,
    hemiIntensity: 0.5,
    fogColor: 0x1f2840,
    fogDensity: 0.0027,
    shallowColor: 0x0f3b4c,
    deepColor: 0x041122,
    exposure: 0.84,
    barLights: 3.8,
    sunDiscOpacity: 0.15,
  },
};

export function createEnvironment(scene, renderer, assets, pipeline, camera) {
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

  scene.fog = new THREE.FogExp2(0xe6c29d, 0.0018);

  // Glowing solar disc + halo
  const sunCanvas = document.createElement('canvas');
  sunCanvas.width = 128;
  sunCanvas.height = 128;
  const sctx = sunCanvas.getContext('2d');
  const sgrad = sctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  sgrad.addColorStop(0.0, 'rgba(255, 250, 235, 1.0)');
  sgrad.addColorStop(0.18, 'rgba(255, 210, 140, 0.85)');
  sgrad.addColorStop(0.5, 'rgba(255, 140, 80, 0.25)');
  sgrad.addColorStop(1.0, 'rgba(255, 120, 60, 0.0)');
  sctx.fillStyle = sgrad;
  sctx.fillRect(0, 0, 128, 128);
  const sunDiscTex = new THREE.CanvasTexture(sunCanvas);
  const sunDiscMat = new THREE.SpriteMaterial({
    map: sunDiscTex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const sunDisc = new THREE.Sprite(sunDiscMat);
  sunDisc.scale.set(95, 95, 1);
  scene.add(sunDisc);

  // 2. Multi-Pass Refractive & Reflective Gerstner Ocean
  const ocean = createGerstnerOcean(scene, pipeline, camera);

  // 3. Real CC0 PBR Sand Terrain with Wet-Sand Mirror Swash & Seabed Caustics
  const terrainGeo = new THREE.PlaneGeometry(280, 260, 180, 160);
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(0, 0, -45);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const dryColor = new THREE.Color(0xf6ead6);
  const wetColor = new THREE.Color(0xa68964);
  const pebbleTint = new THREE.Color(0xd1c7b8);
  const rockTint = new THREE.Color(0x6e675e);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = getTerrainHeight(x, z);
    posAttr.setY(i, y);

    const wetFactor = 1 - THREE.MathUtils.clamp((y - 0.02) / 0.45, 0, 1);
    tmpColor.copy(dryColor).lerp(wetColor, wetFactor);

    // Subtle coarse berm tint higher up the beach
    if (y > 2.1 && Math.abs(x) < 62) {
      const pFactor = THREE.MathUtils.clamp((y - 2.1) / 2.0, 0, 0.45);
      tmpColor.lerp(pebbleTint, pFactor);
    }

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
  sandPBR.map.repeat.set(70, 70);
  sandPBR.normalMap.repeat.set(70, 70);
  sandPBR.roughnessMap.repeat.set(70, 70);

  const terrainUniforms = {
    uTime: { value: 0 },
    tReflection: { value: pipeline.reflectionRT.texture },
    uResolution: ocean.uniforms.uResolution,
    uEnableReflection: { value: 1.0 },
    uSunColor: { value: new THREE.Color(0xffb76b) },
  };

  const terrainMat = new THREE.MeshStandardMaterial({
    map: sandPBR.map,
    normalMap: sandPBR.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: sandPBR.roughnessMap,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.03,
  });

  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = terrainUniforms.uTime;
    shader.uniforms.tReflection = terrainUniforms.tReflection;
    shader.uniforms.uResolution = terrainUniforms.uResolution;
    shader.uniforms.uEnableReflection = terrainUniforms.uEnableReflection;
    shader.uniforms.uSunColor = terrainUniforms.uSunColor;

    shader.vertexShader =
      `varying vec3 vTerrainWorldPos;\n` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
        #include <worldpos_vertex>
        vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `
      );

    shader.fragmentShader =
      `
      uniform float uTime;
      uniform sampler2D tReflection;
      uniform vec2 uResolution;
      uniform float uEnableReflection;
      uniform vec3 uSunColor;
      varying vec3 vTerrainWorldPos;

      float seabedCaustics(vec2 uv, float t) {
        float c1 = sin(uv.x * 4.2 + t * 1.5 + sin(uv.y * 3.1 - t * 1.1));
        float c2 = cos(uv.y * 4.5 - t * 1.3 + cos(uv.x * 2.9 + t * 0.9));
        return pow(clamp((c1 * c2) * 0.5 + 0.5, 0.0, 1.0), 4.5);
      }
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          float swashReach = 0.42 + sin(uTime * 1.15) * 0.14;
          float wetMask = 1.0 - smoothstep(0.02, swashReach, vTerrainWorldPos.y);
          diffuseColor.rgb *= mix(1.0, 0.55, wetMask);
          `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
          #include <roughnessmap_fragment>
          float swashR = 0.42 + sin(uTime * 1.15) * 0.14;
          float wetR = 1.0 - smoothstep(0.02, swashR, vTerrainWorldPos.y);
          roughnessFactor = mix(roughnessFactor, 0.04, wetR);
          `
        )
        .replace(
          '#include <dithering_fragment>',
          `
          // Underwater seabed Voronoi-style sun caustics (captured in refractionRT)
          if (vTerrainWorldPos.y < 0.08) {
            float uwMask = smoothstep(0.08, -0.15, vTerrainWorldPos.y) * smoothstep(-3.8, -0.3, vTerrainWorldPos.y);
            float cVal = seabedCaustics(vTerrainWorldPos.xz * 0.72, uTime);
            gl_FragColor.rgb += uSunColor * cVal * uwMask * 0.42;
          }

          // Mirror-glossy wet sand planar sky/palm reflection
          if (uEnableReflection > 0.5) {
            float swashM = 0.42 + sin(uTime * 1.15) * 0.14;
            float wetRefl = (1.0 - smoothstep(0.04, swashM, vTerrainWorldPos.y)) * smoothstep(-0.08, 0.03, vTerrainWorldPos.y);
            if (wetRefl > 0.01) {
              vec2 sUV = gl_FragCoord.xy / uResolution;
              vec2 rUV = clamp(vec2(sUV.x, 1.0 - sUV.y), 0.002, 0.998);
              vec3 reflTex = texture2D(tReflection, rUV).rgb;
              vec3 viewV = normalize(cameraPosition - vTerrainWorldPos);
              float fWet = 0.12 + 0.88 * pow(1.0 - max(viewV.y, 0.0), 4.0);
              gl_FragColor.rgb = mix(gl_FragColor.rgb, reflTex, wetRefl * fWet * 0.68);
            }
          }
          #include <dithering_fragment>
          `
        );
  };

  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  scene.add(terrain);

  // 4. Smooth Curved Palm Trees (TubeGeometry + Root Mounds + 16 Fronds)
  const palmFronds = [];
  const frondTex = createPalmFrondTexture();
  const frondMat = new THREE.MeshStandardMaterial({
    map: frondTex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.6,
    metalness: 0.02,
  });

  const trunkMat = new THREE.MeshStandardMaterial({
    map: assets.pbr.thatch.map,
    normalMap: assets.pbr.thatch.normalMap,
    color: 0x74583e,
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

    // Smooth curved trunk via CatmullRomCurve3 + tapered TubeGeometry
    const totalH = 8.8 * scale;
    const pts = [];
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const bend = Math.sin(t * Math.PI * 0.7) * leanAngle * totalH * 0.42;
      pts.push(
        new THREE.Vector3(
          Math.cos(leanDir) * bend * t,
          totalH * t,
          Math.sin(leanDir) * bend * t
        )
      );
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.24 * scale, 10, false);

    // Taper trunk radius from base to crown
    const tp = tubeGeo.attributes.position;
    const center = new THREE.Vector3();
    for (let i = 0; i < tp.count; i++) {
      const vy = tp.getY(i);
      const t = THREE.MathUtils.clamp(vy / totalH, 0, 1);
      curve.getPointAt(t, center);
      const taper = THREE.MathUtils.lerp(1.05, 0.36, t);
      const dx = (tp.getX(i) - center.x) * taper;
      const dz = (tp.getZ(i) - center.z) * taper;
      tp.setX(i, center.x + dx);
      tp.setZ(i, center.z + dz);
    }
    tubeGeo.computeVertexNormals();

    const trunk = new THREE.Mesh(tubeGeo, trunkMat);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    group.add(trunk);

    // Exposed root mound at base (like Image 4)
    const mound = new THREE.Mesh(
      new THREE.ConeGeometry(0.62 * scale, 0.55 * scale, 9),
      trunkMat
    );
    mound.position.y = 0.22 * scale;
    mound.castShadow = true;
    mound.receiveShadow = true;
    group.add(mound);

    const topPt = pts[pts.length - 1];
    const crown = new THREE.Group();
    crown.position.copy(topPt);
    group.add(crown);

    for (let c = 0; c < 4; c++) {
      const a = (c / 4) * Math.PI * 2 + 0.4;
      const coco = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 10, 10), coconutMat);
      coco.position.set(Math.cos(a) * 0.18 * scale, -0.1 * scale, Math.sin(a) * 0.18 * scale);
      coco.castShadow = true;
      crown.add(coco);
    }

    const frondCount = 16;
    for (let f = 0; f < frondCount; f++) {
      const angle = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.14;
      const tier = f % 3 === 0 ? 0.32 : f % 3 === 1 ? 0.62 : 0.92;
      const frondLen = (3.4 + (f % 3) * 0.35) * scale;
      const frondW = 1.55 * scale;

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
    [-34, -18, 1.08, 0.32, 0.3],
    [-38, -24, 0.94, 0.36, 0.8],
    [-26, -32, 1.18, 0.25, -0.4],
    [-18, -36, 1.0, 0.28, 0.1],
    [-46, -15, 1.12, 0.4, 1.2],
    [-52, -26, 0.9, 0.28, 0.5],
    [16, -34, 1.1, 0.3, -0.7],
    [24, -38, 0.98, 0.34, -1.1],
    [35, -26, 1.15, 0.28, 2.2],
    [41, -18, 0.92, 0.38, 2.6],
    [48, -30, 1.08, 0.32, 1.8],
    [55, -22, 0.98, 0.34, 2.4],
    [-8, -42, 1.16, 0.24, 0.2],
    [6, -45, 1.05, 0.26, -0.3],
  ];
  for (const [px, pz, sc, lean, dir] of palmSpots) {
    createPalmTree(px, pz, sc, lean, dir);
  }

  // 5. Lush Tropical Coastal Bushes (Image 2 style undergrowth)
  const bushCount = 180;
  const bushGeo = new THREE.IcosahedronGeometry(0.9, 1);
  const bushMat = new THREE.MeshStandardMaterial({
    color: 0x3b6e28,
    roughness: 0.82,
    flatShading: true,
  });
  const bushMesh = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
  bushMesh.castShadow = true;
  bushMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const bushColor = new THREE.Color();
  for (let i = 0; i < bushCount; i++) {
    const bx = ((Math.sin(i * 31.7) * 43758.5) % 1) * 124 - 62;
    const rz = Math.abs((Math.sin(i * 91.3) * 19341.2) % 1);
    const bz = -28 - rz * 26;
    const by = getTerrainHeight(bx, bz);
    dummy.position.set(bx, by + 0.35, bz);
    dummy.rotation.set(i * 0.4, i * 1.1, i * 0.2);
    const sc = 0.7 + (i % 5) * 0.28;
    dummy.scale.set(sc * 1.3, sc * 0.85, sc * 1.2);
    dummy.updateMatrix();
    bushMesh.setMatrixAt(i, dummy.matrix);

    bushColor.setHSL(0.26 + ((i % 5) - 2) * 0.02, 0.48, 0.24 + (i % 4) * 0.04);
    bushMesh.setColorAt(i, bushColor);
  }
  bushMesh.instanceMatrix.needsUpdate = true;
  if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
  scene.add(bushMesh);

  // 6. Surf-Zone Boulders, Headlands & Offshore Sea Stacks (Images 1 & 3)
  const rockMat = new THREE.MeshStandardMaterial({
    map: assets.pbr.rock.map,
    normalMap: assets.pbr.rock.normalMap,
    roughnessMap: assets.pbr.rock.roughnessMap,
    roughness: 0.88,
  });

  const rockSpots = [
    // Headlands
    [-64, 4, 2.8, 1.1],
    [-68, -4, 3.8, 2.3],
    [-59, 8, 1.8, 0.7],
    [-72, 10, 3.2, 4.1],
    [62, 5, 3.0, 3.2],
    [67, -2, 4.0, 5.4],
    [58, 9, 1.7, 1.9],
    [71, 11, 3.1, 2.8],
    // Surf-zone rocks (synced with ocean.js uRockSpots)
    [-4, 6.5, 1.9, 1.4],
    [14, 7.2, 1.4, 2.9],
    [-22, 8.0, 1.6, 0.6],
    [32, 6.0, 1.3, 4.2],
    [-42, 3.0, 1.2, 6.1],
    [45, 2.0, 1.3, 0.4],
    // Offshore sea stacks for Sunset horizon (Image 3)
    [-26, 98, 5.5, 1.2],
    [22, 112, 6.8, 3.5],
    [4, 128, 4.5, 2.1],
  ];

  for (const [rx, rz, scale, rotY] of rockSpots) {
    if (assets.models.boulder) {
      const b = assets.models.boulder.clone();
      const baseH = getTerrainHeight(rx, rz);
      b.position.set(rx, Math.max(-1.2, baseH - 0.15), rz);
      b.scale.setScalar(scale * 1.45);
      b.rotation.y = rotY;
      scene.add(b);
    } else {
      const geo = new THREE.DodecahedronGeometry(scale, 2);
      const rock = new THREE.Mesh(geo, rockMat);
      rock.position.set(rx, Math.max(-1.0, getTerrainHeight(rx, rz) + scale * 0.25), rz);
      rock.rotation.y = rotY;
      rock.castShadow = true;
      rock.receiveShadow = true;
      scene.add(rock);
    }
  }

  // 7. Instanced Swaying Coastal Dune Grass
  const MAX_GRASS = 2400;
  const grassGeo = new THREE.PlaneGeometry(0.11, 0.85, 1, 3);
  grassGeo.translate(0, 0.425, 0);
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
  grassMesh.receiveShadow = true;

  const grassColor = new THREE.Color();
  for (let i = 0; i < MAX_GRASS; i++) {
    const gx = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 140 - 70;
    const randZ = Math.abs((Math.sin(i * 78.233) * 19341.123) % 1);
    const gz = -27 - randZ * 42;
    const gy = getTerrainHeight(gx, gz);
    dummy.position.set(gx, gy - 0.05, gz);
    dummy.rotation.set(0, (i * 1.618) % (Math.PI * 2), 0);
    const s = 0.7 + ((i * 7) % 10) * 0.07;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(i, dummy.matrix);

    grassColor.setHSL(0.22 + ((i % 7) - 3) * 0.015, 0.36, 0.34 + (i % 5) * 0.03);
    grassMesh.setColorAt(i, grassColor);
  }
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  scene.add(grassMesh);

  // 8. Scattered Seashells & Pebbles along shoreline
  const shellCount = 280;
  const shellGeo = new THREE.SphereGeometry(0.08, 6, 5);
  shellGeo.scale(1.2, 0.35, 1.0);
  const shellMat = new THREE.MeshStandardMaterial({ color: 0xf4ece1, roughness: 0.45 });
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

  // 9. Animated Soaring Seagulls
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
      centerX: i % 2 === 0 ? -12 : 16,
      centerZ: 12 + (i % 3) * 12,
    });
  }

  // 10. Time-of-Day & Quality Updater
  const sunVec = new THREE.Vector3();

  function setTimeOfDay(presetKey, onBarLightChange) {
    const p = TIME_PRESETS[presetKey] || TIME_PRESETS.golden;

    const hdrTex = assets.hdris[p.hdri];
    if (hdrTex) {
      scene.background = hdrTex;
      scene.environment = hdrTex;
      scene.backgroundBlurriness = 0.025;
      scene.environmentIntensity = p.envIntensity;
    }

    const phi = THREE.MathUtils.degToRad(90 - p.elevation);
    const theta = THREE.MathUtils.degToRad(p.azimuth);
    sunVec.setFromSphericalCoords(1, phi, theta);

    sunLight.position.copy(sunVec).multiplyScalar(120);
    sunLight.color.setHex(p.sunColor);
    sunLight.intensity = p.sunIntensity;

    sunDisc.position.copy(sunVec).multiplyScalar(620);
    sunDiscMat.color.setHex(p.sunColor);
    sunDiscMat.opacity = p.sunDiscOpacity;

    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity;

    scene.fog.color.setHex(p.fogColor);
    scene.fog.density = p.fogDensity;

    ocean.uniforms.uSunDir.value.copy(sunVec).normalize();
    ocean.uniforms.uSunColor.value.setHex(p.sunColor);
    ocean.uniforms.uShallowColor.value.setHex(p.shallowColor);
    ocean.uniforms.uDeepColor.value.setHex(p.deepColor);
    ocean.uniforms.uFogColor.value.setHex(p.fogColor);
    ocean.uniforms.uFogDensity.value = p.fogDensity;

    terrainUniforms.uSunColor.value.setHex(p.sunColor);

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

  function setReflectionEnabled(enabled) {
    terrainUniforms.uEnableReflection.value = enabled ? 1.0 : 0.0;
  }

  function update(elapsed) {
    ocean.update(elapsed);
    terrainUniforms.uTime.value = elapsed;
    grassUniforms.uTime.value = elapsed;

    for (const f of palmFronds) {
      f.pivot.rotation.x =
        f.baseX + Math.sin(elapsed * 1.4 + f.phase) * 0.045 + Math.sin(elapsed * 2.7 + f.phase) * 0.015;
    }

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
    ocean,
    setTimeOfDay,
    setQuality,
    setReflectionEnabled,
    update,
  };
}
