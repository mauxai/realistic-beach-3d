import * as THREE from 'three';

// Fast deterministic 2D value noise with tileable period
function hash2(ix, iy, period) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = x * 374761393 + y * 668265263;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function tileableNoise(u, v, freq) {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2(ix, iy, freq);
  const n10 = hash2(ix + 1, iy, freq);
  const n01 = hash2(ix, iy + 1, freq);
  const n11 = hash2(ix + 1, iy + 1, freq);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fbmTileable(u, v, baseFreq, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = baseFreq;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileableNoise(u, v, freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function heightFieldToNormalTexture(heights, size, strength = 2.0, repeat = 1) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const dX = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dY = (heights[yp * size + x] - heights[ym * size + x]) * strength;

      let nx = -dX;
      let ny = -dY;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.needsUpdate = true;
  return tex;
}

export function createWaterNormalMap(size = 256) {
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Multi-directional wave interference for realistic ocean facets
      const w1 = Math.sin((u * 3 + v * 2) * Math.PI * 2) * 0.25;
      const w2 = Math.sin((u * -2 + v * 4) * Math.PI * 2) * 0.2;
      const n1 = fbmTileable(u, v, 6, 4) * 0.7;
      const n2 = fbmTileable(u + 0.37, v + 0.71, 14, 3) * 0.35;
      heights[y * size + x] = w1 + w2 + n1 + n2;
    }
  }
  return heightFieldToNormalTexture(heights, size, 3.2, 1);
}

export function createSandTextures(size = 256) {
  const heights = new Float32Array(size * size);
  const colorData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Wind-blown sand ripples + fine granular noise
      const ripple = Math.sin((u * 6 + fbmTileable(u, v, 4, 2) * 1.4) * Math.PI * 2) * 0.28;
      const grain = fbmTileable(u, v, 32, 3);
      const micro = hash2(x, y, size);
      const h = ripple * 0.45 + grain * 0.4 + micro * 0.15;
      heights[y * size + x] = h;

      // Subtle warm golden sand grain variation
      const idx = (y * size + x) * 4;
      const lum = 0.88 + (micro - 0.5) * 0.14 + (grain - 0.5) * 0.12;
      colorData[idx] = Math.min(255, Math.round(238 * lum));
      colorData[idx + 1] = Math.min(255, Math.round(214 * lum));
      colorData[idx + 2] = Math.min(255, Math.round(172 * lum));
      colorData[idx + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(colorData, size, size, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(36, 36);
  map.needsUpdate = true;

  const normalMap = heightFieldToNormalTexture(heights, size, 2.2, 36);
  return { map, normalMap };
}

export function createWoodTextures(baseHex = '#8d6748', darkHex = '#593d28', repeatX = 1, repeatY = 1) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const heights = new Float32Array(size * size);
  const planks = 6;
  const plankH = size / planks;

  for (let p = 0; p < planks; p++) {
    const y0 = p * plankH;
    // Slight color shift per plank
    ctx.fillStyle = p % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(0, y0, size, plankH);

    // Wood grain lines
    ctx.strokeStyle = darkHex;
    for (let g = 0; g < 16; g++) {
      const gy = y0 + (g / 16) * plankH + (Math.sin(g * 3.1 + p) * 2);
      ctx.globalAlpha = 0.12 + ((g * 7 + p) % 5) * 0.04;
      ctx.lineWidth = 1 + ((g + p) % 2);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      for (let x = 0; x <= size; x += 16) {
        ctx.lineTo(x, gy + Math.sin(x * 0.04 + p * 2 + g) * 2.5);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Plank seam
    ctx.fillStyle = 'rgba(20, 12, 6, 0.55)';
    ctx.fillRect(0, y0, size, 2);
  }

  const imgData = ctx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) {
    heights[i] = imgData[i * 4] / 255;
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);

  const normalMap = heightFieldToNormalTexture(heights, size, 2.5, 1);
  normalMap.repeat.set(repeatX, repeatY);

  return { map, normalMap };
}

export function createThatchTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#8b6f3d';
  ctx.fillRect(0, 0, size, size);

  const heights = new Float32Array(size * size);
  const colors = ['#a8894e', '#765c2e', '#b99c60', '#634d25', '#967940'];
  for (let i = 0; i < 1400; i++) {
    const x = (hash2(i, 1, 2000)) * size;
    const y = (hash2(i, 2, 2000)) * size;
    const len = 14 + hash2(i, 3, 2000) * 24;
    const angle = Math.PI * 0.5 + (hash2(i, 4, 2000) - 0.5) * 0.35;
    ctx.strokeStyle = colors[i % colors.length];
    ctx.lineWidth = 1.4 + hash2(i, 5, 2000) * 1.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  const imgData = ctx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) {
    heights[i] = imgData[i * 4] / 255;
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);

  const normalMap = heightFieldToNormalTexture(heights, size, 3.5, 1);
  normalMap.repeat.set(3, 2);

  return { map, normalMap };
}

export function createStripedFabricTexture(colorA = '#e76f51', colorB = '#f8f4ec', stripes = 8) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const sw = size / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * sw, 0, sw + 1, size);
  }

  // Subtle canvas weave
  ctx.fillStyle = 'rgba(0,0,0,0.05)';
  for (let y = 0; y < size; y += 4) {
    ctx.fillRect(0, y, size, 1);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  return map;
}

