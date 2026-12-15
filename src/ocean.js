import * as THREE from 'three';
import { createWaterNormalMap } from './textures.js';

// Shared Gerstner wave definitions (kept in sync with GLSL)
const WAVES = [
  { dir: [0.15, -0.98], steep: 0.24, len: 22.0, speed: 1.0 },
  { dir: [-0.28, -0.96], steep: 0.18, len: 13.5, speed: 1.15 },
  { dir: [0.42, -0.90], steep: 0.14, len: 8.2, speed: 1.3 },
  { dir: [-0.1, -0.99], steep: 0.10, len: 4.8, speed: 1.45 },
];

export function getWaveHeightAt(x, z, time) {
  let y = 0;
  for (const w of WAVES) {
    const k = (Math.PI * 2) / w.len;
    const c = Math.sqrt(9.8 / k) * w.speed;
    const f = k * (w.dir[0] * x + w.dir[1] * z - c * time);
    const a = w.steep / k;
    y += a * Math.sin(f);
  }
  return y;
}

const vertexShader = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vDepth;
  varying float vCrest;
  varying float vViewZ;

  float getShoreZ(float x) {
    return sin(x * 0.024) * 5.5 + cos(x * 0.011 + 0.6) * 4.0;
  }

  float approxWaterDepth(float x, float z) {
    float shoreZ = getShoreZ(x);
    float dist = z - shoreZ;
    if (dist <= 0.0) return -0.08 * (-dist);
    return min(7.5, dist * 0.11 + pow(dist, 1.15) * 0.03);
  }

  vec3 gerstnerWave(vec4 wave, vec3 p, inout vec3 tangent, inout vec3 binormal, float ampScale) {
    float steepness = wave.z * ampScale;
    float wavelength = wave.w;
    float k = 6.2831853 / wavelength;
    float c = sqrt(9.8 / k);
    vec2 d = normalize(wave.xy);
    float f = k * (dot(d, p.xz) - c * uTime);
    float a = steepness / k;

    tangent += vec3(
      -d.x * d.x * (steepness * sin(f)),
      d.x * (steepness * cos(f)),
      -d.x * d.y * (steepness * sin(f))
    );
    binormal += vec3(
      -d.x * d.y * (steepness * sin(f)),
      d.y * (steepness * cos(f)),
      -d.y * d.y * (steepness * sin(f))
    );
    return vec3(
      d.x * (a * cos(f)),
      a * sin(f),
      d.y * (a * cos(f))
    );
  }

  void main() {
    vec4 worldBase = modelMatrix * vec4(position, 1.0);
    vec3 gridPoint = worldBase.xyz;

    float depth = approxWaterDepth(gridPoint.x, gridPoint.z);
    float ampScale = smoothstep(-0.1, 1.4, depth);

    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);
    vec3 p = gridPoint;

    p += gerstnerWave(vec4(0.15, -0.98, 0.24, 22.0), gridPoint, tangent, binormal, ampScale);
    p += gerstnerWave(vec4(-0.28, -0.96, 0.18, 13.5), gridPoint, tangent, binormal, ampScale);
    p += gerstnerWave(vec4(0.42, -0.90, 0.14, 8.2), gridPoint, tangent, binormal, ampScale);
    p += gerstnerWave(vec4(-0.10, -0.99, 0.10, 4.8), gridPoint, tangent, binormal, ampScale);

    // Gentle swash rise & fall at shore
    p.y += sin(uTime * 1.15) * 0.045 * (1.0 - ampScale);

    vNormal = normalize(cross(binormal, tangent));
    vWorldPos = p;
    vDepth = depth;
    vCrest = clamp((p.y - 0.14) * 2.2, 0.0, 1.0);

    vec4 mvPos = viewMatrix * vec4(p, 1.0);
    vViewZ = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const fragmentShader = /* glsl */ `
  #include <packing>

  uniform float uTime;
  uniform sampler2D uNormalMap;
  uniform sampler2D tRefraction;
  uniform sampler2D tDepth;
  uniform sampler2D tReflection;
  uniform vec2 uResolution;
  uniform float uCameraNear;
  uniform float uCameraFar;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uShallowColor;
  uniform vec3 uDeepColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec3 uRockSpots[6];

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vDepth;
  varying float vCrest;
  varying float vViewZ;

  vec2 hash2(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return fract(sin(p) * 43758.5453);
  }

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  // Cellular Voronoi web for lacy receding surf foam
  float voronoiWeb(vec2 x) {
    vec2 n = floor(x);
    vec2 f = fract(x);
    float md = 8.0;
    vec2 mr = vec2(0.0);
    vec2 mg = vec2(0.0);
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = hash2(n + g);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < md) {
          md = d;
          mr = r;
          mg = g;
        }
      }
    }
    float edgeDist = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = mg + vec2(float(i), float(j));
        vec2 o = hash2(n + g);
        vec2 r = g + o - f;
        if (dot(mr - r, mr - r) > 0.0001) {
          edgeDist = min(edgeDist, dot(0.5 * (mr + r), normalize(r - mr)));
        }
      }
    }
    return edgeDist;
  }

  void main() {
    if (vDepth < -0.05) discard;

    // Two scrolling detail normal layers
    vec2 uv1 = vWorldPos.xz * 0.05 + vec2(uTime * 0.024, -uTime * 0.018);
    vec2 uv2 = vWorldPos.xz * 0.11 - vec2(uTime * 0.016, uTime * 0.026);
    vec3 n1 = texture2D(uNormalMap, uv1).xyz * 2.0 - 1.0;
    vec3 n2 = texture2D(uNormalMap, uv2).xyz * 2.0 - 1.0;
    vec3 detailN = normalize(vec3((n1.xy + n2.xy) * 0.36, 1.0));
    vec3 N = normalize(vNormal + vec3(detailN.x, 0.0, detailN.y) * 0.35);

    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);

    // Screen-space UV for refraction & depth buffer
    vec2 screenUV = gl_FragCoord.xy / uResolution;
    float rawDepth = texture2D(tDepth, screenUV).x;
    float sceneViewZ = -perspectiveDepthToViewZ(rawDepth, uCameraNear, uCameraFar);
    float waterThickness = max(0.0, sceneViewZ - vViewZ);

    // Distort refraction UV proportional to water thickness
    vec2 refrOffset = N.xz * 0.036 * clamp(waterThickness * 0.65, 0.0, 1.0);
    vec2 refrUV = clamp(screenUV + refrOffset, 0.002, 0.998);
    float refrRawDepth = texture2D(tDepth, refrUV).x;
    float refrViewZ = -perspectiveDepthToViewZ(refrRawDepth, uCameraNear, uCameraFar);
    if (refrViewZ < vViewZ) {
      refrUV = screenUV;
    } else {
      waterThickness = max(0.0, refrViewZ - vViewZ);
    }

    vec3 refrCol = texture2D(tRefraction, refrUV).rgb;

    // Beer-Lambert depth-based absorption (shallow clear turquoise -> deep sapphire)
    float effDepth = mix(max(0.0, vDepth), waterThickness, 0.75);
    vec3 absorption = exp(-effDepth * vec3(0.45, 0.13, 0.065));
    vec3 shallowTint = mix(refrCol, refrCol * uShallowColor * 1.45, 0.38);
    vec3 waterBody = mix(uDeepColor, shallowTint, absorption);

    // Subsurface scattering in wave crests
    float sss = pow(clamp(dot(V, -L + N * 0.6), 0.0, 1.0), 3.0) * vCrest;
    waterBody += vec3(0.06, 0.52, 0.48) * sss * 0.55;

    // Real Planar Scene Reflection (sky, clouds, palms, rocks, sun)
    vec2 reflUV = clamp(vec2(screenUV.x, 1.0 - screenUV.y) + N.xz * 0.055, 0.002, 0.998);
    vec3 reflCol = texture2D(tReflection, reflUV).rgb;

    // Schlick Fresnel blend
    float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    vec3 col = mix(waterBody, reflCol, clamp(fresnel * 0.92, 0.0, 0.94));

    // Crisp sun specular highlight
    float spec = pow(max(dot(N, H), 0.0), 260.0);
    col += uSunColor * spec * 1.9;

    // Multi-layered lacy surf foam + rock collision foam
    vec2 foamUV = vWorldPos.xz * 1.35 + vec2(noise(vWorldPos.xz * 0.4) * 0.8, uTime * 0.25);
    float lacyEdge = 1.0 - smoothstep(0.02, 0.22, voronoiWeb(foamUV));
    float fNoise = noise(vWorldPos.xz * 2.2 - vec2(0.0, uTime * 0.35));

    // Shore surf line + lacy receding web
    float shoreZone = 1.0 - smoothstep(0.02, 0.88, effDepth);
    float thickEdge = (1.0 - smoothstep(0.0, 0.24, effDepth)) * (0.65 + 0.35 * fNoise);
    float lacyWeb = shoreZone * lacyEdge * smoothstep(0.3, 0.72, fNoise + 0.25);

    // Surf rock collision foam rings
    float rockFoam = 0.0;
    for (int i = 0; i < 6; i++) {
      float dRock = length(vWorldPos.xz - uRockSpots[i].xy) - uRockSpots[i].z;
      float ring = (1.0 - smoothstep(-0.2, 1.8, dRock)) * smoothstep(-0.6, 0.1, dRock);
      rockFoam = max(rockFoam, ring * (0.55 + 0.45 * lacyEdge));
    }

    // Crest whitecaps
    float crestFoam = smoothstep(0.42, 0.95, vCrest) * smoothstep(0.38, 0.72, fNoise);
    float foam = clamp(thickEdge + lacyWeb * 0.85 + rockFoam + crestFoam * 0.65, 0.0, 1.0);
    col = mix(col, vec3(0.95, 0.98, 1.0), foam * 0.9);

    // Smooth shoreline alpha feathering
    float alpha = smoothstep(-0.04, 0.12, vDepth);
    alpha = max(alpha, foam * 0.85);

    // Exponential squared fog
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, alpha);
  }
`;

