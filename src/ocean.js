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

    // Subtle swash rise & fall at shore
    p.y += sin(uTime * 1.15) * 0.04 * (1.0 - ampScale);

    vNormal = normalize(cross(binormal, tangent));
    vWorldPos = p;
    vDepth = depth;
    vCrest = clamp((p.y - 0.15) * 2.2, 0.0, 1.0);

    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uNormalMap;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyColor;
  uniform vec3 uShallowColor;
  uniform vec3 uDeepColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vDepth;
  varying float vCrest;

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

  float caustics(vec2 uv, float t) {
    float c1 = sin(uv.x * 3.5 + t * 1.4 + sin(uv.y * 2.8 - t * 1.1));
    float c2 = cos(uv.y * 3.8 - t * 1.3 + cos(uv.x * 2.4 + t * 0.9));
    return pow(clamp((c1 * c2) * 0.5 + 0.5, 0.0, 1.0), 4.0);
  }

  void main() {
    if (vDepth < -0.04) discard;

    // Two scrolling detail normal layers
    vec2 uv1 = vWorldPos.xz * 0.045 + vec2(uTime * 0.025, -uTime * 0.018);
    vec2 uv2 = vWorldPos.xz * 0.09 - vec2(uTime * 0.015, uTime * 0.028);
    vec3 n1 = texture2D(uNormalMap, uv1).xyz * 2.0 - 1.0;
    vec3 n2 = texture2D(uNormalMap, uv2).xyz * 2.0 - 1.0;
    vec3 detailN = normalize(vec3((n1.xy + n2.xy) * 0.35, 1.0));
    vec3 N = normalize(vNormal + vec3(detailN.x, 0.0, detailN.y) * 0.38);

    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);

    // Beer-Lambert depth absorption
    float absorb = 1.0 - exp(-max(0.0, vDepth) * 0.52);
    vec3 waterCol = mix(uShallowColor, uDeepColor, absorb);

    // Shallow water sun caustics
    float causticMask = (1.0 - smoothstep(0.15, 2.2, vDepth)) * max(0.2, dot(N, L));
    float caust = caustics(vWorldPos.xz * 0.6, uTime);
    waterCol += uSunColor * caust * causticMask * 0.28;

    // Subsurface scattering in wave crests
    float sss = pow(clamp(dot(V, -L + N * 0.6), 0.0, 1.0), 3.0) * vCrest;
    waterCol += vec3(0.08, 0.48, 0.46) * sss * 0.65;

    // Fresnel sky reflection
    float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    vec3 reflSky = mix(uSkyColor * 0.75, uSunColor * 0.9, pow(max(dot(reflect(-V, N), L), 0.0), 4.0) * 0.5);
    vec3 col = mix(waterCol, reflSky, clamp(fresnel * 0.85, 0.0, 0.92));

    // Crisp sun specular highlight
    float spec = pow(max(dot(N, H), 0.0), 220.0);
    col += uSunColor * spec * 1.8;

    // Shore-breaking foam + crest whitecaps
    float foamNoise = noise(vWorldPos.xz * 1.4 + vec2(0.0, uTime * 0.45)) * 0.6 +
                      noise(vWorldPos.xz * 3.8 - vec2(uTime * 0.3, 0.0)) * 0.4;
    float shoreFoam = (1.0 - smoothstep(0.0, 0.85, vDepth)) * smoothstep(0.28, 0.62, foamNoise + 0.25);
    float crestFoam = smoothstep(0.45, 0.95, vCrest) * smoothstep(0.42, 0.75, foamNoise);
    float foam = clamp(shoreFoam + crestFoam * 0.65, 0.0, 1.0);
    col = mix(col, vec3(0.95, 0.98, 1.0), foam * 0.85);

    // Smooth shoreline alpha feathering
    float alpha = smoothstep(-0.04, 0.14, vDepth);
    alpha = max(alpha, shoreFoam * 0.85);

    // Exponential squared fog
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, alpha);
  }
`;

export function createGerstnerOcean(scene) {
  const geo = new THREE.PlaneGeometry(900, 900, 200, 200);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, 410); // covers z from -40 (shore) to +860 (horizon)

  const normalMap = createWaterNormalMap(256);

  const uniforms = {
    uTime: { value: 0 },
    uNormalMap: { value: normalMap },
    uSunDir: { value: new THREE.Vector3(0.5, 0.25, 0.8).normalize() },
    uSunColor: { value: new THREE.Color(0xffd2a0) },
    uSkyColor: { value: new THREE.Color(0x90d5ec) },
    uShallowColor: { value: new THREE.Color(0x28b5b5) },
    uDeepColor: { value: new THREE.Color(0x022c49) },
    uFogColor: { value: new THREE.Color(0xe8c49e) },
    uFogDensity: { value: 0.0022 },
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

  return {
    mesh,
    uniforms,
    update(elapsed) {
      uniforms.uTime.value = elapsed;
    },
  };
}