export function createVolleyballTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f5f2eb';
  ctx.fillRect(0, 0, size, size);

  // Classic 3-tone beach volleyball panels (cream, sun-yellow, ocean-blue)
  const bands = 6;
  const bw = size / bands;
  const palette = ['#f4d35e', '#1d4e89', '#f7f4ec'];
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = palette[i % 3];
    ctx.beginPath();
    ctx.moveTo(i * bw, 0);
    ctx.lineTo((i + 1) * bw, 0);
    ctx.bezierCurveTo((i + 1.2) * bw, size * 0.33, (i + 0.8) * bw, size * 0.66, (i + 1) * bw, size);
    ctx.lineTo(i * bw, size);
    ctx.bezierCurveTo((i - 0.2) * bw, size * 0.66, (i + 0.2) * bw, size * 0.33, i * bw, 0);
    ctx.fill();

    ctx.strokeStyle = 'rgba(20, 20, 20, 0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Horizontal seam
  ctx.strokeStyle = 'rgba(20, 20, 20, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.5);
  ctx.lineTo(size, size * 0.5);
  ctx.stroke();

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function createPalmFrondTexture() {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, w, h);

  // Central stem
  ctx.strokeStyle = '#5a7d32';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(w / 2, h);
  ctx.lineTo(w / 2, 16);
  ctx.stroke();

  // Feathered leaflets
  const pairs = 26;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const y = h * (0.94 - t * 0.88);
    const spread = Math.sin(t * Math.PI * 0.88 + 0.15) * (w * 0.46);
    const droop = 22 + t * 18;

    for (const dir of [-1, 1]) {
      const grad = ctx.createLinearGradient(w / 2, y, w / 2 + dir * spread, y - droop);
      grad.addColorStop(0, '#3e6b24');
      grad.addColorStop(0.6, '#568c32');
      grad.addColorStop(1, '#76a844');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(w / 2, y);
      ctx.quadraticCurveTo(
        w / 2 + dir * spread * 0.55,
        y - droop * 0.85,
        w / 2 + dir * spread,
        y - droop * 0.25
      );
      ctx.quadraticCurveTo(
        w / 2 + dir * spread * 0.45,
        y + 5,
        w / 2,
        y + 6
      );
      ctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function createVolleyballNetTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(245, 245, 240, 0.9)';
  ctx.lineWidth = 5;

  const step = 16;
  for (let x = 0; x <= size; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }
  for (let y = 0; y <= size; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(16, 2.5);
  return map;
}
