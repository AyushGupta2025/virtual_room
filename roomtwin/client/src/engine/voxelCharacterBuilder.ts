import * as THREE from 'three';

interface VoxelGridData {
  width: number;
  height: number;
  depth: number;
  /** RGB packed as 0xRRGGBB or -1 for empty */
  voxels: Int32Array;
}

const geometryCache = new Map<string, Promise<THREE.BufferGeometry>>();

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load sprite: ${url}`));
    img.src = url;
  });
}

/**
 * Extracts a trimmed, background-keyed pixel grid [row][col] -> [r,g,b,a]
 * using edge-connected BFS white removal so internal white pixels stay opaque.
 */
function extractTrimmedPixels(
  img: HTMLImageElement,
  targetHeight: number
): { width: number; height: number; rgba: Uint8ClampedArray } {
  const workScale = Math.min(1, 160 / Math.max(img.width, img.height));
  const sw = Math.max(16, Math.round(img.width * workScale));
  const sh = Math.max(16, Math.round(img.height * workScale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = sw;
  workCanvas.height = sh;
  const wctx = workCanvas.getContext('2d')!;
  wctx.imageSmoothingEnabled = false;
  wctx.drawImage(img, 0, 0, sw, sh);

  const imgData = wctx.getImageData(0, 0, sw, sh);
  const data = imgData.data;
  const visited = new Uint8Array(sw * sh);

  const isBgWhite = (idx: number) => {
    const p = idx * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const a = data[p + 3];
    if (a < 25) return true;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return r > 224 && g > 224 && b > 224 && max - min < 32;
  };

  const queue: number[] = [];
  for (let x = 0; x < sw; x++) queue.push(x, (sh - 1) * sw + x);
  for (let y = 1; y < sh - 1; y++) queue.push(y * sw, y * sw + (sw - 1));

  let head = 0;
  while (head < queue.length) {
    const idx = queue[head++];
    if (visited[idx]) continue;
    visited[idx] = 1;
    if (!isBgWhite(idx)) continue;
    data[idx * 4 + 3] = 0;
    const x = idx % sw;
    const y = Math.floor(idx / sw);
    if (x > 0) queue.push(idx - 1);
    if (x < sw - 1) queue.push(idx + 1);
    if (y > 0) queue.push(idx - sw);
    if (y < sh - 1) queue.push(idx + sw);
  }

  let minX = sw;
  let maxX = -1;
  let minY = sh;
  let maxY = -1;
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      if (data[(y * sw + x) * 4 + 3] > 60) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  wctx.putImageData(imgData, 0, 0);

  const cw = Math.max(1, maxX - minX + 1);
  const ch = Math.max(1, maxY - minY + 1);
  const outH = targetHeight;
  const outW = Math.max(10, Math.round((cw / ch) * outH));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const octx = outCanvas.getContext('2d')!;
  octx.imageSmoothingEnabled = false;
  if (maxX >= minX && maxY >= minY) {
    octx.drawImage(workCanvas, minX, minY, cw, ch, 0, 0, outW, outH);
  }

  const finalData = octx.getImageData(0, 0, outW, outH).data;
  return { width: outW, height: outH, rgba: finalData };
}

/**
 * Builds a volumetric 3D voxel grid combining Front and Back canonical 8-bit sprites.
 * Thickness tapers near silhouettes and bulges in the torso/head core for genuine 3D form.
 */
function buildVolumetricVoxels(
  front: { width: number; height: number; rgba: Uint8ClampedArray },
  back: { width: number; height: number; rgba: Uint8ClampedArray } | null
): VoxelGridData {
  const W = front.width;
  const H = front.height;
  const D = 7; // 7-voxel 3D depth (center z = 3)

  // Compute distance from edge in 2D silhouette for rounded 3D voxel thickness
  const opaque = new Uint8Array(W * H);
  const edgeDist = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    opaque[i] = front.rgba[i * 4 + 3] > 90 ? 1 : 0;
  }

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      if (!opaque[idx]) continue;
      let d = 4;
      for (let rad = 1; rad <= 3; rad++) {
        let hitEdge = false;
        for (let dy = -rad; dy <= rad && !hitEdge; dy++) {
          for (let dx = -rad; dx <= rad; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || nx >= W || ny < 0 || ny >= H || !opaque[ny * W + nx]) {
              hitEdge = true;
              break;
            }
          }
        }
        if (hitEdge) {
          d = rad;
          break;
        }
      }
      edgeDist[idx] = d;
    }
  }

  const voxels = new Int32Array(W * H * D).fill(-1);
  const midZ = Math.floor(D / 2);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const pIdx = y * W + x;
      if (!opaque[pIdx]) continue;

      const fp = pIdx * 4;
      const frontColor =
        (front.rgba[fp] << 16) | (front.rgba[fp + 1] << 8) | front.rgba[fp + 2];

      let backColor = frontColor;
      if (back) {
        // Mirror X on back view so left/right world sides match (pistol/orb/wrenches stay on same 3D arm!)
        const bx = Math.min(
          back.width - 1,
          Math.max(0, Math.round(((W - 1 - x) / Math.max(1, W - 1)) * (back.width - 1)))
        );
        const by = Math.min(
          back.height - 1,
          Math.max(0, Math.round((y / Math.max(1, H - 1)) * (back.height - 1)))
        );
        const bp = (by * back.width + bx) * 4;
        if (back.rgba[bp + 3] > 90) {
          backColor = (back.rgba[bp] << 16) | (back.rgba[bp + 1] << 8) | back.rgba[bp + 2];
        }
      }

      const dist = edgeDist[pIdx];
      const halfSpan = dist >= 3 ? 3 : dist === 2 ? 2 : 1; // 3, 5, or 7 voxels thick

      for (let z = midZ - halfSpan; z <= midZ + halfSpan; z++) {
        const vIdx = (y * W + x) * D + z;
        // Front half (+Z, z >= midZ) uses Front sprite; back half (-Z, z < midZ) uses Back sprite
        voxels[vIdx] = z >= midZ ? frontColor : backColor;
      }
    }
  }

  return { width: W, height: H, depth: D, voxels };
}

/**
 * Converts voxel grid into a single culled, vertex-colored 3D BufferGeometry
 * with feet resting cleanly at Y = 0 and centered on X/Z = 0.
 */
function buildCulledVoxelGeometry(grid: VoxelGridData, targetHeightFt: number): THREE.BufferGeometry {
  const { width: W, height: H, depth: D, voxels } = grid;
  const voxelSize = targetHeightFt / H;

  const isFilled = (x: number, y: number, z: number) => {
    if (x < 0 || x >= W || y < 0 || y >= H || z < 0 || z >= D) return false;
    return voxels[(y * W + x) * D + z] !== -1;
  };

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const tmpColor = new THREE.Color();

  const faces: Array<{
    dir: [number, number, number];
    corners: Array<[number, number, number]>;
    shade: number;
  }> = [
    // +Z (Front)
    {
      dir: [0, 0, 1],
      corners: [
        [0, 0, 1],
        [1, 0, 1],
        [1, 1, 1],
        [0, 1, 1],
      ],
      shade: 1.0,
    },
    // -Z (Back)
    {
      dir: [0, 0, -1],
      corners: [
        [1, 0, 0],
        [0, 0, 0],
        [0, 1, 0],
        [1, 1, 0],
      ],
      shade: 0.98,
    },
    // +X (Right)
    {
      dir: [1, 0, 0],
      corners: [
        [1, 0, 1],
        [1, 0, 0],
        [1, 1, 0],
        [1, 1, 1],
      ],
      shade: 0.9,
    },
    // -X (Left)
    {
      dir: [-1, 0, 0],
      corners: [
        [0, 0, 0],
        [0, 0, 1],
        [0, 1, 1],
        [0, 1, 0],
      ],
      shade: 0.9,
    },
    // +Y (Top)
    {
      dir: [0, 1, 0],
      corners: [
        [0, 1, 1],
        [1, 1, 1],
        [1, 1, 0],
        [0, 1, 0],
      ],
      shade: 1.04,
    },
    // -Y (Bottom)
    {
      dir: [0, -1, 0],
      corners: [
        [0, 0, 0],
        [1, 0, 0],
        [1, 0, 1],
        [0, 0, 1],
      ],
      shade: 0.78,
    },
  ];

  const halfW = (W * voxelSize) / 2;
  const halfD = (D * voxelSize) / 2;

  for (let yImg = 0; yImg < H; yImg++) {
    const wy = H - 1 - yImg; // Flip image Y so bottom of sprite sits at Y = 0
    for (let x = 0; x < W; x++) {
      for (let z = 0; z < D; z++) {
        const packed = voxels[(yImg * W + x) * D + z];
        if (packed === -1) continue;

        const r = ((packed >> 16) & 255) / 255;
        const g = ((packed >> 8) & 255) / 255;
        const b = (packed & 255) / 255;

        for (const f of faces) {
          const nx = x + f.dir[0];
          const nyImg = yImg - f.dir[1];
          const nz = z + f.dir[2];
          if (isFilled(nx, nyImg, nz)) continue;

          const baseVert = positions.length / 3;
          tmpColor.setRGB(
            Math.min(1, r * f.shade),
            Math.min(1, g * f.shade),
            Math.min(1, b * f.shade),
            THREE.SRGBColorSpace
          );

          for (const [cx, cy, cz] of f.corners) {
            positions.push(
              (x + cx) * voxelSize - halfW,
              (wy + cy) * voxelSize,
              (z + cz) * voxelSize - halfD
            );
            normals.push(f.dir[0], f.dir[1], f.dir[2]);
            colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
          }

          indices.push(baseVert, baseVert + 1, baseVert + 2, baseVert, baseVert + 2, baseVert + 3);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

export function getVoxelCharacterGeometry(
  assetId: string,
  heightFt: number
): Promise<THREE.BufferGeometry> {
  const key = `${assetId}:${heightFt.toFixed(2)}`;
  const cached = geometryCache.get(key);
  if (cached) return cached;

  const promise = (async () => {
    const frontUrl = `/api/character-assets/${encodeURIComponent(assetId)}/image/front`;
    const backUrl = `/api/character-assets/${encodeURIComponent(assetId)}/image/back`;

    const frontImg = await loadImage(frontUrl);
    const backImg = await loadImage(backUrl).catch(() => null);

    const gridH = 34;
    const frontPixels = extractTrimmedPixels(frontImg, gridH);
    const backPixels = backImg ? extractTrimmedPixels(backImg, gridH) : null;

    const voxels = buildVolumetricVoxels(frontPixels, backPixels);
    return buildCulledVoxelGeometry(voxels, heightFt);
  })();

  geometryCache.set(key, promise);
  return promise;
}