export function createGerstnerOcean(scene, pipeline, camera) {
  const geo = new THREE.PlaneGeometry(900, 900, 200, 200);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, 410);

  const normalMap = createWaterNormalMap(256);

  // Surf rock locations (x, z, radius) for foam rings
  const rockSpots = [
    new THREE.Vector3(-4, 6.5, 2.4),
    new THREE.Vector3(14, 7.2, 1.9),
    new THREE.Vector3(-22, 8.0, 2.1),
    new THREE.Vector3(32, 6.0, 1.7),
    new THREE.Vector3(-42, 3.0, 1.6),
    new THREE.Vector3(45, 2.0, 1.7),
  ];

  const uniforms = {
    uTime: { value: 0 },
    uNormalMap: { value: normalMap },
    tRefraction: { value: pipeline.refractionRT.texture },
    tDepth: { value: pipeline.depthTexture },
    tReflection: { value: pipeline.reflectionRT.texture },
    uResolution: {
      value: new THREE.Vector2(
        window.innerWidth * Math.min(window.devicePixelRatio, 2),
        window.innerHeight * Math.min(window.devicePixelRatio, 2)
      ),
    },
    uCameraNear: { value: camera.near },
    uCameraFar: { value: camera.far },
    uSunDir: { value: new THREE.Vector3(0.5, 0.25, 0.8).normalize() },
    uSunColor: { value: new THREE.Color(0xffd2a0) },
    uShallowColor: { value: new THREE.Color(0x2ec4b6) },
    uDeepColor: { value: new THREE.Color(0x022c49) },
    uFogColor: { value: new THREE.Color(0xe6c29d) },
    uFogDensity: { value: 0.0019 },
    uRockSpots: { value: rockSpots },
  };

  const mat = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthWrite: true,
  });

  const mesh = new THREE.Mesh(geo, mat);
  scene.add(mesh);

  function setResolution(w, h, dpr) {
    uniforms.uResolution.value.set(Math.floor(w * dpr), Math.floor(h * dpr));
  }

  return {
    mesh,
    uniforms,
    setResolution,
    update(elapsed) {
      uniforms.uTime.value = elapsed;
    },
  };
}
