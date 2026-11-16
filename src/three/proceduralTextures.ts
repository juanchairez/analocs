import * as THREE from 'three';

function hash2D(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise2D(x * freq, y * freq, seed + i * 19);
    freq *= 2.02;
    amp *= 0.5;
  }
  return value;
}

export interface PlanetaryTextureSet {
  albedoMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export function createMoonTextures(maxAnisotropy: number): PlanetaryTextureSet {
  const width = 1024;
  const height = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d')!;

  const aImg = aCtx.createImageData(width, height);
  const bImg = bCtx.createImageData(width, height);
  const rImg = rCtx.createImageData(width, height);

  // Pre-seed recognizable lunar mare basins & major craters
  const craters: { u: number; v: number; r: number; depth: number; ray?: boolean }[] = [];
  for (let i = 0; i < 160; i++) {
    craters.push({
      u: hash2D(i, 1, 11),
      v: 0.08 + hash2D(i, 2, 17) * 0.84,
      r: 0.008 + Math.pow(hash2D(i, 3, 23), 2.5) * 0.055,
      depth: 0.4 + hash2D(i, 4, 29) * 0.6,
      ray: i < 4,
    });
  }
  // Tycho-like bright ray crater in southern hemisphere
  craters.push({ u: 0.46, v: 0.74, r: 0.026, depth: 1.0, ray: true });
  // Shackleton polar crater near south pole
  craters.push({ u: 0.12, v: 0.96, r: 0.022, depth: 0.95 });

  for (let y = 0; y < height; y++) {
    const v = y / height;
    const latFactor = Math.sin(v * Math.PI); // 0 at poles, 1 at equator
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const nx = u * 8.0;
      const ny = v * 4.0;

      // Maria dark basaltic basins (concentrated on nearside u ~ 0.35..0.68)
      const mareNoise = fbm(nx * 0.9, ny * 0.9, 42, 4);
      const nearsideMask = Math.exp(-Math.pow((u - 0.52) / 0.24, 2)) * Math.exp(-Math.pow((v - 0.45) / 0.28, 2));
      const mareFactor = THREE.MathUtils.clamp((mareNoise - 0.44) * 3.4 * nearsideMask, 0, 1);

      const highlandNoise = fbm(nx * 2.4, ny * 2.4, 108, 4);

      let elevation = 0.56 - mareFactor * 0.26 + (highlandNoise - 0.5) * 0.24;
      let albedo = 0.64 - mareFactor * 0.34 + (highlandNoise - 0.5) * 0.14;

      // Apply craters
      for (let c = 0; c < craters.length; c++) {
        const cr = craters[c];
        let du = Math.abs(u - cr.u);
        if (du > 0.5) du = 1 - du;
        du *= Math.max(0.25, latFactor);
        const dv = v - cr.v;
        const dist = Math.sqrt(du * du + dv * dv);
        if (dist < cr.r * 2.4) {
          const normD = dist / cr.r;
          if (normD < 0.85) {
            // Crater bowl
            const bowl = (1 - (normD / 0.85) ** 2) * 0.24 * cr.depth;
            elevation -= bowl;
            albedo -= bowl * 0.18;
          } else if (normD < 1.15) {
            // Raised crater rim
            const rim = Math.exp(-Math.pow((normD - 0.98) / 0.12, 2)) * 0.14 * cr.depth;
            elevation += rim;
            albedo += rim * 0.45;
          } else if (cr.ray && normD < 2.4) {
            // Bright ejecta rays
            const angle = Math.atan2(dv, du);
            const rayStreak = Math.max(0, Math.sin(angle * 11 + c) * 0.5 + 0.5);
            albedo += rayStreak * (1 - normD / 2.4) * 0.16;
          }
        }
      }

      const idx = (y * width + x) * 4;
      const lum = THREE.MathUtils.clamp(albedo * 245, 34, 240);
      aImg.data[idx] = Math.round(lum * 1.0);
      aImg.data[idx + 1] = Math.round(lum * 0.99);
      aImg.data[idx + 2] = Math.round(lum * 0.97);
      aImg.data[idx + 3] = 255;

      const bumpVal = THREE.MathUtils.clamp(Math.round(elevation * 255), 0, 255);
      bImg.data[idx] = bumpVal;
      bImg.data[idx + 1] = bumpVal;
      bImg.data[idx + 2] = bumpVal;
      bImg.data[idx + 3] = 255;

      // Maria slightly smoother (lower roughness) than rough highlands
      const roughVal = THREE.MathUtils.clamp(Math.round((0.88 - mareFactor * 0.16) * 255), 140, 248);
      rImg.data[idx] = roughVal;
      rImg.data[idx + 1] = roughVal;
      rImg.data[idx + 2] = roughVal;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;

  return { albedoMap, bumpMap, roughnessMap };
}

export function createMarsTextures(maxAnisotropy: number): PlanetaryTextureSet {
  const width = 1024;
  const height = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d')!;

  const aImg = aCtx.createImageData(width, height);
  const bImg = bCtx.createImageData(width, height);
  const rImg = rCtx.createImageData(width, height);

  for (let y = 0; y < height; y++) {
    const v = y / height;
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const nx = u * 7.0;
      const ny = v * 3.5;

      const baseNoise = fbm(nx, ny, 73, 4);
      const detailNoise = fbm(nx * 3.2, ny * 3.2, 211, 3);

      // Northern lowlands smoother/darker vs southern cratered highlands
      const northLowland = THREE.MathUtils.clamp((0.42 - v) * 4.0, 0, 1);

      // Dark basaltic albedo regions (Syrtis Major / Acidalia-like)
      const darkBasalt = THREE.MathUtils.clamp((baseNoise - 0.56) * 3.1, 0, 1);

      // Valles Marineris equatorial canyon scar around u ~ 0.28..0.42, v ~ 0.54
      const vallesU = Math.exp(-Math.pow((u - 0.32) / 0.085, 2));
      const vallesV = Math.exp(-Math.pow((v - 0.55) / 0.022, 2));
      const vallesDepth = vallesU * vallesV;

      // Olympus Mons volcanic rise around u ~ 0.13, v ~ 0.39
      const olympusDist = Math.sqrt(Math.pow(u - 0.13, 2) + Math.pow(v - 0.39, 2));
      const olympusPeak = Math.exp(-Math.pow(olympusDist / 0.036, 2));

      // Polar CO2 / H2O ice caps
      const polarDistance = Math.min(v, 1 - v);
      const capEdge = 0.055 + (detailNoise - 0.5) * 0.028;
      const iceFactor = THREE.MathUtils.clamp((capEdge - polarDistance) * 32, 0, 1);

      // Base ochre-rust palette (#C85D32) blended with dark basalt (#5E3224) and pale dust (#E28A5B)
      let r = 198 + (detailNoise - 0.5) * 38 - darkBasalt * 86 - vallesDepth * 48 + olympusPeak * 18;
      let g = 96 + (detailNoise - 0.5) * 28 - darkBasalt * 48 - vallesDepth * 34 + olympusPeak * 14;
      let b = 58 + (detailNoise - 0.5) * 18 - darkBasalt * 24 - vallesDepth * 20 + olympusPeak * 10;

      // Blend polar ice caps
      r = r * (1 - iceFactor) + 244 * iceFactor;
      g = g * (1 - iceFactor) + 242 * iceFactor;
      b = b * (1 - iceFactor) + 238 * iceFactor;

      const idx = (y * width + x) * 4;
      aImg.data[idx] = THREE.MathUtils.clamp(Math.round(r), 20, 252);
      aImg.data[idx + 1] = THREE.MathUtils.clamp(Math.round(g), 18, 250);
      aImg.data[idx + 2] = THREE.MathUtils.clamp(Math.round(b), 16, 248);
      aImg.data[idx + 3] = 255;

      const elev =
        0.54 -
        northLowland * 0.2 +
        (detailNoise - 0.5) * 0.24 -
        vallesDepth * 0.38 +
        olympusPeak * 0.35;
      const bumpVal = THREE.MathUtils.clamp(Math.round(elev * 255), 0, 255);
      bImg.data[idx] = bumpVal;
      bImg.data[idx + 1] = bumpVal;
      bImg.data[idx + 2] = bumpVal;
      bImg.data[idx + 3] = 255;

      const rough = THREE.MathUtils.clamp(
        Math.round((0.86 - iceFactor * 0.38 - northLowland * 0.08) * 255),
        105,
        245,
      );
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;

  return { albedoMap, bumpMap, roughnessMap };
}

export function latLonToVector3(latDeg: number, lonDeg: number, radius: number): THREE.Vector3 {
  const phi = THREE.MathUtils.degToRad(90 - latDeg);
  const theta = THREE.MathUtils.degToRad(lonDeg + 180);
  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const y = radius * Math.cos(phi);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  return new THREE.Vector3(x, y, z);
}
